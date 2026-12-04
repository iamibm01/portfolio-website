import { Component, type ErrorInfo, type ReactNode } from 'react'
import { CONTACT_EMAIL } from '../../shared/chat-protocol'
import { reportError } from '../lib/reportError'

interface State {
  failed: boolean
}

// If rendering throws, React unmounts the whole tree and the page goes blank. This catches it,
// reports it, and leaves the visitor a way to reload or get in touch instead.
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    const where = info.componentStack?.trim().split('\n')[0]?.trim()
    reportError('render', error, { source: where })
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <main className="min-h-[100svh] flex items-center justify-center px-6">
        <div className="max-w-md space-y-4">
          <h1 className="text-title font-bold text-ink">Something broke on this page</h1>
          <p className="text-base text-muted">
            It's been reported. Reloading usually fixes it, and you can always reach me directly.
          </p>
          <div className="flex flex-wrap gap-4 pt-2">
            <button
              type="button"
              onClick={() => location.reload()}
              className="inline-flex items-center min-h-12 px-8 bg-accent text-on-accent font-medium rounded-full"
            >
              Reload
            </button>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="inline-flex items-center min-h-12 px-8 border-2 border-accent text-accent font-medium rounded-full"
            >
              Email me
            </a>
          </div>
        </div>
      </main>
    )
  }
}
