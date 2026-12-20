import { createPortal } from 'react-dom'

/**
 * Story on/off, a word button floating under the sound toggle. Off, the
 * timeline scrolls freely with no captions or scenes, just the key. Rendered
 * outside the zoomed page so it stays one size.
 */
export default function StoryToggle({ on, onToggle }) {
  return createPortal(
    <button
      type="button"
      className="story-toggle"
      aria-pressed={on}
      title={on ? 'Story on: turn off to scroll the timeline freely' : 'Story off: turn on for the guided story'}
      onClick={onToggle}
    >
      <span className="story-toggle-word">Story</span>
    </button>,
    document.body,
  )
}
