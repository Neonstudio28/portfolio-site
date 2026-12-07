---
name: interactive-artifact-forge
description: Build polished, portfolio-grade interactive WebGL artifacts (Three.js or raw WebGL) that hold up to expert review — architecture patterns, performance budgets, interaction depth, and the specific pitfalls that make demos look amateur. Use when creating any interactive 3D/canvas/WebGL experience meant to impress.
---

# Interactive Artifact Forge

Guidance for building interactive browser artifacts that survive expert scrutiny. Distilled from building six production artifacts (procedural city, marble machine, hexapod locomotion, N-body simulator, erosion sculptor, audio instrument) in a single session.

## Before writing code

1. **Pick a systems concept, not a visual.** Reviewers have seen a thousand shader blobs. What impresses is a coherent simulated system: a machine with a working state graph, bodies obeying conservation laws, erosion that actually transports sediment. Define the *system rules* first; the visuals are a projection of the system state.
2. **Look up real references.** Before modeling anything real-world (places, machines, creatures), study reference images. Procedural output without reference grounding reads as generic noise.
3. **One parameterization, many consumers.** The strongest pattern: a single mathematical description (curve paths, heightfield, phase offsets) consumed independently by visuals, simulation, audio triggers, and camera logic. Example: in the marble machine, `CurvePath.point(u)` drives rail geometry, marble positions, xylophone hit detection, and follow-camera — they can never disagree.

## Architecture

- **Static ES modules, no build step.** Vendor Three.js once (`vendor/three/`), share across artifacts with import maps. Instant deployment anywhere, zero toolchain fragility.
- **Flat typed arrays for simulation state.** Heightfields, N-body state, particle data belong in `Float32Array`/`Float64Array`, not object graphs. Physics code should be renderer-agnostic and testable in pure Node (`node --check` plus numeric assertions).
- **Deterministic seeds.** Use `mulberry32`-style seeded RNG for layout/noise so every viewer sees the same authored result and screenshots are reproducible.
- **Expose a debug interface.** Every artifact should set `window.__<name> = { getStats(), step(), ... }`. This is what makes scripted end-to-end validation possible — you cannot verify a physics sim through pixels.

## Performance pitfalls that actually bite

- **`transmission` materials are a hidden second render pass.** `MeshPhysicalMaterial` with `transmission > 0` re-renders the scene into a transmission target — measured 831 → 462 draw calls when replaced with alpha-blended glass. Never use transmission casually in dense scenes.
- **Instance repeated geometry.** Gear teeth, rail ties, bolts: `InstancedMesh`. Measured 368 → ~204 draw calls in the marble machine.
- **`renderer.info` resets per render pass.** With postprocessing, `renderer.info.render.calls` reads only the last pass — a falsely low number. Set `renderer.info.autoReset = false` and call `renderer.info.reset()` manually at frame start.
- **FPS from clamped dt is fiction.** If you clamp `dt` for simulation stability, measure fps from the *unclamped* frame delta.
- **Merging geometry with leftover groups.** After `mergeGeometries`, strip `geometry.groups` on single-material meshes or you pay phantom draw-range overhead.
- **Software WebGL on CI/VMs.** Windows VMs often expose Microsoft Basic Render Driver. Check `WEBGL_debug_renderer_info` before believing any fps number, and report it as environment-limited rather than app-slow.

## Interaction depth checklist

An artifact is "deep" when most of these are true:

- State changes are irreversible-ish and accumulate (erosion, collisions, deliveries) — not just toggles.
- At least one creative input: drag-to-launch with velocity, sculpting brush, XY performance pad.
- Live telemetry that teaches something real (energy drift exposes integrator quality; don't hide numerical error).
- An inspection mode: x-ray, skeleton view, skeleton markers, notes panel explaining the actual math.
- Keyboard shortcuts *and* visible buttons.
- `prefers-reduced-motion` respected (start paused).
- Sound is procedural, off by default, and gated behind a user gesture.

## Physics correctness rules

- Fixed-step integrators with an accumulator; never integrate with raw frame dt.
- Velocity Verlet for orbital mechanics (energy behavior is visibly better than Euler; show the drift in telemetry).
- Collision merging must conserve momentum: mass-weighted position and velocity.
- For droplet/particle erosion, erosion brushes must be distance-weighted over a radius and biased by fractional position — single-cell erosion creates the classic spike artifact.
- Validate invariants numerically in the test harness (energy drift < threshold, foot-to-ground distance < epsilon), not by eyeballing.

## Ship criteria

- Zero console errors across every interaction path.
- A scripted harness check for every primary control (see `cdp-browser-validation` skill).
- Draw calls and triangle counts measured and within budget for the artifact type.
- Works from a static subpath: all asset URLs relative, never root-absolute.
- Notes panel or case-study copy that explains the real technique — the explanation is part of the portfolio value.
