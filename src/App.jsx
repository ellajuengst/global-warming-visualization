import { useEffect, useState } from 'react'
import { climate, SCENARIOS, DEFAULT_SCENARIO, projectionsFor } from './data.js'
import ClimateCascade, { CHART_FIRST_ROW_OFFSET } from './ClimateCascade.jsx'
import './App.css'

const PAGE_WIDTH = 1580

// The measured years, then the projected ones to 2099.

// Where each part of the data comes from (see data/README.md).
const CREDITS = [
  {
    what: 'Temperature, 1000–1849',
    sources: [
      { label: 'PAGES 2k Consortium (2019)', href: 'https://doi.org/10.1038/s41561-019-0400-0' },
      { label: 'IPCC AR6 Figure SPM.1', href: 'https://catalogue.ceda.ac.uk/uuid/0b2759059ad6474098e40dad73e0a8ec/' },
    ],
  },
  {
    what: 'Temperature, 1850–2026',
    sources: [
      { label: 'HadCRUT5 (Met Office / University of East Anglia)', href: 'https://www.metoffice.gov.uk/hadobs/hadcrut5/' },
      {
        label: 'European Environment Agency',
        href: 'https://www.eea.europa.eu/en/analysis/indicators/global-and-european-temperatures',
      },
    ],
    note: '2026 is January–October, from HadCRUT 5.2 directly.',
  },
  {
    what: 'CO₂, 1000–1958',
    sources: [
      {
        label: 'Law Dome ice cores, Scripps CO₂ Program',
        href: 'https://scrippsco2.ucsd.edu/data/atmospheric-co2-data/ice-core-merged-products/',
      },
    ],
  },
  {
    what: 'CO₂, 1959–2026',
    sources: [{ label: 'NOAA Global Monitoring Laboratory, Mauna Loa', href: 'https://gml.noaa.gov/ccgg/trends/' }],
    note: '2026 is January–November.',
  },
  {
    what: 'Projections, 2027–2099 (IPCC scenarios)',
    join: ', ',
    sources: [
      {
        label: 'IPCC AR6 Figure SPM.8',
        href: 'https://catalogue.ceda.ac.uk/uuid/98af2184e13e4b91893ab72f301790db',
      },
      { label: 'Meinshausen et al. (2020), CO₂ by scenario', href: 'https://doi.org/10.5194/gmd-13-3571-2020' },
    ],
  },
  {
    what: 'Climate history notes',
    join: ', ', // separate sources, not one via another
    sources: [
      { label: 'History.com, History of Climate Change', href: 'https://www.history.com/articles/history-of-climate-change' },
      {
        label: 'Carbon Brief, Two degrees: The history of climate change’s speed limit (2014)',
        href: 'https://www.carbonbrief.org/two-degrees-the-history-of-climate-changes-speed-limit/',
      },
      {
        label: 'Copernicus, November 2026: the first month over 2 °C above pre-industrial levels',
        href: 'https://climate.copernicus.eu/november-2026-first-month-over-2degc-above-pre-industrial-levels',
      },
    ],
  },
]

// Where the first row's top edge sits on the opening screen (fraction of the
// window height), as in the mockup.
const FIRST_ROW_AT = 0.65
const PAGE_PADDING_TOP = 54
const PAGE_GAP = 24

// The page is designed 1580px wide and scaled to fill the window's width.
// Returns that scale and the window height in design px.
function useFitToWidth() {
  const measure = () => {
    const scale = document.documentElement.clientWidth / PAGE_WIDTH
    return { scale, viewHeight: window.innerHeight / scale }
  }
  const [size, setSize] = useState(measure)
  useEffect(() => {
    const update = () => setSize(measure())
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [])
  return size
}

export default function App() {
  const { scale, viewHeight } = useFitToWidth()
  const headerHeight = Math.max(
    220,
    viewHeight * FIRST_ROW_AT - PAGE_PADDING_TOP - PAGE_GAP - CHART_FIRST_ROW_OFFSET,
  )

  return (
    <main className="page" style={{ zoom: scale }}>
      <header className="header" style={{ height: headerHeight }}>
        <h1 className="title">
          1,000 years + one sudden <span className="title-turn">turn</span>.
        </h1>
        <p className="subtitle">
          Analyzing a millennium of global surface temperature and CO2 level change.
        </p>
      </header>

      <ClimateCascade
        measured={climate}
        scenarios={SCENARIOS}
        defaultScenario={DEFAULT_SCENARIO}
        projectionsFor={projectionsFor}
        scale={scale}
      />

      <footer className="credits">
        <h2 className="credits-heading">Sources</h2>
        <dl className="credits-list">
          {CREDITS.map(({ what, sources, join = ' via ', note }) => (
            <div key={what} className="credits-item">
              <dt>{what}</dt>
              <dd>
                {sources.map(({ label, href }, i) => (
                  <span key={href}>
                    {i > 0 && join}
                    <a href={href} target="_blank" rel="noreferrer">
                      {label}
                    </a>
                  </span>
                ))}
                {note && <span className="credits-note"> {note}</span>}
              </dd>
            </div>
          ))}
        </dl>
      </footer>
    </main>
  )
}
