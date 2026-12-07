import { useEffect, useRef, useState } from 'react'

// The model streams faster than anyone reads, and in uneven bursts. A reply that arrives live is
// revealed at a steady pace instead, so it reads like typing rather than flashing in.
const CHARS_PER_SECOND = 45
// A long backlog would leave the reveal far behind the model; past this many characters waiting,
// it speeds up enough to clear the backlog in about this many seconds
const MAX_BACKLOG = 240
const CATCH_UP_SECONDS = 4

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * How much of `text` to show. Only text that started out streaming is paced: a restored or
 * finished message shows in full straight away, and so does everything under reduced motion.
 */
export function usePacedText(text: string, streaming: boolean): string {
  // Decided once, at mount: a message that arrived live keeps pacing after it finishes streaming
  const [paced] = useState(() => streaming && !prefersReducedMotion())
  const [shown, setShown] = useState(paced ? 0 : text.length)
  const shownRef = useRef(shown)

  useEffect(() => {
    if (!paced || shownRef.current >= text.length) return

    let frame = 0
    let last = performance.now()
    let carry = 0
    const tick = (now: number) => {
      const elapsed = (now - last) / 1000
      last = now
      const backlog = text.length - shownRef.current
      const rate =
        backlog > MAX_BACKLOG
          ? Math.max(CHARS_PER_SECOND, backlog / CATCH_UP_SECONDS)
          : CHARS_PER_SECOND
      carry += rate * elapsed
      const step = Math.floor(carry)
      if (step > 0) {
        carry -= step
        shownRef.current = Math.min(text.length, shownRef.current + step)
        setShown(shownRef.current)
      }
      if (shownRef.current < text.length) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [paced, text])

  return paced ? text.slice(0, shown) : text
}
