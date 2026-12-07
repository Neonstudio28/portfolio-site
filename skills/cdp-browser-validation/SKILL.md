---
name: cdp-browser-validation
description: Validate interactive browser apps end-to-end using raw Chrome DevTools Protocol — no Puppeteer dependency. Covers real-input clicks, physics/state assertions through debug interfaces, screenshot evidence, and console-error watching. Use when you need repeatable browser validation of canvas/WebGL apps where DOM-only testing is blind.
---

# CDP Browser Validation

Pattern for writing dependency-free browser validation harnesses against Chrome's DevTools Protocol. Proven on six WebGL/WebAudio artifacts: `tools/validate-portfolio.mjs` runs 33 checks across six apps in ~90 seconds.

## Why raw CDP

- Chrome is usually already running with `--remote-debugging-port` on dev/CI machines; you only need a WebSocket, which Node 22+ has built in. No `npm install puppeteer`, no browser download.
- You can validate the *exact* browser the user or test environment uses, with its real GPU/driver situation, cookies, and window state.

## Core harness shape

```js
const endpoint = process.env.CDP_ENDPOINT ?? 'http://localhost:29229';
const list = await (await fetch(endpoint + '/json/list')).json();

async function openPage(url) {
  const { targetId } = await cdpSend('Target.createTarget', { url: 'about:blank' });
  // attach via Target.attachToTarget flatten:true, then enable Page/Runtime/Input domains
}
```

Key implementation rules:

1. **Use the flattened session protocol** (`Target.attachToTarget` with `flatten: true`) and route commands by `sessionId`. The naive alternative — one WebSocket per tab via `webSocketDebuggerUrl` — works too and is simpler for small harnesses.
2. **Synthetic clicks don't count as user gestures.** WebAudio contexts, clipboard, and fullscreen require a *real* user gesture. `Runtime.evaluate` with `el.click()` is not one. Use `Input.dispatchMouseEvent` (`mousePressed`/`mouseReleased` at element coordinates) — CDP input events are trusted gestures. Get coordinates with `getBoundingClientRect` first.
3. **Never assert on pixels when you can assert on state.** Require the app to expose `window.__app = { getStats() }`. A physics check like `energyDrift < 0.005` or `foot.y - terrainHeight < 0.08` is deterministic; screenshots are evidence for humans, not assertions.
4. **Watch console and exceptions from the start.** Subscribe to `Runtime.consoleAPICalled` and `Runtime.exceptionThrown` per page and fail the page on any error — WebGL apps frequently "work" while throwing on every frame.
5. **Race-proof async assertions.** Probe state *synchronously* right after the triggering evaluate (e.g. body count right after `launchProbe`), because waiting even 300ms lets the simulation evolve (probes can collide and merge before you count them).
6. **Write a machine-readable report.** `report.json` with per-check `{name, pass, details}` plus screenshot paths; print only the failures to stdout. Exit non-zero on any failure so CI can gate on it.

## Checklist per artifact

- boot: no exceptions during load + first 2 seconds
- primary control: starts/stops the core loop, verified via stats not button text
- the one creative input (drag-launch, brush, pad) exercised through `Input.dispatchMouseEvent` mouse movement, not synthetic DOM events
- a numerical invariant (energy drift, contact distance, body counts, cycle completion)
- a state reset path (scenario switch, preset reload) returning to known counts
- download/export paths produce a visible, populated link
- errors absent across the whole run

## Evidence capture

- `Page.captureScreenshot` after the interesting state, saved to a gitignored output dir.
- Screenshots are for the human report; assertions never depend on them.
- When reporting to humans, record *what the software renderer can't tell you*: on software-WebGL VMs (Microsoft Basic Render Driver), fps and smoothness evidence is environment-limited — say so explicitly instead of treating it as a product defect.

## Anti-patterns

- Asserting `document.title` or canvas presence as "the app works" — canvas apps fail silently behind a render loop.
- `await new Promise(r => setTimeout(r, fixed))` as the only synchronization — fine for demos, but prefer polling `getStats()` until a condition holds with a timeout.
- Letting one page's failure abort the harness: wrap each page validator in try/catch, record the failure, continue.
