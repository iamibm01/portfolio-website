import { PERSONAL_INFO } from '../../data/constants'

// The page's last line. Social links already sit just above it in Contact, so it only carries what
// they don't: the copyright, the privacy page and a way back up.
function Footer() {
  const linkClass =
    'inline-flex items-center min-h-11 px-1 underline-offset-4 hover:text-accent hover:underline transition-colors'

  return (
    <footer className="relative z-10 border-t border-ink/10">
      <div className="max-w-7xl mx-auto px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-x-6 text-sm text-muted">
        <p className="py-3 sm:py-0">
          © {new Date().getFullYear()} {PERSONAL_INFO.name}
        </p>
        <nav aria-label="Footer" className="flex items-center gap-x-5">
          <a href="/privacy.html" className={linkClass}>
            Privacy
          </a>
          <a href="#hero" className={linkClass}>
            Back to top ↑
          </a>
        </nav>
      </div>
    </footer>
  )
}

export default Footer
