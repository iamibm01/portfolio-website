import { z } from 'zod'
import type { LeadState } from '../../../../shared/chat-protocol.js'
import { sendWithRetry, type EmailConfigResult, type EmailSender } from '../../email.js'
import type { Prisma, PrismaClient } from '../../generated/prisma/client.js'
import { hitLimit } from '../../limits.js'
import { logEvent } from '../../log.js'
import { ownerTemplate, type LeadSummary } from '../../templates/ownerTemplate.js'
import { visitorTemplate } from '../../templates/visitorTemplate.js'
import type { ChatTool, ToolContext } from '../engine.js'
import type { TranscriptLine } from '../leadSummary.js'
import { checkEmail, cleanName, firstName } from './leadRules.js'

// Lead capture as two tools (docs/chatbot-revamp-plan.md §3.1, §5). save_lead only stores; it never
// emails. send_followup_email takes no input at all: the recipient is the address the visitor typed,
// as stored, and the owner address comes from the environment, so the model can't redirect mail.

export const INTENTS = ['hiring', 'freelance', 'collaboration', 'just_browsing', 'other'] as const

// Per visitor IP per day, and across the whole site per day (Resend's free plan allows 100 a day)
export const VISITOR_EMAILS_PER_IP_PER_DAY = 3
export const VISITOR_EMAILS_PER_DAY = 50

export interface LeadToolDeps {
  db: PrismaClient
  sessionId: string
  ipHash: string
  email: EmailConfigResult
  sender: EmailSender | null
  summarise(lines: TranscriptLine[]): Promise<LeadSummary | null>
  /** Keeps work running after the response is sent (Vercel's waitUntil) */
  defer(work: Promise<unknown>): void
  wait?: (ms: number) => Promise<unknown>
  /** Visitor emails allowed per IP and site-wide, per day; defaults to the constants above */
  caps?: { perIp: number; global: number }
}

const SaveLeadInput = z.object({
  name: z.string().max(200).optional(),
  email: z.string().max(320).optional(),
  intent: z.enum(INTENTS).optional(),
  notes: z.string().max(280).optional(),
})

const json = (value: unknown) => JSON.stringify(value)

async function visitorMessages(db: PrismaClient, sessionId: string): Promise<string[]> {
  const rows = await db.chatMessage.findMany({
    where: { sessionId, role: 'user', clientMessageId: { not: null } },
    orderBy: { seq: 'asc' },
    select: { displayText: true },
  })
  return rows.flatMap(row => (row.displayText ? [row.displayText] : []))
}

async function transcript(db: PrismaClient, sessionId: string): Promise<TranscriptLine[]> {
  const rows = await db.chatMessage.findMany({
    where: { sessionId, displayText: { not: null } },
    orderBy: { seq: 'asc' },
    select: { role: true, displayText: true },
  })
  return rows.map(row => ({
    role: row.role === 'user' ? 'visitor' : 'ibraheem',
    text: row.displayText ?? '',
  }))
}

function findLead(db: PrismaClient, sessionId: string) {
  return db.lead.findUnique({
    where: { sessionId },
    include: { emails: { select: { kind: true, status: true } } },
  })
}

const visitorEmailSent = (lead: { emails: { kind: string; status: string }[] } | null) =>
  Boolean(lead?.emails.some(e => e.kind === 'visitor_confirmation' && e.status === 'sent'))

function emitLead(context: ToolContext, state: LeadState) {
  context.emit({ type: 'lead', state })
}

export function saveLeadTool(deps: LeadToolDeps): ChatTool {
  return {
    definition: {
      name: 'save_lead',
      description:
        'Save the visitor\'s contact details so I can follow up. Call it as soon as they give their name or their email, passing only what they typed: the name without lead-ins like "it\'s" or "I\'m", the email exactly as written. Call it again to add a detail or correct one. Add intent and a short note on what they want once that\'s clear. This never sends an email. When the result says readyForEmail is true, call send_followup_email next.',
      strict: true,
      input_schema: {
        type: 'object',
        properties: {
          name: { type: 'string', description: "The visitor's name as they gave it" },
          email: {
            type: 'string',
            description: 'The email address exactly as the visitor typed it',
          },
          intent: {
            type: 'string',
            enum: [...INTENTS],
            description: 'Why they are here, once it is clear',
          },
          notes: {
            type: 'string',
            description: 'One sentence on what they want, under 280 characters',
          },
        },
        required: [],
        additionalProperties: false,
      },
    },

    async run(input, context) {
      const parsed = SaveLeadInput.safeParse(input)
      if (!parsed.success) {
        return { content: json({ saved: false, error: 'invalid_input' }), isError: true }
      }
      const { name, email, intent, notes } = parsed.data
      if (!name && !email && !intent && !notes) {
        return { content: json({ saved: false, error: 'nothing_to_save' }), isError: true }
      }

      const existing = await findLead(deps.db, deps.sessionId)
      // Once the confirmation has gone out, the name and email it went to are final
      const locked = visitorEmailSent(existing)
      const data: Prisma.LeadUpdateInput = {}
      const problems: string[] = []

      if (name !== undefined) {
        const result = cleanName(name)
        if (!result.ok) problems.push('name_invalid: ask for their name again, naturally')
        else if (locked && existing?.name !== result.name) problems.push('name_locked')
        else data.name = result.name
      }
      if (email !== undefined) {
        const result = checkEmail(email, await visitorMessages(deps.db, deps.sessionId))
        if (!result.ok) {
          problems.push(
            result.reason === 'email_not_typed'
              ? 'email_not_typed: only an address the visitor typed in this chat can be saved'
              : 'email_invalid: ask them to check the address'
          )
        } else if (locked && existing?.email?.toLowerCase() !== result.email.toLowerCase()) {
          problems.push('email_locked')
        } else data.email = result.email
      }
      if (intent) data.intent = intent
      if (notes) data.notes = notes.trim()

      let lead = existing
      if (Object.keys(data).length) {
        // One lead per session; committed before the tool returns, so nothing later can lose it
        await deps.db.lead.upsert({
          where: { sessionId: deps.sessionId },
          create: {
            sessionId: deps.sessionId,
            name: data.name as string | undefined,
            email: data.email as string | undefined,
            intent: data.intent as (typeof INTENTS)[number] | undefined,
            notes: data.notes as string | undefined,
          },
          update: data,
        })
        lead = await findLead(deps.db, deps.sessionId)
      }

      const missing = (['name', 'email'] as const).filter(field => !lead?.[field])
      const alreadyEmailed = visitorEmailSent(lead)
      const readyForEmail = missing.length === 0 && !alreadyEmailed
      if (data.name || data.email) emitLead(context, 'saved')
      logEvent('lead_saved', {
        sid: deps.sessionId,
        fields: Object.keys(data),
        problems: problems.map(p => p.split(':')[0]),
        missing,
      })

      return {
        content: json({
          saved: Object.keys(data).length > 0,
          missing,
          readyForEmail,
          ...(alreadyEmailed ? { alreadyEmailed: true } : {}),
          ...(problems.length ? { problems } : {}),
        }),
        isError: problems.length > 0 && Object.keys(data).length === 0,
      }
    },
  }
}

export function sendFollowupEmailTool(deps: LeadToolDeps): ChatTool {
  return {
    definition: {
      name: 'send_followup_email',
      description:
        'Email the visitor a short confirmation at the address they gave, and send me their details. Takes no input: it uses what save_lead stored. Call it once, right after save_lead says readyForEmail. Only tell the visitor an email is on its way if the result says visitor is "sent".',
      strict: true,
      input_schema: { type: 'object', properties: {}, required: [], additionalProperties: false },
    },

    async run(_input, context) {
      const { db, sessionId } = deps
      const lead = await findLead(db, sessionId)
      if (!lead?.name || !lead.email) {
        const missing = (['name', 'email'] as const).filter(field => !lead?.[field])
        return { content: json({ error: 'lead_incomplete', missing }), isError: true }
      }
      if (visitorEmailSent(lead)) {
        return { content: json({ visitor: 'already_sent' }) }
      }

      // Started only where it's handed to defer, so it runs after the visitor's email, not alongside
      const owner = () => notifyOwner(deps, lead.id)
      if (!deps.email.ok || !deps.sender) {
        logEvent('lead_email_skipped', {
          sid: sessionId,
          problems: deps.email.ok ? ['no sender'] : deps.email.problems,
        })
        emitLead(context, 'email_failed')
        return { content: json({ visitor: 'failed', note: 'Your details are saved anyway.' }) }
      }

      const caps = deps.caps ?? {
        perIp: VISITOR_EMAILS_PER_IP_PER_DAY,
        global: VISITOR_EMAILS_PER_DAY,
      }
      for (const [key, limit] of [
        [`email:ip:${deps.ipHash}`, caps.perIp],
        ['email:global', caps.global],
      ] as const) {
        const result = await hitLimit(db, key, limit, 24 * 60 * 60)
        if (!result.allowed) {
          logEvent('rate_limited', { sid: sessionId, window: key.split(':').slice(0, 2).join(':') })
          deps.defer(owner())
          emitLead(context, 'email_failed')
          return {
            content: json({ visitor: 'failed', reason: 'limit_reached', owner: 'queued' }),
          }
        }
      }

      const { config } = deps.email
      const key = `${lead.id}:visitor_confirmation`
      const attempt = await db.emailAttempt.upsert({
        where: { idempotencyKey: key },
        create: {
          leadId: lead.id,
          kind: 'visitor_confirmation',
          to: lead.email,
          idempotencyKey: key,
        },
        update: {},
      })
      const email = visitorTemplate({
        firstName: firstName(lead.name),
        ownerName: config.ownerName,
      })
      // No reply-to: a reply goes to the From address, which keeps the owner's own address private
      const result = await sendWithRetry(
        deps.sender,
        { from: `${config.ownerName} <${config.from}>`, to: lead.email, ...email },
        key,
        deps.wait
      )
      await db.emailAttempt.update({
        where: { id: attempt.id },
        data: {
          status: result.ok ? 'sent' : 'failed',
          providerId: result.ok ? result.providerId : null,
          error: result.ok ? null : result.error,
          attempts: { increment: result.attempts },
        },
      })
      logEvent(result.ok ? 'lead_emailed' : 'lead_email_failed', {
        sid: sessionId,
        kind: 'visitor_confirmation',
        attempts: result.attempts,
        ...(result.ok ? {} : { error: result.error }),
      })

      // The owner's copy goes out after the response, so the visitor isn't kept waiting for it
      deps.defer(owner())
      emitLead(context, result.ok ? 'emailed' : 'email_failed')
      return {
        content: json(
          result.ok
            ? { visitor: 'sent', owner: 'queued' }
            : { visitor: 'failed', owner: 'queued', note: 'Your details are saved anyway.' }
        ),
      }
    },
  }
}

export type OwnerNotifyDeps = Pick<LeadToolDeps, 'db' | 'email' | 'sender' | 'summarise' | 'wait'>

/**
 * Notifies the owner once per lead, with a Claude-written summary when that works. Never throws: the
 * chat runs it after the response, where an error would go nowhere. A lead it fails to notify about
 * stays in the database, and the daily job (api/cron-daily.ts) calls this again for it.
 */
export async function notifyOwner(
  deps: OwnerNotifyDeps,
  leadId: string
): Promise<'sent' | 'failed' | 'skipped'> {
  const { db } = deps
  let sessionId: string | null = null
  try {
    if (!deps.email.ok || !deps.sender) return 'skipped'
    const { config } = deps.email
    const key = `${leadId}:owner_notification`
    const existing = await db.emailAttempt.findUnique({ where: { idempotencyKey: key } })
    if (existing?.status === 'sent') return 'skipped'

    const lead = await db.lead.findUniqueOrThrow({ where: { id: leadId } })
    sessionId = lead.sessionId
    if (!lead.name || !lead.email) return 'skipped'
    // The transcript is gone once the retention job has removed the session; the lead remains
    const lines = lead.sessionId ? await transcript(db, lead.sessionId) : []
    // A retry reuses the summary from the first try rather than paying for another
    let summary = (lead.summary as LeadSummary | null) ?? null
    if (!summary && lines.length) {
      summary = await deps.summarise(lines)
      if (summary) {
        await db.lead.update({
          where: { id: leadId },
          data: { summary: summary as unknown as Prisma.InputJsonValue },
        })
      }
    }

    const attempt =
      existing ??
      (await db.emailAttempt.create({
        data: { leadId, kind: 'owner_notification', to: config.ownerEmail, idempotencyKey: key },
      }))
    const email = ownerTemplate({
      name: lead.name,
      email: lead.email,
      intent: lead.intent,
      notes: lead.notes,
      summary,
      visitorMessages: lines.filter(line => line.role === 'visitor').map(line => line.text),
    })
    const result = await sendWithRetry(
      deps.sender,
      { from: `Portfolio <${config.from}>`, to: config.ownerEmail, replyTo: lead.email, ...email },
      key,
      deps.wait
    )
    await db.emailAttempt.update({
      where: { id: attempt.id },
      data: {
        status: result.ok ? 'sent' : 'failed',
        providerId: result.ok ? result.providerId : null,
        error: result.ok ? null : result.error,
        attempts: { increment: result.attempts },
      },
    })
    logEvent(result.ok ? 'lead_emailed' : 'lead_email_failed', {
      sid: sessionId,
      kind: 'owner_notification',
      attempts: result.attempts,
      summary: Boolean(summary),
      ...(result.ok ? {} : { error: result.error }),
    })
    return result.ok ? 'sent' : 'failed'
  } catch (error) {
    logEvent('lead_email_failed', {
      sid: sessionId,
      kind: 'owner_notification',
      error: error instanceof Error ? error.constructor.name : 'unknown',
    })
    return 'failed'
  }
}

export function leadTools(deps: LeadToolDeps): ChatTool[] {
  // Fixed order: the tool list is part of the cached prompt prefix
  return [saveLeadTool(deps), sendFollowupEmailTool(deps)]
}
