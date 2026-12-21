# Architecture

Seafloor is a static Next.js site. React renders the controls and reports. React Three Fiber renders the globe in a client-only canvas. The [Python pipeline](data.md) prepares the data before deployment.

## Loading a year

The manifest in `public/data/` lists the available years and their files. `lib/data-loader.ts` fetches a numeric file and a JSON index together, then validates their structure, row counts and annual totals. Where Web Crypto is available, the loader also checks both hashes. It caches up to three decoded years. Ship histories load separately when a report opens.

The Zustand store keeps the requested year separate from the displayed one. A late response can populate the cache, but only the most recent request can replace the displayed fleet. If a download fails, the user can retry while the current view remains available.

`lib/atlas.ts` encodes the year, comparison period, ship types, registries, company and selected IMO in the URL fragment. For example, `#globe?year=2025&from=2020&registry=LR` compares Liberia's 2020 and 2025 reports.

## Fleet selection

`lib/fleet.ts` keeps separate lists of matching reports and mapped reports. Totals and rankings include ships with unknown registries. The renderer and pointer hit tests use the same compact list of mapped ships.

`lib/comparison.ts` applies filters to each year independently and matches the sorted lists by IMO. A matched ship appears in its later registry on the overview. Selecting one registry requires the ship to match it in both years.

## Rendering

The scene consists of a textured sphere, a horizon plane and one instanced mesh for the ships. Measurements stay in Float64. Only the rendering attributes use Float32.

- `lib/overview.ts` separates overlapping registry groups on the sphere and arranges ships in a golden-angle spiral. Group area scales with ship count. Each group's centre can move up to 3.4° from its annual display anchor.
- `lib/placement.ts` lays out one registry as ranked rings or comparison spokes. The shader draws each spoke and its tip on the same pair of triangles.
- `lib/instances.ts` captures the current positions and opacity when a transition is interrupted. A ship moves between positions only when both IMO and registry match. Outgoing markers fade beyond the pickable part of the buffer.
- `lib/marker-motion.ts` mirrors the vertex shader on the CPU for hit testing during transitions. `lib/flight.ts` coordinates camera turns and zooms. Manual input interrupts a flight.

The canvas renders on demand. Rotation, camera motion, data changes and pointer events request frames. Reduced motion disables the initial rotation and skips automatic flights and marker transitions.

## Hosting

Serve `out/` from the site root. The numeric files are gzip streams that the client reads as binary data. Serve each `.bin` file as stored without assigning the internal gzip layer to the HTTP `Content-Encoding` header.
