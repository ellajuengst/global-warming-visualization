import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import SoundToggle from './SoundToggle.jsx'
import StoryToggle from './StoryToggle.jsx'
import { flipAngle } from './slatFlip.js'
import { playNotes } from './notes.js'
import {
  BASE_THICKNESS,
  CO2_BASELINE_PPM,
  CO2_GAUGE_MAX,
  CO2_GAUGE_MAX_WIDE,
  co2Position,
  COLOR_GRADIENT,
  COLOR_STOPS,
  formatSigned,
  HIGHLIGHT_COLOR,
  SLAT_PITCH,
  SLAT_WIDTH,
  TEMP_MAX,
  TEMP_MAX_WIDE,
  TEMP_MIN,
  tempPosition,
  tempToColor,
  thickness,
} from './tokens.js'

// One slat per year, laid out along a path that runs across each row and bends
// around at the ends. Colour = temperature change, thickness = CO₂ change.

// ---------------------------------------------------------------------------
// Design constants (from the Figma mockup)
// ---------------------------------------------------------------------------

// All chart geometry is in "units" (the original Figma design's pixels). The
// chart is drawn layout.scale design px per unit; see buildLayout().

// 20 years per row (9 straight + 11 around the bend), so each loop across and
// back is 40 years. Rows are short so the slats can be drawn large while the
// widest bends still fit the page.
const SLATS_PER_STRAIGHT = 9
const SLATS_PER_TURN = 11
const ROW_START_X = 0 // centre of the first slat in a row (= left bend centre)
const TURN_RADIUS = 74
const ROW_SPACING = TURN_RADIUS * 2 // 148
// Bend slats sit half a step in from each end of the half-circle, so the
// first and last ones lean only a little next to the upright straight slats.
const TURN_STEP_DEG = 180 / SLATS_PER_TURN // ≈16.4°

// Slat size from the mockup: a slat pitch of 91.5px on an 1800px-wide screen,
// i.e. 91.5 / 24 × 1580 / 1800 ≈ 3.35 design px per unit.
const TARGET_CHART_SCALE = (91.5 / SLAT_PITCH) * (1580 / 1800)
const SIDE_MARGIN = 24 // design px kept clear at each side of the page
// Space for the row label above the first row, in design px.
const LABEL_SPACE = 48


// Turn slats are wedges: wider on the outside of the bend. (Fractions of the
// radius; tuned in the design for 15° steps, scaled to the actual step.)
const TURN_OUTER_SPREAD = 0.1102 * (TURN_STEP_DEG / 15)
const TURN_INNER_SPREAD = 0.0942 * (TURN_STEP_DEG / 15)

// Scroll timeline: while the chart is pinned on screen, scrolling plays the
// years in order, 1000 → 2026, and the chart glides up to keep the newest
// year in view, one screen pixel of chart per pixel of scrolling.
//
// Story pause: once the closest-to-zero year (1108) has flipped in, the
// snake stops for STORY_PAUSE screens of scrolling while captions appear
// below it: first the temperature (with a box round the year), then its CO₂
// (the box gives way to a measure of the slat's height, and the other years
// dim), then "it stayed around this average". Then the captions leave and the
// view zooms out to ZOOM_OUT over STORY_ZOOM screens, so more rows fit and the
// years go by faster.
// Intro: the page opens with only the first year (1000) in place. As you
// scroll, notes beside it explain it one at a time (the third brings in a
// 0 °C rectangle beside it for comparison), then the notes fade and the
// rest of the years follow.
const YEAR_NOTE_PAUSE = 0.8 // window heights of scrolling per note
const YEAR_NOTE_UNTIL = 0.88 // fraction of the hold before the notes fade
// On the first scroll the title leaves out of the top and the first year
// glides up to the middle of the window, over this many milliseconds (it
// runs on time, not scroll); the first note follows once it arrives.
const INTRO_MOVE_MS = 750
const INTRO_RELEASE = 0.8 // screens of scrolling over which that lift eases away after the notes
const STORY_PAUSE = 2.2 // in window heights of scrolling
const CAPTION_1_AT = 0.06 // fractions of the pause
const CO2_AT = 0.34
const CAPTION_2_AT = 0.66
const STORY_ZOOM = 0.7 // in window heights of scrolling
const ZOOM_OUT = 0.4
// A brief zoom in on the tile at the 1820s stop, and its ease in (and out
// again), in window heights.
const PAUSE_ZOOM = 0.85
const PAUSE_ZOOM_SPAN = 0.45
// The zoom the view goes back in to at the "Post-industrialization" stop,
// and keeps to the end (1 is the opening's).
const HOLD_ZOOM = 0.7
// Holds: after the story the snake stops a few more times at a given year
// while captions below it, one sentence at a time, say what's happening:
// just before 1850 (the switch from reconstructed to measured temperatures)
// and mid-row in the 1920s (industrialisation is about to show).
const HOLD_PER_LINE = 0.8 // window heights of scrolling per sentence
// The stop on the centred 1850–1900 reference period (window heights): the
// first REFERENCE_LAYOUT of it lays the wave out to 1900, then the period's
// average tile shows beside it (at AVERAGE_TILE_AT), then its caption; then
// those and the period's note go, and the Foote note shows by 1900.
// For the Foote note the view moves down to 1900 and zooms in on it
// (FOOTE_ZOOM_IN to FOOTE_AT), staying zoomed in from then on.
// Then the Arrhenius note takes the Foote note's place (ARRHENIUS_AT).
const REFERENCE_PAUSE = 3.9
const REFERENCE_LAYOUT = 0.12
const AVERAGE_TILE_AT = 0.167
const AVERAGE_TEXT_AT = 0.238
const REFERENCE_LABELS_OUT_AT = 0.382
const FOOTE_ZOOM_IN = 0.397
const FOOTE_AT = 0.492
const ARRHENIUS_AT = 0.744
// A zooming hold's zoom in, in window heights.
const HOLD_ZOOM_SPAN = 0.6
// A run stop's caption needs this much room right of its slat (screen px),
// keeping this far from the window's edge.
const STOP_CAPTION_MIN = 160
const STOP_CAPTION_MARGIN = 24
const STOP_CAPTION_BELOW_MAX = 780 // (wider below a row, where there's room)
const STOP_CAPTION_MAX = 600 // and is at most this wide, like the 1820s note (caption px)
const RUN_PER_SLAT = 0.03 // after it, window heights of scrolling per slat to the end
/** How far a zooming hold's run (its trail) has got, 0–1, at hold progress u. */
function runProgress(hold, u) {
  const trail = (hold.trail ?? 0) / holdSpan(hold)
  return trail > 0 ? Math.min(1, Math.max(0, (u - (1 - trail)) / trail)) : 0
}

/** A run stop's length in window heights. */
// A note line, with **…** spans in bold.
const withBold = (line) =>
  line.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part))

// Scroll per line, in lines: the projections' intro gets longer (its own moment).
const lineWeight = (line) => (line === FUTURE_INTRO ? FUTURE_MOMENT_LINES : 1)
const stopWeight = (stop) => stop.lines.reduce((sum, line) => sum + lineWeight(line), 0)
const stopSpan = (stop) => stopWeight(stop) * HOLD_PER_LINE
/** Which of a run stop's lines shows at stopU (0..1 through it), and how far through it (0..1). */
function stopLineAt(stop, stopU) {
  let at = ((stopU - HOLD_LINE_LEAD) / (1 - HOLD_LINE_LEAD)) * stopWeight(stop)
  if (at < 0) return { line: -1, u: at }
  for (let j = 0; j < stop.lines.length; j++) {
    const w = lineWeight(stop.lines[j])
    if (at < w || j === stop.lines.length - 1) return { line: j, u: at / w }
    at -= w
  }
  return { line: -1, u: 0 }
}

/**
 * Where a zooming hold's run is, at hold progress u: the wave's head, the
 * slats kept in behind it (up to `floor`) and hidden past it (after `cap`),
 * and the stop it is at, if any, with how far through that stop (stopU).
 * The run goes from just after the hold's slat to the last slat, pausing at
 * each stop like a hold: it brings the stop's slat fully in, holds, then
 * restarts just after it.
 */
function runState(hold, u, count) {
  const stops = hold.stops ?? []
  let t = runProgress(hold, u) * (hold.trail ?? 0) // window heights into the run
  let from = hold.index
  for (const stop of stops) {
    const run = (stop.index + FLIP_SPAN - from) * RUN_PER_SLAT
    if (t < run) return { head: from + t / RUN_PER_SLAT, floor: from, cap: stop.index, stop: null }
    t -= run
    const span = stopSpan(stop)
    if (t < span) return { head: stop.index + FLIP_SPAN, floor: stop.index, cap: stop.index, stop, stopU: t / span }
    t -= span
    // Restarting just after the stop: it and the slats before it stay in.
    from = stop.index
  }
  const head = Math.min(count - 1 + FLIP_SPAN, from + t / RUN_PER_SLAT)
  return { head, floor: from, cap: count - 1, stop: null }
}

/**
 * A hold's length in window heights: an optional lead (a quiet beat, or the
 * zoom in), the sentences, then an optional trail (the zoom back out).
 */
const holdSpan = (hold) => (hold.lead ?? 0) + hold.lines.length * HOLD_PER_LINE + (hold.trail ?? 0)
// After the story's last caption, scrolling on runs the page by itself, this
// long, ahead to the next hold (the note just before 1850).
const SKIP_MS = 7200 // the run down the timeline
const SKIP_ZOOM_MS = 700 // the zoom out before it
// Scrolling yourself during it stops it, if deliberate: a new gesture
// (wheel events after a gap) begun this long into it, adding up to this much.
const SKIP_GRACE_MS = 1200
const SKIP_GESTURE_GAP_MS = 200
const SKIP_ABORT_PX = 120
const SKIP_FADE_FROM = 0.08 // during it, slats fade in from this far into their flip…
const SKIP_FADE_SPAN = 0.25 // …over this much more of it
const HOLD_LINE_LEAD = 0.08 // fraction of the hold before the first sentence
// Once the last year lands, the snake holds again with captions below it about today
// (lifting the view by END_LIFT window heights to make room), before the end
// overview.
const END_LIFT = 0.22

// At the bottom the view zooms out to the whole timeline while the rows
// re-flow into longer ones, so it all fits on one screen. In window heights:
// Extra end captions about the newest year, after its temperature.
const LATEST_NOTES = {
  2026: [
    'In November 2026, boosted by a record El Niño, the world had its first month on record **+2 °C** above the pre-industrial average.',
  ],
}
// The projections' frame: room kept above it and below it (for the end
// captions), as fractions of the window, and when through the line that
// introduces them (0..1) the camera sets off there: after the line's moment
// and a beat back on the timeline as it was.
const FUTURE_FRAME_TOP = 0.06
const FUTURE_FRAME_BOTTOM = 0.2
const FUTURE_FRAME_FROM = 0.8
const FIT_MARGIN = 32 // screen px kept clear each side when zooming out to fit a row
// After the end captions, the projected years are shown on their own and
// compared with the IPCC's other scenarios, for this long (window heights of
// scrolling), before the overview. Through it (`u` 0..1): the rest of the
// timeline fades out, the projected years re-flow into a straight row, the
// other scenarios' rows fade in above and below it, then fade out again. The
// straight row then re-flows straight into the overview (the rest of the
// timeline fading back in as it does).
const SCENARIO_SPAN = 3.2
const LINEUP_STEPS = {
  restOut: [0, 0.12],
  lineIn: [0.12, 0.42],
  othersIn: [0.4, 0.52],
  othersOut: [0.82, 1],
}
// From the straight row into the overview, all at once: the camera zooms out
// over the first LINE_TO_OVERVIEW_CAMERA of the morph; meanwhile the row's
// tiles move into place one after another (2027 first, each taking
// LINE_TO_OVERVIEW_TILE of the row's move) while the measured years lay out
// in place (1000 first, in a wave PAST_LAYOUT_WAVE of them wide). The row is
// done by LINE_TO_OVERVIEW_ROW_END, clear of the spot it waited in before the
// measured years reach it; they're done by LINE_TO_OVERVIEW_END.
const LINE_TO_OVERVIEW_CAMERA = 0.5
const LINE_TO_OVERVIEW_ROW_END = 0.6
const LINE_TO_OVERVIEW_TILE = 0.08
const PAST_LAYOUT_WAVE = 0.05
const LINE_TO_OVERVIEW_END = 0.9
const LINEUP_GAP = 360 // chart units between the scenarios' rows
const LINEUP_LABEL_SPACE = 260 // screen px left of the rows for their labels
const LINEUP_LABEL_GAP = 20 // screen px between the labels and their rows
const LINEUP_TITLE_SPACE = 84 // screen px above them for the title
const LINEUP_TITLE_GAP = 40 // screen px between the title and the first row
const LINEUP_STAGGER = 0.6 // early years move first (fraction of the re-flow)
const LINEUP_SIZE = 0.8 // the rows' size, as a fraction of filling the window
// The line that introduces the projections: how faint the timeline goes
// behind it (gone: the line has the window to itself), and the fraction of the line over which it fades back and in.
const FUTURE_MOMENT_DIM = 0
const FUTURE_MOMENT_EASE = 0.12
const FUTURE_MOMENT_LINES = 4.5 // its scroll, in captions' lines
const FUTURE_MOMENT_END = 0.62 // how far through it the moment ends (then the timeline's back)
const FUTURE_MOMENT_SECOND_AT = 0.45 // how far through it the second part comes in
const OVERVIEW_DELAY = 0.25 // pause after the last year lands
const OVERVIEW_MORPH = 1.6 // the zoom-out and re-flow
const OVERVIEW_HOLD = 0.8 // the overview stays put before the page moves on
const OVERVIEW_STAGGER = 0.6 // early years move first (fraction of the morph)
const OVERVIEW_MARGIN = 72 // screen px kept clear at its sides
const OVERVIEW_MARGIN_Y = 90 // screen px kept clear above the title and below the colour scale
// Above the overview, top down: the title, the colour scale, then the
// overview (its first year's values pill sits in the gap over it).
const OVERVIEW_TITLE_GAP = 24 // screen px between the title and the colour scale
const OVERVIEW_LEGEND_GAP = 72 // screen px between the colour scale and the overview
const OVERVIEW_BOTTOM_ROOM = 12 // screen px kept clear below the overview
const OVERVIEW_FUTURE_ROOM = 22 // screen px more below it, with projections, for their bracket's label
const LEADER_PX = 20 // screen px from a labelled year to its values (along the leader line)
const FUTURE_BRACKET_LABEL = 'Projected · current policies'
const PILL_TEXT_PX = 11 // the label pills' text, design px (a touch under --text-xs)
const TODAY_PILL_GREY = 'rgb(150, 156, 162)' // the neutral pills' colour (Today, Projected)
const OVERVIEW_KEY_HIDE_AT = 0.85 // the floating key fades out past this much of the morph
const OVERVIEW_LABEL_SPACE = 64 // screen px beside it for row labels
// One century per overview row, so every row starts on a century (1000,
// 1100, …) and turns in its last 11 years.
const OVERVIEW_YEARS_PER_ROW = 100
// While scrolling, a slat flips in once it rises to this height on screen
// (0 = top, 1 = bottom). REVEAL_LEAD starts a row this fraction of a row
// spacing before its centre reaches the line, so it's done flipping as it
// arrives.
// Shrinks a wrapped caption to its longest line, so centring it centres
// the text itself (a wrapped box is otherwise as wide as it may be).
function fitToLines(el, scale) {
  el.style.width = ''
  const range = document.createRange()
  range.selectNodeContents(el)
  const rects = [...range.getClientRects()]
  if (!rects.length) return
  const width = Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left))
  el.style.width = `${Math.ceil(width / scale) + 1}px`
}

// The arrow keys' glide from one story beat to the next: this long, plus
// so much per window height it goes and per tile that flips in, up to the
// most.
// (Paced by the scroll it covers and the tiles that flip in on the way.)
const GLIDE_BASE_MS = 500
const GLIDE_PER_SCREEN_MS = 350
const GLIDE_PER_TILE_MS = 35
const GLIDE_MAX_MS = 6000
const GLIDE_RAMP = 0.15 // of the glide easing in, and out

// Story off: the zoom it's scrolled at, between the story's close and far
// views, and how far down the window the tiles flip in.
const FREE_ZOOM = 0.55
const FREE_LINE = 0.62
const FREE_KEY_HIDE = 0.05 // screens past the end the key leaves (before the sources come up under it)
const REVEAL_LINE = 0.8
const REVEAL_LEAD = 0.3
// The chart is centred on the full page width (1580px design).
const PAGE_WIDTH = 1580
// Each slat's flip is spread over this many slats of scrolling, so several
// are mid-flip at once.
const FLIP_SPAN = 8
// A slat plays its note when it lands flat (and again if scrolling back lifts it).
const NOTE_AT = 0.6

// Reference period highlight: a band behind the 1850–1900 slats.
const HIGHLIGHT_WIDTH = 66


/** A size from the type scale in App.css (e.g. '--text-sm'), in design px. */
const textSize = (name) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name))

// ---------------------------------------------------------------------------
// Encodings
// ---------------------------------------------------------------------------



// ---------------------------------------------------------------------------
// Layout
// ---------------------------------------------------------------------------

/** How many years were measured (the projected ones follow them). */
const observedCount = (data) => {
  const i = data.findIndex((d) => d.projected)
  return i < 0 ? data.length : i
}

/**
 * The path's rows. Each row runs straight from xStart to xEnd (slat centres),
 * then bends down around xEnd into the next row. `straightCount` slats per
 * straight (the end overview uses longer rows).
 */
function buildRows(count, straightCount = SLATS_PER_STRAIGHT, turns = [], straightEnd = false) {
  const rows = []
  let first = 0
  let xStart = ROW_START_X
  for (let k = 0; first < count; k++) {
    const goingRight = k % 2 === 0
    let xEnd = goingRight ? ROW_START_X + (straightCount - 1) * SLAT_PITCH : ROW_START_X
    let straight = Math.round(Math.abs(xEnd - xStart) / SLAT_PITCH) + 1
    // A wider bend (see rowGeometry) holds more slats, at the usual spacing.
    const turn = turns[k] ?? SLATS_PER_TURN
    // With `straightEnd`, a last row that would end part way into its bend
    // runs on straight instead (the end overview).
    if (straightEnd && count - first > straight && count - first <= straight + turn) {
      xEnd += (goingRight ? 1 : -1) * (count - first - straight) * SLAT_PITCH
      straight = count - first
    }
    const len = straight + turn
    rows.push({ first, straight, len, goingRight, xStart, xEnd, stepDeg: 180 / turn })
    first += len
    xStart = xEnd
  }
  const rowOf = new Int32Array(count)
  rows.forEach((row, k) => rowOf.fill(k, row.first, Math.min(count, row.first + row.len)))
  return { rows, rowOf }
}

// Rows sit ROW_SPACING apart and bend around TURN_RADIUS, unless their
// slats are too thick for that (the projected years'): then the
// bend widens, keeping the inner gap these slats keep at today's thickest.
const TURN_INNER_CLEARANCE = TURN_RADIUS - 58.5

/**
 * Each row's bend radius, and its centre line's y below the first row's.
 * A row's bend must clear the thickest slat in it and in the row after it.
 */
function rowGeometry(data, rows) {
  const maxThick = (from, to) => {
    let t = 0
    for (let i = from; i < Math.min(to, data.length); i++) t = Math.max(t, thickness(data[i].co2Change))
    return t
  }
  const radii = rows.map(({ first, len }, k) => {
    const next = rows[k + 1]
    const t = Math.max(maxThick(first, first + len), next ? maxThick(next.first, next.first + next.straight) : 0)
    return Math.max(TURN_RADIUS, t / 2 + TURN_INNER_CLEARANCE)
  })
  const rowOffsets = [0]
  for (let k = 1; k < rows.length; k++) rowOffsets.push(rowOffsets[k - 1] + 2 * radii[k - 1])
  return { radii, rowOffsets }
}

/**
 * The rows with their geometry. A bend wider than usual holds more slats,
 * so they keep today's spacing around it; since that moves later (thicker)
 * years into it, which can widen it again, this settles it in a few rounds.
 */
function buildPath(data, straightCount = SLATS_PER_STRAIGHT, straightEnd = false) {
  let turns = []
  let path
  for (let round = 0; round < 8; round++) {
    const { rows, rowOf } = buildRows(data.length, straightCount, turns, straightEnd)
    const geometry = rowGeometry(data, rows)
    path = { rows, rowOf, ...geometry }
    const next = geometry.radii.map((r) => Math.max(SLATS_PER_TURN, Math.round((SLATS_PER_TURN * r) / TURN_RADIUS)))
    if (next.length === rows.length && next.every((n, k) => n === rows[k].len - rows[k].straight)) break
    turns = next
  }
  return path
}

/** Row k's centre line y, and its bend's radius. */
const rowYOf = (layout, k) => layout.firstRowY + (layout.rowOffsets?.[k] ?? k * ROW_SPACING)
const radiusOf = (layout, k) => layout.radii?.[k] ?? TURN_RADIUS

/** Chart y ↔ a position counted in rows (row k's centre line is k). */
function rowsAtY(y, layout) {
  const n = layout.rows.length
  const y0 = rowYOf(layout, 0)
  if (y < y0) return (y - y0) / (2 * radiusOf(layout, 0))
  for (let k = 0; k < n - 1; k++) {
    const y1 = rowYOf(layout, k + 1)
    if (y < y1) return k + (y - rowYOf(layout, k)) / (y1 - rowYOf(layout, k))
  }
  return n - 1 + (y - rowYOf(layout, n - 1)) / (2 * radiusOf(layout, n - 1))
}
function yAtRows(r, layout) {
  const n = layout.rows.length
  const k = Math.max(0, Math.min(n - 1, Math.floor(r)))
  return rowYOf(layout, k) + (r - k) * 2 * radiusOf(layout, k)
}

/** Which row a slat is in (k), that row, and the slat's step along it. */
function locate(i, layout) {
  const k = layout.rowOf[i]
  const row = layout.rows[k]
  return { k, row, step: i - row.first }
}

/**
 * Inverse of the scroll reveal: the slat index reached when the reveal line
 * is at chart y. Each row spans one row spacing of y; `lead` shifts it.
 */
function indexAtY(y, layout, lead = 0) {
  const r = rowsAtY(y, layout) + lead
  const { rows } = layout
  if (r < 0) return r * rows[0].len
  const k = Math.floor(r)
  if (k >= rows.length) return rows.at(-1).first + rows.at(-1).len + (r - rows.length) * rows.at(-1).len
  return rows[k].first + (r - k) * rows[k].len
}

/** Chart y at which the reveal reaches slat index (fractional) h. */
function yAtIndex(h, layout, lead = 0) {
  const { rows } = layout
  const k = Math.max(0, rows.findLastIndex((row) => row.first <= h))
  const r = k + (h - rows[k].first) / rows[k].len
  return yAtRows(r - lead, layout)
}

/** Centre (x, y), rotation (deg) and bend info for the slat at index i. */
function slatPlacement(i, layout) {
  const { k, row, step } = locate(i, layout)
  const { goingRight } = row
  const rowY = rowYOf(layout, k)
  const radius = radiusOf(layout, k)

  if (step < row.straight) {
    const offset = step * SLAT_PITCH
    return {
      x: goingRight ? row.xStart + offset : row.xStart - offset,
      y: rowY,
      rotation: goingRight ? 0 : 180,
      outerSide: null,
    }
  }

  const angle = (step - row.straight + 0.5) * row.stepDeg
  const rad = (angle * Math.PI) / 180
  const centerY = rowY + radius
  const shift = layout.bendShifts?.[k] ?? 0
  return goingRight
    ? {
        x: row.xEnd + shift + radius * Math.sin(rad),
        y: centerY - radius * Math.cos(rad),
        rotation: angle,
        outerSide: -1,
      }
    : {
        x: row.xEnd - shift - radius * Math.sin(rad),
        y: centerY - radius * Math.cos(rad),
        rotation: 180 - angle,
        outerSide: 1,
      }
}

/** A slat's outline corners in chart units, after placing and rotating it. */
function slatCorners(data, i, layout) {
  const { x, y, rotation, outerSide } = slatPlacement(i, layout)
  const rad = (rotation * Math.PI) / 180
  const [cos, sin] = [Math.cos(rad), Math.sin(rad)]
  const points = slatPoints(data, i, outerSide, radiusOf(layout, layout.rowOf[i]), layout.rows[layout.rowOf[i]].stepDeg)
  const corners = points.map(([px, py]) => [x + px * cos - py * sin, y + px * sin + py * cos])
  // The first and last slats of a bend lean slightly, so one outer corner
  // would poke past the edge of the straight row beside it. Trim that corner
  // back along its side so the slat's edge stays level with the row.
  const { k, row, step } = locate(i, layout)
  if (step === row.straight || step === row.len - 1) {
    const rowY = rowYOf(layout, k)
    const half = thickness(data[i].co2Change) / 2
    // First bend slat: row is above the bend centre, outer edge points up.
    // Last bend slat: next row is below, outer edge points down.
    const [edge, dir] = step === row.straight ? [rowY - half, -1] : [rowY + 2 * radiusOf(layout, k) + half, 1]
    // Corners 0,1 are the outer end; each pairs with the inner corner on its side.
    for (const [o, n] of [
      [0, 3],
      [1, 2],
    ]) {
      const [ox, oy] = corners[o]
      const [nx, ny] = corners[n]
      if ((oy - edge) * dir > 0 && oy !== ny) {
        const t = (edge - ny) / (oy - ny)
        corners[o] = [nx + (ox - nx) * t, edge]
      }
    }
  }
  return corners
}

/** The same outline (with any trimming) back in the slat's own frame. */
function slatLocalPoints(data, i, layout) {
  const { x, y, rotation } = slatPlacement(i, layout)
  const rad = (rotation * Math.PI) / 180
  const [cos, sin] = [Math.cos(rad), Math.sin(rad)]
  return slatCorners(data, i, layout).map(([wx, wy]) => {
    const [dx, dy] = [wx - x, wy - y]
    return [dx * cos + dy * sin, -dx * sin + dy * cos]
  })
}

/** Gap between two convex outlines (0 if they touch or overlap). */
function outlineGap(a, b) {
  const axes = [a, b].flatMap((poly) =>
    poly.map(([x1, y1], k) => {
      const [x2, y2] = poly[(k + 1) % poly.length]
      const len = Math.hypot(x2 - x1, y2 - y1) || 1
      return [(y1 - y2) / len, (x2 - x1) / len]
    }),
  )
  let gap = 0
  for (const [ax, ay] of axes) {
    const project = (poly) => poly.map(([x, y]) => x * ax + y * ay)
    const pa = project(a)
    const pb = project(b)
    gap = Math.max(gap, Math.min(...pb) - Math.max(...pa), Math.min(...pa) - Math.max(...pb))
  }
  return gap
}

/**
 * How far each bend is pushed out sideways, so the bend's first and last
 * slats keep the same gap from the straight slats beside them as
 * straight slats keep from each other. A rectangle next to a wedge needs this:
 * thick slats reach close to the bend's centre, where they'd otherwise
 * collide. Thicker bends get pushed out further.
 */
function bendShiftsFor(data, rows, rowOf) {
  const gapWanted = SLAT_PITCH - SLAT_WIDTH
  const shifts = new Array(rows.length).fill(0)
  const probe = { firstRowY: 0, bendShifts: shifts, rows, rowOf, ...rowGeometry(data, rows) }
  rows.forEach(({ first, straight, len }, k) => {
    const pairs = [
      [first + straight - 1, first + straight],
      [first + len - 1, first + len],
    ].filter(([, b]) => b < data.length)
    for (let shift = 0; shift <= 60; shift += 0.25) {
      shifts[k] = shift
      const ok = pairs.every(
        ([a, b]) => outlineGap(slatCorners(data, a, probe), slatCorners(data, b, probe)) >= gapWanted,
      )
      if (ok) break
    }
  })
  return shifts
}

/** Leftmost and rightmost x of slats from index `from` up to (not incl.) `to`. */
function extentX(data, layout, from, to) {
  let minX = Infinity
  let maxX = -Infinity
  for (let i = from; i < to; i++) {
    for (const [x] of slatCorners(data, i, layout)) {
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
    }
  }
  return { minX, maxX }
}

/**
 * Sizes the chart: as large as the mockup's slats, unless the widest bends
 * would then overflow the page, and centred on the page.
 */
function buildLayout(data) {
  const count = data.length
  const { rows, rowOf, ...geometry } = buildPath(data)
  const bendShifts = bendShiftsFor(data, rows, rowOf)
  // Sized to the measured years: the projected ones' wider bends don't
  // shrink the rest (the camera zooms out for them instead).
  const measured = observedCount(data)
  const { minX, maxX } = extentX(data, { firstRowY: 0, rows, rowOf, bendShifts, ...geometry }, 0, measured)
  const scale = Math.min(TARGET_CHART_SCALE, (PAGE_WIDTH - 2 * SIDE_MARGIN) / (maxX - minX))
  const unit = 1 / scale // one design px, in chart units
  const centerX = (minX + maxX) / 2

  const firstRowThickness = Math.max(...data.slice(0, rows[0].len).map((d) => thickness(d.co2Change)))
  const firstRowY = firstRowThickness / 2 + LABEL_SPACE * unit
  const lastY = firstRowY + geometry.rowOffsets[rows.length - 1]
  const height = lastY + thickness(data[count - 1].co2Change) / 2 + 60 * unit
  return { scale, unit, firstRowY, height, rows, rowOf, bendShifts, centerX, ...geometry }
}

/**
 * A slat's outline as six points in its own frame, in a fixed order (top
 * left, top middle, top right, bottom right, bottom middle, bottom left), so
 * a straight slat and a bend wedge can morph into each other point by point.
 */
function canonicalPoints(points) {
  if (points.length === 6) return points
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const [p0, p1, p2, p3] = points
  // Wedges list their outer edge first; it's on top for outerSide −1.
  return p0[1] < 0 ? [p0, mid(p0, p1), p1, p2, mid(p2, p3), p3] : [p3, mid(p3, p2), p2, p1, mid(p1, p0), p0]
}

function slatPose(data, i, layout, dx = 0) {
  const { x, y, rotation } = slatPlacement(i, layout)
  return { x: x + dx, y, rotation, points: canonicalPoints(slatLocalPoints(data, i, layout)) }
}

/**
 * `to`, re-expressed so getting there from `from` turns by at most 90°: a
 * slat can be described rotated by 180° with its outline flipped, which
 * looks the same but saves it spinning round.
 */
function alignPose(from, to) {
  const d = ((((to.rotation - from.rotation) % 360) + 540) % 360) - 180
  if (Math.abs(d) <= 90) return { ...to, rotation: from.rotation + d }
  const points = to.points.map((_, j) => to.points[(j + 3) % 6].map((v) => -v))
  return { ...to, rotation: from.rotation + d - Math.sign(d) * 180, points }
}

/**
 * The end overview: the same path with `straight` slats per row, centred on
 * the snake's centre line, plus every slat's pose in it.
 */
function buildOverview(data, snake, straight) {
  const { rows, rowOf, ...geometry } = buildPath(data, straight, true)
  const bendShifts = bendShiftsFor(data, rows, rowOf)
  const wide = { firstRowY: snake.firstRowY, rows, rowOf, bendShifts, ...geometry }
  let [minX, maxX, top, bottom] = [Infinity, -Infinity, Infinity, -Infinity]
  data.forEach((_, i) => {
    for (const [x, y] of slatCorners(data, i, wide)) {
      ;[minX, maxX] = [Math.min(minX, x), Math.max(maxX, x)]
      ;[top, bottom] = [Math.min(top, y), Math.max(bottom, y)]
    }
  })
  const dx = snake.centerX - (minX + maxX) / 2
  const poses = data.map((_, i) => slatPose(data, i, wide, dx))
  return { wide, poses, dx, width: maxX - minX, top, bottom, minX: minX + dx, maxX: maxX + dx }
}

/** Slat outline in its own frame: x runs along the path, y across it. */
function slatPoints(data, i, outerSide, radius = TURN_RADIUS, stepDeg = TURN_STEP_DEG) {
  const own = thickness(data[i].co2Change)

  if (outerSide !== null) {
    // Wedge widths scale with distance from the bend's centre and with the
    // angle each slat takes (smaller in a wider bend, which has more slats).
    const perStep = stepDeg / TURN_STEP_DEG
    const outer = (radius + own / 2) * TURN_OUTER_SPREAD * perStep
    const inner = (radius - own / 2) * TURN_INNER_SPREAD * perStep
    const yOuter = (outerSide * own) / 2
    return [
      [-outer, yOuter],
      [outer, yOuter],
      [inner, -yOuter],
      [-inner, -yOuter],
    ]
  }

  // Straight slats taper smoothly into their neighbours.
  const half = SLAT_WIDTH / 2
  const prev = thickness(data[Math.max(i - 1, 0)].co2Change)
  const next = thickness(data[Math.min(i + 1, data.length - 1)].co2Change)
  const back = (prev + own) / 2
  const front = (own + next) / 2
  return [
    [-half, -back / 2],
    [0, -own / 2],
    [half, -front / 2],
    [half, front / 2],
    [0, own / 2],
    [-half, back / 2],
  ]
}

// ---------------------------------------------------------------------------
// Components
// ---------------------------------------------------------------------------

function Slat({ data, index, layout, highlight = false }) {
  const d = data[index]
  const { x, y, rotation } = slatPlacement(index, layout)
  const points = slatLocalPoints(data, index, layout)

  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  const minX = Math.min(...xs)
  const minY = Math.min(...ys)
  const width = Math.max(...xs) - minX
  const height = Math.max(...ys) - minY

  return (
    <div
      className={['slat', highlight && 'is-highlight', index === 0 && 'is-first', d.projected && 'is-projected']
        .filter(Boolean)
        .join(' ')}
      title={`${d.year}${d.projected ? ` (projected, ${d.scenarioName.toLowerCase()})` : ''} · ${formatSigned(d.tempChange, 2)} °C · ${formatSigned(d.co2Change, 2)} ppm CO₂`}
      style={{
        transform: `translate(${x - SLAT_WIDTH / 2}px, ${y}px) rotate(${rotation}deg)`,
        transformOrigin: `${SLAT_WIDTH / 2}px 0`,
      }}
    >
      <svg
        className="slat-face"
        width={width}
        height={height}
        viewBox={`${minX} ${minY} ${width} ${height}`}
        style={{
          left: SLAT_WIDTH / 2 + minX,
          top: minY,
        }}
      >
        <path d={polygonPath(points)} fill={tempToColor(d.tempChange)} />
      </svg>
    </div>
  )
}

/** An SVG path through `points` ([x, y] pairs), straight-edged and closed. */
function polygonPath(points) {
  return `M ${points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L ')} Z`
}

const PAPER_RGB = [249, 248, 243] // --paper
const luminance = (rgb) => {
  const [r, g, b] = rgb.map((c) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
/**
 * A label pill for a tile's rgb() colour: a light tint of it on the paper,
 * and the colour itself darkened (keeping its hue) until text in it reads on
 * that tint (WCAG 4.5:1).
 */
const PILL_TINT = 0.28
function pillColors(color) {
  const rgb = color.match(/\d+/g).map(Number)
  const tint = rgb.map((v, k) => Math.round(PAPER_RGB[k] + (v - PAPER_RGB[k]) * PILL_TINT))
  const bg = luminance(tint)
  let text = [0, 0, 0]
  for (let k = 1; k > 0; k -= 0.02) {
    const c = rgb.map((v) => Math.round(v * k))
    if ((bg + 0.05) / (luminance(c) + 0.05) >= 4.5) {
      text = c
      break
    }
  }
  return { pill: `rgb(${tint.join(', ')})`, text: `rgb(${text.join(', ')})` }
}

/** A run of text's width in the page's font (any units: it scales with size). */
let measureCtx
function measureText(content, weight, size) {
  measureCtx ??= document.createElement('canvas').getContext('2d')
  measureCtx.font = `${weight} ${size}px 'Asta Sans', system-ui, sans-serif`
  return measureCtx.measureText(content).width
}

/** "Change": an equilateral Δ (the font's own is tall and narrow). */
function Delta() {
  return (
    <svg className="delta" viewBox="0 0 12 10.4" role="img" aria-label="change">
      <polygon points="6,0.9 11.2,9.7 0.8,9.7" />
    </svg>
  )
}

/**
 * The intro notes, in order. The third brings in a 0 °C rectangle beside the
 * first year; the fourth swaps it for a measure of the first year's height;
 * the fifth brings in a rectangle of the first year's colour at the
 * pre-industrial (0 ppm) height.
 */
function introLines(data) {
  const d = data[0]
  return [
    `This tile represents the year ${d.year} CE.`,
    <>
      The color shows this year's <strong>temperature difference</strong> from the pre-industrial average (1850–1900).
      The year {d.year} CE was <strong>{formatSigned(d.tempChange, 2)} °C</strong>.
    </>,
    'Here is a tile that matches the pre-industrial average temperature (0 °C difference), for comparison.',
    `The height of the tile represents its CO₂ level, compared to the pre-industrial average. In ${d.year} CE, CO₂ was ${(CO2_BASELINE_PPM + d.co2Change).toFixed(1)} ppm, ${Math.abs(d.co2Change).toFixed(1)} ppm ${d.co2Change < 0 ? 'below' : 'above'} that average.`,
    `This tile’s height matches the pre-industrial average (${CO2_BASELINE_PPM.toFixed(1)} ppm).`,
    'Let’s have a look at how these values change over the next millennium...',
  ]
}

/**
 * Notes just right of the first year, shown one at a time while the snake
 * holds there, and a 0 °C rectangle just left of it for the last one.
 */
function IntroNotes({ data, layout, index }) {
  if (index < 0) return null
  const corners = slatCorners(data, index, layout)
  const right = Math.max(...corners.map(([x]) => x))
  const left = Math.min(...corners.map(([x]) => x))
  const { x, y } = slatPlacement(index, layout)
  const height = thickness(data[index].co2Change)
  // Just to its left, with room between them for each slat's value label
  // centred above it.
  const refLeft = left - SLAT_WIDTH - 12 * layout.unit // same gap as the colour scale
  // Each label sits the same small gap above its own slat.
  const labelGap = 8 * layout.unit
  // CO₂ measure: a dimension line down the slat's left side, as tall as the
  // slat, labelled with its CO₂ change (like the 1108 story's).
  const measureX = left - 10 * layout.unit
  const tick = 5 * layout.unit
  const labels = (unit, own, digits, refHeight) => (
    <>
      {/* Each label centred above its slat. */}
      <p className="intro-reference-label" style={{ left: refLeft + SLAT_WIDTH / 2, top: y - refHeight / 2 - labelGap }}>
        {(0).toFixed(digits)} {unit}
      </p>
      <p className="intro-reference-label" style={{ left: x, top: y - height / 2 - labelGap }}>
        {formatSigned(own, digits)} {unit}
      </p>
    </>
  )
  return (
    <>
      <div className="intro-reference" aria-hidden="true">
        <div
          className="intro-reference-slat"
          style={{ left: refLeft, top: y - height / 2, width: SLAT_WIDTH, height, background: tempToColor(0) }}
        />
        {labels('°C', data[index].tempChange, 2, height)}
      </div>
      <div className="intro-reference intro-reference-co2" aria-hidden="true">
        <div
          className="intro-reference-slat"
          style={{
            left: refLeft,
            top: y - BASE_THICKNESS / 2,
            width: SLAT_WIDTH,
            height: BASE_THICKNESS,
            background: tempToColor(data[index].tempChange),
          }}
        />
        {labels('ppm', data[index].co2Change, 1, BASE_THICKNESS)}
      </div>
      <svg className="reference-highlight" aria-hidden="true" width="100%" height="100%">
        <g className="zero-measure intro-measure">
          <line x1={measureX} y1={y - height / 2} x2={measureX} y2={y + height / 2} />
          <line x1={measureX - tick} y1={y - height / 2} x2={measureX + tick} y2={y - height / 2} />
          <line x1={measureX - tick} y1={y + height / 2} x2={measureX + tick} y2={y + height / 2} />
        </g>
      </svg>
      <div className="zero-measure-label intro-measure" style={{ left: measureX - 10 * layout.unit, top: y }}>
        <p className="period-note-title">{formatSigned(data[index].co2Change, 1)} ppm</p>
      </div>
      {/* Vertical colour scale (hot at the top), as tall as the slat, just
          left of the leftmost slat shown: the first year, then the 0 °C one. */}
      <div
        className="intro-scale"
        aria-hidden="true"
        style={{
          '--scale-near': `${left - 12 * layout.unit}px`,
          '--scale-far': `${refLeft - 12 * layout.unit}px`,
          top: y - height / 2,
          height,
        }}
      >
        {/* (The side key's range, −0.5 to +1.5 °C, with a tick at each label in the scale's colour there.) */}
        <div className="intro-scale-bar" style={{ background: gradientOver(KEY_MIN, TEMP_MAX, 'to top') }} />
        <div className="intro-scale-labels">
          {[TEMP_MAX, 0, KEY_MIN].map((t) => (
            <i key={t} className="intro-scale-tick" style={{ top: `${(1 - keyPos(t)) * 100}%`, borderColor: tempToColor(t) }} />
          ))}
          <span style={{ top: 0 }}>{formatSigned(TEMP_MAX, 1)} °C</span>
          <span style={{ top: `${(1 - keyPos(0)) * 100}%` }}>0 °C</span>
          <span style={{ top: '100%' }}>{formatSigned(KEY_MIN, 1)} °C</span>
        </div>
      </div>
      {/* Each note is centred on the slat. */}
      <div className="intro-notes" style={{ left: right + 28 * layout.unit, top: y }}>
        {introLines(data).map((line, i) => (
          <div key={i} className="intro-note">
            <p>{line}</p>
          </div>
        ))}
      </div>
    </>
  )
}

/** Colour scale shown under the end overview, labelled at its ends and 0. */
// With projections, the end overview's key only spans the range its tiles
// sit in (−0.25 °C in 1904 to +2.75 °C in 2099, with a little room; the
// colours are the tiles' own, sampled across it).
const OVERVIEW_KEY_RANGE = [-0.5, 3]
/** A left-to-right gradient of the tiles' own colours from lo to hi °C (linear in °C). */
function gradientOver(lo, hi, direction = 'to right', steps = 32) {
  const stops = Array.from({ length: steps + 1 }, (_, k) => `${tempToColor(lo + ((hi - lo) * k) / steps)} ${(k / steps) * 100}%`)
  return `linear-gradient(${direction}, ${stops.join(', ')})`
}
const OVERVIEW_KEY_GRADIENT = gradientOver(...OVERVIEW_KEY_RANGE)

// The side key's scales start at −0.5 °C too (the coldest year, 1904, is
// −0.25 °C), up to +1.5 °C or, once the projections begin, +5 °C. Linear in
// °C; the colours are the tiles' own.
const KEY_MIN = -0.5
const keyPos = (t) => Math.min(1, Math.max(0, (t - KEY_MIN) / (TEMP_MAX - KEY_MIN)))
const keyPosWide = (t) => Math.min(1, Math.max(0, (t - KEY_MIN) / (TEMP_MAX_WIDE - KEY_MIN)))
const KEY_GRADIENT = gradientOver(KEY_MIN, TEMP_MAX)
const KEY_GRADIENT_WIDE = gradientOver(KEY_MIN, TEMP_MAX_WIDE)

function OverviewLegend({ wide = false }) {
  const [lo, hi] = OVERVIEW_KEY_RANGE
  const pos = wide ? (t) => (t - lo) / (hi - lo) : tempPosition
  const [min, max] = wide ? [lo, hi] : [TEMP_MIN, TEMP_MAX]
  return (
    <div className="overview-legend" aria-hidden="true">
      <div className="overview-legend-bar" style={{ background: wide ? OVERVIEW_KEY_GRADIENT : COLOR_GRADIENT }}>
        {/* A tick at each labelled value, so it's clear where on the bar it is:
            hanging from the bar, in the bar's colour there. */}
        {[min, 0, ...(wide ? [TEMP_MAX] : []), max].map((t) => (
          <i key={t} className="overview-legend-tick" style={{ left: `${pos(t) * 100}%`, borderColor: tempToColor(t) }} />
        ))}
      </div>
      <div className="overview-legend-labels">
        <span>{formatSigned(min, Number.isInteger(min) ? 0 : 1)} °C</span>
        <span className="overview-legend-zero" style={{ left: `${pos(0) * 100}%` }}>
          0{wide && ' °C'}
        </span>
        {wide && (
          <span className="overview-legend-zero" style={{ left: `${pos(TEMP_MAX) * 100}%` }}>
            {formatSigned(TEMP_MAX, 1)} °C
          </span>
        )}
        <span>{formatSigned(max, Number.isInteger(max) ? 0 : 1)} °C</span>
      </div>
    </div>
  )
}

// The scenarios' colour scale: from 0 to the side key's widest, +5 °C (the
// rows run from about +1.4 to +4.7 °C), with 2 °C marked as on the rows.
const LINEUP_KEY_RANGE = [0, TEMP_MAX_WIDE]
const LINEUP_KEY_GRADIENT = gradientOver(...LINEUP_KEY_RANGE)

function LineupLegend() {
  const [lo, hi] = LINEUP_KEY_RANGE
  const pos = (t) => (t - lo) / (hi - lo)
  const marks = [lo, 2, hi]
  return (
    <div className="lineup-legend">
      <div className="overview-legend-bar" style={{ background: LINEUP_KEY_GRADIENT }}>
        {marks.map((t) => (
          <i key={t} className="overview-legend-tick" style={{ left: `${pos(t) * 100}%`, borderColor: tempToColor(t) }} />
        ))}
      </div>
      <div className="overview-legend-labels">
        <span>0 °C</span>
        <span className="overview-legend-zero" style={{ left: `${pos(2) * 100}%` }}>
          +2 °C
        </span>
        <span>+{hi} °C</span>
      </div>
    </div>
  )
}

/** The end overview's slats and row labels, drawn by useScrollTimeline. */
function Overview({ data, lineup }) {
  return (
    <svg className="reference-highlight overview" aria-hidden="true" width="100%" height="100%">
      <path className="overview-band" fill={HIGHLIGHT_COLOR} />
      {data.map((d) => (
        <path key={d.year} className={d.projected ? 'ov-slat is-projected' : 'ov-slat'} fill={tempToColor(d.tempChange)} />
      ))}
      <g className="overview-labels" />
      {/* The other scenarios' rows (the default one is the snake's own slats). */}
      {lineup && (
        <g className="lineup-others">
          {lineup.rows
            .filter((row) => row !== lineup.current)
            .flatMap((row) =>
              row.slats.map((sl) => (
                <path
                  key={`${row.id}-${sl.year}`}
                  d={polygonPath(sl.points.split(' ').map((p) => p.split(',').map(Number)))}
                  fill={sl.fill}
                />
              )),
            )}
          {/* The years with values or a 2 °C mark, outlined in ink as in the final view. */}
          {lineup.rows.flatMap((row) =>
            [...new Set([0, row.slats.length - 1, row.past2?.index].filter((k) => k != null))].flatMap((k) => {
              const d = polygonPath(row.slats[k].points.split(' ').map((p) => p.split(',').map(Number)))
              return [
                <path key={`${row.id}-${k}-halo`} className="overview-year-mark-halo" d={d} />,
                <path key={`${row.id}-${k}`} className="overview-year-mark" d={d} />,
              ]
            }),
          )}
        </g>
      )}
    </svg>
  )
}

/** A label on the chart; hidden until the slat at `revealIndex` has flipped in. */
function Label({ className, x, y, revealIndex, children }) {
  return (
    <p className={className} style={{ left: x, top: y }} data-reveal-index={revealIndex}>
      {children}
    </p>
  )
}

function RowLabels({ data, layout }) {
  return layout.rows.map(({ first: i, goingRight }) => {
    const d = data[i]
    const { x, y } = slatPlacement(i, layout)
    // (The label's bottom edge; it sits up from there.)
    const top = y - thickness(d.co2Change) / 2
    if (!goingRight) {
      return (
        <Label key={d.year} className="row-label is-right" x={x + SLAT_WIDTH / 2} y={top} revealIndex={i}>
          ← {d.year}
        </Label>
      )
    }
    return (
      <Label key={d.year} className="row-label" x={x - SLAT_WIDTH / 2} y={top} revealIndex={i}>
        {d.year} →
      </Label>
    )
  })
}

/**
 * A point on the path's centre line at slat i, shifted u slats along it
 * (−0.5..0.5 reaches halfway to the neighbours), with the path's direction.
 */
function pathPoint(i, u, layout) {
  const { k, row, step } = locate(i, layout)
  const rowY = rowYOf(layout, k)
  const radius = radiusOf(layout, k)
  if (step < row.straight) {
    const offset = (step + u) * SLAT_PITCH
    return { x: row.goingRight ? row.xStart + offset : row.xStart - offset, y: rowY, rotation: row.goingRight ? 0 : 180 }
  }
  const angle = (step - row.straight + 0.5 + u) * row.stepDeg
  const rad = (angle * Math.PI) / 180
  const shift = layout.bendShifts?.[k] ?? 0
  const sign = row.goingRight ? 1 : -1
  return {
    x: row.xEnd + sign * (shift + radius * Math.sin(rad)),
    y: rowY + radius - radius * Math.cos(rad),
    rotation: row.goingRight ? angle : 180 - angle,
  }
}

/**
 * Band behind the 1850–1900 slats: a strip of even width that follows the
 * path through straights and bends, reaching the same distance past the
 * first and last slats as it does above and below them.
 */
// How gently the band's edge eases between widths (a curve this radius),
// and how much the result is then rounded off (chart units).
const BAND_EASE_RADIUS = 600
const BAND_BLUR = 10

function referenceBand(data, layout, dx = 0, fromYear = 1850, toYear = 1900) {
  const i1850 = data.findIndex((d) => d.year === fromYear)
  const i1900 = data.findIndex((d) => d.year === toYear)
  if (i1850 < 0 || i1900 < 0) return null

  // The band keeps the same gap (pad) all round the slats: its sides follow
  // each slat's own thickness, and its ends reach pad past the first and
  // last slats' far corners.
  const pad = HIGHLIGHT_WIDTH / 2 - BASE_THICKNESS / 2
  const own = (i) => thickness(data[i].co2Change)
  const inBend = (i) => {
    const { row, step } = locate(i, layout)
    return step >= row.straight
  }
  // How far past a slat's centre the band's ends reach, in slats.
  const endReach = (i) => {
    if (!inBend(i)) return (SLAT_WIDTH / 2 + pad) / SLAT_PITCH
    // A bend's slat is a wedge; the end is a line across the path, so it
    // turns far enough that both the wedge's outer and inner corners are
    // pad inside it.
    const t = own(i)
    const corner = (radius, along) => {
      const rho = Math.hypot(radius, along)
      return Math.atan2(along, radius) + Math.asin(Math.min(1, pad / rho))
    }
    const outer = corner(TURN_RADIUS + t / 2, (TURN_RADIUS + t / 2) * TURN_OUTER_SPREAD)
    const inner = corner(TURN_RADIUS - t / 2, (TURN_RADIUS - t / 2) * TURN_INNER_SPREAD)
    return Math.max(outer, inner) / ((TURN_STEP_DEG * Math.PI) / 180)
  }
  // Half the band's width at (slat i, offset u): pad past the slat's edge.
  // Straight slats taper to their neighbour's thickness at their ends.
  const halfAt = (i, u) => {
    if (inBend(i)) return own(i) / 2 + pad
    const neighbour = own(Math.max(0, Math.min(data.length - 1, i + Math.sign(u))))
    const t = own(i) + (neighbour - own(i)) * Math.min(0.5, Math.abs(u))
    return t / 2 + pad
  }
  const centre = []
  for (let i = i1850; i <= i1900; i++) {
    const from = i === i1850 ? -endReach(i) : -0.5
    const to = i === i1900 ? endReach(i) : 0.5
    // Bends get extra points so their edges read as curves.
    const n = inBend(i) ? 8 : 6
    // In a bend the wedge's outer corners sit a little past its outer edge
    // line, so the band's outer side (away from the turn's centre) goes out
    // that much further.
    let turn = null
    if (inBend(i)) {
      const { k, row } = locate(i, layout)
      const outerR = TURN_RADIUS + own(i) / 2
      turn = {
        x: row.xEnd + (row.goingRight ? 1 : -1) * (layout.bendShifts?.[k] ?? 0),
        y: layout.firstRowY + k * ROW_SPACING + TURN_RADIUS,
        extra: Math.hypot(outerR, outerR * TURN_OUTER_SPREAD) - outerR,
      }
    }
    for (let j = 0; j <= n; j++) {
      const u = from + ((to - from) * j) / n
      centre.push({ ...pathPoint(i, u, layout), half: halfAt(i, u), turn })
    }
  }
  // Distance along the path to each point.
  const along = [0]
  for (let j = 1; j < centre.length; j++) {
    along.push(along[j - 1] + Math.hypot(centre[j].x - centre[j - 1].x, centre[j].y - centre[j - 1].y))
  }
  const side = (sign) => {
    const normals = centre.map(({ x, y, rotation, half, turn }) => {
      const rad = (rotation * Math.PI) / 180
      const [nx, ny] = [-sign * Math.sin(rad), sign * Math.cos(rad)]
      const outward = turn && (x - turn.x) * nx + (y - turn.y) * ny > 0
      return { nx, ny, need: outward ? half + turn.extra : half }
    })
    // Each side's width eases between what the slats need, never dipping
    // under it: the widest need nearby, falling off as a smooth curve with
    // distance (so a step where a straight meets a bend becomes a ramp).
    const envelope = normals.map((_, j) => {
      let w = 0
      for (let q = 0; q < normals.length; q++) {
        const d = along[j] - along[q]
        w = Math.max(w, normals[q].need - (d * d) / (2 * BAND_EASE_RADIUS))
      }
      return w
    })
    // Then a light blur rounds off where the curves meet, topped up where
    // it dipped under a need (by a fraction of a unit at most).
    const width = envelope.map((_, j) => {
      let [sum, total] = [0, 0]
      for (let q = 0; q < envelope.length; q++) {
        const d = along[j] - along[q]
        if (Math.abs(d) > 3 * BAND_BLUR) continue
        const wt = Math.exp(-(d * d) / (2 * BAND_BLUR * BAND_BLUR))
        sum += envelope[q] * wt
        total += wt
      }
      return Math.max(normals[j].need, sum / total)
    })
    return centre.map(({ x, y }, j) => [x + dx + normals[j].nx * width[j], y + normals[j].ny * width[j]])
  }
  const outline = [...side(1), ...side(-1).reverse()]
  const path = 'M ' + outline.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L ') + ' Z'
  return { path, p1900: slatPlacement(i1900, layout), goingLeftAt1900: !locate(i1900, layout).row.goingRight }
}

const FOOTE_YEAR = 1856

function ReferencePeriod({ data, layout }) {
  const band = referenceBand(data, layout)
  if (!band) return null
  const i1850 = data.findIndex((d) => d.year === 1850)
  // Left of the whole timeline, centred on the band's height, once 1900 is in.
  const { minX } = extentX(data, layout, 0, observedCount(data))
  const i1900 = data.findIndex((d) => d.year === 1900)
  const ys = []
  for (let i = i1850; i <= i1900; i++) ys.push(slatPlacement(i, layout).y)
  const top = (Math.min(...ys) + Math.max(...ys)) / 2
  // The period's average year, drawn as a tile just right of the band.
  const { maxX } = extentX(data, layout, i1850, i1900 + 1)
  const period = data.slice(i1850, i1900 + 1)
  const mean = (key) => period.reduce((sum, d) => sum + d[key], 0) / period.length
  const avgHeight = thickness(mean('co2Change'))
  // The Foote note: left of the 1900 tile, centred on it, clear of the band
  // (which reaches its pad past the tile's end).
  const p1900 = slatPlacement(i1900, layout)
  const footeLeft = p1900.x - SLAT_WIDTH / 2 - (HIGHLIGHT_WIDTH / 2 - BASE_THICKNESS / 2)
  return (
    <>
      <svg className="reference-highlight" aria-hidden="true" width="100%" height="100%" data-reveal-index={i1850}>
        <path d={band.path} fill={HIGHLIGHT_COLOR} />
      </svg>
      <div className="period-note reference-note is-right" data-reveal-index={i1900} style={{ left: minX - 96 * layout.unit, top }}>
        <p className="period-note-title">
          <mark style={{ background: HIGHLIGHT_COLOR }}>1850–1900</mark> Pre-industrial reference period
        </p>
      </div>
      <div className="reference-average" style={{ left: maxX + HIGHLIGHT_WIDTH / 2 + 24 * layout.unit, top }}>
        <div
          className="reference-average-tile"
          aria-hidden="true"
          style={{ width: SLAT_WIDTH, height: avgHeight, background: tempToColor(mean('tempChange')) }}
        />
        <p className="reference-average-text">
          This period, averaged into one tile.
        </p>
      </div>
      <div className="foote-note" style={{ left: footeLeft, top: p1900.y }}>
        <p>
          During this period ({FOOTE_YEAR}), Eunice Newton Foote discovers that more CO₂ in the air would lead to a
          warmer planet.
        </p>
      </div>
      {/* Then, in the same spot: */}
      <div className="foote-note arrhenius-note" style={{ left: footeLeft, top: p1900.y }}>
        <p>In 1896, Svante Arrhenius calculates that doubling CO₂ would warm the Earth by 5 degrees Celsius.</p>
      </div>
    </>
  )
}

/**
 * The holds after the story, in order: the slat the snake stops at and the
 * captions shown there. Only those after the zero year are kept.
 */
function buildHolds(data, layout, zeroIndex) {
  const holds = []
  const i1850 = data.findIndex((d) => d.year === 1850)
  // The greenhouse idea, in the 1820s. The speed-ahead lands here.
  const i1820 = data.findIndex((d) => d.year === 1820)
  if (i1820 > 0) {
    holds.push({
      index: i1820,
      lines: [
        'In the 1820s, Joseph Fourier proposed the greenhouse analogy: the idea that heat is trapped in the Earth’s atmosphere.',
      ],
      left: true, // left of the tile
      // Zooms in a little on the tile for the caption, and back out after.
      zoomTo: PAUSE_ZOOM,
      lead: PAUSE_ZOOM_SPAN,
      trail: PAUSE_ZOOM_SPAN,
    })
  }
  if (i1850 > 0) {
    holds.push({
      index: i1850 - 1,
      lines: [
        `Up to ${data[i1850 - 1].year}, temperatures are estimated from tree rings and ice cores, smoothed over about 10 years.`,
        `From ${data[i1850].year} and on, they’re measured directly with thermometers, so the year-to-year swings show up much more clearly.`,
      ],
    })
  }
  // The 1850–1900 reference period: the page stops once it is centred, the
  // wave lays out the rest of it to 1900, and its note shows.
  const i1900 = data.findIndex((d) => d.year === 1900)
  if (i1850 > 0 && i1900 > i1850) {
    holds.push({ index: i1900, lines: [], lead: REFERENCE_PAUSE, centerOn: [i1850, i1900], average: true })
  }
  // The middle of the row that holds 1930.
  const i1930 = data.findIndex((d) => d.year === 1930)
  if (i1930 >= 0) {
    const row = layout.rows[layout.rowOf[i1930]]
    holds.push({
      index: row.first + Math.floor(row.straight / 2),
      lines: ['Post-industrialization, things started to change...'],
      // The view zooms back in to the opening's zoom on this slat, and
      // stays there; the caption shows beside it. Then, still in the hold,
      // the wave runs on to the last year at a pace for the closer zoom.
      zoomIn: true,
      lead: HOLD_ZOOM_SPAN,
      // Stops along the run, each with its caption beside its slat.
      stops: [
        { year: 1938, lines: ['In 1938, Guy Callendar argues that emissions are already warming the planet.'] },
        {
          year: 1958,
          lines: [
            'In 1958, Charles David Keeling begins measuring CO₂ directly in the air at Mauna Loa, Hawaii.',
            'From here on, the CO₂ values come from these measurements instead of ice cores.',
          ],
        },
        {
          year: 1988,
          below: true, // little room beside it: below the row instead
          lines: [
            'In 1988, NASA scientist James Hansen tells the US Congress he is highly confident that **global warming has begun**.',
            'The UN’s new Intergovernmental Panel on Climate Change (IPCC) was established to assess the science of climate change.',
            'This is when the world began to understand the wide range of consequences of global warming: melting ice, rising sea levels, severe temperatures, natural disasters...',
          ],
        },
        {
          year: 1990,
          below: true,
          lines: [
            'In 1990, a Stockholm Environment Institute report suggests limiting warming to **+2 °C** to avoid the worst impacts.',
          ],
        },
        {
          year: 1997,
          lines: [
            'In 1997, countries adopt the Kyoto Protocol, the first treaty requiring industrialized nations to cut their greenhouse gas emissions.',
          ],
        },
        {
          year: 2015,
          lines: [
            'In 2015, 196 countries adopt the Paris Agreement, pledging to keep warming well below +2 °C, and to aim for **1.5 °C**.',
          ],
        },
        {
          year: 2024,
          lines: ['In 2024, the temperature passes **+1.5 °C** for the first time.'],
        },
        // With projections: the last measured year's summary, then the
        // projections come in (the key's scales widen on that line).
        ...(data.at(-1).projected
          ? [{ year: data[observedCount(data) - 1].year, below: true, today: true, lines: [...todayLines(data), FUTURE_INTRO] }]
          : []),
      ]
        .map((stop) => ({ ...stop, index: data.findIndex((d) => d.year === stop.year) }))
        .filter((stop) => stop.index > row.first + Math.floor(row.straight / 2)),
    })
    const hold = holds[holds.length - 1]
    // Each run segment brings its last slat fully in (FLIP_SPAN more).
    hold.trail =
      (data.length - 1 - hold.index + FLIP_SPAN * (hold.stops.length + 1)) * RUN_PER_SLAT +
      hold.stops.reduce((sum, st) => sum + stopSpan(st), 0)
  }
  return holds.filter((h) => zeroIndex >= 0 && h.index > zeroIndex).sort((a, b) => a.index - b.index)
}

/** Captions about the last measured year. */
function todayLines(data) {
  const d = data[observedCount(data) - 1]
  const co2 = CO2_BASELINE_PPM + d.co2Change
  const pct = Math.round((d.co2Change / CO2_BASELINE_PPM) * 100)
  // A year still in progress is an average of the months so far.
  const partial = d.tempSource.endsWith('provisional')
  return [
    partial
      ? `So far in ${d.year} (January–October), the temperature is **+${d.tempChange.toFixed(2)} °C** above the pre-industrial average.`
      : `In ${d.year}, the temperature was ${d.tempChange.toFixed(2)} °C above the pre-industrial average.`,
    ...(LATEST_NOTES[d.year] ?? []),
    `CO₂ ${partial ? 'is at' : 'reached'} **${co2.toFixed(1)} ppm**, **+${d.co2Change.toFixed(1)} ppm** (${pct}%) above pre-industrial levels.`,
    `Both have climbed **far beyond** anything in the ${data.findIndex((x) => x.year === 1850)} years before 1850.`,
  ]
}

/** The line that brings in the projections (the key's scales widen with it). */
// In two parts: the first alone, then the second joins it as you scroll.
const FUTURE_INTRO_FIRST = 'What comes next depends on how much we emit.'
const FUTURE_INTRO_SECOND = 'From here, the tiles show the IPCC’s projection if the world stays on **roughly today’s policies**.'
const FUTURE_INTRO = `${FUTURE_INTRO_FIRST} ${FUTURE_INTRO_SECOND}`

/** Captions about the projections. */
function futureLines(data) {
  const d = data.at(-1)
  const past2 = data.find((x) => x.projected && x.tempChange >= 2)
  return [
    ...(past2 ? [`On this path, warming passes the Paris Agreement’s **2 °C** limit around ${past2.year}.`] : []),
    `By ${d.year}, the temperature reaches ${formatSigned(d.tempChange, 2)} °C above the pre-industrial average, and CO₂ ${Math.round(CO2_BASELINE_PPM + d.co2Change)} ppm, more than double it.`,
  ]
}

// Search window for the year closest to the 1850–1900 average.
const ZERO_SEARCH_LAST_YEAR = 1120

/**
 * The early year (up to ZERO_SEARCH_LAST_YEAR) whose temperature is closest
 * to the 1850–1900 average (0 °C change). Ties go to the earlier year.
 */
function closestToZeroIndex(data) {
  let best = -1
  data.forEach((d, i) => {
    if (d.year > ZERO_SEARCH_LAST_YEAR) return
    if (best < 0 || Math.abs(d.tempChange) < Math.abs(data[best].tempChange)) best = i
  })
  return best
}

/** Outlines the closest-to-zero year and labels it. */
function ZeroYear({ data, layout, index }) {
  if (index < 0) return null
  const d = data[index]
  const { x, y, rotation } = slatPlacement(index, layout)
  const points = slatLocalPoints(data, index, layout)
  const pad = 6 * layout.unit
  const xs = points.map((p) => p[0])
  const ys = points.map((p) => p[1])
  const [minX, maxX] = [Math.min(...xs) - pad, Math.max(...xs) + pad]
  const [minY, maxY] = [Math.min(...ys) - pad, Math.max(...ys) + pad]
  // The note sits in the open space inside the bend, between this row and
  // the next. (A straight-row year gets its
  // note just below the slat instead.)
  const { k: row, row: rowInfo, step } = locate(index, layout)
  const goingRightRow = rowInfo.goingRight
  const inBend = step >= rowInfo.straight
  const rowY = layout.firstRowY + row * ROW_SPACING
  const inset = TURN_RADIUS - thickness(d.co2Change) / 2 + 8 * layout.unit
  const shift = layout.bendShifts[row] ?? 0
  const noteOnLeft = inBend && goingRightRow
  const note = inBend
    ? {
        left: goingRightRow ? rowInfo.xEnd + shift - inset : rowInfo.xEnd - shift + inset,
        // Just above the next row, beside (not over) its row label.
        top:
          rowY +
          ROW_SPACING -
          thickness(data[Math.min(data.length - 1, rowInfo.first + rowInfo.len)].co2Change) / 2 -
          10 * layout.unit,
      }
    : { left: x - SLAT_WIDTH / 2, top: y + Math.max(-minY, maxY) + 10 * layout.unit }

  // CO₂ measure: a dimension line down the slat's left side, as tall as the
  // slat is thick, labelled with its CO₂ change.
  const own = thickness(d.co2Change)
  const slatLeft = Math.min(...slatCorners(data, index, layout).map(([cx]) => cx))
  const measureX = slatLeft - 10 * layout.unit
  const tick = 5 * layout.unit
  const [measureTop, measureBottom] = [y - own / 2, y + own / 2]
  return (
    <>
      <svg className="reference-highlight" aria-hidden="true" width="100%" height="100%">
        <rect
          className="zero-ring"
          x={minX}
          y={minY}
          width={maxX - minX}
          height={maxY - minY}
          rx={4 * layout.unit}
          transform={`translate(${x} ${y}) rotate(${rotation})`}
        />
        <g className="zero-measure">
          <line x1={measureX} y1={measureTop} x2={measureX} y2={measureBottom} />
          <line x1={measureX - tick} y1={measureTop} x2={measureX + tick} y2={measureTop} />
          <line x1={measureX - tick} y1={measureBottom} x2={measureX + tick} y2={measureBottom} />
        </g>
      </svg>
      <div className="zero-measure-label" style={{ left: measureX - 10 * layout.unit, top: y }}>
        <p className="period-note-title">{formatSigned(d.co2Change, 1)} ppm</p>
        <p className="period-note-body">CO₂ vs. 1850–1900</p>
      </div>
      <div
        className={['period-note zero-note', noteOnLeft && 'is-right', !inBend && 'is-below']
          .filter(Boolean)
          .join(' ')}
        style={note}
      >
        <p className="period-note-title">
          {d.year} · {d.tempChange === 0 ? '0.00' : formatSigned(d.tempChange, 2)} °C
        </p>
        <p className="period-note-body">
          {d.tempChange === 0
            ? 'Exactly the 1850–1900 average temperature'
            : `Closest year to the 1850–1900 average, ${data[0].year}–${ZERO_SEARCH_LAST_YEAR}`}
        </p>
      </div>
    </>
  )
}

// Mini map of the snake in the key: the same rows and bends as the timeline,
// squeezed into a narrow strip, with the years so far drawn darker and a dot
// at the year on screen.
const MINI_WIDTH = 30
const MINI_HEIGHT = 204

/** Each year's point on the key's mini snake, as [x, y]. */
function miniSnakePoints(layout, count) {
  const { rows } = layout
  const gap = MINI_HEIGHT / rows.length // one row (straight + bend) per gap
  const r = gap / 2
  const xL = r + 1
  const xR = MINI_WIDTH - r - 1
  const points = []
  for (let i = 0; i < count; i++) {
    const { k, row, step } = locate(i, layout)
    const y = r + k * gap
    if (step < row.straight) {
      const f = row.straight > 1 ? step / (row.straight - 1) : 0
      points.push([row.goingRight ? xL + f * (xR - xL) : xR - f * (xR - xL), y])
    } else {
      const turnSteps = row.len - row.straight
      const a = (((step - row.straight + 0.5) / turnSteps) * Math.PI)
      const x = row.goingRight ? xR + r * Math.sin(a) : xL - r * Math.sin(a)
      points.push([x, y + r - r * Math.cos(a)])
    }
  }
  return points
}

const pointsPath = (points) =>
  points.length ? `M${points.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join('L')}` : ''

/** The key's mini snake; useScrollTimeline moves the progress and the dot. */
function MiniSnake({ layout, count }) {
  const points = useMemo(() => miniSnakePoints(layout, count), [layout, count])
  return (
    <svg
      className="key-mini"
      width={MINI_WIDTH}
      height={MINI_HEIGHT}
      viewBox={`0 0 ${MINI_WIDTH} ${MINI_HEIGHT}`}
      aria-hidden="true"
    >
      <path className="key-mini-track" d={pointsPath(points)} />
      <path className="key-mini-progress" d={pointsPath(points.slice(0, 1))} />
      <circle className="key-mini-dot" cx={points[0][0]} cy={points[0][1]} r="2.6" />
    </svg>
  )
}

/** Ticks hanging under the key's scale at its labelled values, each in the scale's colour there. */
function KeyTicks({ values, pos }) {
  return values.map((t, k) => (
    <i
      key={t}
      className={`key-scale-tick${k === 0 ? ' is-first' : k === values.length - 1 ? ' is-last' : ''}`}
      style={{ left: `${pos(t) * 100}%`, borderColor: tempToColor(t) }}
    />
  ))
}

/** The key's temperature value; a change that rounds to zero has no sign. */
const keyTemp = (t) => `${Math.abs(t) < 0.005 ? '0.00' : formatSigned(t, 2)} °C`

/**
 * Floating key in the bottom-right corner: the year on screen and the colour
 * scale. Rendered outside the zoomed page so the text stays one size.
 */
function Key({ data, layout, panelRef }) {
  return createPortal(
    <aside ref={panelRef} className="key-panel" aria-label="Key">
      <MiniSnake layout={layout} count={data.length} />
      <div className="key-body">
      <p className="key-year">{data[0].year}</p>

      <div className="key-scale" style={{ background: KEY_GRADIENT }}>
        {/* The wider scale (to +5 °C) for the projected years, faded in then. */}
        <span className="key-scale-wide" style={{ background: KEY_GRADIENT_WIDE }} />
        {/* Where the year on screen falls on the scale; moved by useScrollTimeline. */}
        <span className="key-scale-marker" style={{ left: `${keyPos(data[0].tempChange) * 100}%` }} />
        {/* The year's value, riding just above the marker. */}
        <span className="key-value key-scale-value" style={{ '--at': `${keyPos(data[0].tempChange) * 100}%` }}>
          {keyTemp(data[0].tempChange)}
        </span>
      </div>
      <div className="key-scale-label-stack">
      <div className="key-scale-labels">
        <KeyTicks values={[KEY_MIN, 0, TEMP_MAX]} pos={keyPos} />
        <span>{formatSigned(KEY_MIN, 1)}</span>
        {/* The 0 stays centred on its point; the unit hangs off to its right. */}
        <span className="key-scale-zero" style={{ left: `${keyPos(0) * 100}%` }}>
          0<span className="key-scale-unit"> °C</span>
        </span>
        <span>{formatSigned(TEMP_MAX, 1)}</span>
      </div>
      <div className="key-scale-labels is-wide" aria-hidden="true">
        <KeyTicks values={[KEY_MIN, 0, TEMP_MAX, TEMP_MAX_WIDE]} pos={keyPosWide} />
        {/* (−0.5 is only ticked here: on this range it's too near 0 to label.) */}
        <span />
        <span className="key-scale-zero" style={{ left: `${keyPosWide(0) * 100}%` }}>
          0<span className="key-scale-unit"> °C</span>
        </span>
        <span className="key-scale-zero" style={{ left: `${keyPosWide(TEMP_MAX) * 100}%` }}>
          {formatSigned(TEMP_MAX, 1)}
        </span>
        <span>{formatSigned(TEMP_MAX_WIDE, 1)}</span>
      </div>
      </div>

      {/* CO₂: a bar that grows with the year's total CO₂, its value riding
          above the tip (like the temperature's above its marker) and the
          1850–1900 average marked under it; updated by useScrollTimeline. */}
      <div className="key-co2" style={{ '--fill': co2Position(data[0].co2Change) }}>
        <span className="key-co2-fill" />
        <span className="key-value key-co2-value">{`${(CO2_BASELINE_PPM + data[0].co2Change).toFixed(1)} ppm`}</span>
        <span className="key-co2-average" style={{ '--avg': co2Position(0) }}>
          pre-industrial avg
        </span>
      </div>
      </div>
    </aside>,
    document.body,
  )
}

/**
 * Links the slats to scroll position. The chart pins to the window while you
 * scroll through a taller "track"; the further through the track, the more
 * years are shown. Scrolling back up flips them out again in reverse. The
 * first row plays by itself on load.
 */
function useScrollTimeline({
  data,
  trackRef,
  stickyRef,
  chartRef,
  panelRef,
  captionsRef,
  scaleRef,
  layout,
  notePositions,
  years,
  zeroIndex,
  yearNoteIndex,
  holds,
  endLines,
  lineup,
  storyOffRef,
  modeRef,
}) {
  useEffect(() => {
    const track = trackRef.current
    const sticky = stickyRef.current
    const chart = chartRef.current
    const faces = [...chart.querySelectorAll('.slat-face')]
    const count = faces.length
    const panel = panelRef.current
    const captions = captionsRef.current
    const zeroNote = chart.querySelector('.zero-note')
    const introNotes = [...chart.querySelectorAll('.intro-note')]
    // The page header (title and subtitle), outside this component.
    const header = document.querySelector('.header')
    // Intro move: 0 = as loaded, 1 = title gone and first year centred.
    let introMove = 0
    let introMoveTime = performance.now()
    const holdCaptions = [...sticky.querySelectorAll('.source-captions:not(.run-stop)')]
    const stopCaptions = [...sticky.querySelectorAll('.source-captions.run-stop')]
    const endCaptions = sticky.querySelector('.end-captions')
    const futureMoment = sticky.querySelector('.future-moment')
    const scrollHint = document.querySelector('.scroll-hint')
    const lineupOthers = chart.querySelector('.lineup-others')
    const lineupLabels = sticky.querySelector('.lineup-labels')
    const lineupTitle = lineupLabels?.querySelector('.lineup-title')
    const lineupRowLabels = lineupLabels ? [...lineupLabels.querySelectorAll('.lineup-label')] : []
    let lineupLabelsW = 0 // design px, the widest scenario label
    const lineupMarks = lineupLabels ? [...lineupLabels.querySelectorAll('.lineup-mark')] : []
    const lineupValues = lineupLabels ? [...lineupLabels.querySelectorAll('.lineup-value')] : []
    const yearLabel = panel.querySelector('.key-year')
    const scaleMarker = panel.querySelector('.key-scale-marker')
    const co2Gauge = panel.querySelector('.key-co2')
    const tempValue = panel.querySelector('.key-scale-value')
    const miniPoints = miniSnakePoints(layout, count)
    const miniProgress = panel.querySelector('.key-mini-progress')
    const miniDot = panel.querySelector('.key-mini-dot')
    let miniAt = -1
    const co2Value = panel.querySelector('.key-co2-value')
    const co2Average = panel.querySelector('.key-co2-average')
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const applied = new Array(count).fill(-1)
    let frame = 0
    let lastLiveAt = 0 // the last scroll, or frame of the page moving by itself
    // The first year is in place from the start; the rest follow the scroll.
    const introCount = Math.min(count, 1)

    // End overview. Slat poses in the snake, the overview layout (built when
    // first needed), and that layout fitted to the current window.
    const overviewSvg = chart.querySelector('.overview')
    const overviewSlats = [...overviewSvg.querySelectorAll(':scope > .ov-slat')]
    const overviewLabels = overviewSvg.querySelector('.overview-labels')
    const overviewBand = overviewSvg.querySelector('.overview-band')
    const overviewLegend = sticky.querySelector('.overview-legend')
    const overviewTitle = sticky.querySelector('.overview-title')
    const snakeExtras = [...chart.querySelectorAll('.row-label, .end-label, .period-note, .reference-average, .reference-highlight:not(.overview)')]
    const snakePoses = data.map((_, i) => slatPose(data, i, layout))
    // Labels that wait for their year: [element, slat index].
    const revealed = [...chart.querySelectorAll('[data-reveal-index]')].map((el) => [el, Number(el.dataset.revealIndex)])
    let overview = null
    let fitted = null
    let fittedKey = ''
    let drawnMorph = -1

    // Fits the overview into the middle of the window with room around it.
    // (The floating key is hidden by then.) Returns its scale and position.
    const fitOverview = (W, H, k0, scale) => {
      const key = [W, H, k0].join()
      if (key === fittedKey) return fitted
      overview ??= buildOverview(data, layout, OVERVIEW_YEARS_PER_ROW - SLATS_PER_TURN)
      const ov = overview
      const height = ov.bottom - ov.top
      // The title and the colour scale sit above the overview; all three
      // are centred vertically, with OVERVIEW_MARGIN_Y clear around them.
      // (The colour scale as wide as the subtitle over it.)
      const subtitle = overviewTitle.querySelector('.overview-title-subtitle')
      if (subtitle?.offsetWidth) overviewLegend.style.width = `${subtitle.offsetWidth}px`
      const titleSpace =
        overviewTitle.offsetHeight * scale + OVERVIEW_TITLE_GAP + overviewLegend.offsetHeight * scale + OVERVIEW_LEGEND_GAP
      const futureRoom = data.at(-1).projected ? OVERVIEW_FUTURE_ROOM : 0
      const legendSpace = OVERVIEW_BOTTOM_ROOM + futureRoom // (below it)
      // Screen px per chart unit that fills the window, less the margins.
      const fitK = Math.min(
        (W - 2 * OVERVIEW_MARGIN - 2 * OVERVIEW_LABEL_SPACE) / ov.width,
        (H - 2 * OVERVIEW_MARGIN_Y - titleSpace - legendSpace) / height,
      )
      // Move the overview down the chart so its last year sits where the
      // snake's last year already is. That year then stays put while the
      // camera pulls back, and the earlier rows fly in from above, instead
      // of everything crossing the whole snake's height at once.
      const dy = snakePoses[count - 1].y - ov.poses[count - 1].y
      fitted = {
        ...ov,
        top: ov.top + dy,
        bottom: ov.bottom + dy,
        firstRowY: ov.wide.firstRowY + dy,
        fitK,
        Z: fitK / k0,
        // Screen x of the overview's centre, and of its top.
        centerX: W / 2,
        screenTop: (H - titleSpace - height * fitK - legendSpace) / 2 + titleSpace,
        poses: ov.poses.map((to, i) => alignPose(snakePoses[i], { ...to, y: to.y + dy })),
      }
      fittedKey = key
      drawnMorph = -1
      overviewBand.setAttribute('d', referenceBand(data, { ...ov.wide, firstRowY: fitted.firstRowY }, ov.dx)?.path ?? '')

      // Row labels: the row's first year, left of rows going right and right
      // of rows going left, at the type scale's small size (--text-xs).
      const NS = 'http://www.w3.org/2000/svg'
      const fontSize = (textSize('--text-xs') * scale) / fitK
      const gap = (12 * scale) / fitK
      const svgEl = (tag, attrs, textContent) => {
        const el = document.createElementNS(NS, tag)
        for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value)
        if (textContent) el.textContent = textContent
        return el
      }
      // CO₂ measure: a dimension line beside slat i (side −1 = left, 1 =
      // right) as tall as the slat, labelled with its CO₂ change, either
      // above the line or beside it.
      // Each labelled year's temperature and CO₂ change, e.g. "2099: +2.75 °C · +313.0 ppm CO₂".
      // A year's values on one line, in a pill tinted the colour of its tile
      // (the text in that colour, darkened to read): the
      // year in bold, then the temperature and CO₂ change, set apart by wide
      // gaps. x is the pill's edge on the anchor's side ('start': its left,
      // 'end': its right), y its middle.
      // A pill of text runs ([content, weight]) tinted from an rgb() colour.
      // x is its edge on the anchor's side ('start': left, 'end': right) or
      // its centre ('middle'); y its middle.
      const pillLabel = (parts, color, { x, y, anchor }) => {
        const size = (PILL_TEXT_PX * scale) / fitK
        const gap = size * 0.9
        const width = parts.reduce((w, [content, weight]) => w + measureText(content, weight, size), gap * (parts.length - 1))
        const [padX, h] = [size * 0.75, size * 1.75]
        const outer = width + 2 * padX
        const left = anchor === 'end' ? x - outer : anchor === 'middle' ? x - outer / 2 : x
        const { pill: fill, text: textFill } = pillColors(color)
        const pill = svgEl('rect', { class: 'overview-measure-pill', x: left, y: y - h / 2, width: outer, height: h, rx: h / 2, fill })
        const text = svgEl('text', {
          x: left + padX,
          y,
          'dominant-baseline': 'central',
          class: 'overview-measure-label',
          'font-size': size,
          style: `fill: ${textFill}`,
        })
        parts.forEach(([content, weight], k) => {
          text.append(svgEl('tspan', { ...(k ? { dx: gap } : {}), ...(weight > 400 ? { class: 'overview-measure-year' } : {}) }, content))
        })
        const group = svgEl('g', {})
        group.append(pill, text)
        return group
      }
      const yearValues = (i, at) =>
        pillLabel(
          [
            [String(data[i].year), 600],
            [`${formatSigned(data[i].tempChange, 2)} °C`, 400],
            [`${formatSigned(data[i].co2Change, 0)} ppm CO₂`, 400],
          ],
          tempToColor(data[i].tempChange),
          at,
        )
      const co2Measure = (i, side, labelAt) => {
        const { x, y } = fitted.poses[i]
        const half = thickness(data[i].co2Change) / 2
        const mx = x + side * (SLAT_WIDTH / 2 + (8 * scale) / fitK)
        const tick = (4 * scale) / fitK
        const line = (x1, y1, x2, y2) => svgEl('line', { class: 'overview-measure', x1, y1, x2, y2 })
        // The label sits a little way off, with a leader line from it to the
        // slat (up from the slat's top, or out past the measure).
        // Beside, there's no height measure: just the leader, out from the
        // slat's edge.
        const px = (n) => (n * scale) / fitK
        const aboveY = y - half - px(LEADER_PX)
        const edge = x + side * (SLAT_WIDTH / 2)
        const pillH = ((PILL_TEXT_PX * scale) / fitK) * 1.75
        const label =
          labelAt === 'above'
            ? yearValues(i, { x: mx, y: aboveY + px(4) - pillH / 2, anchor: side < 0 ? 'start' : 'end' })
            : yearValues(i, { x: edge + side * px(LEADER_PX), y, anchor: side < 0 ? 'end' : 'start' })
        const measure =
          labelAt === 'above'
            ? [
                line(x, y - half - px(3), x, aboveY + px(4)),
                line(mx, y - half, mx, y + half),
                line(mx - tick, y - half, mx + tick, y - half),
                line(mx - tick, y + half, mx + tick, y + half),
              ]
            : [line(edge + side * px(3), y, edge + side * px(LEADER_PX), y)]
        return [
          ...measure,
          label,
        ]
      }
      // Where the projections start: a "Today" rule in the gap between the
      // last measured year and the first projected one, the last measured
      // year's values hanging left of its foot, and a bracket under the
      // projected years naming them.
      // A slat's corners in the overview.
      const world = (k) => {
        const { x, y, rotation, points } = fitted.poses[k]
        const rad = (rotation * Math.PI) / 180
        const [cos, sin] = [Math.cos(rad), Math.sin(rad)]
        return points.map(([px, py]) => [x + px * cos - py * sin, y + px * sin + py * cos])
      }
      // The years whose values are written out (the first, the last measured
      // and the last) are outlined in ink.
      // (A cream halo under the ink keeps it clear against dark tiles.)
      const yearMarks = () =>
        [...new Set([0, observedCount(data) - 1, count - 1])].flatMap((k) => {
          const d = polygonPath(world(k))
          return [svgEl('path', { class: 'overview-year-mark-halo', d }), svgEl('path', { class: 'overview-year-mark', d })]
        })
      const futureMarks = () => {
        const i = observedCount(data) - 1
        if (i >= count - 1) return []
        const xsOf = (k) => world(k).map(([x]) => x)
        const ysOf = (k) => world(k).map(([, y]) => y)
        const seamX = (Math.max(...xsOf(i)) + Math.min(...xsOf(i + 1))) / 2
        const seamTop = Math.min(...ysOf(i), ...ysOf(i + 1))
        const seamBottom = Math.max(...ysOf(i), ...ysOf(i + 1))
        const [x26, bottom26] = [fitted.poses[i].x, Math.max(...ysOf(i))]
        let rowRight = -Infinity
        for (let k = i + 1; k < count; k++) rowRight = Math.max(rowRight, ...xsOf(k))
        const px = (n) => (n * scale) / fitK
        const small = (textSize('--text-xs') * scale) / fitK
        // The bracket runs along the projected tiles' bottom edge, at the angle
        // they grow: a line from the first one's bottom to the last's, moved
        // down until every tile clears its label's pill (on it) by 10px.
        const [startBottom, endBottom] = [Math.max(...ysOf(i + 1)), Math.max(...ysOf(count - 1))]
        const slope = (endBottom - startBottom) / (rowRight - seamX)
        let drop = 0
        for (let k = i + 1; k < count; k++) {
          for (const [x, y] of world(k)) drop = Math.max(drop, y - (startBottom + (x - seamX) * slope))
        }
        const footAt = (x) => startBottom + drop + px(PILL_TEXT_PX * 1.75) / 2 + px(10) + (x - seamX) * slope
        const [footStart, footEnd] = [footAt(seamX), footAt(rowRight)]
        const labelY = footStart + px(5) + small / 2 // (the 2026 values' middle)
        const tick = px(5)
        const midX = (seamX + rowRight) / 2
        const angle = (Math.atan(slope) * 180) / Math.PI
        return [
          // "Today" rule, across the row.
          svgEl('line', { class: 'overview-today', x1: seamX, y1: seamTop - px(12), x2: seamX, y2: seamBottom + px(4) }),
          // (Its pill neutral: a light grey.)
          pillLabel([['Today', 400]], TODAY_PILL_GREY, { x: seamX, y: seamTop - px(12) - px(PILL_TEXT_PX * 1.75) / 2, anchor: 'middle' }),
          // The last measured year's values, on a leader down and left from it.
          svgEl('line', { class: 'overview-measure', x1: x26, y1: bottom26 + px(3), x2: x26, y2: labelY }),
          svgEl('line', { class: 'overview-measure', x1: x26, y1: labelY, x2: x26 - px(10), y2: labelY }),
          yearValues(i, { x: x26 - px(10), y: labelY, anchor: 'end' }),
          // The bracket under the projected years.
          svgEl('polyline', {
            class: 'overview-bracket',
            points: `${seamX},${footStart - tick} ${seamX},${footStart} ${rowRight},${footEnd} ${rowRight},${footEnd - tick}`,
          }),
          // Its label in a pill (neutral, like Today's) on the line's middle,
          // tilted with it. (The line sits low enough that it clears the tiles.)
          (() => {
            const label = pillLabel([[FUTURE_BRACKET_LABEL, 400]], TODAY_PILL_GREY, { x: midX, y: footAt(midX), anchor: 'middle' })
            label.setAttribute('transform', `rotate(${angle} ${midX} ${footAt(midX)})`)
            return label
          })(),
        ]
      }
      overviewLabels.replaceChildren(
        ...ov.wide.rows.map((row, k) => {
          const text = document.createElementNS(NS, 'text')
          // The century, level with its own tile: a wider bend before a row
          // holds more years, so the row can start a little after it (2007).
          const year = Math.floor(data[row.first].year / 100) * 100
          const at = row.first - (data[row.first].year - year)
          text.setAttribute('x', row.goingRight ? ov.minX - gap : ov.maxX + gap)
          text.setAttribute('y', at === row.first ? rowYOf({ ...ov.wide, firstRowY: fitted.firstRowY }, k) : fitted.poses[at].y)
          text.setAttribute('text-anchor', row.goingRight ? 'end' : 'start')
          text.setAttribute('dominant-baseline', 'central')
          text.setAttribute('font-size', fontSize)
          text.textContent = String(year)
          return text
        }),
        ...co2Measure(0, -1, 'above'),
        ...co2Measure(count - 1, 1, 'beside'),
        ...futureMarks(),
        ...yearMarks(),
      )
      return fitted
    }

    // Draws every slat part-way (0 = snake, 1 = overview). Early years move
    // first, so the rows re-flow from the top down.
    // Draws overview polygon i part way (e, 0..1) from pose a to pose b.
    const drawBetween = (i, a, b, e) => {
        const x = a.x + (b.x - a.x) * e
        const y = a.y + (b.y - a.y) * e
        const rad = ((a.rotation + (b.rotation - a.rotation) * e) * Math.PI) / 180
        const [cos, sin] = [Math.cos(rad), Math.sin(rad)]
        const points = a.points.map(([ax, ay], j) => {
          const px = ax + (b.points[j][0] - ax) * e
          const py = ay + (b.points[j][1] - ay) * e
          return [x + px * cos - py * sin, y + px * sin + py * cos]
        })
        overviewSlats[i].setAttribute('d', polygonPath(points))
    }
    // From the straight row (fromLine) the row's tiles move into place one by
    // one while the measured years lay out in place, 1000 first, at once.
    let drawnFromLine = false
    const drawMorph = (m, fromLine = false) => {
      if (m === drawnMorph && fromLine === drawnFromLine) return
      drawnMorph = m
      drawnFromLine = fromLine
      drawnLine = -1 // (the straight row shares these polygons)
      const last = Math.max(1, count - 1)
      const smooth = (r) => (r = Math.max(0, Math.min(1, r))) * r * (3 - 2 * r)
      if (!fromLine) {
        for (let i = 0; i < count; i++) {
          const local = Math.min(1, Math.max(0, m * (1 + OVERVIEW_STAGGER) - (OVERVIEW_STAGGER * i) / last))
          drawBetween(i, snakePoses[i], fitted.poses[i], smooth(local))
          overviewSlats[i].style.opacity = ''
        }
        return
      }
      const rowM = m / LINE_TO_OVERVIEW_ROW_END
      const rowLast = Math.max(1, count - 1 - lineup.first)
      for (let i = lineup.first; i < count; i++) {
        const j = i - lineup.first
        const local = (rowM * (1 + LINE_TO_OVERVIEW_TILE) - j / rowLast) / LINE_TO_OVERVIEW_TILE
        drawBetween(i, linePoses[j], fitted.poses[i], smooth(local))
      }
      const pastM = m / LINE_TO_OVERVIEW_END
      const pastLast = Math.max(1, lineup.first - 1)
      // Each unfolds from its earlier edge, like the timeline's flip-in.
      for (let i = 0; i < lineup.first; i++) {
        const a = smooth((pastM * (1 + PAST_LAYOUT_WAVE) - i / pastLast) / PAST_LAYOUT_WAVE)
        overviewSlats[i].style.opacity = a > 0 ? '' : '0'
        if (a <= 0) continue
        const pose = fitted.poses[i]
        const xs = pose.points.map(([px]) => px)
        const edge = Math.min(...xs) // (x runs along the path, earlier years first)
        const unfolded = { ...pose, points: pose.points.map(([px, py]) => [edge + (px - edge) * a, py]) }
        drawBetween(i, unfolded, unfolded, 1)
      }
    }
    // The projected years' re-flow into their straight row (m 0..1).
    const linePoses = lineup ? lineup.current.poses.map((pose, j) => alignPose(snakePoses[lineup.first + j], pose)) : []
    let drawnLine = -1
    const drawLineup = (m) => {
      if (m === drawnLine) return
      drawnLine = m
      drawnMorph = -1 // (the overview shares these polygons)
      const last = Math.max(1, linePoses.length - 1)
      linePoses.forEach((pose, j) => {
        const local = Math.min(1, Math.max(0, m * (1 + LINEUP_STAGGER) - (LINEUP_STAGGER * j) / last))
        drawBetween(lineup.first + j, snakePoses[lineup.first + j], pose, local * local * (3 - 2 * local))
      })
    }

    // How far each row (with the one before it) reaches from the chart's
    // centre line, for zooming out to fit the projected years' wider rows.
    const rowHalf = layout.rows.map((row) => {
      const { minX, maxX } = extentX(data, layout, row.first, Math.min(count, row.first + row.len))
      return Math.max(maxX - layout.centerX, layout.centerX - minX)
    })
    const halfNear = (k) => Math.max(rowHalf[Math.max(0, k - 1)], rowHalf[k])
    // A row with projected years must also fit its height (top of the row to
    // the bottom of its bend) in the half window above the front.
    const rowSpan = layout.rows.map((row, k) => {
      if (!data[Math.min(count, row.first + row.len) - 1]?.projected) return 0
      let t = 0
      for (let i = row.first; i < Math.min(count, row.first + row.len); i++) t = Math.max(t, thickness(data[i].co2Change))
      return 2 * radiusOf(layout, k) + t
    })
    // The zoom that fits the rows around slat `front` across the window,
    // easing from one row's to the next as the front moves along it.
    const fitZoom = (front, W, k0) => {
      const i = Math.max(0, Math.min(count - 1, Math.floor(front)))
      const k = layout.rowOf[i]
      const row = layout.rows[k]
      const f = Math.max(0, Math.min(1, (front - row.first) / row.len))
      const half = halfNear(k) + (halfNear(Math.min(layout.rows.length - 1, k + 1)) - halfNear(k)) * f
      // The zoom that fits a row's height in the window (only rows with
      // projected years, which grow tall). It eases in over the row before,
      // as the width does, rather than snapping as the front reaches it.
      const H = window.innerHeight
      const fitHeight = (r) => (rowSpan[r] ? (H / 2 - FIT_MARGIN) / (rowSpan[r] * k0) : HOLD_ZOOM)
      const next = Math.min(layout.rows.length - 1, k + 1)
      const tall = fitHeight(k) + (fitHeight(next) - fitHeight(k)) * f
      return Math.min((W / 2 - FIT_MARGIN) / (half * k0), tall)
    }

    // The projected years' frame: everything from the last measured year's
    // row to the end, in chart units. Once the projections begin the camera
    // settles on it and stays put while they fill in.
    const measured = observedCount(data)
    const futureBox = (() => {
      if (measured >= count) return null
      const from = layout.rows[layout.rowOf[measured - 1]].first
      let [minX, maxX, minY, maxY] = [Infinity, -Infinity, Infinity, -Infinity]
      for (let i = from; i < count; i++) {
        for (const [x, yy] of slatCorners(data, i, layout)) {
          ;[minX, maxX] = [Math.min(minX, x), Math.max(maxX, x)]
          ;[minY, maxY] = [Math.min(minY, yy), Math.max(maxY, yy)]
        }
      }
      return { minX, maxX, minY, maxY }
    })()

    let skip = null // { from, to } page scroll for the speed-ahead
    let skipping = 0 // the auto-scroll's animation frame, while it runs
    let lastScrollY = window.scrollY
    let lastNewest = 0 // the newest year in, as last drawn (either mode)
    let probing = false // while finding the story's scroll for a year (no sound, no speed-ahead)
    // While finding the story's beats: the scroll looked at, and where
    // pinning starts. (Nothing is laid out or measured, for speed: only the
    // story's state is wanted.)
    let probeY = null
    let probePinAt = null
    let probeW = null

    // The floating key: the newest year in, its temperature and CO₂.
    const drawKey = (newest, wide) => {
      yearLabel.textContent = years[newest]
      const d = data[newest]
      const tPos = wide ? keyPosWide : keyPos
      const cMax = wide ? CO2_GAUGE_MAX_WIDE : CO2_GAUGE_MAX
      panel.classList.toggle('is-wide', wide)
      scaleMarker.style.left = `${tPos(d.tempChange) * 100}%`
      tempValue.style.setProperty('--at', `${tPos(d.tempChange) * 100}%`)
      tempValue.textContent = keyTemp(d.tempChange)
      co2Gauge.style.setProperty('--fill', co2Position(d.co2Change, cMax))
      co2Value.textContent = `${(CO2_BASELINE_PPM + d.co2Change).toFixed(1)} ppm`
      co2Average.style.setProperty('--avg', co2Position(0, cMax))
      if (newest !== miniAt) {
        miniAt = newest
        miniProgress.setAttribute('d', pointsPath(miniPoints.slice(0, newest + 1)))
        miniDot.setAttribute('cx', miniPoints[newest][0])
        miniDot.setAttribute('cy', miniPoints[newest][1])
      }
    }

    // Story off: the timeline alone, scrolled freely at FREE_ZOOM (zoomed out
    // further where the projected years' rows are wider), the tiles flipping
    // in as they reach FREE_LINE down the window. No holds, no captions and
    // no scenes; just the key. Page scroll maps straight to chart y there.
    const freeFrontY = slatPlacement(0, layout).y
    const freeEndY = yAtIndex(count - 1 + FLIP_SPAN, layout, REVEAL_LEAD) // the last year fully in
    // (The scroll where `index` is the newest year in, just starting to flip.)
    const freeScrollFor = (index, k0) =>
      index <= 0 ? 0 : Math.max(0, (yAtIndex(index + 0.5, layout, REVEAL_LEAD) - freeFrontY) * k0 * FREE_ZOOM)
    const STORY_CLASSES = [
      'is-intro', 'is-lineup', 'is-overview', 'show-intro-reference', 'show-average-tile', 'show-average-text',
      'hide-reference-labels', 'show-foote', 'show-arrhenius', 'show-intro-scale', 'show-intro-co2',
      'show-intro-co2-reference', 'show-co2',
    ]
    const updateFree = ({ scale, H, k0, scrollY, pinAt }) => {
      const W = document.documentElement.clientWidth
      const span = (freeEndY - freeFrontY) * k0 * FREE_ZOOM // scroll from the first year to the last
      const front = Math.min(freeEndY, freeFrontY + scrollY / (k0 * FREE_ZOOM))
      const head = indexAtY(front, layout, REVEAL_LEAD)
      const Z = Math.min(FREE_ZOOM, fitZoom(Math.max(0, Math.min(count - 1, head - FLIP_SPAN)), W, k0))
      // Past the end the page (and chart) scroll on normally.
      const S0 = FREE_LINE * H - front * k0 * Z - Math.max(0, scrollY - span)

      if (header) {
        header.classList.toggle('is-leaving', scrollY > 0)
        header.style.transform = ''
      }
      for (const c of STORY_CLASSES) chart.classList.remove(c)
      chart.classList.add('hide-zero-ring')
      chart.style.opacity = ''
      chart.style.setProperty('--rest', '1')
      futureMoment?.classList.remove('is-shown', 'show-second')
      document.body.classList.remove('is-future-moment')
      captions?.classList.remove('show-1', 'show-co2', 'show-2')
      overviewLegend.style.opacity = '0'
      overviewTitle.style.opacity = '0'
      if (lineupOthers) lineupOthers.style.opacity = '0'
      if (lineupLabels) lineupLabels.style.visibility = 'hidden'

      sticky.style.height = `${H / scale}px`
      track.style.height = `${(H + Math.max(0, span - pinAt)) / scale}px`
      const fixed = scrollY < pinAt + track.offsetHeight * scale - H
      sticky.style.position = fixed ? 'fixed' : ''
      sticky.style.top = fixed ? '0' : ''
      sticky.style.width = fixed ? `${track.offsetWidth}px` : ''
      const stickyTop = sticky.getBoundingClientRect().top
      chart.style.transform = `translate(0px, ${(S0 - stickyTop) / k0}px) scale(${Z})`

      const landed = []
      const lifted = []
      let newest = 0
      for (let i = 0; i < count; i++) {
        const t = Math.min(1, Math.max(0, i < introCount ? 1 : (head - i) / FLIP_SPAN))
        if (t > 0) newest = i
        if (t === applied[i]) continue
        if (applied[i] >= 0 && applied[i] < NOTE_AT && t >= NOTE_AT) landed.push(notePositions[i])
        if (applied[i] >= NOTE_AT && t < NOTE_AT) lifted.unshift(notePositions[i])
        applied[i] = t
        faces[i].style.opacity = t <= 0 ? '0' : '1'
        faces[i].style.transform = reduceMotion.matches ? 'none' : `rotateY(${flipAngle(t)}deg)`
      }
      if (!probing) {
        playNotes(landed)
        playNotes(lifted, { reverse: true })
      }
      lastNewest = newest
      // Year labels appear once their slat has flipped in, as in the story.
      for (const [el, i] of revealed) el.classList.toggle('is-reached', applied[i] >= NOTE_AT)
      drawKey(newest, newest >= measured)
      // (It leaves once the timeline's scrolled on past its end.)
      panel.classList.toggle('is-visible', scrollY > 0 && scrollY < span + FREE_KEY_HIDE * H)
      lastScrollY = scrollY
    }

    const update = () => {
      frame = 0
      // Sizes: the page is zoomed by `scale`, the chart again by layout.scale.
      // Everything below is worked out in screen px; k0 is screen px per chart
      // unit before any zooming out.
      const scale = scaleRef.current
      const H = window.innerHeight
      const k0 = layout.scale * scale
      // (While probing, the scroll being looked at, without scrolling there.)
      const scrollY = probing && probeY != null ? probeY : window.scrollY
      // The scroll where pinning starts (the same throughout a probe).
      const pinAt = probing && probePinAt != null ? probePinAt : track.getBoundingClientRect().top + window.scrollY
      if (probing) probePinAt = pinAt
      const revealLineAt = REVEAL_LINE * H
      if (storyOffRef.current) {
        updateFree({ scale, H, k0, scrollY, pinAt })
        return
      }

      // Intro move toward 1 once you've scrolled at all (back to 0 at the
      // top). It lifts the chart on screen by `lift`, which brings the first
      // year to the middle of the window. The lift is only in how the chart
      // is drawn (the timing all runs from P0, without it), and once the
      // intro notes are done it eases away over INTRO_RELEASE screens, so
      // the rest of the timeline is framed as usual.
      const now = performance.now()
      const target = scrollY > 0 ? 1 : 0
      // (Frames are at most 50 ms apart, so a long idle gap can't skip it.)
      // (Instant while probing: it's the scroll's state being looked at.)
      const step = reduceMotion.matches || probing ? 1 : Math.min(50, now - introMoveTime) / INTRO_MOVE_MS
      introMoveTime = now
      introMove = target > introMove ? Math.min(target, introMove + step) : Math.max(target, introMove - step)
      const moveEased = introMove * introMove * (3 - 2 * introMove)
      const lift = Math.max(0, pinAt + slatPlacement(0, layout).y * k0 - H / 2)
      const P0 = pinAt
      if (header) header.classList.toggle('is-leaving', target === 1)

      // Year note: the snake holds for YEAR_NOTE_PAUSE screens once the
      // note's slat is in. Everything after it runs on `y`, the scroll
      // position with that pause taken out.
      const hasYearNote = yearNoteIndex >= 0
      const noteHead = yearNoteIndex + FLIP_SPAN // the note's slat fully in
      // The hold starts where the reveal would reach that slat, but never
      // before the top of the page.
      const N = hasYearNote
        ? Math.max(0, P0 + yAtIndex(noteHead, layout, REVEAL_LEAD) * k0 - revealLineAt)
        : Infinity
      const notePause = hasYearNote ? introLines(data).length * YEAR_NOTE_PAUSE * H : 0
      const noteHeld = scrollY < N + notePause
      const yN = scrollY < N ? scrollY : scrollY < N + notePause ? N : scrollY - notePause
      // The title stays put with the chart through the intro hold, then
      // scrolls away with it: shift it down by however much of the hold has
      // been scrolled.
      if (header) {
        const introShift = hasYearNote ? Math.min(Math.max(scrollY - N, 0), notePause) : 0
        header.style.transform = introShift ? `translateY(${introShift / scale}px)` : ''
      }
      // After the hold the wave restarts from the next slat, so the reveal
      // starts `noteLagStart` slats behind the screen. Over the next
      // INTRO_RELEASE screens that eases down to `noteLag` (at most
      // FLIP_SPAN − 1), so the snake's head settles near the reveal line;
      // everything later is timed with `noteLag`.
      const noteLagStart = hasYearNote
        ? Math.max(0, indexAtY((revealLineAt - P0 + N) / k0, layout, REVEAL_LEAD) - yearNoteIndex - 1)
        : 0
      const noteLag = Math.min(noteLagStart, FLIP_SPAN - 1)
      const lagRelease = Math.min(1, Math.max(0, (scrollY - N - notePause) / (INTRO_RELEASE * H)))
      const noteLagNow = noteLag + (noteLagStart - noteLag) * (1 - lagRelease)

      // Story beats, as scroll positions (screen px).
      const hasStory = zeroIndex >= 0
      const zeroHead = zeroIndex + FLIP_SPAN // the zero year fully in
      const yAnchor = yAtIndex(zeroHead + noteLag, layout, REVEAL_LEAD)
      const A = hasStory ? P0 + yAnchor * k0 - revealLineAt : Infinity // pause begins
      const B0 = A + STORY_PAUSE * H // captions leave, zoom begins
      const B = B0 + STORY_ZOOM * H // zoom done, snake resumes
      const zoomed = hasStory ? ZOOM_OUT : 1
      // End: the chart's bottom edge reaches the bottom of the window.
      const E = hasStory
        ? B + revealLineAt + (layout.height - yAnchor) * k0 * zoomed - H
        : P0 + layout.height * k0 - H

      // Holds after the story (the view is zoomed out by then). Each starts
      // once its slat is fully in; `y` from here on has them all taken out.
      // `done` holds are over, `next` is the first not yet over (or null),
      // and while one is on, `held` is it and `holdU` runs 0..1 through it.
      const holdLag = FLIP_SPAN - 1 // after each the wave restarts, like the year note
      let y = yN
      let done = 0
      let held = null
      let holdU = 0
      let holdSpanTotal = 0
      let lastHoldAt = B // where the last hold sits, in `y`
      let firstHoldAt = null
      let extraLag = 0 // from centring waits in the holds already over
      let extraLagBefore = 0 // from those in all holds up to the current one
      // The wave's head after the story at (hold-free) scroll y, including
      // the reveal line's slide toward the end, before any hold lag.
      // Chart y at the zoomed-out view's reveal line, at (hold-free) scroll y.
      const revealYAfterStory = (yy) => {
        const f = Math.min(1, (yy - B) / Math.max(1, E - B))
        const at = REVEAL_LINE + (1 - REVEAL_LINE) * f ** 6
        const S = revealLineAt - yAnchor * k0 * zoomed - (yy - B)
        return (H * at - S) / (k0 * zoomed)
      }
      const headAfterStory = (yy) => indexAtY(revealYAfterStory(yy), layout, REVEAL_LEAD) - noteLag - FLIP_SPAN + 1
      for (const [k, hold] of holds.entries()) {
        // Where the head reaches the hold's slat, fully in (binary search).
        const target = hold.index + FLIP_SPAN + k * holdLag + extraLagBefore
        let [lo, hi] = [B, E]
        for (let n = 0; n < 40; n++) {
          const mid = (lo + hi) / 2
          if (headAfterStory(mid) < target) lo = mid
          else hi = mid
        }
        let C = hi
        // A hold with `centerOn` stops the page exactly where its own
        // scrolling brings the middle of those years to the middle of the
        // window (camera S0 + chart y, after the story). If the wave hasn't
        // reached the hold's slat by then, it lays out the rest during the
        // hold (`advance`), leaving it that far ahead afterwards; if it got
        // there early, it waits, that far behind. Either way the difference
        // carries on as lag, like each hold's (`extraLag`).
        let extra = 0
        hold.advance = 0
        if (hold.centerOn) {
          const cy = hold.centerOn.map((i) => slatPlacement(i, layout).y).reduce((p, q) => p + q) / 2
          const centered = B + revealLineAt - yAnchor * k0 * zoomed + cy * k0 * zoomed - H / 2
          extra = headAfterStory(centered) - headAfterStory(C)
          if (extra < 0) hold.advance = -extra
          C = centered
        }
        if (k === 0) firstHoldAt = C
        lastHoldAt = C
        const span = holdSpan(hold) * H
        holdSpanTotal += span
        if (held || y < C) {
          extraLagBefore += extra
          continue
        }
        if (y < C + span) {
          held = hold
          holdU = (y - C) / span
          y = C
        } else {
          y -= span
          done = k + 1
          extraLag += extra
        }
        extraLagBefore += extra
      }
      const next = holds[done] ?? null

      // Speed ahead: once the story's last caption ("many, many years") is
      // done, scrolling on runs the page by itself to the next hold (the
      // note just before 1850), landing as its first sentence shows. In page
      // scroll, with the intro hold put back in.
      skip = null
      if (hasStory && firstHoldAt != null) {
        skip = {
          from: B0 + notePause,
          zoomed: B + notePause, // the zoom out done, the run begins
          // Past any lead (its zoom in), to where its first sentence shows.
          to:
            firstHoldAt +
            notePause +
            (holds[0].lead ?? 0) * H +
            holds[0].lines.length * HOLD_PER_LINE * H * (HOLD_LINE_LEAD + 0.03),
        }
      }

      // The camera: where chart y = 0 sits on screen (S0) and the zoom (Z).
      let S0
      let Z = 1
      let phase
      if (y < A) {
        phase = 'lead-in'
        S0 = P0 - Math.min(y, E)
      } else if (y < B0) {
        phase = 'pause'
        S0 = revealLineAt - yAnchor * k0
      } else if (y < B) {
        phase = 'zoom'
        const u = (y - B0) / (B - B0)
        const eased = u * u * (3 - 2 * u)
        Z = 1 + (zoomed - 1) * eased
        // Zoom around the snake's head so it stays put.
        S0 = revealLineAt - yAnchor * k0 * Z
      } else {
        phase = 'after'
        Z = zoomed
        S0 = revealLineAt - yAnchor * k0 * Z - (Math.min(y, E) - B)
      }
      // (While probing, the width as it was: reading it would lay the page out
      // in the state being probed, setting off its transitions.)
      const W = probing && probeW != null ? probeW : document.documentElement.clientWidth
      if (probing) probeW = W
      let shiftX = 0

      // End overview: zoom out to the whole timeline while the rows re-flow.
      // End captions: beside the last year once it lands, before the overview.
      const endSpan = endLines.length * HOLD_PER_LINE * H
      const endU = (y - E) / Math.max(1, endSpan)
      // Then the five scenarios side by side, then the overview.
      const switchAt = E + endSpan
      // (With the scenarios, the overview's re-flow follows them straight away.)
      const O = switchAt + SCENARIO_SPAN * H + (lineup ? 0 : OVERVIEW_DELAY) * H // re-flow begins
      // During the end captions the view lifts a little so they fit below
      // the last year, and stays lifted into the overview.
      let endLift = 0
      if (y > E) {
        const lift = Math.min(1, endU / HOLD_LINE_LEAD)
        endLift = END_LIFT * H * lift * lift * (3 - 2 * lift)
        S0 -= endLift
      }
      // The camera so far is the zoomed-out one the wave is worked out from.
      const S0v = S0
      const Zv = Z

      // A hold with `zoomTo` zooms in on its slat over its lead, keeping the
      // slat where it is on screen, and back out over its trail.
      if (held?.zoomTo && phase === 'after') {
        const span = holdSpan(held)
        const r = Math.max(0, Math.min(1, holdU / (held.lead / span), (1 - holdU) / (held.trail / span)))
        const m = r * r * (3 - 2 * r)
        const p = slatPlacement(held.index, layout)
        const dx = (p.x - layout.centerX) * k0
        const from = { x: W / 2 + dx * Z, y: S0 + p.y * k0 * Z }
        Z += (held.zoomTo - Z) * m
        S0 = from.y - p.y * k0 * Z
        shiftX = from.x - W / 2 - dx * Z
      }

      // Zooming back in, for good: from the Foote note on (in the
      // reference hold) the view eases in to HOLD_ZOOM, with the timeline
      // centred across the window as at the start, and stays there to the
      // end. The camera keeps the wave's front mid-height: still along a
      // row, moving down through each bend. Without the reference hold, the
      // zooming ("Post-industrialization") hold zooms in over its lead.
      // A zooming hold's run, while in it.
      const zoomRun = held?.zoomIn && phase === 'after' ? runState(held, holdU, count) : null
      const zoomHoldAt = holds.findIndex((h) => h.zoomIn)
      const refHoldAt = holds.findIndex((h) => h.average)
      const zoomFrom = refHoldAt >= 0 && (zoomHoldAt < 0 || refHoldAt < zoomHoldAt) ? refHoldAt : zoomHoldAt
      let zoomM = 0
      let front = 0 // the slat at the wave's front (fractional, so the camera glides)
      if (zoomFrom >= 0 && phase === 'after' && (done > zoomFrom || held === holds[zoomFrom])) {
        const smooth = (r) => (r = Math.max(0, Math.min(1, r))) * r * (3 - 2 * r)
        const zoomHold = holds[zoomHoldAt]
        if (held && held === holds[zoomFrom] && held.average) {
          zoomM = smooth((holdU - FOOTE_ZOOM_IN) / (FOOTE_AT - FOOTE_ZOOM_IN))
          front = held.index
        } else if (held && held === zoomHold) {
          zoomM = zoomFrom === zoomHoldAt ? smooth(holdU / (held.lead / holdSpan(held))) : 1
          front = Math.min(zoomRun.cap, zoomRun.head)
        } else if (zoomHold && done > zoomHoldAt) {
          zoomM = 1
          front = count - 1
        } else {
          // Between the two holds: the wave as it is worked out further down.
          zoomM = 1
          const head = headAfterStory(y) - (done * holdLag + extraLag)
          front = Math.max(holds[zoomFrom].index, Math.min(next ? next.index : count - 1, head))
        }
      }
      if (zoomM > 0) {
        const i0 = Math.floor(front)
        const y0 = slatPlacement(i0, layout).y
        const qy = y0 + (slatPlacement(Math.min(count - 1, i0 + 1), layout).y - y0) * (front - i0)
        const from = S0 + qy * k0 * Z
        // Out further where the rows are too wide (the projected years).
        Z += (Math.min(HOLD_ZOOM, fitZoom(front, W, k0)) - Z) * zoomM
        S0 = from + (H / 2 - endLift - from) * zoomM - qy * k0 * Z
      }
      // The projections: the key's scales widen (to +5 °C and their CO₂) on
      // the line that introduces them, and the camera eases over that line
      // to the frame that holds them all (`toFuture` 0..1), staying there.
      const todayStop = zoomHoldAt >= 0 ? holds[zoomHoldAt].stops?.find((st) => st.today) : null
      let wide = false
      let toFuture = 0
      let futureLineU = -1 // 0..1 through the line that introduces them
      if (todayStop) {
        if (done > zoomHoldAt) wide = true
        else if (zoomRun?.stop === todayStop) {
          const at = stopLineAt(todayStop, zoomRun.stopU)
          const last = todayStop.lines.length - 1
          const lineU = at.line < last ? -1 : at.u
          wide = lineU >= 0
          futureLineU = lineU
          toFuture = Math.max(0, Math.min(1, (lineU - FUTURE_FRAME_FROM) / (1 - FUTURE_FRAME_FROM)))
        } else if (zoomRun) wide = zoomRun.floor >= todayStop.index
        if (wide && !(zoomRun?.stop === todayStop)) toFuture = 1
      }
      // That line gets a moment of its own (the first FUTURE_MOMENT_END of
      // it): alone in the middle of the window, the timeline gone. Then the
      // timeline comes back as it was for a beat before the camera moves on.
      if (futureMoment) {
        const momentU = futureLineU / FUTURE_MOMENT_END
        const during = futureLineU >= 0 && momentU < 1
        const fade = during ? Math.max(0, Math.min(1, momentU / FUTURE_MOMENT_EASE, (1 - momentU) / FUTURE_MOMENT_EASE)) : 0
        const ease = fade * fade * (3 - 2 * fade)
        // The words come in once the timeline has faded right out (on a
        // blank page), and go before it comes back.
        futureMoment.classList.toggle('is-shown', ease >= 1)
        // The key and sound button step aside too.
        document.body.classList.toggle('is-future-moment', ease > 0.5)
        futureMoment.classList.toggle('show-second', during && momentU >= FUTURE_MOMENT_SECOND_AT)
        chart.style.opacity = ease > 0 ? String(1 - (1 - FUTURE_MOMENT_DIM) * ease) : ''
      }
      if (toFuture > 0 && futureBox) {
        const b = toFuture * toFuture * (3 - 2 * toFuture)
        const { minX, maxX, minY, maxY } = futureBox
        const top = H * FUTURE_FRAME_TOP
        const avail = H * (1 - FUTURE_FRAME_TOP - FUTURE_FRAME_BOTTOM)
        // Centred across the window, unless that runs into the key (narrow
        // windows): then between the left edge and the key.
        const fit = (across) => Math.min(HOLD_ZOOM, across / ((maxX - minX) * k0), avail / ((maxY - minY) * k0))
        const keyLeft = probing ? W : panel.getBoundingClientRect().left
        let right = W - FIT_MARGIN
        if (W / 2 + ((maxX - minX) * k0 * fit(W - 2 * FIT_MARGIN)) / 2 > keyLeft - FIT_MARGIN) right = keyLeft - FIT_MARGIN
        const Zf = fit(right - FIT_MARGIN)
        const S0f = top + (avail - (maxY - minY) * k0 * Zf) / 2 - minY * k0 * Zf
        const shiftF = (FIT_MARGIN + right) / 2 - W / 2 - ((minX + maxX) / 2 - layout.centerX) * k0 * Zf
        Z += (Zf - Z) * b
        S0 += (S0f - S0) * b
        shiftX += (shiftF - shiftX) * b
      }
      // The scenarios (see LINEUP_STEPS): the rest of the timeline fades,
      // the projected years re-flow into a straight row as the camera frames
      // all five rows, the others fade in; then back the same way.
      // After them the straight row stays, and re-flows into the overview.
      const lineU = (y - switchAt) / (SCENARIO_SPAN * H)
      const stageOn = !!lineup && lineU > 0
      const ease = (r) => (r = Math.max(0, Math.min(1, r))) * r * (3 - 2 * r)
      const stepOf = ([a, b]) => ease((lineU - a) / (b - a))
      const morphNow = Math.min(1, Math.max(0, (y - O) / (OVERVIEW_MORPH * H)))
      const rest = stageOn ? 1 - stepOf(LINEUP_STEPS.restOut) : 1
      const lineM = stageOn ? stepOf(LINEUP_STEPS.lineIn) : 0
      const othersM = stageOn ? stepOf(LINEUP_STEPS.othersIn) - stepOf(LINEUP_STEPS.othersOut) : 0
      chart.style.setProperty('--rest', String(rest))
      if (lineM > 0) {
        // The rows themselves centred across the window, with room either
        // side for the labels on their left: the labels' own width (widest,
        // measured once they've laid out) and their gap.
        if (!lineupLabelsW) lineupLabelsW = Math.max(0, ...lineupRowLabels.map((el) => el.offsetWidth))
        const labelSpace = Math.min(LINEUP_LABEL_SPACE, W * 0.28)
        const labelsW = lineupLabelsW ? lineupLabelsW * scale + LINEUP_LABEL_GAP : labelSpace
        const across = W - 2 * FIT_MARGIN - 2 * labelsW
        const { minX, maxX, top, bottom } = lineup
        const Zl =
          LINEUP_SIZE *
          Math.min(HOLD_ZOOM, across / ((maxX - minX) * k0), (H - 2 * FIT_MARGIN - LINEUP_TITLE_SPACE) / ((bottom - top) * k0))
        const S0l = (H + LINEUP_TITLE_SPACE) / 2 - ((top + bottom) / 2) * k0 * Zl
        const shiftL = -((minX + maxX) / 2 - layout.centerX) * k0 * Zl
        Z += (Zl - Z) * lineM
        S0 += (S0l - S0) * lineM
        shiftX += (shiftL - shiftX) * lineM
      }
      chart.classList.toggle('is-lineup', lineM > 0)
      if (lineM > 0 && morphNow === 0) drawLineup(lineM)
      if (lineupOthers) lineupOthers.style.opacity = String(othersM)
      if (lineupLabels) {
        lineupLabels.style.opacity = String(othersM)
        lineupLabels.style.visibility = othersM > 0 ? 'visible' : 'hidden'
        if (othersM > 0 && !probing) {
          const stickyTopNow = sticky.getBoundingClientRect().top
          const toX = (cx) => W / 2 + shiftX + (cx - layout.centerX) * k0 * Z
          const toY = (cy) => S0 + cy * k0 * Z
          const rowsLeft = toX(lineup.minX)
          // Half a tile across on screen: where the values' markers sit in from the rows' ends.
          lineupLabels.style.setProperty('--tile-half', `${(SLAT_WIDTH / 2) * k0 * Z / scale}px`)
          // (The page's zoom, so its lines can stay 1 screen px at any width.)
          lineupLabels.style.setProperty('--page-zoom', String(scale))
          lineup.rows.forEach((row, r) => {
            const el = lineupRowLabels[r]
            el.style.left = `${(rowsLeft - LINEUP_LABEL_GAP) / scale}px`
            el.style.top = `${(toY(row.y) - stickyTopNow) / scale}px`
            if (row.past2) {
              lineupMarks[r].style.left = `${toX(row.past2.x) / scale}px`
              lineupMarks[r].style.top = `${(toY(row.past2.top) - stickyTopNow) / scale}px`
            }
            const [start, end] = [lineupValues[2 * r], lineupValues[2 * r + 1]]
            start.style.left = `${toX(lineup.minX) / scale}px`
            start.style.top = `${(toY(row.startBottom) - stickyTopNow) / scale}px`
            end.style.left = `${toX(lineup.maxX) / scale}px`
            end.style.top = `${(toY(row.endBottom) - stickyTopNow) / scale}px`
          })
          // Centred over the rows.
          lineupTitle.style.left = `${(rowsLeft + toX(lineup.maxX)) / 2 / scale}px`
          lineupTitle.style.top = `${(toY(lineup.top) - LINEUP_TITLE_GAP - stickyTopNow) / scale}px`
        }
      }
      const F = O + (OVERVIEW_MORPH + OVERVIEW_HOLD) * H // page moves on
      const morph = Math.min(1, Math.max(0, (y - O) / (OVERVIEW_MORPH * H)))
      let overviewTop = 0 // screen y of the overview's top, once settled
      if (morph > 0) {
        const fit = fitOverview(W, H, k0, scale)
        const m = morph * morph * (3 - 2 * morph)
        // Keep the last year on a straight path across the screen while the
        // zoom eases out, so it never leaves the window.
        const anchorY = (lineM > 0 ? linePoses.at(-1) : snakePoses[count - 1]).y
        const anchorFrom = S0 + anchorY * k0 * Z
        const anchorTo = fit.screenTop + (anchorY - fit.top) * fit.fitK
        // (From the straight row the camera zooms out early, so the layout shows.)
        const mc = lineM > 0 ? ease(morph / LINE_TO_OVERVIEW_CAMERA) : m
        Z *= (fit.Z / Z) ** mc
        S0 = anchorFrom + (anchorTo - anchorFrom) * mc - anchorY * k0 * Z
        // The chart's centre line sits mid-page; slide it to the overview's box.
        shiftX += (fit.centerX - W / 2 - shiftX) * mc
        drawMorph(morph, lineM > 0)
        // (From the straight row they wait for the measured years to finish.)
        const labelsFrom = lineM > 0 ? 0.92 : 0.75
        const labelsOpacity = String(Math.max(0, (morph - labelsFrom) / (1 - labelsFrom)))
        overviewLabels.style.opacity = labelsOpacity
        overviewBand.style.opacity = labelsOpacity
        overviewLegend.style.opacity = labelsOpacity
        overviewTitle.style.opacity = labelsOpacity
        overviewTop = fit.screenTop
      } else {
        overviewLegend.style.opacity = '0'
        overviewTitle.style.opacity = '0'
      }
      chart.classList.toggle('is-overview', morph > 0)
      const extrasOpacity = Math.max(0, 1 - morph / 0.2)
      for (const el of snakeExtras) el.style.opacity = String(extrasOpacity * rest)

      // Past the end of the track the page (and chart) scroll on normally.
      S0 -= Math.max(0, y - F)

      sticky.style.height = `${H / scale}px`
      // (Probing a scroll without going there leaves the page's layout
      // alone: it's the same throughout.)
      if (probeY == null) {
        track.style.height = `${(H + Math.max(0, F - pinAt) + notePause + holdSpanTotal) / scale}px`
        // Hold the chart fixed to the window for the whole track rather than
        // letting the page scroll it and moving it back a frame later (which
        // flickers near the top). Past the track's end it scrolls off normally.
        const fixed = scrollY < pinAt + track.offsetHeight * scale - H
        sticky.style.position = fixed ? 'fixed' : ''
        sticky.style.top = fixed ? '0' : ''
        sticky.style.width = fixed ? `${track.offsetWidth}px` : ''
        // The floating hint goes once the story's done (the sources).
        scrollHint?.classList.toggle('is-away', !fixed)
      }
      const stickyTop = probing ? 0 : sticky.getBoundingClientRect().top
      const release = Math.min(1, Math.max(0, (scrollY - N - notePause) / (INTRO_RELEASE * H)))
      const liftNow = lift * moveEased * (1 - release * release * (3 - 2 * release))
      chart.style.transform = `translate(${shiftX / k0}px, ${(S0 - liftNow - stickyTop) / k0}px) scale(${Z})`
      // One screen caption px in chart units at the current zoom, so text in
      // the chart can match the captions' size.
      chart.style.setProperty('--caption-px', String(1 / (layout.scale * Z)))
      if (morph > 0 && !probing) {
        const scrolledOn = Math.max(0, y - F)
        const legendY = overviewTop - OVERVIEW_LEGEND_GAP - overviewLegend.offsetHeight * scale - scrolledOn
        overviewLegend.style.top = `${(legendY - stickyTop) / scale}px`
        const titleY = legendY - OVERVIEW_TITLE_GAP
        overviewTitle.style.top = `${(titleY - stickyTop) / scale}px`
      }

      // Timeline: the first year is already in. Every
      // other slat flips in when it rises up to the reveal line on screen, so
      // a row appears as you reach it. Near the end the line slides down so
      // the last rows still finish.
      const finish = phase === 'after' ? Math.min(1, (y - B) / Math.max(1, E - B)) : 0
      const revealAt = REVEAL_LINE + (1 - REVEAL_LINE) * finish ** 6
      const revealY = (H * revealAt - S0v) / (k0 * Zv)
      const screenHead = indexAtY(revealY, layout, REVEAL_LEAD)
      const storyHeld = hasStory && phase !== 'after'
      let scrollHead
      if (y <= 0) scrollHead = 0
      else if (y >= E) scrollHead = count + FLIP_SPAN
      else if (noteHeld) scrollHead = Math.min(noteHead, Math.max(introCount, screenHead))
      else if (storyHeld) scrollHead = Math.min(zeroHead, screenHead - noteLagNow)
      // After the pause the wave starts fresh from the year after the zero.
      else if (hasStory) scrollHead = screenHead - noteLag - FLIP_SPAN + 1
      else scrollHead = screenHead - noteLag
      // Up to the source hold the wave stops at 1849; after it, it restarts.
      if (holds.length && phase === 'after' && y < E) {
        // Past the last hold the lag eases back out, so the last year still lands
        // on time instead of the last slats all flipping in at once.
        const easeOut = done === holds.length ? Math.min(1, (y - lastHoldAt) / Math.max(1, E - lastHoldAt)) : 0
        // All the lag built up behind the screen (the intro hold's, the
        // story's restart and each hold's) eases out together.
        scrollHead -= (done * holdLag + extraLag) * (1 - easeOut)
        scrollHead += (noteLag + FLIP_SPAN - 1) * easeOut
        if (held?.advance) {
          const u = Math.min(1, holdU / REFERENCE_LAYOUT)
          scrollHead += held.advance * u * u * (3 - 2 * u)
        }
        if (next) scrollHead = Math.min(next.index + FLIP_SPAN, scrollHead)
        // A zooming hold's run takes the wave to the end; past it, all in.
        if (zoomRun) scrollHead = zoomRun.head
        if (zoomHoldAt >= 0 && done > zoomHoldAt) scrollHead = count + FLIP_SPAN
      }

      // Source captions, under the held 1849, one sentence at a time.
      if (endCaptions) {
        const on = endU >= 0 && endU < 1
        const line = on ? Math.floor((endU - HOLD_LINE_LEAD) / ((1 - HOLD_LINE_LEAD) / endLines.length)) : -1
        endCaptions.querySelectorAll('.story-caption').forEach((p, j) => p.classList.toggle('is-shown', j === line))
        if (on && !probing) {
          const bottom = faces[count - 1].getBoundingClientRect().bottom
          endCaptions.style.top = `${(bottom - stickyTop) / scale}px`
          // Centred, unless that runs under the key: then from the window's
          // left edge, stopping short of the key.
          endCaptions.classList.remove('is-clear-key')
          endCaptions.style.maxWidth = ''
          endCaptions.style.left = ''
          const box = endCaptions.getBoundingClientRect()
          const key = panel.getBoundingClientRect()
          if (panel.classList.contains('is-visible') && box.right > key.left - 16 && box.bottom > key.top) {
            endCaptions.classList.add('is-clear-key')
            endCaptions.style.left = `${FIT_MARGIN / scale}px`
            endCaptions.style.maxWidth = `${(key.left - 2 * FIT_MARGIN) / scale}px`
          }
          endCaptions.querySelectorAll('.story-caption').forEach((c) => {
            if (c.classList.contains('is-shown') && !endCaptions.classList.contains('is-clear-key')) fitToLines(c, scale)
            else c.style.width = ''
          })
        }
      }

      // Captions beside a slat sit as far from it as the Foote note does from
      // 1900 (the band's pad past the slat at that zoom, then 14 screen px of
      // the captions' own), whatever the zoom.
      const captionGap = (HIGHLIGHT_WIDTH / 2 - BASE_THICKNESS / 2) * k0 * HOLD_ZOOM + 14 * scale
      // A run stop's caption: beside its slat, its sentences sharing the stop.
      holds
        .flatMap((hold) => hold.stops ?? [])
        .forEach((stop, k) => {
          const el = stopCaptions[k]
          const on = zoomRun?.stop === stop
          const line = on
            ? stopLineAt(stop, zoomRun.stopU).line
            : -1
          el.querySelectorAll('.story-caption').forEach((p, j) => p.classList.toggle('is-shown', j === line))
          if (on && !probing) {
            // Wrapping to fit the window on the right; left of the slat
            // (right-aligned) if there's too little room there.
            // In a straight row it goes ahead of the wave, where the row is
            // still empty; in a bend, inside the curve (toward the middle of
            // the timeline), clear of the slats before it, which lean out
            // past it there. It wraps to fit the window; in a bend, it goes on
            // the other side if this one has too little room.
            const { row, step } = locate(stop.index, layout)
            // (Early in a bend, inside it is still the row's own slats: there
            // it goes ahead, as in a straight row.)
            const bend = step - row.straight >= (row.len - row.straight) / 2
            const own = faces[stop.index].getBoundingClientRect()
            const half = el.getBoundingClientRect().height / 2
            const mid = (own.top + own.bottom) / 2
            const box = { left: own.left, right: own.right }
            if (bend) {
              for (let i = Math.max(0, stop.index - 8); i < stop.index; i++) {
                const r = faces[i].getBoundingClientRect()
                if (r.bottom < mid - half || r.top > mid + half) continue
                box.left = Math.min(box.left, r.left)
                box.right = Math.max(box.right, r.right)
              }
            }
            const roomRight = W - (box.right + captionGap) - STOP_CAPTION_MARGIN
            const roomLeft = box.left - captionGap - STOP_CAPTION_MARGIN
            let left = bend ? row.goingRight : !row.goingRight
            // (A straight row's other side is its earlier slats, so it stays.)
            if (bend && (left ? roomLeft : roomRight) < STOP_CAPTION_MIN && (left ? roomRight : roomLeft) > (left ? roomLeft : roomRight)) left = !left
            if (stop.below) {
              // Below its row, centred in the window like the timeline.
              el.classList.remove('is-beside', 'is-left')
              el.classList.add('is-below')
              el.style.maxWidth = `${Math.min(STOP_CAPTION_BELOW_MAX, (W - 2 * STOP_CAPTION_MARGIN) / scale)}px`
              el.style.left = `${W / 2 / scale}px`
              el.style.top = `${(own.bottom + captionGap - stickyTop) / scale}px`
              el.querySelectorAll('.story-caption.is-shown').forEach((c) => fitToLines(c, scale))
              return
            }
            el.classList.toggle('is-beside', !left)
            el.classList.toggle('is-left', left)
            el.style.maxWidth = `${Math.min(STOP_CAPTION_MAX, Math.max(0, left ? roomLeft : roomRight) / scale)}px`
            el.style.left = `${(left ? box.left - captionGap : box.right + captionGap) / scale}px`
            el.style.top = `${(mid - stickyTop) / scale}px`
          }
        })
      holds.forEach((hold, k) => {
        const el = holdCaptions[k]
        const on = held === hold
        // Between any lead and trail, the sentences share the hold.
        const lead = (hold.lead ?? 0) / holdSpan(hold)
        const trail = (hold.trail ?? 0) / holdSpan(hold)
        const u = (holdU - lead) / (1 - lead - trail)
        const line = on && u >= 0 && u < 1 && hold.lines.length ? Math.floor((u - HOLD_LINE_LEAD) / ((1 - HOLD_LINE_LEAD) / hold.lines.length)) : -1
        el.querySelectorAll('.story-caption').forEach((p, j) => p.classList.toggle('is-shown', j === line))
        if (probing) {
          // (Placed once it's done.)
        } else if (on && hold.left) {
          // Left of the slat, centred on it.
          const box = faces[hold.index].getBoundingClientRect()
          // The box is wider than its wrapped lines; line up the longest
          // line's end, not the box's, with the gap.
          const shown = el.querySelector('.story-caption.is-shown') ?? el.querySelector('.story-caption')
          const range = document.createRange()
          range.selectNodeContents(shown)
          const lineEnd = Math.max(...[...range.getClientRects()].map((r) => r.right))
          const slack = Number.isFinite(lineEnd) ? shown.getBoundingClientRect().right - lineEnd : 0
          el.style.left = `${(box.left - captionGap + slack) / scale}px`
          el.style.top = `${((box.top + box.bottom) / 2 - stickyTop) / scale}px`
        } else if (on && hold.zoomIn) {
          // Beside the slat, centred on it.
          const box = faces[hold.index].getBoundingClientRect()
          el.style.left = `${(box.right + captionGap) / scale}px`
          el.style.top = `${((box.top + box.bottom) / 2 - stickyTop) / scale}px`
        } else if (on) {
          const bottom = faces[hold.index].getBoundingClientRect().bottom
          el.style.top = `${(bottom - stickyTop) / scale}px`
        }
      })

      // Intro notes, one at a time from the first scroll, while the snake
      // holds on the first year; the 0 °C rectangle comes in with the last.
      const noteU = scrollY / Math.max(1, N + notePause)
      const introLine =
        hasYearNote && introMove >= 1 && noteU < YEAR_NOTE_UNTIL
          ? Math.floor((noteU / YEAR_NOTE_UNTIL) * introNotes.length)
          : -1
      introNotes.forEach((p, j) => p.classList.toggle('is-shown', j === introLine))
      chart.classList.toggle('show-intro-reference', introLine === 2)
      // The 1850–1900 average tile and its caption, from the reference hold on.
      const averageAt = holds.findIndex((h) => h.average)
      const averageU = averageAt < 0 ? -1 : done > averageAt ? 1 : held === holds[averageAt] ? holdU : -1
      chart.classList.toggle('show-average-tile', averageU >= AVERAGE_TILE_AT)
      chart.classList.toggle('show-average-text', averageU >= AVERAGE_TEXT_AT)
      chart.classList.toggle('hide-reference-labels', averageU >= REFERENCE_LABELS_OUT_AT)
      const inReference = held === holds[averageAt]
      chart.classList.toggle('show-foote', inReference && holdU >= FOOTE_AT && holdU < ARRHENIUS_AT)
      chart.classList.toggle('show-arrhenius', inReference && holdU >= ARRHENIUS_AT)
      chart.classList.toggle('show-intro-scale', introLine === 1 || introLine === 2)
      chart.classList.toggle('show-intro-co2', introLine === 3)
      chart.classList.toggle('show-intro-co2-reference', introLine === 4)
      // The first year's label ("1000 → · −9.26 ppm") waits until the intro
      // notes are done and the timeline starts.
      chart.classList.toggle('is-intro', noteHeld)

      // Captions below the snake during the pause.
      const pauseU = (y - A) / (B0 - A)
      if (captions) {
        // One beat at a time: temperature, then CO₂, then "it stayed…".
        captions.classList.toggle('show-1', phase === 'pause' && pauseU >= CAPTION_1_AT && pauseU < CO2_AT)
        captions.classList.toggle('show-co2', phase === 'pause' && pauseU >= CO2_AT && pauseU < CAPTION_2_AT)
        captions.classList.toggle('show-2', phase === 'pause' && pauseU >= CAPTION_2_AT)
        // The year's box and temperature note show only for the temperature
        // beat; the CO₂ beat swaps them for its measure and dims the rest.
        chart.classList.toggle('show-co2', phase === 'pause' && pauseU >= CO2_AT && pauseU < CAPTION_2_AT)
        chart.classList.toggle('hide-zero-ring', !(phase === 'pause' && pauseU < CO2_AT))
        // Just under the zero year's own label.
        const noteBottom = zeroNote && !probing ? zeroNote.getBoundingClientRect().bottom : S0
        captions.style.top = `${(noteBottom - stickyTop) / scale}px`
      }

      const passed = phase === 'after' && done > 0 ? holds[done - 1] : null
      const landed = []
      const lifted = []
      let newest = 0
      for (let i = 0; i < count; i++) {
        let t
        if (hasYearNote && i <= yearNoteIndex && !noteHeld) t = 1
        else if (hasYearNote && i > yearNoteIndex && noteHeld) t = 0
        else if (hasStory && i <= zeroIndex && !storyHeld) t = 1
        else if (hasStory && i > zeroIndex && storyHeld) t = 0
        else if (zoomRun && i > zoomRun.cap) t = 0 // a zooming hold's run goes on past it, to its stops
        else if (next && i > next.index && !zoomRun) t = 0
        else {
          const fromScroll = (scrollHead - i) / FLIP_SPAN
          const fromIntro = i < introCount ? 1 : 0
          // Past a hold the wave restarts just after its slat; everything up
          // to that slat stays in instead of flipping in again.
          const keptTo = zoomRun ? zoomRun.floor : passed?.index
          const fromHold = keptTo != null && i <= keptTo ? 1 : 0
          t = Math.max(fromScroll, fromIntro, fromHold)
        }
        t = Math.min(1, Math.max(0, t))
        if (t > 0) newest = i
        if (t === applied[i]) continue
        if (applied[i] >= 0 && applied[i] < NOTE_AT && t >= NOTE_AT) landed.push(notePositions[i])
        if (applied[i] >= NOTE_AT && t < NOTE_AT) lifted.unshift(notePositions[i])
        applied[i] = t
        if (probing) continue // (drawn properly once it's done)
        const face = faces[i]
        // While the page speeds ahead by itself, slats fade in through the
        // start of their flip instead of appearing edge-on: at the run's slow
        // start the wave front barely moves, and an edge-on sliver would sit
        // there frozen.
        face.style.opacity = t <= 0 ? '0' : skipping ? String(Math.min(1, Math.max(0, (t - SKIP_FADE_FROM) / SKIP_FADE_SPAN))) : '1'
        face.style.transform = reduceMotion.matches ? 'none' : `rotateY(${flipAngle(t)}deg)`
      }
      if (!probing) {
        playNotes(landed)
        playNotes(lifted, { reverse: true })
      }
      lastNewest = newest
      // Year labels and notes appear once their slat has flipped in.
      for (const [el, i] of revealed) el.classList.toggle('is-reached', applied[i] >= NOTE_AT)

      drawKey(newest, wide)
      // The panel stays out of the opening screen and fades in once you scroll,
      // then leaves as the final overview settles.
      // The key waits until the intro is over and the timeline starts.
      panel.classList.toggle('is-visible', !noteHeld && morph < OVERVIEW_KEY_HIDE_AT && !stageOn)

      // Scrolling on past the end of the story speeds the page ahead.
      if (!probing && !gliding && !skipping && skip && lastScrollY < skip.from && scrollY >= skip.from && scrollY < skip.to) {
        startSkip(scrollY, skip.zoomed, skip.to)
      }
      lastScrollY = scrollY

      // Keep drawing while the intro move is under way.
      if (introMove !== target && !probing) {
        lastLiveAt = performance.now()
        frame = requestAnimationFrame(update)
      }
    }

    // Scroll the page by itself in two parts: a quick zoom out (`from` to
    // `zoomed`, SKIP_ZOOM_MS, a plain ease), then the run down the timeline
    // (`zoomed` to `to`, SKIP_MS): a cubic ease in, then a long power-6
    // settle, joined at 40% of the time with matching speed. A stronger ease
    // in would leave the next slat frozen edge-on mid-flip while the page
    // barely moves. Scrolling yourself stops it (see onWheel).
    // Ease in with power a until time s (reaching v), out with power b after,
    // where v is chosen so the speed matches at s.
    const [a, b, s] = [3, 6, 0.4]
    const v = (b * s) / (a * (1 - s) + b * s)
    const runEase = (u) => (u < s ? v * (u / s) ** a : 1 - (1 - v) * ((1 - u) / (1 - s)) ** b)

    function startSkip(from, zoomed, to) {
      const start = performance.now()
      const zoomMs = reduceMotion.matches ? 1 : SKIP_ZOOM_MS
      const runMs = reduceMotion.matches ? 1 : SKIP_MS
      const step = (now) => {
        const t = now - start
        let pos
        if (t < zoomMs) {
          const u = t / zoomMs
          pos = from + (zoomed - from) * (u * u * (3 - 2 * u))
        } else {
          const u = Math.min(1, (t - zoomMs) / runMs)
          const e = runEase(u)
          pos = zoomed + (to - zoomed) * e
        }
        window.scrollTo(0, pos)
        skipping = t < zoomMs + runMs ? requestAnimationFrame(step) : 0
        if (!skipping) endSkip()
      }
      skipping = requestAnimationFrame(step)
      skipStartedAt = start
    }

    // Landed or stopped: redraw every slat so none is left part-faded.
    function endSkip() {
      cancelAnimationFrame(skipping)
      skipping = 0
      applied.fill(-1)
      schedule()
    }

    // Your own scrolling stops the speed-ahead and hands the page back, but
    // only a deliberate scroll: a new gesture (after a pause in wheel events,
    // so the trackpad momentum from the scroll that started it doesn't
    // count), begun once the run has been going SKIP_GRACE_MS, that adds up
    // to at least SKIP_ABORT_PX.
    let skipStartedAt = 0
    let lastWheel = { at: 0 }
    let gesture = { startedAt: 0, total: 0 }
    const onWheel = (event) => {
      const now = performance.now()
      if (now - lastWheel.at > SKIP_GESTURE_GAP_MS) gesture = { startedAt: now, total: 0 }
      lastWheel = { at: now }
      gesture.total += Math.abs(event.deltaY)
      if (skipping && gesture.startedAt - skipStartedAt > SKIP_GRACE_MS && gesture.total > SKIP_ABORT_PX) endSkip()
      if (gliding) endGlide()
    }
    // Story beats for the arrow keys: the scroll where each caption, note
    // or scene first shows. Found by running the story through (as for the
    // story toggle: no sound, no speed-ahead, nothing painted in between),
    // the first time they're needed and again after a resize.
    let beats = null
    let tilesAt = null // the newest year in at each BEAT_STEP of scroll (for the glide's pace)
    const storyState = () => {
      // What's showing, as a list of tokens.
      return [
        ...[...introNotes, ...sticky.querySelectorAll('.story-caption')].flatMap((p, j) => (p.classList.contains('is-shown') ? [`c${j}`] : [])),
        ...(captions?.className.match(/show-\S+/g) ?? []),
        ...(chart.className.match(/show-(?!intro-reference)[\w-]+/g) ?? []),
        ...(futureMoment?.classList.contains('is-shown') ? [`moment${futureMoment.classList.contains('show-second') ? 2 : 1}`] : []),
        ...(lineupLabels?.style.opacity === '1' ? ['lineup'] : []),
        ...(overviewLegend.style.opacity === '1' ? ['overview'] : []),
      ].join(' ')
    }
    // A beat is where something new shows (not just where something goes).
    const isNew = (state, prev) => {
      const had = new Set(prev.split(' '))
      return state !== prev && state.split(' ').some((t) => t && !had.has(t))
    }
    // The scan runs in slices in the background once the page has loaded
    // (each restoring the page before it's drawn, so nothing shows), or all
    // at once if a key is pressed before it's done.
    let scan = null // { y, prev, found, max } while under way
    const BEAT_STEP = 24 // px of scroll between looks
    const BEAT_MIN_GAP = 0.3
// The scan waits for the page to have been still this long.
const SCAN_STILL_MS = 600 // window heights: beats closer than this are one
    const scanBeats = (budgetMs) => {
      if (beats) return
      const t0 = performance.now()
      // (No transitions meanwhile: a layout read part-way would otherwise set
      // them off toward a probed state, and they'd play out on screen.)
      document.documentElement.classList.add('is-probing')
      const keepIntro = [introMove, introMoveTime]
      const keepLastY = lastScrollY
      const at = (y) => {
        probeY = y
        update()
        return storyState()
      }
      probing = true
      probePinAt = null
      probeW = null
      if (!scan) {
        const max = document.documentElement.scrollHeight - window.innerHeight
        scan = { y: BEAT_STEP, prev: at(0), found: [0], tiles: [lastNewest], max }
      }
      const { found, max } = scan
      while (scan.y <= max && performance.now() - t0 < budgetMs) {
        const y = scan.y
        const state = at(y)
        scan.tiles.push(lastNewest)
        if (isNew(state, scan.prev)) {
          // Narrowed down to the pixel where it changes.
          let [lo, hi] = [y - BEAT_STEP, y]
          while (hi - lo > 1) {
            const mid = Math.floor((lo + hi) / 2)
            if (at(mid) === state) hi = mid
            else lo = mid
          }
          // (Two close together, as the line into the projections' moment and
          // the moment: the later. The top, the title, is always one, however
          // soon after it the first note shows.)
          if (found.length === 1 || hi - found.at(-1) > window.innerHeight * BEAT_MIN_GAP) found.push(hi)
          else found[found.length - 1] = hi
        }
        scan.prev = state
        scan.y += BEAT_STEP
      }
      if (scan.y > max) {
        found.push(max)
        beats = found
        tilesAt = scan.tiles
        scan = null
      }
      probeY = null
      probePinAt = null
      probeW = null
      lastScrollY = keepLastY
      probing = false
      ;[introMove, introMoveTime] = keepIntro
      applied.fill(-1)
      update()
      // Its styles worked out as they were, before transitions are back on.
      void document.documentElement.offsetHeight
      document.documentElement.classList.remove('is-probing')
    }
    let scanTimer = 0
    const scanLater = (delay = 30) => {
      clearTimeout(scanTimer)
      scanTimer = setTimeout(() => {
        if (storyOffRef.current || beats) return
        // (Not while the page is moving, by your scrolling or by itself, as
        // the title's slide away: each slice would stall a frame of it.)
        if (skipping || gliding || performance.now() - lastLiveAt < SCAN_STILL_MS) return scanLater(200)
        scanBeats(12)
        if (!beats) scanLater()
      }, delay)
    }
    const resetBeats = () => {
      beats = null
      scan = null
      scanLater(800)
    }

    // Gliding the page to a beat, eased, longer the further it goes; your
    // own scrolling, a click or a tap stops it.
    let gliding = 0
    let glideTo = null
    const endGlide = () => {
      cancelAnimationFrame(gliding)
      clearTimeout(scanTimer)
      gliding = 0
      glideTo = null
    }
    // Its pace: so much time per window height of scroll, and so much per
    // tile that flips in on the way, so where the tiles lay out they come
    // at a steady rate rather than all in a rush.
    const glide = (to) => {
      endGlide()
      const from = window.scrollY
      const H = window.innerHeight
      // The time it takes to each point on the way (ys, at), from `from`.
      const ys = [from]
      const at = [0]
      const tileAt = (y) => {
        if (!tilesAt) return 0
        const k = Math.max(0, Math.min(tilesAt.length - 1, y / BEAT_STEP))
        const k0 = Math.floor(k)
        const k1 = Math.min(tilesAt.length - 1, k0 + 1)
        return tilesAt[k0] + (tilesAt[k1] - tilesAt[k0]) * (k - k0)
      }
      const dir = Math.sign(to - from)
      for (let y = from; dir * (to - y) > 0; ) {
        const next = dir > 0 ? Math.min(to, (Math.floor(y / BEAT_STEP) + 1) * BEAT_STEP) : Math.max(to, (Math.ceil(y / BEAT_STEP) - 1) * BEAT_STEP)
        const cost = (Math.abs(next - y) / H) * GLIDE_PER_SCREEN_MS + Math.abs(tileAt(next) - tileAt(y)) * GLIDE_PER_TILE_MS
        ys.push(next)
        at.push(at.at(-1) + cost)
        y = next
      }
      if (ys.length < 2) return
      const total = at.at(-1)
      // (A tiny one, as from the title to the first note, is quick.)
      const base = GLIDE_BASE_MS * Math.min(1, Math.abs(to - from) / H / 0.3)
      const ms = reduceMotion.matches ? 1 : Math.min(GLIDE_MAX_MS, base + total)
      // Easing in and out over its first and last GLIDE_RAMP, steady between.
      const r = GLIDE_RAMP
      const ease = (u) => (u < r ? (u * u) / (2 * r * (1 - r)) : u > 1 - r ? 1 - ((1 - u) * (1 - u)) / (2 * r * (1 - r)) : (u - r / 2) / (1 - r))
      const start = performance.now()
      glideTo = to
      let j = 0
      const step = (now) => {
        const u = Math.min(1, (now - start) / ms)
        const t = ease(u) * total
        while (j < at.length - 2 && at[j + 1] < t) j++
        const span = at[j + 1] - at[j]
        const y = span > 0 ? ys[j] + (ys[j + 1] - ys[j]) * Math.min(1, (t - at[j]) / span) : ys[j + 1] ?? to
        window.scrollTo(0, u < 1 ? y : to)
        if (u < 1) gliding = requestAnimationFrame(step)
        else endGlide()
      }
      gliding = requestAnimationFrame(step)
    }
    const stepStory = (dir) => {
      // Mid-run (the speed-ahead or a glide), another press the same way
      // waits for it to land (it doesn't add up to two ahead); the other way
      // turns it back.
      if (skipping && dir > 0) return
      if (skipping) endSkip()
      if (!beats) scanBeats(Infinity)
      const here = window.scrollY
      if (gliding && Math.sign(glideTo - here) === dir) return
      const to = dir > 0 ? beats.find((b) => b > here + 0.5) : beats.findLast((b) => b < here - 0.5)
      if (to == null) return
      // On into the long stretch the story already runs by itself (after
      // "many, many years"): that same run, with its own pace and easing.
      if (dir > 0 && skip && here < skip.zoomed && Math.abs(to - skip.to) < window.innerHeight * BEAT_MIN_GAP) {
        endGlide()
        startSkip(here, skip.zoomed, skip.to)
        return
      }
      glide(to)
    }

    const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '])
    const onKey = (event) => {
      if (skipping && SCROLL_KEYS.has(event.key)) endSkip()
      if (gliding && SCROLL_KEYS.has(event.key)) endGlide()
      if ((event.key === 'ArrowRight' || event.key === 'ArrowLeft') && !storyOffRef.current) {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
        if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) return
        event.preventDefault()
        stepStory(event.key === 'ArrowRight' ? 1 : -1)
      }
    }
    const onGrab = () => {
      if (skipping) endSkip()
      if (gliding) endGlide()
    }

    const schedule = () => {
      lastLiveAt = performance.now()
      if (!frame) frame = requestAnimationFrame(update)
    }

    // Switching the story on or off keeps the same year in: story off scrolls
    // straight to it; story on finds the first scroll in the story that has
    // it in (the year in is never fewer as you scroll on).
    modeRef.current = {
      setStoryOff(off) {
        if (skipping) endSkip()
        if (gliding) endGlide()
        resetBeats()
        const target = lastNewest
        storyOffRef.current = off
        applied.fill(-1)
        document.body.classList.toggle('is-story-off', off)
        document.documentElement.classList.add('is-probing')
        probing = true
        update() // (the track's new length)
        let to
        if (off) {
          to = freeScrollFor(Math.min(target, count - 1), layout.scale * scaleRef.current)
        } else {
          let [lo, hi] = [0, document.documentElement.scrollHeight - window.innerHeight]
          for (let n = 0; n < 30 && hi - lo > 1; n++) {
            const mid = (lo + hi) / 2
            window.scrollTo(0, mid)
            update()
            if (lastNewest >= target) hi = mid
            else lo = mid
          }
          to = hi
        }
        window.scrollTo(0, to)
        lastScrollY = to
        probing = false
        applied.fill(-1)
        update()
        void document.documentElement.offsetHeight
        document.documentElement.classList.remove('is-probing')
      },
    }
    document.body.classList.toggle('is-story-off', !!storyOffRef.current)

    update()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    const onResize = () => resetBeats()
    scanLater(1500)
    window.addEventListener('resize', onResize)
    window.addEventListener('wheel', onWheel, { passive: true })
    window.addEventListener('keydown', onKey)
    window.addEventListener('touchstart', onGrab, { passive: true })
    window.addEventListener('mousedown', onGrab)
    const onMotionPreferenceChange = () => {
      applied.fill(-1)
      schedule()
    }
    reduceMotion.addEventListener('change', onMotionPreferenceChange)
    return () => {
      cancelAnimationFrame(frame)
      cancelAnimationFrame(skipping)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', onResize)
      cancelAnimationFrame(gliding)
      clearTimeout(scanTimer)
      window.removeEventListener('touchstart', onGrab)
      window.removeEventListener('mousedown', onGrab)
      reduceMotion.removeEventListener('change', onMotionPreferenceChange)
      document.body.classList.remove('is-future-moment')
      modeRef.current = null
    }
  }, [
    data,
    trackRef,
    stickyRef,
    chartRef,
    panelRef,
    captionsRef,
    scaleRef,
    layout,
    notePositions,
    years,
    zeroIndex,
    yearNoteIndex,
    holds,
    endLines,
    lineup,
    storyOffRef,
    modeRef,
  ])
}

/**
 * Every scenario's projected years as a straight row, stacked from the
 * lowest emissions to the highest, centred where the projected years are in
 * the snake. Poses in chart units (as slatPose gives them).
 */
function buildLineup(data, layout, scenarios, projectionsFor, defaultScenario) {
  const first = observedCount(data)
  if (first >= data.length) return null
  let [minX, maxX, minY, maxY] = [Infinity, -Infinity, Infinity, -Infinity]
  for (let i = first; i < data.length; i++) {
    for (const [x, y] of slatCorners(data, i, layout)) {
      ;[minX, maxX, minY, maxY] = [Math.min(minX, x), Math.max(maxX, x), Math.min(minY, y), Math.max(maxY, y)]
    }
  }
  const series = scenarios.map((sc) => ({ ...sc, data: projectionsFor(sc.id) }))
  const thick = series.map((sc) => Math.max(...sc.data.map((d) => thickness(d.co2Change))))
  const n = series[0].data.length
  const width = (n - 1) * SLAT_PITCH + SLAT_WIDTH
  const height = thick.reduce((a, b) => a + b, 0) + LINEUP_GAP * (series.length - 1)
  const [cx, cy] = [(minX + maxX) / 2, (minY + maxY) / 2]
  const x0 = cx - width / 2 + SLAT_WIDTH / 2 // first slat's centre
  let top = cy - height / 2
  const rows = series.map((sc, r) => {
    const y = top + thick[r] / 2
    top += thick[r] + LINEUP_GAP
    const poses = sc.data.map((_, j) => ({ x: x0 + j * SLAT_PITCH, y, rotation: 0, points: canonicalPoints(slatPoints(sc.data, j, null)) }))
    const past2 = sc.data.findIndex((d) => d.tempChange >= 2)
    return {
      ...sc,
      y,
      rowBottom: y + thick[r] / 2,
      // Where each end's tile stops below the row (they taper).
      startBottom: y + thickness(sc.data[0].co2Change) / 2,
      endBottom: y + thickness(sc.data.at(-1).co2Change) / 2,
      poses,
      slats: sc.data.map((d, j) => ({
        year: d.year,
        fill: tempToColor(d.tempChange),
        points: poses[j].points.map(([px, py]) => `${(poses[j].x + px).toFixed(2)},${(y + py).toFixed(2)}`).join(' '),
      })),
      last: sc.data.at(-1),
      past2: past2 < 0 ? null : { ...sc.data[past2], index: past2, x: poses[past2].x, top: y - thickness(sc.data[past2].co2Change) / 2 },
    }
  })
  return {
    first,
    rows,
    current: rows.find((row) => row.id === defaultScenario),
    minX: x0 - SLAT_WIDTH / 2,
    maxX: x0 - SLAT_WIDTH / 2 + width,
    top: cy - height / 2,
    bottom: cy + height / 2,
  }
}

/** The scenario rows' title and labels (placed as the page scrolls). */
/** A label pill's colours for a tile at this temperature, or grey (as in the final view). */
function pillStyle(temp) {
  // (null: the neutral grey pill, as for Today in the final view.)
  const { pill, text } = pillColors(temp == null ? TODAY_PILL_GREY : tempToColor(temp))
  return { background: pill, color: text }
}

function LineupLabels({ lineup }) {
  return (
    <div className="lineup-labels" aria-hidden="true">
      {/* The title, with the colour scale under it (as in the final view). */}
      <div className="lineup-title">
        <p>
          {lineup.rows[0].data[0].year}–{lineup.rows[0].last.year} under each of the IPCC’s five scenarios
        </p>
        <LineupLegend />
      </div>
      {lineup.rows.map((row) => (
        <div key={row.id} className="lineup-label">
          <span className="lineup-label-name">{row.name}</span>
        </div>
      ))}
      {/* On the rows: where each passes 2 °C, and its first and last years' values. */}
      {/* (In pills, as in the final view: tinted like the tile each value is
          for; grey where a row passes 2 °C. Each with a marker to its tile.) */}
      {lineup.rows.map((row) =>
        row.past2 ? (
          <div key={row.id} className="lineup-mark">
            <span className="lineup-pill" style={pillStyle(null)}>
              <strong>{row.past2.year}</strong>
              <span>Passes 2 °C</span>
            </span>
          </div>
        ) : (
          <div key={row.id} className="lineup-mark" hidden />
        ),
      )}
      {lineup.rows.map((row) =>
        [row.data[0], row.last].map((d, k) => (
          <div key={`${row.id}-${k}`} className={`lineup-value${k ? ' is-end' : ''}`}>
            <span className="lineup-pill" style={pillStyle(d.tempChange)}>
              <strong>{d.year}</strong>
              <span>{formatSigned(d.tempChange, 2)} °C</span>
              <span>{formatSigned(d.co2Change, 0)} ppm CO₂</span>
            </span>
          </div>
        )),
      )}
    </div>
  )
}

/** Design px between the top of the chart and the top of its first row. */
export const CHART_FIRST_ROW_OFFSET = LABEL_SPACE

export default function ClimateCascade({ measured, scenarios, defaultScenario, projectionsFor, scale }) {
  const data = useMemo(() => [...measured, ...projectionsFor(defaultScenario)], [measured, projectionsFor, defaultScenario])

  const trackRef = useRef(null)
  const stickyRef = useRef(null)
  const chartRef = useRef(null)
  const panelRef = useRef(null)
  const captionsRef = useRef(null)
  const scaleRef = useRef(scale)
  useEffect(() => {
    scaleRef.current = scale
    window.dispatchEvent(new Event('resize')) // re-measure at the new zoom
  }, [scale])

  const zeroIndex = useMemo(() => closestToZeroIndex(data), [data])
  const layout = useMemo(() => buildLayout(data), [data])
  const lineup = useMemo(
    () => buildLineup(data, layout, scenarios, projectionsFor, defaultScenario),
    [data, layout, scenarios, projectionsFor, defaultScenario],
  )
  const yearNoteIndex = data.length ? 0 : -1
  const holds = useMemo(() => buildHolds(data, layout, zeroIndex), [data, layout, zeroIndex])
  // With projections, the measured years' summary is a stop at the last
  // one and these end captions are about the projections' last year.
  const endLines = useMemo(() => (data.at(-1).projected ? futureLines(data) : todayLines(data)), [data])
  const first = data[0]
  const last = data[data.length - 1]
  // The notes' pitch: as the colours below the average, but above it spread
  // up to +5 °C (as the wide key), so the projected years climb on rather
  // than all sitting at the top note. (On a square-root curve, so the
  // measured years' warming still climbs clearly, with the projections
  // fitting in above it.)
  const notePositions = useMemo(
    () =>
      data.map((d) =>
        d.tempChange < 0 ? tempPosition(d.tempChange) : 0.5 + 0.5 * Math.sqrt(Math.min(1, d.tempChange / TEMP_MAX_WIDE)),
      ),
    [data],
  )
  const years = useMemo(() => data.map((d) => d.year), [data])
  // Story on (the default) or off (the timeline alone, free to scroll).
  const [storyOn, setStoryOn] = useState(true)
  const storyOffRef = useRef(false)
  const modeRef = useRef(null)
  const toggleStory = () => {
    const next = !storyOn
    setStoryOn(next)
    if (modeRef.current) modeRef.current.setStoryOff(!next)
    else storyOffRef.current = !next
  }
  useScrollTimeline({
    data,
    trackRef,
    stickyRef,
    chartRef,
    panelRef,
    captionsRef,
    scaleRef,
    layout,
    notePositions,
    years,
    zeroIndex,
    yearNoteIndex,
    holds,
    endLines,
    lineup,
    storyOffRef,
    modeRef,
  })
  const zeroYear = zeroIndex >= 0 ? data[zeroIndex] : null

  return (
    <div ref={trackRef} className="cascade-track">
      <div ref={stickyRef} className="cascade-sticky">
        <section
          ref={chartRef}
          className="cascade is-intro"
          role="img"
          aria-label={
            `Annual global temperature change and CO₂ change from ${first.year} to ${last.year}, relative to 1850–1900. ` +
            `Temperature goes from ${formatSigned(first.tempChange, 2)} °C to ${formatSigned(last.tempChange, 2)} °C; ` +
            `CO₂ from ${formatSigned(first.co2Change, 2)} to ${formatSigned(last.co2Change, 2)} ppm.`
          }
          style={{
            height: layout.height,
            zoom: layout.scale,
            marginLeft: PAGE_WIDTH / 2 / layout.scale - layout.centerX,
            // Zooming out (after the story pause) shrinks toward the middle.
            transformOrigin: `${layout.centerX}px 0`,
            // Labels are sized in design px: one design px is `unit` chart units.
            '--unit': layout.unit,
          }}
        >
          <ReferencePeriod data={data} layout={layout} />
          {data.map((d, i) => (
            <Slat key={d.year} data={data} index={i} layout={layout} highlight={i === zeroIndex} />
          ))}
          <ZeroYear data={data} layout={layout} index={zeroIndex} />
          <IntroNotes data={data} layout={layout} index={yearNoteIndex} />
          <Overview data={data} lineup={lineup} />
          <RowLabels data={data} layout={layout} />
        </section>
        {zeroYear && (
          <div ref={captionsRef} className="story-captions" aria-live="polite">
            <p className="story-caption story-caption-1">
              In {zeroYear.year}, the temperature matched the pre-industrial average from 1850–1900.
            </p>
            <p className="story-caption story-caption-co2">
              Its CO₂ level was {(CO2_BASELINE_PPM + zeroYear.co2Change).toFixed(1)} ppm,{' '}
              {Math.abs(zeroYear.co2Change).toFixed(1)} ppm {zeroYear.co2Change < 0 ? 'below' : 'above'} that same
              average.
            </p>
            <p className="story-caption story-caption-2">Both temperature and CO₂ levels stayed around this average for <strong>many, many years</strong>.</p>
          </div>
        )}
        {holds.map((hold) => (
          <div
            key={hold.index}
            className={['story-captions source-captions', hold.zoomIn && 'is-beside', hold.left && 'is-left']
              .filter(Boolean)
              .join(' ')}
            aria-live="polite"
          >
            {hold.lines.map((line) => (
              <p key={line} className="story-caption">
                {withBold(line)}
              </p>
            ))}
          </div>
        ))}
        {holds.flatMap((hold) =>
          (hold.stops ?? []).map((stop) => (
            <div key={stop.year} className="story-captions source-captions is-beside run-stop" aria-live="polite">
              {stop.lines.map((line) =>
                // The projections' intro shows as its own moment instead (below).
                line === FUTURE_INTRO ? (
                  <p key={line} className="story-caption" aria-hidden="true" />
                ) : (
                  <p key={line} className="story-caption">
                    {withBold(line)}
                  </p>
                ),
              )}
            </div>
          )),
        )}
        {data.at(-1).projected && (
          <div className="future-moment" aria-live="polite">
            <p className="future-moment-text">{FUTURE_INTRO_FIRST}</p>
            <p className="future-moment-text future-moment-second">{withBold(FUTURE_INTRO_SECOND)}</p>
          </div>
        )}
        <div className="story-captions end-captions" aria-live="polite">
          {endLines.map((line) => (
            <p key={line} className="story-caption">
              {withBold(line)}
            </p>
          ))}
        </div>
        {lineup && <LineupLabels lineup={lineup} />}
        <div className="overview-title" aria-hidden="true">
          <h2 className="overview-title-heading">
            One sudden <span style={{ color: `rgb(${COLOR_STOPS.at(-1).join(',')})` }}>turn</span>.
          </h2>
          <p className="overview-title-subtitle">
            <span>1 tile = 1 year</span>
            <span>
              color = temperature <Delta />
            </span>
            <span>
              height = CO₂ <Delta />
            </span>
            <span>compared to <mark className="overview-title-highlight" style={{ background: HIGHLIGHT_COLOR }}>pre-industrial average</mark></span>
          </p>
        </div>
        <OverviewLegend wide={data.some((d) => d.projected)} />
      </div>
      <Key data={data} layout={layout} panelRef={panelRef} />
      <SoundToggle />
      <StoryToggle on={storyOn} onToggle={toggleStory} />
      {/* How to move through the story, floating at the bottom of the window
          (outside the zoomed page, so it stays one size). */}
      {createPortal(<p className="scroll-hint">Scroll or use ← → to step through the story</p>, document.body)}
    </div>
  )
}
