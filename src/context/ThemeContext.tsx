import { useState, useEffect, ReactNode } from 'react'
import { ThemeContext } from './useTheme'

const STORAGE_KEY = 'darkMode'
const SYSTEM_DARK = '(prefers-color-scheme: dark)'

// Browser storage can be unavailable (blocked cookies, some in-app browsers): it throws on access.
// The theme still works then, it just isn't remembered.
function readSaved(): boolean | null {
  try {
    const value = localStorage.getItem(STORAGE_KEY)
    return value === null ? null : value === 'true'
  } catch {
    return null
  }
}

function save(dark: boolean) {
  try {
    localStorage.setItem(STORAGE_KEY, String(dark))
  } catch {
    // Not remembered across visits, but the toggle still works for this one
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // index.html already chose the theme before the first paint; start from what it chose
  const [isDarkMode, setIsDarkMode] = useState(() =>
    document.documentElement.classList.contains('dark')
  )

  useEffect(
    function () {
      document.documentElement.classList.toggle('dark', isDarkMode)
    },
    [isDarkMode]
  )

  // Until the visitor picks a theme themselves, follow their system setting as it changes
  useEffect(function () {
    const query = window.matchMedia(SYSTEM_DARK)
    function onChange(event: MediaQueryListEvent) {
      if (readSaved() === null) setIsDarkMode(event.matches)
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  const toggleDarkMode = function () {
    document.documentElement.classList.add('theme-transitioning')
    setIsDarkMode(function (prev) {
      save(!prev)
      return !prev
    })
    setTimeout(function () {
      document.documentElement.classList.remove('theme-transitioning')
    }, 600)
  }

  return (
    <ThemeContext.Provider value={{ isDarkMode, toggleDarkMode }}>{children}</ThemeContext.Provider>
  )
}
