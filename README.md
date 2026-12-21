# Seafloor

[Seafloor](https://seafloor.pages.dev/) is an interactive globe of CO₂ emissions reported by 25,417 ships from 2018 to 2025. It draws on 101,614 full-year reports with positive emissions from the EU's [THETIS-MRV dataset](https://mrv.emsa.europa.eu/#public/emission-report).

[![The 2025 globe centred on the Atlantic, with ship counts for Panama, Portugal and Liberia and a colour scale for annual CO₂ emissions](docs/globe.webp)](https://seafloor.pages.dev/)

Each dot represents one ship. The reports give annual totals but no ship positions or routes, so Seafloor groups ships by the country inferred from their port of registry. Ships with an unknown registry still appear in search results and totals.

Select a country label to see its fleet, with the highest emitters at the centre. To open a ship's reporting history, select a dot or search by name or IMO number.

## Comparing years

**Compare** shows the change in reported CO₂ for the whole fleet and for ships that reported positive CO₂ in both years, matched by IMO number.

[From 2024 to 2025](https://seafloor.pages.dev/#globe?year=2025&from=2024), reporting coverage expanded and total reported CO₂ rose **3.38%**. The 10,052 ships in both years together reported **3.50%** less CO₂.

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

The build exports a static site to `out/`. The [architecture notes](docs/ARCHITECTURE.md) describe how the site loads the data and renders the globe. The [data guide](docs/data.md) explains how to reproduce the dataset from the original workbooks.

## License

The code is licensed under MIT. Inter and JetBrains Mono use the [SIL Open Font License](public/fonts/OFL.txt). The [data guide](docs/data.md) credits the emissions and map sources.
