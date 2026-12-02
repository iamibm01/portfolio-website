import { timingSafeEqual } from 'node:crypto'
import { getAnthropic } from './_lib/anthropic.js'
import { summariseLead } from './_lib/chat/leadSummary.js'
import { getDb } from './_lib/db.js'
import { readEmailConfig } from './_lib/email.js'
import { jsonResponse } from './_lib/http.js'
import { errorFields, logEvent } from './_lib/log.js'
import { purgeOldSessions, purgeRateLimits, retryOwnerNotifications } from './_lib/maintenance.js'
import { getResend } from './_lib/resend.js'

// GET /api/cron-daily, called once a day by Vercel Cron (vercel.json). Vercel sends
// "Authorization: Bearer <CRON_SECRET>"; anything without it is refused, and with no CRON_SECRET set
// nothing runs at all, so the endpoint can't be triggered by a stranger.

function authorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret) return false
  const expected = Buffer.from(`Bearer ${secret}`)
  const given = Buffer.from(request.headers.get('authorization') ?? '')
  return given.length === expected.length && timingSafeEqual(given, expected)
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (!process.env.CRON_SECRET) {
      logEvent('config_error', { error: 'CRON_SECRET is not set' })
      return jsonResponse(500, { error: 'Not configured' })
    }
    if (!authorised(request)) return jsonResponse(401, { error: 'Unauthorized' })

    try {
      const db = getDb()
      const sessionsDeleted = await purgeOldSessions(db)
      const rateLimitsDeleted = await purgeRateLimits(db)
      const email = readEmailConfig()
      const owner = await retryOwnerNotifications({
        db,
        email,
        sender: email.ok ? getResend().emails : null,
        summarise: lines => summariseLead(params => getAnthropic().messages.parse(params), lines),
      })
      const result = {
        sessionsDeleted,
        rateLimitsDeleted,
        ownerNotified: owner.sent,
        ownerFailed: owner.failed,
      }
      logEvent('daily_job', result)
      return jsonResponse(200, result)
    } catch (error) {
      logEvent('daily_job_failed', errorFields(error))
      return jsonResponse(500, { error: 'Failed' })
    }
  },
}
