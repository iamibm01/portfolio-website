import { useEffect, useState, type ReactNode } from 'react'

interface RevealProps {
  as?: 'div' | 'li' | 'h2'
  /** Seconds to wait after the element comes into view, for staggering a list */
  delay?: number
  className?: string
  children: ReactNode
}

// Fades its content up the first time it scrolls into view. The motion is a CSS transition
// (.reveal in index.css), so reduced motion turns it into an instant change like every other
// transition on the site. Replaces framer-motion's whileInView, which cost ~110 KB for this alone.
export default function Reveal({ as = 'div', delay = 0, className = '', children }: RevealProps) {
  const [element, setElement] = useState<HTMLElement | null>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    if (!element) return
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        setShown(true)
        observer.disconnect()
      },
      { rootMargin: '0px 0px -80px 0px' }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [element])

  const Tag = as
  return (
    <Tag
      ref={setElement}
      className={`reveal ${className}`}
      data-shown={shown ? '' : undefined}
      style={delay ? { transitionDelay: `${delay}s` } : undefined}
    >
      {children}
    </Tag>
  )
}
