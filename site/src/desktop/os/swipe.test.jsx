import { describe, expect, it } from 'vitest'
import {
  SWIPE_CLOSE_THRESHOLD,
  isSwipeClose,
  swipeDismissal,
} from './swipe'

describe('swipeDismissal', () => {
  it('closes only once the downward drag reaches the threshold', () => {
    expect(SWIPE_CLOSE_THRESHOLD).toBeGreaterThan(0)

    const below = swipeDismissal({ deltaX: 0, deltaY: SWIPE_CLOSE_THRESHOLD - 1 })
    expect(below.shouldClose).toBe(false)
    expect(below.offset).toBe(SWIPE_CLOSE_THRESHOLD - 1)
    expect(below.progress).toBeLessThan(1)

    const atThreshold = swipeDismissal({
      deltaX: 0,
      deltaY: SWIPE_CLOSE_THRESHOLD,
    })
    expect(atThreshold.shouldClose).toBe(true)
    expect(atThreshold.offset).toBe(SWIPE_CLOSE_THRESHOLD)
    expect(atThreshold.progress).toBe(1)
  })

  it('ignores upward, horizontal, and diagonal-tie drags', () => {
    expect(swipeDismissal({ deltaX: 0, deltaY: -120 }).shouldClose).toBe(false)
    expect(swipeDismissal({ deltaX: 100, deltaY: 90 }).shouldClose).toBe(false)
    expect(swipeDismissal({ deltaX: 110, deltaY: 90 }).offset).toBe(0)

    // Horizontal wins ties; a 45-degree drag is not a downward swipe.
    expect(swipeDismissal({ deltaX: 100, deltaY: 100 }).shouldClose).toBe(false)
    expect(swipeDismissal({ deltaX: 100, deltaY: 100 }).offset).toBe(0)

    // Small horizontal drift during a mostly vertical swipe is fine.
    expect(swipeDismissal({ deltaX: 12, deltaY: 90 }).shouldClose).toBe(true)
  })

  it('rejects invalid input and supports a custom threshold', () => {
    expect(swipeDismissal({ deltaY: Number.NaN }).shouldClose).toBe(false)
    expect(swipeDismissal({ deltaY: 30, threshold: 0 }).shouldClose).toBe(false)
    expect(isSwipeClose(0, 50, 40)).toBe(true)
    expect(isSwipeClose(0, 39, 40)).toBe(false)
  })
})
