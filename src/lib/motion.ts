// Read at call time so imperative code (scrolling, video autoplay)
// follows the OS setting even if it changes after load.
export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}
