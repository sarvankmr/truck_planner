# Loadframe — hairline load-planning cockpit

A portfolio pitch for a fleet load-planning cockpit, drawn in a hairline engineering-illustration style.
Pick a vehicle, add cargo, watch it fill the sections of a line-drawn 3D truck, check axle loads,
ask the planner to balance the load, and follow the vehicle on a line-drawn map.

Everything is free and open source: no model files, no map tiles, no backend, no API keys.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static site in dist/ (deploy to Vercel, Netlify or GitHub Pages)
```

## What's inside

| Area | Where | Notes |
| --- | --- | --- |
| Hairline scene | `src/kit/scene/` | three.js r185. `buildVehicle.ts` draws rigid trucks and semis from config; `HairlineScene.ts` runs fixed views (3/4, side, top), hover tilt, section focus, highlights, cargo animation and the plotter intro |
| Materials | `src/kit/scene/pen.ts` | Hairline widths, hatching shader (screen-right faces), dashed hidden edges, two palettes |
| Cargo models | `src/kit/scene/buildCargo.ts` | Pallet, ISO container, fragile box, FIBC bag |
| Thumbnails | `src/kit/scene/thumbs.ts` | Vehicle-list and cargo images rendered from the same models |
| Load engine | `src/kit/engine/loadEngine.ts` | Packing, sections, static axle-load balance, warnings |
| Planner | `src/kit/engine/planner.ts` | Reads intents from plain English, searches orders, front gaps and stacking, keeps the best plan the engine scores |
| Telemetry | `src/kit/telemetry/simulator.ts` | Simulated channels with an MQTT-ready shape |
| Isometric icons, map | `src/kit/ui/` | SVG icons and a procedural hairline street map |
| App | `src/app/` | Fleet config, Zustand store, React components and pages |

All weights and axle loads are planning estimates, not certified values. Fleet, customers and routes are sample data.

## Make a new cockpit

1. Add or edit entries in `src/app/config/fleet.ts`: cargo box, axle groups, tare, limits, body kind (`box`, `reefer`, `curtain`, `mega`) and subsystems.
2. Add cargo types to `CARGO` if needed; give them a `look`.
3. The drawing, engine, schematic, telemetry tabs and thumbnails follow the config. Nothing in `src/kit/` changes.

## Planner prompts it understands

- "Plan the load across 3 sections"
- "Balance the load so every axle is within limits"
- "Put fragile boxes on top", "heavy items to the rear / front / middle"
- "Add 4 euro pallets and remove 2 bags", "no gap at the front wall"
