# Tidal Fidelity — design reconstruction notes
RTS survival game on a basalt tide-pool plateau (Three.js).
- Player pilots hauler drone: WASD/arrows + click-to-move, camera follows.
- Mine glowing resource nodes (magnetite/copper/scrap/gears) by proximity, deposit at hub.
- Build menu: workers (auto-mine), turrets (defense), power walls. Costs in scrap/magnetite.
- Tide cycle ~60s wheel: tide rises, hostile crabs spawn and attack settlement; turrets/workers react.
- Round ends at scrap quota (e.g. 170) → settle phase: boats arrive, sell scrap, rewards in magnetite roll over.
- Settle sequence takes ~8+s: cleanup, sail back, rewards counted.
- HUD: resources bottom-left, build menu left, round timer + tide gauge top-right, mission panel.
- Visuals: dark basalt columns, green algae paths, lit settlement pads, fog, stars, bloom-ish.
- Audio: procedural WebAudio — ambient pad, tide rumble scaling with tide, engine hum, pickup/dropoff chimes, settle fanfare, high-tide warning. Starts on first gesture.
- Debug: window.__tf with game state for validation.
