# Seafloor

Full-screen globe of EU shipping emissions from THETIS-MRV. The 2018–2025 release groups positive reports by inferred registry.

## Stack

- Next.js 16 (App Router), TypeScript (strict), Tailwind CSS 4
- Bun (runtime and package manager — never use npm/node/pnpm)
- react-three-fiber 9, @react-three/drei
- Custom GLSL surface, horizon and vessel shaders. Sharp runs offline to prepare the terrain and boundary textures.
- Three.js 0.183 (InstancedMesh for vessel data layer)
- Zustand (state management — granular selectors to avoid R3F re-renders)
- Python + uv (data pipeline only)

## Commands

- `bun dev` — start dev server (Turbopack)
- `bun run build` — static production build (Webpack)
- `bun run lint` — eslint
- `bun scripts/terrain.mjs` and `bun scripts/boundaries.mjs` — regenerate both geography textures from the sources in `docs/data.md#map-sources`
- `bun test` — release integrity, comparisons, histories, navigation, CSV, year transitions and instance buffers
- `uv run --locked --project scripts python scripts/test_pipeline.py` — workbook fixtures
- `uv run --locked --project scripts python scripts/build_binary.py` — rebuild all reviewed years
- `uv run --locked --project scripts python scripts/build_binary.py --check` — compare a clean rebuild

## Architecture Decisions

Read `docs/ARCHITECTURE.md` for the reasoning behind these — but the rules are:

- R3F Canvas is client-only. `app/page.tsx` uses `'use client'` + `dynamic(() => import(...), { ssr: false })`.
- Vessel data is ONE InstancedMesh with InstancedBufferAttributes. Never individual meshes.
- `components/globe/GlobeCore.tsx` uses the geometry in `lib/geo.ts` so earth textures, ship coordinates and camera targets agree. The Canvas renders on demand. Invalidate it when changing uniforms or moving the camera.
- Keep source measurements in Float64. Only the GPU attributes need Float32.
- `components/ui/TimeSlider.tsx` loads the requested year and synchronizes the URL with the current selection.
- The manifest in `public/data/manifest.json` describes each binary and JSON index pair. See `docs/data.md` before changing the format.
- UI overlays are DOM siblings of the Canvas, not inside it.
- Tailwind 4 uses cascade layers. Custom CSS must be inside `@layer base` — never use unlayered wildcard resets.
- Use the manifest for year capabilities. Reported ETS CO₂ and company identity start in 2024. Keep verifiers separate.

## Data Reference

Read `docs/data.md` for scope, data fields, source files and rebuild instructions.
