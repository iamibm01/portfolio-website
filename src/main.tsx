import React from 'react'
import ReactDOM from 'react-dom/client'
// Self-hosted, so the font comes from this origin with the CSS instead of two Google domains
import '@fontsource-variable/schibsted-grotesk'
import App from './App.tsx'
import './index.css'
import { ThemeProvider } from './context/ThemeContext'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </React.StrictMode>
)
