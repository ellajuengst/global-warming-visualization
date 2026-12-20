import { useState } from 'react'
import { SoundIcon } from './SoundToggle.jsx'
import './StyleGuide.css'
import {
  BASE_THICKNESS,
  CO2_BASELINE_PPM,
  co2Position,
  COLOR_GRADIENT,
  COLOR_STOPS,
  formatSigned,
  HIGHLIGHT_COLOR,
  PX_PER_PPM,
  SLAT_PITCH,
  SLAT_WIDTH,
  TEMP_MAX,
  TEMP_MIN,
  tempPosition,
  tempToColor,
  thickness,
} from './tokens.js'

/*
 * The project's design system on one page (style.html). Everything here is
 * read from the real sources, so it stays in step with the piece:
 *   - page colours: the CSS custom properties at the top of App.css
 *   - data encodings: src/tokens.js
 *   - type and components: the real App.css classes, shown out of context
 * To change a style, edit it there; this page updates with it.
 */

// The page colours defined in App.css :root, with what each is for.
const PAGE_COLORS = [
  ['--paper', 'Page background'],
  ['--rule', 'Hairlines and panel borders'],
  ['--ink', 'Headlines and body text'],
  ['--ink-strong', 'Values and labels on the chart'],
  ['--ink-muted', 'Secondary text, notes, scale labels, credits'],
]

// Type styles in use, each shown with its real class. `unit` sizes scale with
// the chart's zoom (shown here at 1×).
const TYPE_STYLES = [
  { name: 'Title', className: 'title', spec: 'display / 600 / −0.03em', where: 'Page headline', text: '1,000 years + one sudden turn.' },
  { name: 'Overview title', className: 'overview-title-heading', spec: '2xl / 600 / −0.035em', where: 'Final overview', text: 'One sudden turn' },
  { name: 'Reference note title', className: 'period-note-title', wrap: 'reference-note', spec: '2xl·unit / 600', where: 'Pre-industrial reference note', text: 'Pre-industrial reference period' },
  { name: 'Key year', className: 'key-year', spec: 'xl / 700 / −0.8px, tabular', where: 'Floating key', text: '1108' },
  { name: 'Subtitle', className: 'subtitle', spec: 'lg / 400', where: 'Under the title', text: 'Analyzing a millennium of global surface temperature and CO2 level change.' },
  { name: 'Story caption', className: 'story-caption', spec: 'body / 400, strong 600', where: 'Captions during pauses', text: <>Both temperature and CO₂ levels stayed around this average for <strong>many, many years</strong>.</> },
  { name: 'Intro note', className: 'intro-note', spec: 'body·unit / 400', where: 'Notes beside the first year', text: 'This tile represents the year 1000 CE.' },
  { name: 'Year label', className: 'end-label', spec: 'body·unit / 600', where: 'Row labels on the timeline', text: '1040 →' },
  { name: 'Note title', className: 'period-note-title', spec: 'md·unit / 600', where: '1108 notes, CO₂ measure', text: '1108 · 0.00 °C' },
  { name: 'Credits', className: 'credits-item', spec: 'md / 400, line-height 1.5', where: 'Credits footer', text: 'PAGES 2k Consortium (2019), global temperature reconstruction.' },
  { name: 'Value label', className: 'intro-reference-label', spec: 'sm·unit / 600', where: 'Values above intro tiles', text: '+0.14 °C' },
  { name: 'Credits heading', className: 'credits-heading', spec: 'sm / 600 / 0.08em, uppercase', where: 'Credits footer', text: 'Data sources' },
  { name: 'Note body', className: 'period-note-body', spec: 'sm·unit / 400', where: '1108 notes', text: 'Exactly the 1850–1900 average temperature.' },
  { name: 'Overview subtitle', className: 'overview-title-subtitle', spec: 'xs / 400', where: 'Final overview', text: 'Each tile is one year, 1000–2026.' },
  { name: 'Key labels', className: 'key-scale-labels', spec: 'xs / 400, ink-muted', where: 'Floating key scale', text: '−1.5  0  +1.5 °C' },
]

// The six colour stops, plus the colour at exactly 0 °C (halfway between the
// light blue and yellow stops, so it is a blend rather than a stop).
const SCALE_SWATCHES = [
  ...COLOR_STOPS.map((c, i) => ({
    temp: TEMP_MIN + ((TEMP_MAX - TEMP_MIN) * i) / (COLOR_STOPS.length - 1),
    color: `rgb(${c.join(',')})`,
  })),
  { temp: 0, color: tempToColor(0), zero: true },
].sort((a, b) => a.temp - b.temp)

// The type scale defined in App.css :root. Every text style uses one of these.
const TYPE_SIZES = [
  ['--text-display', 'Page title'],
  ['--text-2xl', 'Headings'],
  ['--text-xl', 'Key year, reference note body'],
  ['--text-lg', 'Subtitle'],
  ['--text-body', 'Captions, intro notes, year labels'],
  ['--text-md', 'Labels and credits'],
  ['--text-sm', 'Note bodies, values, scale labels'],
  ['--text-xs', 'Keys, legends, toggle'],
]

const TEMP_SAMPLES = [-1.5, -1, -0.5, 0, 0.5, 1, 1.5]
const CO2_SAMPLES = [-50, 0, 50, 137.9]
const SLAT_DRAW_SCALE = 1.6 // px per chart unit, for the slat examples

// App.css is imported before this renders, so the values are already there.
function useCssVars(names) {
  const [values] = useState(() => {
    const style = getComputedStyle(document.documentElement)
    return Object.fromEntries(names.map((n) => [n, style.getPropertyValue(n).trim()]))
  })
  return values
}

function Section({ title, source, children }) {
  return (
    <section className="sg-section">
      <header className="sg-section-header">
        <h2 className="sg-h2">{title}</h2>
        {source && <p className="sg-source">{source}</p>}
      </header>
      {children}
    </section>
  )
}

const cssVarNames = [...PAGE_COLORS, ...TYPE_SIZES].map(([n]) => n)

export default function StyleGuide() {
  const vars = useCssVars(cssVarNames)
  return (
    <main className="sg">
      <header className="sg-header">
        <p className="sg-eyebrow">Design system</p>
        <h1 className="sg-h1">1,000 years + one sudden turn.</h1>
        <p className="sg-lede">
          The colours, type, encodings and components the piece is built from. Everything on this page is read
          from the same sources as the visualization, so edit a value there and it changes in both.
        </p>
      </header>

      <Section title="Typeface" source="@fontsource/asta-sans · loaded in main.jsx">
        <div className="sg-typeface">
          <p className="sg-typeface-sample">Asta Sans</p>
          <div className="sg-weights">
            {[400, 500, 600, 700].map((w) => (
              <p key={w} style={{ fontWeight: w }}>
                <span className="sg-weight-num">{w}</span> Aa Bb Cc 0123456789 °C ppm CO₂ −+
              </p>
            ))}
          </div>
        </div>
      </Section>

      <Section title="Page colours" source="CSS custom properties · App.css :root">
        <div className="sg-swatches">
          {PAGE_COLORS.map(([name, use]) => (
            <div key={name} className="sg-swatch">
              <div className="sg-swatch-chip" style={{ background: `var(${name})` }} />
              <p className="sg-swatch-name">{name}</p>
              <p className="sg-swatch-value">{vars[name]}</p>
              <p className="sg-swatch-use">{use}</p>
            </div>
          ))}
          <div className="sg-swatch">
            <div className="sg-swatch-chip" style={{ background: HIGHLIGHT_COLOR }} />
            <p className="sg-swatch-name">HIGHLIGHT_COLOR</p>
            <p className="sg-swatch-value">{HIGHLIGHT_COLOR}</p>
            <p className="sg-swatch-use">1850–1900 band and its key</p>
          </div>
          <div className="sg-swatch">
            <div className="sg-swatch-chip" style={{ background: 'rgb(218, 25, 25)' }} />
            <p className="sg-swatch-name">.title-turn</p>
            <p className="sg-swatch-value">rgb(218, 25, 25)</p>
            <p className="sg-swatch-use">“turn” in the title (warmest stop)</p>
          </div>
        </div>
      </Section>

      <Section title="Temperature colour scale" source="COLOR_STOPS, TEMP_MIN, TEMP_MAX · tokens.js">
        <p className="sg-text">
          Colour shows each year’s temperature difference from the 1850–1900 average. The scale is symmetric:{' '}
          {formatSigned(TEMP_MIN, 1)} °C is the darkest blue, {formatSigned(TEMP_MAX, 1)} °C the darkest red, and 0
          sits exactly in the middle. Values past the ends take the end colour.
        </p>
        <div className="sg-gradient">
          <div className="sg-gradient-bar" style={{ background: COLOR_GRADIENT }} />
          <div className="sg-gradient-ticks">
            {TEMP_SAMPLES.map((t) => (
              <span key={t} style={{ left: `${tempPosition(t) * 100}%` }}>
                {t === 0 ? '0' : formatSigned(t, 1)}
              </span>
            ))}
          </div>
        </div>
        <div className="sg-stops">
          {SCALE_SWATCHES.map(({ temp, color, zero }) => (
            <div key={temp} className={`sg-stop${zero ? ' is-zero' : ''}`}>
              <div className="sg-stop-chip" style={{ background: color }} />
              <p className="sg-swatch-value">{color.replace(/,(?! )/g, ', ')}</p>
              <p className="sg-swatch-use">
                {zero ? '0 °C (blended)' : `${formatSigned(temp, 1)} °C`}
              </p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="CO₂ thickness scale" source="BASE_THICKNESS, PX_PER_PPM, thickness() · tokens.js">
        <p className="sg-text">
          A tile’s height shows CO₂ compared with the 1850–1900 average (289.48 ppm):{' '}
          {BASE_THICKNESS} units at 0 ppm, plus {PX_PER_PPM} units per ppm. It is linear, so equal CO₂ changes make
          equal height changes. Tiles are {SLAT_WIDTH} units wide, {SLAT_PITCH} apart.
        </p>
        <div className="sg-slats">
          {CO2_SAMPLES.map((ppm) => (
            <figure key={ppm} className="sg-slat">
              <div
                className="sg-slat-rect"
                style={{
                  width: SLAT_WIDTH * SLAT_DRAW_SCALE,
                  height: thickness(ppm) * SLAT_DRAW_SCALE,
                  background: tempToColor(0),
                }}
              />
              <figcaption>
                <span className="sg-swatch-name">{ppm === 0 ? '0' : formatSigned(ppm, 1)} ppm</span>
                <span className="sg-swatch-use">{thickness(ppm).toFixed(1)} units</span>
              </figcaption>
            </figure>
          ))}
        </div>
      </Section>

      <Section title="Type scale" source="--text-* · App.css :root">
        <div className="sg-sizes">
          {TYPE_SIZES.map(([name, use]) => (
            <div key={name} className="sg-size-row">
              <div className="sg-type-meta">
                <p className="sg-swatch-name">{name.replace('--text-', '')}</p>
                <p className="sg-swatch-value">
                  {name} · {vars[name]}
                </p>
                <p className="sg-swatch-use">{use}</p>
              </div>
              <p className="sg-size-sample" style={{ fontSize: `var(${name})` }}>
                1850–1900
              </p>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Text styles" source="App.css classes · ·unit sizes scale with the chart (shown at 1×)">
        <div className="sg-type">
          {TYPE_STYLES.map((t, i) => (
            <div key={i} className="sg-type-row">
              <div className="sg-type-meta">
                <p className="sg-swatch-name">{t.name}</p>
                <p className="sg-swatch-value">.{t.className}</p>
                <p className="sg-swatch-value">{t.spec}</p>
                <p className="sg-swatch-use">{t.where}</p>
              </div>
              <div className={`sg-type-sample ${t.wrap ?? ''}`}>
                <p className={`${t.className} sg-specimen`}>{t.text}</p>
              </div>
            </div>
          ))}
        </div>
      </Section>

      <Section title="Components" source="App.css · ClimateCascade.jsx">
        <div className="sg-components">
          <figure className="sg-component">
            <div className="key-panel is-visible sg-specimen-panel">
              <p className="key-year">1108</p>
              <div className="key-scale" style={{ background: COLOR_GRADIENT }}>
                <span className="key-scale-marker" style={{ left: `${tempPosition(0) * 100}%` }} />
                <span className="key-value key-scale-value" style={{ '--at': `${tempPosition(0) * 100}%` }}>
                  0.00 °C
                </span>
              </div>
              <div className="key-scale-labels">
                <span>{formatSigned(TEMP_MIN, 1)}</span>
                {/* The 0 stays centred on its point; the unit hangs off to its right. */}
                <span className="key-scale-zero" style={{ left: `${tempPosition(0) * 100}%` }}>
                  0<span className="key-scale-unit"> °C</span>
                </span>
                <span>{formatSigned(TEMP_MAX, 1)}</span>
              </div>
              <div className="key-co2" style={{ '--fill': co2Position(-6.7) }}>
                <span className="key-co2-fill" />
                <span className="key-value key-co2-value">{`${(CO2_BASELINE_PPM - 6.7).toFixed(1)} ppm`}</span>
                <span className="key-co2-average" style={{ '--avg': co2Position(0) }}>
                  pre-industrial avg
                </span>
              </div>
            </div>
            <figcaption className="sg-swatch-use">Floating key · .key-panel</figcaption>
          </figure>

          <figure className="sg-component">
            <div className="sg-sound-demo">
              {[false, true].map((on) => (
                <button key={String(on)} type="button" className="sound-toggle sg-specimen" aria-pressed={on}>
                  <SoundIcon on={on} />
                </button>
              ))}
            </div>
            <figcaption className="sg-swatch-use">Sound toggle, off / on · .sound-toggle (top right)</figcaption>
          </figure>

          <figure className="sg-component">
            <div className="sg-intro-demo">
              <div className="sg-vscale">
                <div className="sg-vscale-bar" style={{ background: COLOR_GRADIENT.replace('90deg', '0deg') }} />
                <span style={{ top: 0 }}>
                  {formatSigned(TEMP_MAX, 1)} <small>°C</small>
                </span>
                <span style={{ top: `${(1 - tempPosition(0)) * 100}%` }}>0</span>
                <span style={{ top: '100%' }}>
                  {formatSigned(TEMP_MIN, 1)} <small>°C</small>
                </span>
              </div>
              {[0, 0.14].map((t) => (
                <div key={t} className="sg-intro-slat">
                  <p className="intro-reference-label sg-specimen">{formatSigned(t, 2).replace('+0.00', '0.00')} °C</p>
                  <div style={{ background: tempToColor(t) }} />
                </div>
              ))}
            </div>
            <figcaption className="sg-swatch-use">Intro comparison · .intro-scale, .intro-reference-label</figcaption>
          </figure>

          <figure className="sg-component">
            <div className="sg-band-demo">
              <div className="sg-band" style={{ background: HIGHLIGHT_COLOR }} />
              {[0.1, -0.05, 0.02, 0.08, -0.1].map((t, i) => (
                <div key={i} className="sg-band-slat" style={{ background: tempToColor(t) }} />
              ))}
            </div>
            <figcaption className="sg-swatch-use">Reference period band · HIGHLIGHT_COLOR</figcaption>
          </figure>
        </div>
      </Section>
    </main>
  )
}
