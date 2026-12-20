// The slat flip from the Figma animation, as a function of progress t (0 → 1)
// so it can be driven by scroll position and played backwards.
//
// The slat starts turned edge-on (−78°), swings flat, overshoots slightly
// (−5°) and settles at 0°.

/** Returns a CSS cubic-bezier easing function. */
function cubicBezier(x1, y1, x2, y2) {
  const coord = (t, a, b) => 3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3
  return (x) => {
    if (x <= 0) return 0
    if (x >= 1) return 1
    // Find t for this x by bisection, then return the matching y.
    let lo = 0
    let hi = 1
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2
      if (coord(mid, x1, x2) < x) lo = mid
      else hi = mid
    }
    return coord((lo + hi) / 2, y1, y2)
  }
}

const easeOut = cubicBezier(0, 0, 0.58, 1)
const easeInOut = cubicBezier(0.42, 0, 0.58, 1)
const swing = cubicBezier(0.52, 0.09, 0.78, 0.54)

// [start, end, fromDeg, toDeg, easing] — same keyframes as the Figma motion.
const SEGMENTS = [
  [0, 0.073, -78, -78, (x) => x],
  [0.073, 0.597, -78, 0, swing],
  [0.597, 0.758, 0, -5, easeOut],
  [0.758, 1, -5, 0, easeInOut],
]

/** rotateY angle (degrees) at progress t, where 0 ≤ t ≤ 1. */
export function flipAngle(t) {
  for (const [start, end, from, to, ease] of SEGMENTS) {
    if (t <= end) return from + (to - from) * ease((t - start) / (end - start))
  }
  return 0
}
