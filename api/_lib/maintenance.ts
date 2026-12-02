import type { PrismaClient } from './generated/prisma/client.js'
import { notifyOwner, type OwnerNotifyDeps } from './chat/tools/lead.js'

// The daily housekeeping behind the privacy note and the lead safety net. Run by api/cron-daily.ts.

export const CHAT_RETENTION_DAYS = 90
const DAY_MS = 24 * 60 * 60 * 1000

/**
 * Deletes conversations nobody has touched for 90 days. Their messages go with them (cascade);
 * leads stay, with sessionId set to null, until someone asks for them to be deleted.
 */
export async function purgeOldSessions(db: PrismaClient, now = Date.now()): Promise<number> {
  const cutoff = new Date(now - CHAT_RETENTION_DAYS * DAY_MS)
  const { count } = await db.chatSession.deleteMany({ where: { lastActiveAt: { lt: cutoff } } })
  return count
}

/** Rate-limit windows are at most a day long; anything older than two days is dead weight */
export async function purgeRateLimits(db: PrismaClient, now = Date.now()): Promise<number> {
  const { count } = await db.rateLimit.deleteMany({
    where: { windowStart: { lt: new Date(now - 2 * DAY_MS) } },
  })
  return count
}

/**
 * Finds complete leads whose owner notification never went out (the send failed, or the function
 * was stopped before it ran) and tries again. Leads younger than 15 minutes are left alone, since
 * the chat may still be sending theirs; older than 30 days, it's too late to matter.
 */
export async function retryOwnerNotifications(
  deps: OwnerNotifyDeps,
  now = Date.now(),
  limit = 20
): Promise<{ sent: number; failed: number }> {
  const leads = await deps.db.lead.findMany({
    where: {
      name: { not: null },
      email: { not: null },
      createdAt: { lt: new Date(now - 15 * 60 * 1000), gt: new Date(now - 30 * DAY_MS) },
      emails: { none: { kind: 'owner_notification', status: 'sent' } },
    },
    orderBy: { createdAt: 'asc' },
    take: limit,
    select: { id: true },
  })
  let sent = 0
  let failed = 0
  for (const lead of leads) {
    const result = await notifyOwner(deps, lead.id)
    if (result === 'sent') sent++
    else if (result === 'failed') failed++
  }
  return { sent, failed }
}
