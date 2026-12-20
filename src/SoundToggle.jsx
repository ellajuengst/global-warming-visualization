import { useState } from 'react'
import { createPortal } from 'react-dom'
import { setSoundEnabled } from './notes.js'

/** A speaker icon: with sound waves when on, crossed out when off. */
export function SoundIcon({ on }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" stroke="currentColor" strokeLinejoin="round" />
      {on ? (
        <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M15.5 9a4 4 0 0 1 0 6" />
          <path d="M18 6.5a7.5 7.5 0 0 1 0 11" />
        </g>
      ) : (
        <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <path d="M15.5 9.5l5 5" />
          <path d="M20.5 9.5l-5 5" />
        </g>
      )}
    </svg>
  )
}

/**
 * Sound on/off, as an icon button floating in the top-right corner. Rendered
 * outside the zoomed page so it stays one size.
 */
export default function SoundToggle() {
  const [on, setOn] = useState(false)
  return createPortal(
    <button
      type="button"
      className="sound-toggle"
      aria-pressed={on}
      aria-label={on ? 'Turn sound off' : 'Turn sound on'}
      title={on ? 'Sound on' : 'Sound off'}
      onClick={() => setOn(setSoundEnabled(!on))}
    >
      <SoundIcon on={on} />
    </button>,
    document.body,
  )
}
