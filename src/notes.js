// Each year plays a soft, marimba-like note as its slat lands. Warmer years
// play higher notes, on a harmonic minor scale for small, melodic steps and a dark, tense mood. Notes
// ring briefly and few overlap, so neighbouring half steps (D–E♭, G–A♭, B–C) don't
// clash. Generated with the Web Audio API (no audio files).

// C harmonic minor (C D E♭ F G A♭ B) from C4 up to C7: 22 notes.
const SCALE_STEPS = [0, 2, 3, 5, 7, 8, 11]
const LOWEST_MIDI = 60 // C4
const NOTE_COUNT = 22
const SCALE = Array.from({ length: NOTE_COUNT }, (_, i) => {
  const midi =
    LOWEST_MIDI + 12 * Math.floor(i / SCALE_STEPS.length) + SCALE_STEPS[i % SCALE_STEPS.length]
  return 440 * 2 ** ((midi - 69) / 12)
})

const VOLUME = 0.5
const MAX_NOTES_PER_BATCH = 4 // fast scrolling becomes a ripple, not a wall
const BATCH_SPREAD_S = 0.06 // notes in one batch are spread over this time
const MAX_VOICES = 10 // notes allowed to ring at once

let context = null
let output = null
let enabled = false
let voices = 0

/**
 * Maps a 0–1 position (same as the colour scale: 0 = coldest, 0.5 = the
 * 1850–1900 average, 1 = warmest) to a note frequency.
 */
function noteFor(position) {
  const i = Math.round(Math.min(1, Math.max(0, position)) * (NOTE_COUNT - 1))
  return SCALE[i]
}

/** Turns sound on or off. Must first be turned on from a click or key press. */
export function setSoundEnabled(on) {
  if (on && !context) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext
    if (!AudioContextClass) return false
    context = new AudioContextClass()
    // A gentle compressor keeps many overlapping notes from distorting.
    const compressor = context.createDynamicsCompressor()
    compressor.threshold.value = -20
    compressor.ratio.value = 4
    output = context.createGain()
    output.gain.value = VOLUME
    output.connect(compressor).connect(context.destination)
  }
  enabled = on
  if (on) context.resume()
  return enabled
}

function playNote(frequency, when, loudness) {
  // Low notes ring longer and are a little louder, like a real marimba.
  const ring = 0.4 * (261.6 / frequency) ** 0.4
  const level = loudness * 0.35 * (261.6 / frequency) ** 0.25

  const tone = context.createOscillator()
  tone.type = 'sine'
  tone.frequency.value = frequency
  const toneGain = context.createGain()
  toneGain.gain.setValueAtTime(0, when)
  toneGain.gain.linearRampToValueAtTime(level, when + 0.005)
  toneGain.gain.exponentialRampToValueAtTime(0.0001, when + ring)

  // The quick, brighter overtone gives the soft "mallet" strike.
  const strike = context.createOscillator()
  strike.type = 'sine'
  strike.frequency.value = frequency * 4
  const strikeGain = context.createGain()
  strikeGain.gain.setValueAtTime(0, when)
  strikeGain.gain.linearRampToValueAtTime(level * 0.25, when + 0.002)
  strikeGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.06)

  tone.connect(toneGain).connect(output)
  strike.connect(strikeGain).connect(output)
  tone.start(when)
  strike.start(when)
  tone.stop(when + ring + 0.05)
  strike.stop(when + 0.08)

  voices++
  tone.onended = () => voices--
}

/**
 * Plays notes for slats that just landed (or lifted, when scrolling back up).
 * `positions` are 0–1 colour-scale positions, in the order they happened.
 */
export function playNotes(positions, { reverse = false } = {}) {
  if (!enabled || !positions.length || context.state !== 'running') return
  // With many at once, keep an even spread across the batch.
  const step = Math.max(1, positions.length / MAX_NOTES_PER_BATCH)
  const picked = []
  for (let i = 0; i < positions.length && picked.length < MAX_NOTES_PER_BATCH; i += step) {
    picked.push(positions[Math.floor(i)])
  }
  const start = context.currentTime + 0.01
  picked.forEach((position, i) => {
    if (voices >= MAX_VOICES) return
    playNote(noteFor(position), start + (i * BATCH_SPREAD_S) / picked.length, reverse ? 0.6 : 1)
  })
}
