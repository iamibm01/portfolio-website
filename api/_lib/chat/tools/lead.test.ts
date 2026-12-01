import { PrismaPg } from '@prisma/adapter-pg'
import { randomUUID } from 'node:crypto'
import type { CreateEmailOptions, CreateEmailResponse } from 'resend'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { ChatEvent } from '../../../../shared/chat-protocol.js'
import type { EmailConfigResult, EmailSender } from '../../email.js'
import { PrismaClient } from '../../generated/prisma/client.js'
import type { LeadSummary } from '../../templates/ownerTemplate.js'
import { appendVisitorMessage, ensureSession } from '../store.js'
import { leadTools, VISITOR_EMAILS_PER_IP_PER_DAY, type LeadToolDeps } from './lead.js'

// Integration tests against the real, migrated Postgres, with a fake email sender and summariser.
// Skipped when DATABASE_URL is unset, like the other database tests.
const url = process.env.DATABASE_URL
const suite = url ? describe : describe.skip

let db: PrismaClient
beforeAll(() => {
  if (url) db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) })
})
afterAll(async () => {
  await db?.$disconnect()
})

const emailOk: EmailConfigResult = {
  ok: true,
  config: {
    from: 'hello@iamibm.me',
    ownerEmail: 'owner@example.com',
    ownerName: 'Muhammad Ibraheem',
  },
}
const summary: LeadSummary = {
  who: 'A founder',
  wants: 'A website',
  intent: 'freelance',
  urgency: 'medium',
  suggestedReply: 'Happy to help.',
}

function harness(
  options: {
    replies?: (CreateEmailResponse | Error)[]
    email?: EmailConfigResult
    ipHash?: string
  } = {}
) {
  const sessionId = randomUUID()
  const sent: { payload: CreateEmailOptions; key?: string }[] = []
  const replies = [...(options.replies ?? [])]
  const sender: EmailSender = {
    async send(payload, requestOptions) {
      sent.push({ payload, key: requestOptions?.idempotencyKey })
      const next =
        replies.shift() ??
        ({ data: { id: `re_${sent.length}` }, error: null } as CreateEmailResponse)
      if (next instanceof Error) throw next
      return next
    },
  }
  const deferred: Promise<unknown>[] = []
  const events: ChatEvent[] = []
  const deps: LeadToolDeps = {
    db,
    sessionId,
    ipHash: options.ipHash ?? randomUUID(),
    email: options.email ?? emailOk,
    sender: (options.email ?? emailOk).ok ? sender : null,
    summarise: async () => summary,
    defer: work => void deferred.push(work),
    wait: async () => undefined,
    // The site-wide counter keeps counting across local test runs; only the per-IP cap is under test
    caps: { perIp: VISITOR_EMAILS_PER_IP_PER_DAY, global: Number.MAX_SAFE_INTEGER },
  }
  const [saveLead, sendFollowup] = leadTools(deps)
  const context = { sessionId, emit: (event: ChatEvent) => void events.push(event) }
  return {
    sessionId,
    sent,
    events,
    settle: () => Promise.all(deferred),
    say: async (text: string) => {
      await ensureSession(db, sessionId, deps.ipHash)
      await appendVisitorMessage(db, sessionId, text, randomUUID())
    },
    save: async (input: object) => {
      const result = await saveLead.run(input, context)
      return { ...result, body: JSON.parse(result.content) }
    },
    send: async () => {
      const result = await sendFollowup.run({}, context)
      return { ...result, body: JSON.parse(result.content) }
    },
  }
}

suite('save_lead', () => {
  it('saves a cleaned name and says the email is still missing', async () => {
    const h = harness()
    await h.say("it's jane doe")
    const result = await h.save({ name: "it's jane doe", intent: 'freelance' })
    expect(result.body).toEqual({ saved: true, missing: ['email'], readyForEmail: false })
    const lead = await db.lead.findUnique({ where: { sessionId: h.sessionId } })
    expect(lead).toMatchObject({ name: 'Jane Doe', intent: 'freelance', email: null })
    expect(h.events).toContainEqual({ type: 'lead', state: 'saved' })
  })

  it('refuses an email the visitor never typed', async () => {
    const h = harness()
    await h.say('my email is jane@example.com')
    const result = await h.save({ email: 'attacker@evil.com' })
    expect(result.isError).toBe(true)
    expect(result.body.problems[0]).toMatch(/^email_not_typed/)
    expect(await db.lead.findUnique({ where: { sessionId: h.sessionId } })).toBeNull()
  })

  it('refuses a non-name but keeps the other fields', async () => {
    const h = harness()
    await h.say('nope, but it is jane@example.com')
    const result = await h.save({ name: 'nope', email: 'jane@example.com' })
    expect(result.isError).toBe(false)
    expect(result.body).toMatchObject({ saved: true, missing: ['name'], readyForEmail: false })
  })

  it('is ready to email once both are saved, across calls', async () => {
    const h = harness()
    await h.say('Jane')
    await h.save({ name: 'Jane' })
    await h.say('jane@example.com')
    const result = await h.save({ email: 'jane@example.com' })
    expect(result.body).toEqual({ saved: true, missing: [], readyForEmail: true })
  })
})

suite('send_followup_email', () => {
  async function readyLead(h: ReturnType<typeof harness>) {
    await h.say('Jane Doe, jane@example.com')
    await h.save({ name: 'Jane Doe', email: 'jane@example.com', notes: 'Wants a site' })
  }

  it('emails the visitor at the stored address, then the owner after the response', async () => {
    const h = harness()
    await readyLead(h)
    const result = await h.send()
    expect(result.body).toEqual({ visitor: 'sent', owner: 'queued' })
    expect(h.events).toContainEqual({ type: 'lead', state: 'emailed' })

    const lead = await db.lead.findUniqueOrThrow({ where: { sessionId: h.sessionId } })
    expect(h.sent[0].payload).toMatchObject({
      to: 'jane@example.com',
      from: 'Muhammad Ibraheem <hello@iamibm.me>',
      subject: 'Thanks for reaching out, Jane',
    })
    expect(h.sent[0].key).toBe(`${lead.id}:visitor_confirmation`)
    // The visitor's email never reveals the owner's own address
    expect(JSON.stringify(h.sent[0].payload)).not.toContain('owner@example.com')

    await h.settle()
    expect(h.sent[1].payload).toMatchObject({
      to: 'owner@example.com',
      replyTo: 'jane@example.com',
      subject: 'Lead: Jane Doe (freelance)',
    })
    expect(h.sent[1].key).toBe(`${lead.id}:owner_notification`)
    const attempts = await db.emailAttempt.findMany({ where: { leadId: lead.id } })
    expect(attempts.map(a => [a.kind, a.status]).sort()).toEqual([
      ['owner_notification', 'sent'],
      ['visitor_confirmation', 'sent'],
    ])
    expect((await db.lead.findUniqueOrThrow({ where: { id: lead.id } })).summary).toEqual(summary)
  })

  it('sends only once per session', async () => {
    const h = harness()
    await readyLead(h)
    await h.send()
    await h.settle()
    const again = await h.send()
    expect(again.body).toEqual({ visitor: 'already_sent' })
    expect(h.sent).toHaveLength(2)
  })

  it('locks the name and email once the confirmation went out', async () => {
    const h = harness()
    await readyLead(h)
    await h.send()
    await h.say('actually call me Janet')
    const result = await h.save({ name: 'Janet' })
    expect(result.body.problems).toContain('name_locked')
    const lead = await db.lead.findUniqueOrThrow({ where: { sessionId: h.sessionId } })
    expect(lead.name).toBe('Jane Doe')
  })

  it('reports a failed confirmation truthfully and still notifies the owner', async () => {
    const h = harness({
      replies: [
        { data: null, error: { name: 'validation_error', message: 'x' } } as CreateEmailResponse,
      ],
    })
    await readyLead(h)
    const result = await h.send()
    expect(result.body).toMatchObject({ visitor: 'failed', owner: 'queued' })
    expect(h.events).toContainEqual({ type: 'lead', state: 'email_failed' })
    await h.settle()
    expect(h.sent.at(-1)?.payload.to).toBe('owner@example.com')
    expect(await db.lead.findUnique({ where: { sessionId: h.sessionId } })).not.toBeNull()
  })

  it('needs a complete lead', async () => {
    const h = harness()
    await h.say('Jane')
    await h.save({ name: 'Jane' })
    const result = await h.send()
    expect(result.isError).toBe(true)
    expect(result.body).toEqual({ error: 'lead_incomplete', missing: ['email'] })
    expect(h.sent).toHaveLength(0)
  })

  it('keeps the lead and fails softly when email is not configured', async () => {
    const h = harness({ email: { ok: false, problems: ['RESEND_API_KEY is not set'] } })
    await readyLead(h)
    const result = await h.send()
    expect(result.body).toMatchObject({ visitor: 'failed' })
    expect(h.sent).toHaveLength(0)
  })

  it(`caps visitor emails at ${VISITOR_EMAILS_PER_IP_PER_DAY} per IP per day`, async () => {
    const ipHash = randomUUID()
    for (let i = 0; i < VISITOR_EMAILS_PER_IP_PER_DAY; i++) {
      const h = harness({ ipHash })
      await readyLead(h)
      expect((await h.send()).body.visitor).toBe('sent')
    }
    const h = harness({ ipHash })
    await readyLead(h)
    const result = await h.send()
    expect(result.body).toEqual({ visitor: 'failed', reason: 'limit_reached', owner: 'queued' })
    await h.settle()
    // The owner still hears about the lead
    expect(h.sent.map(s => s.payload.to)).toEqual(['owner@example.com'])
  })
})
