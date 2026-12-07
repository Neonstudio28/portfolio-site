---
name: procedural-webaudio-instruments
description: Build browser-native procedural audio instruments and spatial soundscapes with the Web Audio API — sequencer timing, noise synthesis, convolution reverb, gesture requirements, recording, and the pitfalls that make most WebAudio toys sound cheap. Use when creating generative music tools, ambient soundscapes, or audio-reactive visuals.
---

# Procedural WebAudio Instruments

Patterns for browser audio that sounds designed rather than like a browser demo. Distilled from building a generative rain instrument (drum/bass sequencer, convolution reverb, tape recording) and a spatialized city soundscape (rain, thunder, trains, signage buzz).

## Non-negotiable platform rules

- **AudioContext requires a trusted user gesture.** `new AudioContext()` starts `suspended` unless resumed inside a real click/keypress handler. Synthetic `.click()` from scripts does not count; neither does CDP `Runtime.evaluate` — use `Input.dispatchMouseEvent` in test harnesses. Design the UI so the power button *is* the gesture.
- **Never schedule audio in `setTimeout`/`setInterval`.** The main thread jitters tens of milliseconds. Use lookahead scheduling: a fast interval (25ms) that schedules everything due in the next ~100ms onto `ctx.currentTime`-based times on the audio clock.
- **One context, one master gain.** Everything routes through a master `GainNode` so the power toggle is a clean ramp, not a hard cut (clicks/pops come from instantaneous gain jumps — always `setTargetAtTime` with a small time constant).

## Making synthesis sound expensive

Cheap demos use raw oscillators. Real instruments layer:

1. **Shaped noise, not tones, for natural phenomena.** Rain is filtered noise: white noise through a lowpass whose frequency follows intensity, plus a highpass hiss layer, plus sparse discrete droplet pings (short sine bursts with fast exponential decay). Thunder is brown noise with a slow amplitude envelope and lowpass sweep.
2. **Convolution reverb is the biggest quality-per-line upgrade.** Generate the impulse response procedurally: 1.5–2.5s of exponentially decaying noise, stereo-decorrelated (independent noise per channel). `ConvolverNode` + a dry/wet mix makes even simple synth voices sit in a space.
3. **Musical constraints.** Pick a scale (pentatonic is forgiving — e.g. `[392, 440, 523.25, 587.33, 659.25, 783.99, 880]`) and quantized subdivisions. Randomness belongs in *which* scale degree and *velocity/timing humanization* (±5–15ms), never in raw frequency.
4. **Every voice needs an envelope.** Minimum: exponential attack ~2–10ms, decay shaped with `exponentialRampToValueAtTime` (never to 0 — use 0.0001). Percussion wants pitch envelopes too: membrane drums drop pitch over the first 30–80ms.
5. **Movement over time.** Slow LFOs on filter cutoff, pan, or gain at 0.05–0.3Hz. Static patches read as synthetic within seconds.

## Instruments need performance input

A grid of toggles is a sequencer, not an instrument. Add at least one continuous performance surface: an XY pad mapped to two musically safe parameters (filter cutoff × reverb wet, or density × brightness), with touch/pointer support and visual feedback. Persist user patterns to `localStorage`.

## Visual feedback is half the perceived quality

- `AnalyserNode` with `fftSize` 2048 gives both spectrum (`getByteFrequencyData`) and waveform (`getByteTimeDomainData`) — draw both on a small canvas scope. Mirror the audio clock in visual events: trigger marble hits, pedal flashes, or waveform pulses from the *scheduled* audio events, not independent timers, so sound and visuals never drift apart.
- Visualize *intent*: show the lookahead-scheduled steps lighting up slightly before they sound. Users perceive this as tightness.

## Recording

`MediaStreamDestination` + `MediaRecorder` produces a WebM take of everything routed through it. Gotchas:

- Connect the destination in parallel with the speakers, not in series.
- Ask for chunks in `ondataavailable`, collect, and build the Blob on `stop` — then surface a real `<a download>` link rather than auto-downloading.
- Validate recording in harnesses by clicking record with real CDP input, waiting ~500ms, stopping, and checking the download link appears.

## Testability

Expose `window.__audio = { ctx, running, step }` state. Scripted checks that work well: context state is `running` after a real-input power click, sequencer step counter advances, recording produces a download link. Loudness/frequency *quality* cannot be asserted cheaply — say so explicitly in test reports instead of claiming audio was "verified".
