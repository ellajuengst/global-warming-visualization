/**
 * Design tokens for the data encodings: the temperature colour scale, the
 * CO₂ thickness scale, slat sizes and the reference-period highlight. Both
 * the chart and the style guide (style.html) read these, so changing a value
 * here changes it everywhere. Colours, type and spacing for the page itself
 * are CSS custom properties at the top of App.css.
 */

// Slats, in chart units (the chart is drawn about 3.35 design px per unit).
export const SLAT_WIDTH = 20
export const SLAT_PITCH = 24 // slat width + gap

// Thickness encodes CO₂: 44 units at the 1850–1900 average (0 ppm change),
// plus 0.52 units for every ppm above it (minus for every ppm below). It is
// linear, so equal CO₂ changes always make equal thickness changes.
export const BASE_THICKNESS = 44 // 0 ppm change
export const PX_PER_PPM = 0.52
export const thickness = (co2Change) => BASE_THICKNESS + PX_PER_PPM * co2Change

// Reference period (1850–1900) highlight behind the slats.
export const HIGHLIGHT_COLOR = '#E8E3D6'

// A symmetric scale: darkest blue is −1.5 °C, darkest red +1.5 °C, and 0
// (the 1850–1900 average) sits exactly in the middle.
export const TEMP_MIN = -1.5
export const TEMP_MAX = 1.5
export const COLOR_STOPS = [
  [10, 67, 190],
  [60, 147, 247],
  [111, 221, 255],
  [254, 238, 66],
  [250, 130, 55],
  [218, 25, 25],
]
export const COLOR_GRADIENT = `linear-gradient(90deg, ${COLOR_STOPS.map(
  (c, i) => `rgb(${c.join(',')}) ${(i / (COLOR_STOPS.length - 1)) * 100}%`,
).join(', ')})`

/** Position on the colour scale: 0 = coldest, 0.5 = 1850–1900, 1 = warmest. */
export function tempPosition(temp) {
  return temp < 0
    ? 0.5 * (1 - Math.max(temp, TEMP_MIN) / TEMP_MIN)
    : 0.5 + 0.5 * (Math.min(temp, TEMP_MAX) / TEMP_MAX)
}

// Beyond +1.5 °C (the projected years) the scale carries on from the darkest
// red to near-black at +5 °C, just past the highest scenario's top value
// (+4.73 °C in 2099). It's the same for every scenario, so they compare. The
// measured years never reach past +1.51 °C, so their colours are the same
// either way. The key switches to this wider scale once the projections begin.
export const TEMP_MAX_WIDE = 5
export const COLOR_HOT_END = [18, 10, 10]

/** Position on the wide scale (−1.5 to +5 °C, linear): 0 = coldest. */
export const tempPositionWide = (temp) => Math.min(1, Math.max(0, (temp - TEMP_MIN) / (TEMP_MAX_WIDE - TEMP_MIN)))

export const COLOR_GRADIENT_WIDE = `linear-gradient(90deg, ${[
  ...COLOR_STOPS.map((c, i) => `rgb(${c.join(',')}) ${tempPositionWide(TEMP_MIN + ((TEMP_MAX - TEMP_MIN) * i) / (COLOR_STOPS.length - 1)) * 100}%`),
  `rgb(${COLOR_HOT_END.join(',')}) 100%`,
].join(', ')})`

export function tempToColor(temp) {
  if (temp > TEMP_MAX) {
    const t = Math.min(1, (temp - TEMP_MAX) / (TEMP_MAX_WIDE - TEMP_MAX))
    const a = COLOR_STOPS.at(-1)
    const mix = (k) => Math.round(a[k] + (COLOR_HOT_END[k] - a[k]) * t)
    return `rgb(${mix(0)}, ${mix(1)}, ${mix(2)})`
  }
  const position = tempPosition(temp)
  const scaled = position * (COLOR_STOPS.length - 1)
  const i = Math.min(Math.floor(scaled), COLOR_STOPS.length - 2)
  const t = scaled - i
  const [a, b] = [COLOR_STOPS[i], COLOR_STOPS[i + 1]]
  const mix = (k) => Math.round(a[k] + (b[k] - a[k]) * t)
  return `rgb(${mix(0)}, ${mix(1)}, ${mix(2)})`
}

export const formatSigned = (value, digits) => `${value < 0 ? '−' : '+'}${Math.abs(value).toFixed(digits)}`

// CO₂ in the air, 1850–1900 average (ppm); the data's CO₂ baseline.
export const CO2_BASELINE_PPM = 289.48

// CO₂ bar in the floating key: it grows with the year's total CO₂, reaching
// full length at the highest measured value (about 429 ppm, in 2026). Once
// the projections begin it re-scales to reach full length just past the
// highest scenario's top value (1,121.5 ppm in 2099), for every scenario.
export const CO2_GAUGE_MAX = 427.35
export const CO2_GAUGE_MAX_WIDE = 1125

/** Length of the CO₂ bar (0–1) for a CO₂ change from the average. */
export function co2Position(co2Change, max = CO2_GAUGE_MAX) {
  const total = CO2_BASELINE_PPM + co2Change
  return Math.min(1, Math.max(0, total / max))
}

