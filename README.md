# Seafloor

[Seafloor](https://seafloor.pages.dev/) is an interactive globe of CO₂ emissions reported under the EU's maritime monitoring programme. It covers 25,417 ships from 2018 to 2025, using 101,614 full-year reports with positive CO₂ emissions.

[![Seafloor showing the 2025 fleet grouped by inferred registry](public/og.png)](https://seafloor.pages.dev/)

Each dot represents one ship. Ships are grouped by the country inferred from their port of registry. The [THETIS-MRV reports](https://mrv.emsa.europa.eu/#public/emission-report) provide annual totals. They contain no vessel locations or routes.

Select a country to see its fleet ranked by emissions, or a ship to see its reporting history. **Compare** shows the change in total CO₂ for the whole fleet and for the ships with positive emissions in both years.

## Run locally

Install [Bun](https://bun.sh/), then run the following from the repository root.

```sh
bun install --frozen-lockfile
bun dev
```

Open [localhost:3000](http://localhost:3000) in a browser with WebGL 2. The processed data and map textures are included.

## Checks and build

```sh
bun test
bun run lint
bun run tsc --noEmit
bun run build
```

The build exports a static site to `out/`. See the [data guide](docs/data.md) for sources and reproduction steps, and the [architecture notes](docs/ARCHITECTURE.md) for how the globe works.

## License

The code is licensed under MIT. Inter and JetBrains Mono use the [SIL Open Font License](public/fonts/OFL.txt). The [data guide](docs/data.md) credits the emissions and map sources.
