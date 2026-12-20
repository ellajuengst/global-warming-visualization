import csv from '../data/global_temperature_1000-2026.csv?raw'
import projectionsCsv from '../data/projections_2027-2099.csv?raw'

// One row per year, both values relative to the 1850–1900 average:
// { year, tempChange (°C), tempSource, co2Change (ppm), co2Source }
export const climate = csv
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((line) => {
    const [year, tempChange, tempSource, co2Change, co2Source] = line.split(',')
    return {
      year: Number(year),
      tempChange: Number(tempChange),
      tempSource,
      co2Change: Number(co2Change),
      co2Source,
    }
  })

// Projected years after the last measured one (see data/README.md), under
// each of the IPCC's five main scenarios. Both values relative to 1850–1900,
// like the measured years. The page opens on SSP2-4.5, roughly the path of
// today's policies; all five are compared, as straight rows, near the end.
export const SCENARIOS = [
  { id: 'ssp119', code: 'SSP1-1.9', name: 'Very low emissions', blurb: 'Net zero CO₂ around 2050' },
  { id: 'ssp126', code: 'SSP1-2.6', name: 'Low emissions', blurb: 'Net zero CO₂ around 2070' },
  { id: 'ssp245', code: 'SSP2-4.5', name: 'Current policies', blurb: 'Roughly today’s path' },
  { id: 'ssp370', code: 'SSP3-7.0', name: 'High emissions', blurb: 'Emissions double by 2100' },
  { id: 'ssp585', code: 'SSP5-8.5', name: 'Very high emissions', blurb: 'Emissions double by 2050' },
]
export const DEFAULT_SCENARIO = 'ssp245'

const projectionRows = (() => {
  const [header, ...lines] = projectionsCsv.trim().split(/\r?\n/)
  const columns = header.split(',')
  return lines.map((line) => Object.fromEntries(line.split(',').map((v, i) => [columns[i], Number(v)])))
})()

/** The projected years under scenario `id`, ready to follow the measured ones. */
export function projectionsFor(id) {
  return projectionRows.map((row) => ({
    year: row.year,
    projected: true,
    scenario: id,
    scenarioName: SCENARIOS.find((sc) => sc.id === id).name,
    tempChange: row[`temp_${id}_c`],
    co2Change: row[`co2_${id}_ppm`],
    tempSource: 'projection',
    co2Source: 'projection',
  }))
}
