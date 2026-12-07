# Neonstudio28 Portfolio Site

Static interactive portfolio experiments. The current flagship piece is **Yokocho: Rain Study**, a real-time procedural Tokyo alley built with Three.js, custom shaders, procedural signage, weather systems, spatialized WebAudio, a timed delivery mini-game, and performance scaling. The collection also includes **Kinesis**, an inspectable marble-machine simulation, **Stride**, a hexapod gait laboratory, and **Rain Console**, a generative WebAudio instrument, **Gravity Lab**, a real-time N-body orbital mechanics simulator, **Alluvial**, a hydraulic erosion terrain sculptor, **Tessell**, a wave-function-collapse synthesis lab, **Tidal Fidelity**, a survival-logistics RTS, **Verdant**, a procedural botany studio, and **Cartographer**, a procedural fantasy-atlas generator.

## Run locally

```bash
python -m http.server 4174 --bind 127.0.0.1
```

- Flagship: http://127.0.0.1:4174/yokocho/
- Kinesis marble machine: http://127.0.0.1:4174/kinesis/
- Stride hexapod gait lab: http://127.0.0.1:4174/stride/
- Rain Console instrument: http://127.0.0.1:4174/rain-console/
- Gravity Lab orbital simulator: http://127.0.0.1:4174/gravity/
- Alluvial erosion sculptor: http://127.0.0.1:4174/alluvial/
- Tessell WFC synthesis lab: http://127.0.0.1:4174/tessell/
- Tidal Fidelity survival RTS: http://127.0.0.1:4174/tidal-fidelity/
- Verdant botany studio: http://127.0.0.1:4174/verdant/
- Cartographer atlas generator: http://127.0.0.1:4174/cartographer/
- Catalina desktop portfolio: http://127.0.0.1:4174/catalina/
- Earlier balcony experiment: http://127.0.0.1:4174/balcony-test/

No build step is required; Three.js modules are vendored for deterministic static deployment.

## Automated validation

With the static server running and Chrome exposing its CDP endpoint, run:

```bash
node tools/validate-portfolio.mjs
```

The harness checks the landing grid and boots Yokocho, Kinesis, Stride, Rain Console, Gravity Lab, Alluvial, Tessell, Tidal Fidelity, and Catalina in real browser tabs. It exercises key controls, captures screenshots, watches for console/page errors, and writes `validation-output/report.json`. Generated validation output is gitignored.

### Gravity Lab notes

Gravity Lab (`/gravity/`) integrates every body with fixed-step velocity Verlet in normalized units. Scenarios include a single-star Kepler system with massless belt debris, a circumbinary cascade, and the Chenciner–Montgomery figure-eight three-body solution. Probe launches copy live state into a temporary system for forward orbit prediction, and collisions merge momentum-conservingly. Energy drift and angular momentum are displayed live as numerical health diagnostics.

## Agentic skills

The [`skills/`](./skills/) directory contains three production-grade skills for AI agents building interactive web work — artifact architecture, CDP browser validation, and procedural WebAudio — distilled from measured lessons in this repo (draw-call forensics, trusted-input requirements, erosion brush artifacts, integrator energy behavior). They are written to be installed as agent skills but read fine as engineering notes.

### Cartographer, Verdant, and Physarum notes

Cartographer (`/cartographer/`) reuses the Alluvial erosion engine as a library: an fbm island heightfield with ridged-noise interior uplift is carved by tens of thousands of erosion droplets, rivers are traced over a blurred copy of the field (raw erosion output is full of micro-pits that trap steepest-descent walks), biomes classify by latitude/altitude/moisture, and settlements score sites by fresh water, coast, and flatness — inked onto parchment with generated names.

Verdant (`/verdant/`) grows trees with leader/lateral branching architecture (the first child continues the leader; laterals whorl around it), per-vertex birth/flex attributes driving vertex-shader wind, seedling regrowth animation, and season uniforms that repaint or shed the canopy. Species share one shader program cache — keyed by species so uniforms never cross-contaminate.

Physarum (`/physarum/`) recreates the Tokyo rail experiment (Tero et al., 2010): ~26k agents deposit pheromone, sense three points ahead, and steer toward the strongest gradient while the trail field diffuses and decays. Food sources project static long-range attractant halos — the strength that best reproduces city-linking behavior was found by parameter sweep (0.27 halo scale, ~71% food connectivity). Dish edges repel agents so networks don't rail along the border; erase cuts both food and trail.
