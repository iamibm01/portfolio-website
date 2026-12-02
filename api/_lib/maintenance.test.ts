import { PrismaPg } from '@prisma/adapter-pg'
import { randomUUID } from 'node:crypto'
import type { CreateEmailOptions, CreateEmailResponse } from 'resend'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { EmailSender } from './email.js'
import { PrismaClient } from './generated/prisma/client.js'
import { hitLimit } from './limits.js'
import {
  CHAT_RETENTION_DAYS,
  purgeOldSessions,
  purgeRateLimits,
  retryOwnerNotifications,
} from './maintenance.js'
import { appendVisitorMessage, ensureSession } from './chat/store.js'

// Integration tests against the real, migrated Postgres; skipped when DATABASE_URL is unset
const url = process.env.DATABASE_URL
const suite = url ? describe : describe.skip

let db: PrismaClient
beforeAll(() => {
  if (url) db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url }) })
})
afterAll(async () => {
  await db?.$disconnect()
})

const DAY_MS = 24 * 60 * 60 * 1000

async function sessionWithLead(lastActiveDaysAgo: number) {
  const sessionId = randomUUID()
  await ensureSession(db, sessionId, 'ip')
  await appendVisitorMessage(db, sessionId, "I'm Jane, jane@example.com", randomUUID())
  const lead = await db.lead.create({
    data: { sessionId, name: 'Jane', email: 'jane@example.com' },
  })
  const at = new Date(Date.now() - lastActiveDaysAgo * DAY_MS)
  await db.$executeRaw`UPDATE "ChatSession" SET "lastActiveAt" = ${at} WHERE id = ${sessionId}`
  return { sessionId, leadId: lead.id }
}

suite('purgeOldSessions', () => {
  it(`deletes chats idle for ${CHAT_RETENTION_DAYS} days and keeps their leads`, async () => {
    const old = await sessionWithLead(CHAT_RETENTION_DAYS + 1)
    const recent = await sessionWithLead(CHAT_RETENTION_DAYS - 1)

    expect(await purgeOldSessions(db)).toBeGreaterThanOrEqual(1)

    expect(await db.chatSession.findUnique({ where: { id: old.sessionId } })).toBeNull()
    expect(await db.chatMessage.count({ where: { sessionId: old.sessionId } })).toBe(0)
    expect(await db.lead.findUniqueOrThrow({ where: { id: old.leadId } })).toMatchObject({
      sessionId: null,
      name: 'Jane',
      email: 'jane@example.com',
    })
    expect(await db.chatSession.findUnique({ where: { id: recent.sessionId } })).not.toBeNull()
  })
})

suite('purgeRateLimits', () => {
  it('drops windows older than two days and keeps current ones', async () => {
    const key = `test:${randomUUID()}`
    await hitLimit(db, key, 10, 60, Date.now() - 3 * DAY_MS)
    await hitLimit(db, key, 10, 60)
    await purgeRateLimits(db)
    expect(await db.rateLimit.count({ where: { key } })).toBe(1)
  })
})

suite('retryOwnerNotifications', () => {
  it('notifies the owner about a lead that was never notified, once', async () => {
    const { leadId } = await sessionWithLead(0)
    // Far in the future, so leads left in the local database by other runs fall outside the window
    const now = Date.UTC(2099, 0, 1)
    await db.lead.update({
      where: { id: leadId },
      data: { createdAt: new Date(now - 60 * 60 * 1000) },
    })

    const sent: CreateEmailOptions[] = []
    const sender: EmailSender = {
      async send(payload) {
        sent.push(payload)
        return { data: { id: 're_1' }, error: null } as CreateEmailResponse
      },
    }
    const deps = {
      db,
      email: {
        ok: true as const,
        config: { from: 'hello@iamibm.me', ownerEmail: 'owner@example.com', ownerName: 'M I' },
      },
      sender,
      summarise: async () => null,
      wait: async () => undefined,
    }

    expect(await retryOwnerNotifications(deps, now)).toEqual({ sent: 1, failed: 0 })
    expect(sent[0]).toMatchObject({ to: 'owner@example.com', replyTo: 'jane@example.com' })
    expect(await retryOwnerNotifications(deps, now)).toEqual({ sent: 0, failed: 0 })
  })
})
