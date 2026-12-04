// Sends browser errors to /api/client-error, which writes them to the Vercel logs. No third-party
// service: the report carries only the error itself and the page path, never chat text or anything
// the visitor typed. At most a few per page load, so a loop of errors can't flood the endpoint.

const MAX_REPORTS = 5
let sent = 0
const seen = new Set<string>()

export interface ClientErrorReport {
  kind: 'error' | 'unhandledrejection' | 'render'
  message: string
  stack?: string
  source?: string
  line?: number
  column?: number
  path: string
}

export function reportError(
  kind: ClientErrorReport['kind'],
  error: unknown,
  where: Pick<ClientErrorReport, 'source' | 'line' | 'column'> = {}
): void {
  if (sent >= MAX_REPORTS) return
  const message = (error instanceof Error ? error.message : String(error)).slice(0, 300)
  // The same error repeating (a failing animation frame, say) is reported once
  if (seen.has(message)) return
  seen.add(message)
  sent++

  const report: ClientErrorReport = {
    kind,
    message,
    stack: error instanceof Error ? error.stack?.slice(0, 1500) : undefined,
    // Paths only: query strings can carry tokens (preview share links do)
    source: where.source?.split('?')[0],
    line: where.line,
    column: where.column,
    path: location.pathname,
  }
  const body = JSON.stringify(report)
  try {
    // sendBeacon survives the page unloading; fetch is the fallback where it's unavailable
    const queued = navigator.sendBeacon?.(
      '/api/client-error',
      new Blob([body], { type: 'application/json' })
    )
    if (!queued) {
      void fetch('/api/client-error', {
        method: 'POST',
        body,
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
      }).catch(() => undefined)
    }
  } catch {
    // Reporting must never cause an error of its own
  }
}

export function installErrorReporting(): void {
  window.addEventListener('error', event => {
    // Failed image or script loads arrive here too, without an error object; those aren't bugs
    if (!event.error && !event.message) return
    reportError('error', event.error ?? event.message, {
      source: event.filename,
      line: event.lineno,
      column: event.colno,
    })
  })
  window.addEventListener('unhandledrejection', event => {
    reportError('unhandledrejection', event.reason)
  })
}
