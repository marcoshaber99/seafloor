# Seafloor data guide

## Source and coverage

The [European Maritime Safety Agency’s THETIS-MRV publications](https://mrv.emsa.europa.eu/#public/emission-report) contain annual ship reports. This release uses the eight annual workbooks downloaded in December 2026. [The source list](../data/sources.json) pins each original filename, SHA-256 digest, counts and independent totals. The [public manifest](../public/data/manifest.json) records publication dates, revisions, annual coverage, category dictionaries, file hashes and matched comparisons.

| Reporting year | Revision | Full reports | Zero CO₂ | Positive CO₂ | On globe | Unmapped | CO₂ in Mt |
|---|---:|---:|---:|---:|---:|---:|---:|
| 2018 | 275 | 12,260 | 638 | 11,622 | 9,770 | 1,852 | 145.371 |
| 2019 | 228 | 12,420 | 338 | 12,082 | 10,737 | 1,345 | 147.261 |
| 2020 | 210 | 12,118 | 378 | 11,740 | 10,612 | 1,128 | 129.698 |
| 2021 | 219 | 12,485 | 492 | 11,993 | 11,138 | 855 | 126.793 |
| 2022 | 241 | 13,474 | 417 | 13,057 | 12,220 | 837 | 137.516 |
| 2023 | 92 | 12,829 | 193 | 12,636 | 11,964 | 672 | 128.607 |
| 2024 | 258 | 14,189 | 1,212 | 12,977 | 12,397 | 580 | 147.196 |
| 2025 | 116 | 17,614 | 2,107 | 15,507 | 14,166 | 1,341 | 152.172 |

One Mt is one million metric tonnes. All 107,389 full reports have a numeric CO₂ value. The globe, search and fleet filters use the 101,614 records with positive CO₂. All 5,775 zero reports remain in local full extracts. Public histories include 4,393 of these zeroes for ships with a positive report in at least one year. Zero alone gives no explanation for a vessel’s activity. The 1,027 partial reports in 2024 and 1,536 in 2025 stay separate because their periods can overlap annual reports.

Each annual observation is keyed by reporting year and ship IMO. Comparing adjacent positive sets by IMO holds membership fixed. A change in the matched total can still reflect activity or scope. The [Commission describes the 2025 coverage change](https://climate.ec.europa.eu/areas-action/climate-strategies-targets/progress-climate-action-eu-climate-action-progress-report-2026/chapter-2-eu-emissions-trading-system_en). The 2025 total rose 3.38% from 2024. The 10,052 ships with positive reports in both years together reported 3.50% less CO₂. Neither change alone measures efficiency.

## What the fields mean

| Field | Interpretation |
|---|---|
| Ship | Ship name, IMO and type as reported that year. Names and types may change. |
| Company | Only available in the Company group from 2024. The full report may span changes in responsibility. Search groups by the published company ID, including nonstandard strings. When absent, it groups by exact name within one year. ID coverage is missing for 36 positive reports in 2024 and 8 in 2025. |
| Verifier | The organization that verified the report. Always separate from the company. |
| Registry | Raw port of registry plus a [curated lookup](../scripts/geo_lookup.py) and display anchor. Matches are inferences. Geographic labels can be ambiguous. An unknown registry has code XX. Those ships count towards totals and remain searchable. |
| Position | The build assigns display coordinates near a registry anchor. The renderer rearranges dots for legibility and rank. These positions have no navigational meaning. |
| CO₂ and ETS CO₂ | Metric tonnes. ETS is the reported Directive 2003/87/EC field from 2024, column AL in this release. Estimating payments would require additional assumptions. Six 2024 positive reports exceed total CO₂ by over one tonne in this field. The reader keeps the values and flags them. |
| CH₄, N₂O, CO₂e | Annual reported tonnes from 2024. CO₂e already expresses a combined greenhouse gas quantity. |
| Voyage and port CO₂ | Tonnes between covered ports, departing, arriving, at berth, and from 2024 within ports. Keep port measures separate as they can overlap. |
| Fuel and hours | Tonnes of fuel and hours at sea. Twenty positive records from 2018–19 exceed the hours in their calendar year. Local extracts keep the originals and the interface flags these. |
| Distance | Estimated nautical miles equal 1,000 times total CO₂ in tonnes divided by the reported kg CO₂ per nautical mile. A missing or nonpositive denominator gives no estimate. The sheet supplies a technical efficiency string. This does not establish an operational CII rating. |

## Building and validating a release

The site includes the processed files. To reproduce them, put the eight workbooks named in [data/sources.json](../data/sources.json) in `data/raw/`. Run these commands from the repository root with [uv](https://docs.astral.sh/uv/) and Python 3.12.

```sh
uv run --locked --project scripts python scripts/test_pipeline.py
uv run --locked --project scripts python scripts/build_binary.py --check
```

The check rebuilds the public files in a temporary directory and compares them byte for byte. Omit `--check` to install the release and generate local extracts. The openpyxl default-style warning concerns worksheet formatting.

1. Keep the original .xlsx names in `data/raw/`. Extra workbooks, missing files and checksum mismatches stop the build. The parser reads cached cell values with external links disabled.
2. The parser selects the reporting-year worksheet through 2023 and separate Full ERs and Partial ERs thereafter. It reads row 1 group labels across merged cells and row 3 field labels, so Ship and Company can each have Name and IMO Number. Missing or ambiguous required headings, invalid ship IDs, duplicate annual ship IDs and incorrect periods stop the build.
3. Full counts, positive counts, partial counts and all audited emissions sums must match the pinned values. Sums allow 0.00001 t for floating-point summation differences. No partial contributes to an annual figure.
4. The build stages all years before installing files. It writes one JSON object per line to `data/processed/YYYY-full.jsonl` and separate `YYYY-partial.jsonl` files where applicable. These local extracts preserve source row, reporting interval, original measurement precision, nullable values and issue flags. Join each extract to the matching year in the source list. Both raw and processed directories are ignored by Git.
5. Annual fleet files contain only positive rows sorted by IMO. Each year has a content-addressed binary and index pair. Separate history files retain zeroes for the ships represented in those pairs. The builder installs the manifest last. The app reads that manifest at build time, so rebuild the static site after a release change.

For a new publication, review headers, counts, totals, unusual rows and reporting scope before updating the source list. Update affected fixtures and rerun the checks.

## Client format v3

The numeric `.bin` file is a gzip stream. Its hash covers the compressed file. Hosts should serve the stored bytes as binary content without assigning their internal compression to HTTP Content-Encoding. The browser verifies the download and inflates it with DecompressionStream.

The inflated file starts with a 32-byte little-endian header. Six uint32 values encode magic `0x53464C52`, version 3, record count, stride 17, reporting year and publication revision. The remaining eight bytes are reserved zeros. Each row has 17 Float64 values in [manifest field order](../public/data/manifest.json). Missing numeric values are NaN. A reported zero remains zero. The compact JSON index has the same version, year, revision and row order. Its tuple order appears in `metadata` in the manifest.

`byType` and `byRegistry` give pairs of positive ship count and tonnes of CO₂, aligned with the corresponding category dictionaries. The build sums the workbook values before rounding group totals to five decimal places. For any two adjacent years, the change in the entire fleet equals the change among returning ships plus the later-only total minus the earlier-only total.

`history.hashes` identifies 32 files. Take the numeric IMO modulo the number of files and use the first 16 hex characters of that bucket’s digest in `history-<prefix>.json`. Each IMO maps to rows of `[year, co2, full_sheet_row, name, registry_iso]` in year order. Missing years have no row. Only positive observations have a corresponding annual fleet entry.

The client checks hashes where Web Crypto is available, validates structure and row associations and reconciles annual CO₂ and unmapped counts before replacing the displayed year. Reports round measurements for reading.

## Map sources

- [NASA Earth Observatory, Blue Marble Next Generation](https://science.nasa.gov/earth/earth-observatory/blue-marble-next-generation/topography-bathymetry-maps/) supplies the matching 5,400 × 2,700 [elevation](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/topography/gebco_08_rev_elev_5400x2700.tif) and [bathymetry](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bathymetry/gebco_08_rev_bath_5400x2700.tif) GeoTIFFs. The project adapts imagery by Jesse Allen at NASA Earth Observatory using GEBCO data from the British Oceanographic Data Centre.
- [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) supplies the public-domain [1:50 million country polygons](https://github.com/nvkelso/natural-earth-vector/blob/9380cca83db5f9aef52d5e762765100745f84b27/geojson/ne_50m_admin_0_countries.geojson). These supply visual outlines only. The MRV pipeline determines each ship's registry independently.

The two derived textures are tracked. To regenerate them, save the three downloaded source files with their original names in `data/raw/terrain/`. Each generator checks the input hashes. Run from the repository root.

```sh
bun scripts/terrain.mjs
bun scripts/boundaries.mjs
bun test tests/terrain.test.mjs tests/surface.test.mjs
```

`relief.webp` stores a single field with sea level at code 128 before compression. The source maps span 0 to 6,400 m of elevation and 0 to 8,000 m of depth. A power curve gives more contrast to lowlands. The shader estimates surface normals using neighbouring samples and attenuates fine relief near the horizon. Compression and the resolution of the original grids limit fine detail at the closest zoom.

`boundaries.png` stores signed distances in a narrow band around polygon edges. Red distinguishes water and land. Neighbouring countries receive different two-bit codes. These determine the signs of the other two channels so at least one crosses zero on a shared border. The shader uses the screen-space derivative of each field to hold a thin line through a zoom.
