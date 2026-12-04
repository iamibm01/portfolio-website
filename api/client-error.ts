import { z } from 'zod'
import { getDb } from './_lib/db.js'
import { getEnv } from './_lib/env.js'
import { clientIp, originAllowed, readJson } from './_lib/http.js'
import { hitLimit } from './_lib/limits.js'
import { hashIp, logEvent } from './_lib/log.js'

// POST /api/client-error: browser errors from src/lib/reportError.ts, written to the Vercel logs as
// "client_error" lines. Anything malformed, oversized or over the per-IP limit is dropped silently:
// the browser doesn't wait on this and has nothing useful to do with a failure.

const Report = z.object({
  kind: z.enum(['error', 'unhandledrejection', 'render']),
  message: z.string().max(300),
  stack: z.string().max(1500).optional(),
  source: z.string().max(300).optional(),
  line: z.number().int().nonnegative().optional(),
  column: z.number().int().nonnegative().optional(),
  path: z.string().max(200),
})

const noContent = () => new Response(null, { status: 204 })

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return new Response(null, { status: 405 })
    try {
      const env = getEnv()
      if (!originAllowed(request, env)) return noContent()
      const parsed = Report.safeParse(await readJson(request, 4 * 1024))
      if (!parsed.success) return noContent()

      const ipHash = hashIp(clientIp(request), env.IP_SALT)
      const limit = await hitLimit(getDb(), `clienterr:ip:${ipHash}`, 20, 60 * 60)
      if (!limit.allowed) return noContent()

      logEvent('client_error', { ipHash, ...parsed.data })
    } catch {
      // Never let error reporting become an error source of its own
    }
    return noContent()
  },
}
