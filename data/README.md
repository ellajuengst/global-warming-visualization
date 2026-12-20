# Global temperature change and CO₂, 1000–2026

Documentation for `global_temperature_1000-2026.csv`.

**2026 is provisional:** the year is not over. Its values are averages of the months published so far (temperature January–October, CO₂ January–November) and are marked `thermometer_provisional` / `direct_provisional`. Replace them with the full-year figures once they are out (early 2027).

## Summary

Two values for each year: **temperature change** (°C) and **CO₂ change** (ppm), both compared with the 1850–1900 average.

### Temperature

Yearly global surface temperature change, in °C, **compared with the 1850–1900 average** (a common stand-in for "before industrialization"). Two sources are joined at 1850:

| Years | `temp_source` value | What it is | Origin |
|---|---|---|---|
| 1000–1849 | `reconstruction` | Estimated from tree rings, ice cores and similar evidence | PAGES 2k Consortium (2019), via IPCC AR6 Figure SPM.1 |
| 1850–2025 | `thermometer` | Measured temperatures | HadCRUT5, via the European Environment Agency (EEA) |
| 2026 | `thermometer_provisional` | January–October average | HadCRUT 5.2.0.0, from the Met Office directly |

### CO₂

Yearly change in CO₂ in the air, in ppm (parts per million), **compared with the 1850–1900 average of 289.48 ppm**, the same baseline as temperature. To get the actual CO₂ level for any year, add 289.48. Two sources are joined at 1959:

| Years | `co2_source` value | What it is | Origin |
|---|---|---|---|
| 1000–1958 | `ice_core` | Air trapped in Antarctic ice (Law Dome), smoothed | Scripps CO₂ Program merged ice-core spline |
| 1959–2025 | `direct` | Measured at Mauna Loa, Hawaii | NOAA Global Monitoring Laboratory |
| 2026 | `direct_provisional` | January–November average | NOAA Global Monitoring Laboratory, monthly means |

Compiled 9 December 2026; 2026 row added 19 December 2026.

## File format

1,027 rows, one per year, oldest first, no gaps. UTF-8, comma-separated.

| Column | Type | Meaning |
|---|---|---|
| `year` | integer | Calendar year (CE) |
| `temp_change_c` | number, 2 decimals | °C above (+) or below (−) the 1850–1900 average |
| `temp_source` | text | `reconstruction`, `thermometer` or `thermometer_provisional` |
| `co2_change_ppm` | number, 2 decimals | ppm above (+) or below (−) the 1850–1900 average (289.48 ppm) |
| `co2_source` | text | `ice_core`, `direct` or `direct_provisional` |

## Key figures (calculated from the CSV)

Figures below cover 1000–2025 unless they say otherwise. 2026 so far: +1.49 °C and +139.76 ppm (429.24 ppm).

| Figure | Value |
|---|---|
| Warmest year | 2024: +1.51°C |
| Next warmest | 2023: +1.45°C, 2025: +1.39°C, 2016: +1.27°C |
| Average, 2016–2025 | +1.26°C |
| Average, 1000–1849 | +0.01°C |
| Range, 1000–1849 (smoothed values) | −0.17°C (1701) to +0.21°C (1084) |
| CO₂ 1850–1900 average (the baseline) | 289.48 ppm |
| CO₂ change in 1000 / 1600 / 1750 / 1850 | −9.3 / −13.9 / −13.0 / −2.7 ppm |
| CO₂ range, 1000–1749 | −17.2 (1614) to −5.5 ppm (1178) |
| CO₂ change in 1950 / 2000 / 2025 | +22.3 / +80.2 / +137.9 ppm |
| CO₂ in 2025 compared with 1850–1900 | about 48% higher |
| CO₂ rise, 1000–2025 | about 52% (280.2 to 427.4 ppm) |
| CO₂ rise per year, 1959–1969 vs. 2015–2025 | about 0.9 vs. 2.6 ppm |

## How it was made

1. **1000–1849:** copied from column 2 of `SPM1_1-2000_recon.csv`. No conversion: the values were already relative to 1850–1900.
2. **1850–2025:** copied from the `HadCRUT5 (Global)` column of the EEA download. No conversion by us: the EEA data was already relative to 1850–1900.
3. Sorted oldest first and labelled with `temp_source`.
4. **CO₂, 1000–1958:** the Scripps file has two values per year, which were averaged. Its direct-measurement years (after 1958) were not used.
5. **CO₂, 1959–2025:** the yearly `mean` column from NOAA.
6. **CO₂ baseline:** averaged the combined CO₂ values for 1850–1900 (289.48 ppm, all from ice cores) and subtracted it from every year.

7. **2026:** the EEA has no 2026 value yet, so it was calculated the EEA's way from the Met Office's HadCRUT 5.2.0.0 monthly global series (updated September 2026, which runs to October 2026): the January–October mean, minus the series' 1991–2020 average, plus 0.88 °C. Done the same way, HadCRUT 5.2 gives 2024 and 2025 as +1.52 and +1.41 °C, against the EEA's +1.51 and +1.39 (the EEA used an earlier HadCRUT version), so expect differences of about 0.02 °C. CO₂ is the mean of NOAA's January–November 2026 monthly averages at Mauna Loa, minus 289.48.

### How the 1850–2025 data was put on the 1850–1900 baseline

This was done before we downloaded it. Each record is measured against its own 1991–2020 average, then 0.88°C is added, the best estimate of how much warmer 1991–2020 was than 1850–1900 (range 0.72–0.99°C). Example: 2024 was 0.63°C above 1991–2020, so 0.63 + 0.88 = 1.51°C.

The EEA's methodology text says "1981–2010" in one place, but the data matches 1991–2020.

## Limitations

- **The two halves have different detail.** The reconstruction is smoothed over about 10 years; the thermometer data is yearly, so it looks more jagged. Do not compare single years across 1850. A 10-year average of the post-1850 values is a fairer comparison.
- **The warmest years before 1850 were around 1084** (+0.21°C), during what is sometimes called the Medieval Warm Period. Reconstructions show that warmth was not global at the same time, unlike today's.
- **Certainty varies.** Recent decades are very solid, 1850–1900 is less certain (few thermometers), and 1000–1849 is least certain (estimated).
- **No uncertainty ranges are included.** The original reconstruction file has 5th and 95th percentile columns.
- **The baseline is uncertain.** If 0.88 is slightly off, the whole post-1850 line moves up or down, but its shape stays the same.
- **2026 is a part-year.** November 2026 was record warm (Copernicus: the first month more than 2 °C above 1850–1900), and it is not in the 2026 value yet, so the full-year figure will likely be higher. Copernicus projects about +1.58 to +1.62 °C on its own (ERA5) data.
- **1850–1900 is a reference point, not a "normal".** Say "compared with 1850–1900", not "compared with average".
- **Early CO₂ values are smoothed estimates**, so they do not show small yearly changes.
- **CO₂ is from single locations** (Antarctica, then Mauna Loa), not a global average. They are close: in 2025 Mauna Loa was 427.4 ppm and NOAA's global average was 425.6.
- **The CO₂ baseline comes from ice cores**, since direct measurements began in 1958. Like temperature, 1850–1900 is a reference point, not a "normal".
- **The newest CO₂ values may be revised** slightly by NOAA.
- **The chart alone does not prove cause.** It shows CO₂ and temperature rising together; the evidence that CO₂ causes warming comes from physics and other research (see the IPCC report).
- **2026 is left out** because the year was incomplete.

## Checks done

- All 850 reconstruction values match the IPCC file.
- 10-year averages of the thermometer data differ from the IPCC's thermometer record by 0.002°C on average (0.07°C at most).
- After allowing for different baselines, yearly values differ from NASA GISTEMP v4 by at most 0.16°C (1892), and from the Met Office's HadCRUT5 5.2.0.0 by at most 0.07°C.
- CO₂ has a value for every year, and joins smoothly: +25.6 ppm (1958) to +26.5 (1959). The 1850–1900 average of `co2_change_ppm` is 0.00.

## Citations

### Short credit line for the chart

> Data: 1000–1849, PAGES 2k Consortium (2019) via IPCC AR6 Figure SPM.1; 1850–2025, HadCRUT5 (Met Office / University of East Anglia) via the European Environment Agency. CO₂: 1000–1958, Law Dome ice cores via Scripps CO₂ Program; 1959–2025, NOAA Global Monitoring Laboratory (Mauna Loa). Both relative to 1850–1900.

### Full references

**Reconstruction, 1000–1849** (the dataset asks users to cite both it and the IPCC report)

- **Dataset:** Gillett, N. P., Malinina, E., Kaufman, D., & Neukom, R. (2023). *Summary for Policymakers of the Working Group I Contribution to the IPCC Sixth Assessment Report – data for Figure SPM.1 (v20221116)*. <https://catalogue.ceda.ac.uk/uuid/0b2759059ad6474098e40dad73e0a8ec/>
- **Report:** IPCC (2021). Summary for Policymakers. In V. Masson-Delmotte et al. (Eds.), *Climate Change 2021: The Physical Science Basis. Contribution of Working Group I to the Sixth Assessment Report of the Intergovernmental Panel on Climate Change*. Cambridge University Press.
- **Original study:** PAGES 2k Consortium (2019). Consistent multidecadal variability in global temperature reconstructions and simulations over the Common Era. *Nature Geoscience*, 12, 643–649. <https://doi.org/10.1038/s41561-019-0400-0>

**Thermometer record, 1850–2025**

- **Download source:** European Environment Agency. *Global and European temperatures* (indicator). Accessed 9 December 2026. <https://www.eea.europa.eu/en/analysis/indicators/global-and-european-temperatures>
- **Original dataset:** Morice, C. P., et al. (2021). An updated assessment of near-surface temperature change from 1850: The HadCRUT5 data set. *Journal of Geophysical Research: Atmospheres*, 126, e2019JD032361. <https://doi.org/10.1029/2019JD032361>. Data: <https://www.metoffice.gov.uk/hadobs/hadcrut5/>

**CO₂, 1000–1958**

- **Download source:** Scripps CO₂ Program (R. F. Keeling, S. C. Piper, A. F. Bollenbacher & S. J. Walker), Scripps Institution of Oceanography, UC San Diego. *Ice-Core Merged Products: spline_merged_ice_core_yearly.csv*. Accessed 9 December 2026. <https://scrippsco2.ucsd.edu/data/atmospheric-co2-data/ice-core-merged-products/>
- **Original studies:** Etheridge, D. M., et al. (1996). *Journal of Geophysical Research*, 101, 4115–4128. <https://doi.org/10.1029/95JD03410>; MacFarling Meure, C., et al. (2006). *Geophysical Research Letters*, 33, L14810. <https://doi.org/10.1029/2006GL026152>

**CO₂, 1959–2025**

- NOAA Global Monitoring Laboratory. *Mauna Loa CO₂ annual mean data*. Accessed 9 December 2026. <https://gml.noaa.gov/webdata/ccgg/trends/co2/co2_annmean_mlo.csv> (info: <https://gml.noaa.gov/ccgg/trends/>). Data from 1958 to April 1974 were collected by C. David Keeling of Scripps.

### Licenses

- Scripps CO₂ data: CC BY 4.0, with credit to Scripps; the ice-core scientists should also be credited.
- NOAA CO₂ data: freely available; NOAA asks for citation.

- IPCC/CEDA data: CC BY 4.0 (stated in the file).
- EEA and HadCRUT5: not checked. Confirm on their sites before publishing.

## To confirm before publishing

- **CEDA version:** the version number in the downloaded file's header is unreadable. The reference above assumes v20221116; the other version is [v20210809](https://catalogue.ceda.ac.uk/uuid/76cad0b4f6f141ada1c44a4ce9e7d4bd/).
- **HadCRUT5 version:** the EEA does not say which version it used.
- **CO₂ journal references:** written from memory (the Scripps file names the studies only as "Ethridge et al., 1996" and "MacFarling Meure et al., 2006").
- **Temperature journal references:** the Morice et al. reference, and the title, volume and pages for PAGES 2k, were written from memory. The PAGES 2k DOI comes from the data file.

# Projections, 2027–2099

Documentation for `projections_2027-2099.csv`, the projected years after the measured ones.

The file holds the IPCC's five main scenarios. The page opens on the **middle one, SSP2-4.5**, which the IPCC describes as intermediate emissions and is commonly used as a stand-in for "roughly current policies". After the end captions, the rest of the timeline fades away, the projected years re-flow into a straight row, and the other four scenarios appear as straight rows above and below it, on one shared scale. The other four then fade out, and the current-policies row re-flows straight into the final overview as the rest of the timeline fades back in.

| Column | Meaning |
|---|---|
| `year` | 2027–2099 |
| `temp_ssp119_c` … `temp_ssp585_c` | °C above the 1850–1900 average, one column per scenario (each scenario's multi-model mean) |
| `co2_ssp119_ppm` … `co2_ssp585_ppm` | ppm above the 1850–1900 average (289.48 ppm), one column per scenario |

## Sources

- **Temperature:** IPCC AR6 Working Group I, Summary for Policymakers, Figure SPM.8 panel a (`tas_global_SSP*.csv`, the `Mean` column), Fyfe et al. 2021, CEDA archive, catalogue record 98af2184e13e4b91893ab72f301790db. Already relative to 1850–1900. The files run to 2099, so the projection ends there.
- **CO₂:** Meinshausen et al. (2020), *The shared socio-economic pathway (SSP) greenhouse gas concentrations and their extensions to 2500*, Geoscientific Model Development 13, 3571–3605, supplement tables T3 (SSP1-1.9), T4 (SSP1-2.6), T5 (SSP2-4.5), T6 (SSP3-7.0) and T11 (SSP5-8.5), global-mean CO₂. 289.48 ppm subtracted.

## Key figures

| Scenario | 2099 temperature | 2099 CO₂ | First year at or above +2 °C |
|---|---|---|---|
| SSP1-1.9, very low emissions | +1.38 °C | 394.8 ppm | never (peaks at +1.57 °C) |
| SSP1-2.6, low emissions | +1.72 °C | 446.7 ppm | never (peaks at +1.80 °C) |
| SSP2-4.5, current policies | +2.75 °C | 602.5 ppm | 2053 |
| SSP3-7.0, high emissions | +3.91 °C | 858.8 ppm | 2047 |
| SSP5-8.5, very high emissions | +4.73 °C | 1,121.5 ppm | 2042 |

The key's colour scale (to +5 °C) and CO₂ gauge (to 1,125 ppm) are the same for every scenario, so they can be compared.

## Limitations

- **Scenarios, not forecasts.** Each assumes a particular path for emissions.
- **Model means only.** Each scenario has a likely range around its mean (for SSP2-4.5 in 2099, roughly +2.1 to +3.6 °C); it isn't in the file.
- **A small step at 2026.** The scenarios start from 2015 and their 2027 values come from models, so they don't follow on exactly from the measured 2026 (+1.49 °C, 429.2 ppm).
- **Year-to-year swings are smoothed out.** Real years will bounce around the projection, as the measured ones do.
