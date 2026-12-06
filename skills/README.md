# Agentic Skills

Production-grade skills for AI agents (and humans) building interactive web experiences, distilled from building this portfolio's six artifacts in one session. Each skill encodes measured, verified lessons — not generic advice — with the specific pitfalls that only surface when you actually ship.

| Skill | What it covers |
|---|---|
| [interactive-artifact-forge](./interactive-artifact-forge/SKILL.md) | Building portfolio-grade WebGL artifacts: systems-first design, typed-array simulation, draw-call pitfalls (transmission passes, instancing, `renderer.info` resets), validation-driven ship criteria |
| [cdp-browser-validation](./cdp-browser-validation/SKILL.md) | Dependency-free end-to-end browser validation over raw Chrome DevTools Protocol: trusted-input gestures, state-based assertions, error watching, evidence capture |
| [procedural-webaudio-instruments](./procedural-webaudio-instruments/SKILL.md) | WebAudio instruments that sound designed: lookahead scheduling, shaped noise, procedural convolution reverb, performance surfaces, MediaRecorder takes |

The validation harness referenced by these skills is real, working code in [`../tools/validate-portfolio.mjs`](../tools/validate-portfolio.mjs) — 33 checks across six live artifacts.
