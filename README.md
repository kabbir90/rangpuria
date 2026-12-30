# RANGPURIA — Rangpur Open World

A browser-based 3D city exploration game inspired by Rangpur, Bangladesh.

## Current status

This is an early playable prototype with a live OpenStreetMap geometry loader:
- React + Vite application shell
- Three.js 3D world
- OpenStreetMap road ways, building footprints and mapped water features loaded for a Rangpur city-scale bounding box
- WASD / arrow movement, Space jump, Shift sprint
- First-person / third-person camera and camera-relative movement
- Desktop fullscreen and mobile landscape prompt
- Mobile joystick and RUN toggle
- Low / Medium / High rendering selector

**Geographic accuracy note:** The current OSM extraction uses a city-scale bounding box around Rangpur. It is not yet clipped to a verified Rangpur City Corporation boundary, and OSM coverage can be incomplete. The scene should not yet be described as a complete or survey-accurate City Corporation map. The verified boundary, ward layers, road validation and landmark placement remain in progress.

## Geographic data and attribution

The city geometry is queried from OpenStreetMap's Overpass API at runtime. Attribution is shown in the game and links to https://www.openstreetmap.org/copyright. OpenStreetMap data is available under the Open Database License (ODbL); see the linked copyright and licence information for attribution and share-alike obligations.

## Run locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```

## Roadmap

1. Verify and clip the Rangpur City Corporation boundary and wards
2. Improve city map coverage and add streamed map tiles / level of detail
3. Add named landmarks and locally validated building details
4. Add a proper selectable player model and animations
5. Add vehicles and physics
6. Add pedestrian NPCs and Rangpur regional-language dialogue
7. Optimize low-end PC and mobile performance
8. Add persistence and future online features

Do not copy Google Earth / Google Maps 3D assets into the game. Verify asset licences and geographic-data attribution before release.
