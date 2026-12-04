import React from 'react'
import ReactDOM from 'react-dom/client'
import { Analytics } from '@vercel/analytics/react'
// Self-hosted, so the font comes from this origin with the CSS instead of two Google domains
import '@fontsource-variable/schibsted-grotesk'
import App from './App.tsx'
import './index.css'
import ErrorBoundary from './components/ErrorBoundary'
import { ThemeProvider } from './context/ThemeContext'
import { installErrorReporting } from './lib/reportError'

if (import.meta.env.PROD) installErrorReporting()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </ThemeProvider>
    {/* Vercel Web Analytics: cookieless page-view counts, served from this origin (/_vercel) */}
    <Analytics />
  </React.StrictMode>
)
