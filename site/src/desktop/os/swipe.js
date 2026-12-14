// Pure swipe decisions shared by the title-bar gesture and its unit tests.
export const SWIPE_CLOSE_THRESHOLD = 80
export const SWIPE_CLOSE_DURATION = 160

/**
 * A downward, mostly-vertical drag. Horizontal movement wins ties so a side
 * swipe never dismisses a full-screen window; moving up never closes it.
 */
export function swipeDismissal({
  deltaX = 0,
  deltaY = 0,
  threshold = SWIPE_CLOSE_THRESHOLD,
} = {}) {
  if (![deltaX, deltaY, threshold].every(Number.isFinite) || threshold <= 0) {
    return { offset: 0, progress: 0, vertical: false, shouldClose: false }
  }
  const vertical = deltaY > 0 && deltaY > Math.abs(deltaX)
  const offset = vertical ? deltaY : 0
  return {
    offset,
    progress: Math.min(1, offset / threshold),
    vertical,
    shouldClose: vertical && deltaY >= threshold,
  }
}

export function isSwipeClose(deltaX, deltaY, threshold = SWIPE_CLOSE_THRESHOLD) {
  return swipeDismissal({ deltaX, deltaY, threshold }).shouldClose
}
