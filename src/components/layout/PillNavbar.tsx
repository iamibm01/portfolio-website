import React, { useEffect, useRef, useState } from 'react'
import { NAV_ITEMS, PERSONAL_INFO } from '../../data/constants'
import { useTheme } from '../../context/useTheme'

// Every animation here is a CSS transition or keyframe driven by state, so the global reduced-motion
// rule in index.css makes them instant. (It used gsap, which was ~69 KB for these few tweens.)
const ease = 'ease-[cubic-bezier(0.215,0.61,0.355,1)]'

function SunIcon() {
  return (
    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M10 2a1 1 0 011 1v1a1 1 0 11-2 0V3a1 1 0 011-1zm4 8a4 4 0 11-8 0 4 4 0 018 0zm-.464 4.95l.707.707a1 1 0 001.414-1.414l-.707-.707a1 1 0 00-1.414 1.414zm2.12-10.607a1 1 0 010 1.414l-.706.707a1 1 0 11-1.414-1.414l.707-.707a1 1 0 011.414 0zM17 11a1 1 0 100-2h-1a1 1 0 100 2h1zm-7 4a1 1 0 011 1v1a1 1 0 11-2 0v-1a1 1 0 011-1zM5.05 6.464A1 1 0 106.465 5.05l-.708-.707a1 1 0 00-1.414 1.414l.707.707zm1.414 8.486l-.707.707a1 1 0 01-1.414-1.414l.707-.707a1 1 0 011.414 1.414zM4 11a1 1 0 100-2H3a1 1 0 000 2h1z" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
      <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" />
    </svg>
  )
}

function PillNavbar() {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [activeSection, setActiveSection] = useState('hero')
  const { isDarkMode, toggleDarkMode } = useTheme()
  const navWrapperRef = useRef<HTMLDivElement | null>(null)

  // The glass bar behind the nav shows everywhere except over the hero
  const showBackground = activeSection !== 'hero'

  // Theme-based colors
  const pillColor = 'rgb(var(--accent))'
  const pillTint = 'rgb(var(--accent) / 0.13)'
  const pillTextColor = 'rgb(var(--on-accent))'

  // Track the section in the middle of the screen
  useEffect(function () {
    const observer = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) setActiveSection(entry.target.id)
        })
      },
      { rootMargin: '-45% 0px -45% 0px', threshold: 0 }
    )
    document.querySelectorAll('section[id]').forEach(section => observer.observe(section))
    return () => observer.disconnect()
  }, [])

  const closeMobileMenu = function () {
    setIsMobileMenuOpen(false)
  }

  // Close the mobile menu on a tap outside it, or on Escape
  useEffect(
    function () {
      if (!isMobileMenuOpen) return

      function handleOutsideClick(e: MouseEvent | TouchEvent) {
        if (navWrapperRef.current && !navWrapperRef.current.contains(e.target as Node)) {
          setIsMobileMenuOpen(false)
        }
      }
      function handleKey(e: KeyboardEvent) {
        if (e.key === 'Escape') setIsMobileMenuOpen(false)
      }

      document.addEventListener('mousedown', handleOutsideClick)
      document.addEventListener('touchstart', handleOutsideClick)
      document.addEventListener('keydown', handleKey)
      return function () {
        document.removeEventListener('mousedown', handleOutsideClick)
        document.removeEventListener('touchstart', handleOutsideClick)
        document.removeEventListener('keydown', handleKey)
      }
    },
    [isMobileMenuOpen]
  )

  const cssVars = {
    '--base': 'rgb(var(--ground))',
    '--pill-bg': pillColor,
    '--pill-text': pillTextColor,
    '--nav-h': '48px',
    '--pill-pad-x': '20px',
    '--pill-gap': '4px',
  } as React.CSSProperties

  return (
    <>
      {/* Home link: the logo mark, top left on every screen size, in line with the page content */}
      <div className="fixed top-6 left-0 right-0 z-[60] pointer-events-none">
        <div className="max-w-7xl mx-auto px-4 md:px-6 flex items-center h-10 md:h-12">
          <a
            href="#hero"
            aria-label={`${PERSONAL_INFO.name}, back to the top`}
            className="pointer-events-auto inline-flex items-center justify-center w-10 h-10 -ml-1 rounded-full text-accent transition-transform hover:scale-110"
          >
            <svg viewBox="0 0 32 32" className="w-7 h-7" aria-hidden="true">
              <line
                x1="9"
                y1="26"
                x2="16"
                y2="6"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <line
                x1="17"
                y1="26"
                x2="24"
                y2="6"
                stroke="currentColor"
                strokeWidth="3"
                strokeLinecap="round"
              />
            </svg>
          </a>
        </div>
      </div>

      {/* Mobile dark mode toggle — fixed top-right corner */}
      <button
        onClick={toggleDarkMode}
        aria-label="Toggle dark mode"
        aria-pressed={isDarkMode}
        className="md:hidden fixed top-6 right-4 z-[60] flex items-center justify-center w-10 h-10 rounded-full transition-all duration-200"
        style={{ color: pillColor }}
      >
        {isDarkMode ? <SunIcon /> : <MoonIcon />}
      </button>

      {/* Full-width glass background - only visible outside hero */}
      <div
        className={`fixed top-0 left-0 right-0 z-40 h-20 bg-ground/80 backdrop-blur-lg border-b border-gray-200/50 dark:border-gray-700/50 transition-opacity duration-[400ms] ${ease} ${
          showBackground ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Navbar content */}
      <div ref={navWrapperRef} className="fixed top-6 left-0 right-0 z-50 flex justify-center px-4">
        <nav
          className="flex items-center justify-between md:justify-start gap-2"
          aria-label="Primary"
          style={cssVars}
        >
          {/* Desktop Nav Items */}
          <div
            className="relative items-center rounded-full hidden md:flex animate-nav-reveal"
            style={{ height: 'var(--nav-h)' }}
          >
            <ul className="list-none flex items-stretch m-0 p-[3px] h-full gap-1">
              {NAV_ITEMS.map(function (item) {
                const isActive = activeSection === item.href.substring(1)

                return (
                  <li key={item.href} className="flex h-full">
                    <a
                      href={item.href}
                      aria-current={isActive ? 'location' : undefined}
                      className="relative inline-flex flex-col items-center justify-center h-full no-underline rounded-full box-border font-semibold text-sm uppercase tracking-wide whitespace-nowrap cursor-pointer transition-all duration-300 gap-0.5"
                      style={{
                        background: isActive ? pillColor : 'transparent',
                        color: isActive ? pillTextColor : pillColor,
                        paddingLeft: 'var(--pill-pad-x)',
                        paddingRight: 'var(--pill-pad-x)',
                        border: 'none',
                        boxShadow: isActive
                          ? '0 0 0 2px rgb(var(--accent) / 0.25), 0 4px 12px rgb(var(--accent) / 0.31)'
                          : 'none',
                      }}
                      onMouseEnter={function (e) {
                        if (!isActive) {
                          e.currentTarget.style.background = pillTint
                          e.currentTarget.style.color = pillColor
                        }
                      }}
                      onMouseLeave={function (e) {
                        if (!isActive) {
                          e.currentTarget.style.background = 'transparent'
                          e.currentTarget.style.color = pillColor
                        }
                      }}
                    >
                      {item.label}
                      {isActive && (
                        <span
                          className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full"
                          style={{ background: pillColor }}
                        />
                      )}
                    </a>
                  </li>
                )
              })}

              {/* Dark Mode Toggle */}
              <li className="flex h-full">
                <button
                  onClick={toggleDarkMode}
                  className="relative inline-flex items-center justify-center h-full rounded-full box-border cursor-pointer px-4 transition-all duration-300"
                  style={{
                    background: 'transparent',
                    color: pillColor,
                    border: 'none',
                  }}
                  onMouseEnter={function (e) {
                    e.currentTarget.style.background = pillColor
                    e.currentTarget.style.color = pillTextColor
                  }}
                  onMouseLeave={function (e) {
                    e.currentTarget.style.background = 'transparent'
                    e.currentTarget.style.color = pillColor
                  }}
                  aria-label="Toggle dark mode"
                  aria-pressed={isDarkMode}
                >
                  {isDarkMode ? <SunIcon /> : <MoonIcon />}
                </button>
              </li>
            </ul>
          </div>

          {/* Mobile hamburger */}
          <button
            onClick={() => setIsMobileMenuOpen(open => !open)}
            aria-label="Toggle menu"
            aria-expanded={isMobileMenuOpen}
            aria-controls="mobile-menu"
            className="md:hidden rounded-full flex flex-col items-center justify-center gap-1 cursor-pointer p-0"
            style={{
              width: 'var(--nav-h)',
              height: 'var(--nav-h)',
              background: showBackground ? 'var(--base)' : 'transparent',
              border: showBackground ? 'none' : `2px solid ${pillColor}`,
            }}
          >
            <span
              className={`w-4 h-0.5 rounded transition-transform duration-300 ${ease} ${
                isMobileMenuOpen ? 'translate-y-[3px] rotate-45' : ''
              }`}
              style={{ background: pillColor }}
            />
            <span
              className={`w-4 h-0.5 rounded transition-transform duration-300 ${ease} ${
                isMobileMenuOpen ? '-translate-y-[3px] -rotate-45' : ''
              }`}
              style={{ background: pillColor }}
            />
          </button>
        </nav>

        {/* Mobile Menu. Hidden with visibility, so its links leave the tab order while closed. */}
        <div
          id="mobile-menu"
          className={`md:hidden absolute top-16 left-4 right-4 rounded-3xl shadow-2xl overflow-hidden backdrop-blur-xl border border-white/30 dark:border-white/10 transition-[opacity,transform,visibility] duration-300 ${ease} ${
            isMobileMenuOpen
              ? 'visible opacity-100 translate-y-0'
              : 'invisible opacity-0 translate-y-2.5'
          }`}
          style={{
            background: 'rgb(var(--ground) / 0.5)',
            ...cssVars,
          }}
        >
          <ul className="list-none m-0 p-3 flex flex-col gap-1">
            {NAV_ITEMS.map(function (item) {
              const isActive = activeSection === item.href.substring(1)

              return (
                <li key={item.href} className="flex justify-center">
                  <a
                    href={item.href}
                    onClick={closeMobileMenu}
                    className="inline-flex items-center py-2.5 px-6 text-base font-semibold rounded-full transition-all duration-300"
                    style={{
                      background: isActive ? pillColor : 'transparent',
                      color: isActive ? pillTextColor : pillColor,
                    }}
                    onMouseEnter={function (e) {
                      if (!isActive) {
                        e.currentTarget.style.background = pillTint
                      }
                    }}
                    onMouseLeave={function (e) {
                      if (!isActive) {
                        e.currentTarget.style.background = 'transparent'
                      }
                    }}
                  >
                    {item.label}
                  </a>
                </li>
              )
            })}
          </ul>
        </div>
      </div>
    </>
  )
}

export default PillNavbar
