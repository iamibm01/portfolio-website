import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

// While `active`, pins the element to the visual viewport: the part of the page the visitor can
// actually see, which shrinks when the on-screen keyboard opens. The viewport meta uses
// interactive-widget=resizes-visual, so the layout viewport (what position: fixed measures from)
// keeps its full height and the keyboard covers its bottom; sizing to visualViewport instead puts
// the whole panel above the keyboard. Writes straight to the element's style, so a resize never
// re-renders the chat. `onFit` runs after every change, to keep the latest message in view.
export function useFitViewport(
  ref: RefObject<HTMLElement | null>,
  active: boolean,
  onFit?: () => void
): void {
  const onFitRef = useRef(onFit)
  useEffect(() => {
    onFitRef.current = onFit
  })

  // Layout effect: the panel must have its size before the first paint as fixed, or it flashes
  // at its in-page height
  useLayoutEffect(() => {
    const el = ref.current
    if (!active || !el) return
    const vv = window.visualViewport

    const fit = () => {
      el.style.top = `${vv ? vv.offsetTop : 0}px`
      el.style.height = `${vv ? vv.height : window.innerHeight}px`
      onFitRef.current?.()
    }
    fit()

    if (!vv) {
      window.addEventListener('resize', fit)
      return () => {
        window.removeEventListener('resize', fit)
        el.style.top = ''
        el.style.height = ''
      }
    }
    vv.addEventListener('resize', fit)
    vv.addEventListener('scroll', fit)
    return () => {
      vv.removeEventListener('resize', fit)
      vv.removeEventListener('scroll', fit)
      el.style.top = ''
      el.style.height = ''
    }
  }, [ref, active])
}

// Freezes the page behind a full-screen panel. overflow: hidden alone doesn't stop iOS Safari
// scrolling the page, so the body is fixed in place at its current offset and the scroll position
// is put back exactly on release.
export function useScrollLock(active: boolean): void {
  useLayoutEffect(() => {
    if (!active) return
    const { body, documentElement: html } = document
    const scrollY = window.scrollY
    const saved = {
      position: body.style.position,
      top: body.style.top,
      left: body.style.left,
      right: body.style.right,
      overflow: html.style.overflow,
    }
    body.style.position = 'fixed'
    body.style.top = `-${scrollY}px`
    body.style.left = '0'
    body.style.right = '0'
    html.style.overflow = 'hidden'

    return () => {
      body.style.position = saved.position
      body.style.top = saved.top
      body.style.left = saved.left
      body.style.right = saved.right
      html.style.overflow = saved.overflow
      // 'instant': the page has scroll-behavior: smooth, which would animate the jump back
      window.scrollTo({ top: scrollY, behavior: 'instant' })
    }
  }, [active])
}
