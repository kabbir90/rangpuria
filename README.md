# RANGPURIA — Rangpur Open World

A browser-based 3D city exploration game inspired by Rangpur, Bangladesh.

## Current status
This repository currently contains an early technical prototype:
- React + Vite application shell
- Three.js 3D scene with a temporary procedural street/building blockout
- Basic keyboard movement
- First-person / third-person camera toggle
- Low / Medium / High rendering selector
- Responsive desktop/mobile layout

**Important:** The current blockout is not an accurate Rangpur city map. It does not yet include verified GIS roads, real landmarks, production character models, vehicle physics, NPCs, regional voice dialogue, mobile touch controls, save data, missions, or multiplayer.

## Run locally
```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Build
```bash
npm run build
npm run preview
```

## Planned architecture
- Rendering: Three.js
- UI: React
- Build: Vite
- Physics: Rapier (planned integration)
- Modeling: Blender
- Geographic foundation: verified OpenStreetMap / GIS data with required attribution and license compliance

## Roadmap
1. Confirm build and device performance
2. Import and validate Rangpur city boundary and road network
3. Create modular city streaming and landmark assets
4. Add player character, animation and camera systems
5. Add vehicles and physics
6. Add pedestrian NPCs and Rangpur regional-language dialogue
7. Add mobile touch controls and performance profiles
8. Add persistence and future online features
9. Release and operate the game responsibly

Do not copy Google Earth / Google Maps 3D assets into the game. Verify asset licenses and geographic-data attribution before release.
