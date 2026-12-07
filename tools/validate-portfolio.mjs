#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';

const endpoint = process.env.CDP_ENDPOINT ?? 'http://localhost:29229';
const base = process.env.PORTFOLIO_BASE ?? 'http://127.0.0.1:4174';
const outDir = path.resolve(process.env.VALIDATION_OUT ?? 'validation-output');
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const version = await (await fetch(`${endpoint}/json/version`)).json();
const ws = new WebSocket(version.webSocketDebuggerUrl);
let nextId = 1;
const pending = new Map();
ws.onmessage = (event) => {
  const message = JSON.parse(event.data);
  if (!message.id || !pending.has(message.id)) return;
  const { resolve, reject } = pending.get(message.id);
  pending.delete(message.id);
  message.error ? reject(new Error(message.error.message)) : resolve(message.result);
};
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
function send(method, params = {}, sessionId) {
  const id = nextId++;
  const payload = { id, method, params };
  if (sessionId) payload.sessionId = sessionId;
  ws.send(JSON.stringify(payload));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

async function openPage(url, width = 1440, height = 960) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const events = [];
  const listener = (event) => {
    const message = JSON.parse(event.data);
    if (message.method === 'Runtime.exceptionThrown') events.push({ type: 'exception', text: message.params.exceptionDetails.text + ' ' + (message.params.exceptionDetails.exception?.description ?? '') });
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') events.push({ type: 'console-error', text: message.params.entry.text });
  };
  ws.addEventListener('message', listener);
  await send('Runtime.enable', {}, sessionId);
  await send('Log.enable', {}, sessionId);
  await send('Page.enable', {}, sessionId);
  await send('Network.enable', {}, sessionId);
  await send('Network.setCacheDisabled', { cacheDisabled: true }, sessionId);
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 900 }, sessionId);
  await send('Page.navigate', { url }, sessionId);
  return { targetId, sessionId, events, listener };
}
async function closePage(page) {
  ws.removeEventListener('message', page.listener);
  await send('Target.closeTarget', { targetId: page.targetId });
}
async function evaluate(page, expression, awaitPromise = false) {
  const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise }, page.sessionId);
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text + ' ' + (result.exceptionDetails.exception?.description ?? ''));
  return result.result.value;
}
async function shot(page, name) {
  const result = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false }, page.sessionId);
  const file = path.join(outDir, `${name}.png`);
  await fs.writeFile(file, Buffer.from(result.data, 'base64'));
  return file;
}
async function realClick(page, selector) {
  const point = await evaluate(page, `(()=>{const r=document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})()`);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', clickCount: 1 }, page.sessionId);
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', clickCount: 1 }, page.sessionId);
}
function check(result, name, condition, details = {}) {
  result.checks.push({ name, pass: Boolean(condition), details });
}

async function validateLanding() {
  const page = await openPage(`${base}/`);
  await wait(1200);
  const data = await evaluate(page, `(()=>({cards:[...document.querySelectorAll('.project-card')].map(a=>({href:a.getAttribute('href'),title:a.querySelector('h3')?.textContent,image:getComputedStyle(a).backgroundImage.includes('url')})),hero:document.querySelector('h1')?.textContent}))()`);
  const result = { page: 'landing', checks: [], events: page.events, screenshot: await shot(page, 'landing') };
  check(result, 'twelve project cards render', data.cards.length >= 13, { count: data.cards.length });
  check(result, 'all new artifact links present', ['yokocho/','kinesis/','stride/','rain-console/','gravity/','alluvial/','tessell/'].every((href) => data.cards.some((card) => card.href === href || card.href === '/' + href)), data.cards);
  check(result, 'visual thumbnails assigned', data.cards.filter((card) => card.image).length >= 4, data.cards);
  await closePage(page);
  return result;
}

async function validateYokocho() {
  const page = await openPage(`${base}/yokocho/`);
  await wait(3600);
  const data = await evaluate(page, `(()=>{document.getElementById('quest-button')?.click();return {ready:!!window.__yokocho,stats:window.__yokocho?.getStats?.(),questHidden:document.getElementById('quest-panel')?.hidden,title:document.getElementById('quest-title')?.textContent}})()`);
  await wait(600);
  const after = await evaluate(page, `(()=>({state:window.__yokocho?.game?.state,timer:document.getElementById('quest-timer')?.textContent,distance:document.getElementById('quest-distance')?.textContent}))()`);
  const result = { page: 'yokocho', checks: [], events: page.events, screenshot: await shot(page, 'yokocho') };
  check(result, 'scene exposes runtime and stats', data.ready && data.stats?.calls > 0, { calls: data.stats?.calls, quality: data.stats?.quality });
  check(result, 'delivery mode starts', data.questHidden === false && after.state === 'active', { title: data.title, timer: after.timer, distance: after.distance });
  check(result, 'renderer errors absent', page.events.length === 0, page.events);
  await closePage(page);
  return result;
}

async function validateKinesis() {
  const page = await openPage(`${base}/kinesis/`);
  await wait(1800);
  const data = await evaluate(page, `(async()=>{window.__kinesis.setRunning(true);window.__kinesis.sim.speedScale=1;await new Promise(r=>setTimeout(r,1800));document.getElementById('route').click();document.getElementById('xray').click();return {stats:window.__kinesis.getStats(),route:window.__kinesis.sim.routeMode,xray:window.__kinesis.machine.materials.walnut.opacity,positions:window.__kinesis.machine.marbles.map(m=>m.mesh.position.length())}})()`, true);
  const result = { page: 'kinesis', checks: [], events: page.events, screenshot: await shot(page, 'kinesis') };
  check(result, 'marble simulation advances', data.stats.running && data.positions.every((v) => v > 0.5), { paths: data.stats.marblePaths, positions: data.positions });
  check(result, 'route and x-ray controls mutate scene', data.route === 'spiral' && data.xray < 0.5, { route: data.route, xray: data.xray });
  check(result, 'draw calls within budget', data.stats.calls < 260, { calls: data.stats.calls, triangles: data.stats.triangles });
  check(result, 'renderer errors absent', page.events.length === 0, page.events);
  await closePage(page);
  return result;
}

async function validateStride() {
  const page = await openPage(`${base}/stride/`);
  await wait(2600);
  const data = await evaluate(page, `(()=>{document.querySelector('[data-gait="ripple"]').click();document.getElementById('skeleton').click();const stats=window.__stride.getStats();const stance=stats.legs.filter(l=>!l.transfer).map(l=>Math.abs((l.foot[1]-.045)-l.ground));return {stats,markers:window.__stride.robot.legs.filter(l=>l.marker?.visible).length,shell:window.__stride.robot.materials.shell.opacity,maxContactError:Math.max(...stance)}})()`);
  const result = { page: 'stride', checks: [], events: page.events, screenshot: await shot(page, 'stride') };
  check(result, 'autopilot locomotion advances', data.stats.steps > 0 && data.stats.velocity > 0.35, { steps: data.stats.steps, velocity: data.stats.velocity });
  check(result, 'stance feet track terrain', data.maxContactError < 0.08, { maxContactError: data.maxContactError });
  check(result, 'gait and skeleton controls work', data.stats.gait === 'ripple' && data.markers === 6 && data.shell < 0.3, { gait: data.stats.gait, markers: data.markers, shell: data.shell });
  check(result, 'draw calls within budget', data.stats.calls < 220, { calls: data.stats.calls });
  check(result, 'renderer errors absent', page.events.length === 0, page.events);
  await closePage(page);
  return result;
}

async function validateRainConsole() {
  const page = await openPage(`${base}/rain-console/`);
  await wait(1500);
  await realClick(page, '#power');
  await wait(900);
  const data = await evaluate(page, `(async()=>{document.getElementById('record').click();await new Promise(r=>setTimeout(r,450));document.getElementById('record').click();await new Promise(r=>setTimeout(r,500));return {running:window.__rainConsole?.engine.running,state:window.__rainConsole?.engine.ctx?.state,step:window.__rainConsole?.engine.step,downloadHidden:document.getElementById('download').hidden,downloadText:document.getElementById('download').textContent}})()`, true);
  const result = { page: 'rain-console', checks: [], events: page.events, screenshot: await shot(page, 'rain-console') };
  check(result, 'real click starts audio graph', data.running === true && data.state === 'running' && data.step > 0, data);
  check(result, 'recording produces download', data.downloadHidden === false && data.downloadText.includes('Download'), { downloadText: data.downloadText });
  check(result, 'renderer/audio errors absent', page.events.length === 0, page.events);
  await closePage(page);
  return result;
}

async function validateGravity() {
  const page = await openPage(`${base}/gravity/`);
  await wait(2200);
  const data = await evaluate(page, `(async()=>{
    if(!window.__gravity.running)document.getElementById('power').click();
    await new Promise(r=>setTimeout(r,2500));
    const before=window.__gravity.getStats();
    const preProbe=window.__gravity.getStats().bodies;
    window.__gravity.launchProbe(6,0,0,2.2);
    const immediate=window.__gravity.system.bodies.length;
    await new Promise(r=>setTimeout(r,300));
    const afterProbe={bodies:Math.max(immediate,preProbe)};
    window.__gravity.loadScenario('figure8');
    await new Promise(r=>setTimeout(r,1500));
    const fig=window.__gravity.getStats();
    window.__gravity.loadScenario('kepler');
    await new Promise(r=>setTimeout(r,800));
    return {before,afterProbe,fig,resetBodies:window.__gravity.getStats().bodies};
  })()`, true);
  const result = { page: 'gravity', checks: [], events: page.events, screenshot: await shot(page, 'gravity') };
  check(result, 'simulation advances steps', data.before.steps > 30, { steps: data.before.steps });
  check(result, 'energy drift small in kepler', Math.abs(data.before.energyDrift) < 0.005, { drift: data.before.energyDrift });
  check(result, 'probe launch adds body', data.afterProbe.bodies > data.before.bodies, { before: data.before.bodies, after: data.afterProbe.bodies });
  check(result, 'figure eight runs three bodies', data.fig.bodies === 3 && data.fig.steps > 0, { bodies: data.fig.bodies, steps: data.fig.steps });
  check(result, 'scenario reset restores belt', data.resetBodies > 80, { bodies: data.resetBodies });
  check(result, 'errors absent', page.events.length === 0, page.events);
  await closePage(page);
  return result;
}

async function validateAlluvial() {
  const page = await openPage(`${base}/alluvial/`);
  await wait(3500);
  const data = await evaluate(page, `(async()=>{
    if(!window.__alluvial.running)document.getElementById('power').click();
    await new Promise(r=>setTimeout(r,1800));
    const running=window.__alluvial.getStats();
    const before=running.droplets;
    window.__alluvial.simulate(1500);
    const moreDroplets=window.__alluvial.terrain.totalDroplets;
    const hBefore=window.__alluvial.terrain.height[96*192+96];
    window.__alluvial.sculpt(96,96,8,0.05);
    const hAfter=window.__alluvial.terrain.height[96*192+96];
    window.__alluvial.loadPreset('crater');
    const craterDroplets=window.__alluvial.terrain.totalDroplets;
    document.getElementById('export').click();
    return {running,before,moreDroplets,hBefore,hAfter,craterDroplets,downloadHidden:document.getElementById('download').hidden};
  })()`, true);
  const result = { page: 'alluvial', checks: [], events: page.events, screenshot: await shot(page, 'alluvial') };
  check(result, 'ambient erosion advances', data.running.droplets > 1000, { droplets: data.running.droplets });
  check(result, 'manual droplet batch adds', data.moreDroplets > data.before, { before: data.before, after: data.moreDroplets });
  check(result, 'eroded mass positive', data.running.eroded > 10, { eroded: data.running.eroded });
  check(result, 'sculpt brush changes height', Math.abs(data.hAfter - data.hBefore) > 0.005, { hBefore: data.hBefore, hAfter: data.hAfter });
  check(result, 'preset reset works', data.craterDroplets === 0, { droplets: data.craterDroplets });
  check(result, 'export produces download', data.downloadHidden === false, {});
  check(result, 'errors absent', page.events.length === 0, page.events);
  await closePage(page);
  return result;
}

async function validateTessell() {
  const page = await openPage(`${base}/tessell/`);
  await wait(3500);
  const data = await evaluate(page, `(async()=>{
    if(!window.__tessell.running)document.getElementById('power').click();
    await new Promise(r=>setTimeout(r,5000));
    const mid=window.__tessell.getStats();
    document.querySelector('[data-sample="circuit"]').click();
    await new Promise(r=>setTimeout(r,1200));
    const circuit=window.__tessell.getStats();
    document.getElementById('finish').click();
    await new Promise(r=>setTimeout(r,2500));
    return {mid,circuit,after:window.__tessell.getStats()};
  })()`, true);
  const result = { page: 'tessell', checks: [], events: page.events, screenshot: await shot(page, 'tessell') };
  check(result, 'collapse advances', data.mid.collapsed > 30, { collapsed: data.mid.collapsed });
  check(result, 'patterns extracted', data.mid.patterns > 100, { patterns: data.mid.patterns });
  check(result, 'sample switch rebuilds', data.circuit.sample === 'circuit', { sample: data.circuit.sample });
  check(result, 'finish completes or reseeds', data.after.done === true || data.after.restarts > 0, { done: data.after.done, restarts: data.after.restarts, collapsed: data.after.collapsed });
  check(result, 'errors absent', page.events.length === 0, page.events);
  await closePage(page);
  return result;
}

async function validateTidal() {
  const page = await openPage(`${base}/tidal-fidelity/`);
  await wait(3000);
  const data = await evaluate(page, `(async()=>{
    const tf=window.__tf; if(!tf) return {err:'no tf'};
    document.getElementById('launch').click();
    await new Promise(r=>setTimeout(r,1200));
    const boot=tf.getStats();
    const nodes=tf.nodes(); const sc=nodes.find(n=>n.kind==='scrap');
    tf.teleport(sc.x,sc.z);
    await new Promise(r=>setTimeout(r,2500));
    const mined=tf.getStats();
    tf.teleport(0,2);
    await new Promise(r=>setTimeout(r,1200));
    const deposited=tf.getStats();
    tf.give('scrap',200);tf.give('magnetite',50);tf.give('copper',50);
    await new Promise(r=>setTimeout(r,1500));
    document.querySelector('[data-build="worker"]').click();
    document.querySelector('[data-build="turret"]').click();
    await new Promise(r=>setTimeout(r,1500));
    return {boot,mined,deposited,after:tf.getStats()};
  })()`, true);
  const result = { page: 'tidal-fidelity', checks: [], events: page.events, screenshot: await shot(page, 'tidal') };
  check(result, 'debug api present', !data.err, data.err);
  check(result, 'game enters run phase', data.boot.phase === 'run', { phase: data.boot.phase });
  check(result, 'mining fills cargo', data.mined.cargo.scrap > 0.5, { cargo: data.mined.cargo.scrap });
  check(result, 'deposit moves scrap to resources', data.deposited.resources.scrap > 0.5 && data.deposited.cargo.scrap === 0, { res: data.deposited.resources.scrap });
  check(result, 'quota deposit tracked', data.deposited.deposited > 0, { deposited: data.deposited.deposited });
  check(result, 'building construction works', data.after.workers >= 1 && data.after.turrets >= 1, { w: data.after.workers, t: data.after.turrets });
  check(result, 'tide wheel advances', data.after.tide !== data.boot.tide, { t0: data.boot.tide, t1: data.after.tide });
  check(result, 'errors absent', page.events.length === 0, page.events);
  await closePage(page);
  return result;
}

async function validateVerdant() {
  const page = await openPage(`${base}/verdant/`);
  await wait(3500);
  const data = await evaluate(page, `(async()=>{
    const v=window.__verdant; if(!v) return {err:'no api'};
    const before=v.getStats();
    v.setSpecies('pine');
    await new Promise(r=>setTimeout(r,800));
    const pine=v.getStats();
    v.setSpecies('sakura');
    await new Promise(r=>setTimeout(r,800));
    const sakura=v.getStats();
    const s=document.getElementById('season'); s.value=55; s.dispatchEvent(new Event('input'));
    const w=document.getElementById('wind'); w.value=80; w.dispatchEvent(new Event('input'));
    document.getElementById('regrow').click();
    await new Promise(r=>setTimeout(r,600));
    return {before,pine,sakura,after:v.getStats()};
  })()`, true);
  const result = { page: 'verdant', checks: [], events: page.events, screenshot: await shot(page, 'verdant') };
  check(result, 'debug api present', !data.err, data.err);
  check(result, 'tree geometry generated', data.before.branches > 100 && data.before.leaves > 500, { b: data.before.branches, l: data.before.leaves });
  check(result, 'species switching works', data.pine.species === 'pine' && data.sakura.species === 'sakura', {});
  check(result, 'branch count bounded', data.pine.branches < 5000, { pine: data.pine.branches });
  check(result, 'draw calls low', data.after.draws < 12, { draws: data.after.draws });
  check(result, 'regrow resets growth', data.after.growth < 1, { growth: data.after.growth });
  check(result, 'errors absent', page.events.length === 0, page.events);
  await closePage(page);
  return result;
}

async function validateCartographer() {
  const page = await openPage(`${base}/cartographer/`);
  await wait(5000);
  const data = await evaluate(page, `(async()=>{
    const c=window.__cartographer; if(!c) return {err:'no api'};
    const first=c.getStats();
    const seedBefore=first.seed;
    document.getElementById('regen').click();
    await new Promise(r=>setTimeout(r,4500));
    const second=c.getStats();
    return {first,second,seedChanged:second.seed!==seedBefore};
  })()`, true);
  const result = { page: 'cartographer', checks: [], events: page.events, screenshot: await shot(page, 'cartographer') };
  check(result, 'debug api present', !data.err, data.err);
  check(result, 'world generated with rivers', data.first.rivers >= 4, { rivers: data.first.rivers });
  check(result, 'settlements placed', data.first.settlements >= 4, { settlements: data.first.settlements });
  check(result, 'biome variety exists', Object.keys(data.first.biomeCounts).length >= 5, { biomes: Object.keys(data.first.biomeCounts).length });
  check(result, 'regeneration produces new seed', data.seedChanged, {});
  check(result, 'new world also valid', data.second.rivers >= 2 && data.second.settlements >= 2, { rivers: data.second.rivers });
  check(result, 'errors absent', page.events.length === 0, page.events);
  await closePage(page);
  return result;
}

async function validatePhysarum() {
  const page = await openPage(`${base}/physarum/`);
  await wait(2500);
  const data = await evaluate(page, `(async()=>{
    const p=window.__physarum; if(!p) return {err:'no api'};
    p.pause(true);
    p.tick(500);
    const stats=p.getStats();
    p.applyPreset('ring');
    const presetSwitched=p.getStats().preset==='ring';
    p.applyPreset('tokyo');
    return {stats,presetSwitched};
  })()`, true);
  const result = { page: 'physarum', checks: [], events: page.events, screenshot: await shot(page, 'physarum') };
  check(result, 'debug api present', !data.err, data.err);
  check(result, 'simulation advances', data.stats && data.stats.steps >= 500, { steps: data.stats && data.stats.steps });
  check(result, 'trail network forms', data.stats && data.stats.trailMass > 50000, { mass: data.stats && Math.round(data.stats.trailMass) });
  check(result, 'food sources connect', data.stats && data.stats.connectivity.connected >= 3, { connectivity: data.stats && data.stats.connectivity });
  check(result, 'presets switch', data.presetSwitched === true, {});
  check(result, 'errors absent', page.events.length === 0, page.events);
  await closePage(page);
  return result;
}

async function validateCatalina() {
  const page = await openPage(`${base}/catalina/`);
  await wait(1800);
  const data = await evaluate(page, `(()=>({title:document.title,text:document.body.innerText.slice(0,240),windows:document.querySelectorAll('.window').length}))()`);
  const result = { page: 'catalina', checks: [], events: page.events, screenshot: await shot(page, 'catalina') };
  check(result, 'desktop portfolio boots', data.text.length > 80, { title: data.title, windows: data.windows });
  check(result, 'errors absent', page.events.length === 0, page.events);
  await closePage(page);
  return result;
}

await fs.mkdir(outDir, { recursive: true });
const started = new Date().toISOString();
const results = [];
for (const validate of [validateLanding, validateYokocho, validateKinesis, validateStride, validateRainConsole, validateGravity, validateAlluvial, validateTessell, validateTidal, validateVerdant, validateCartographer, validatePhysarum, validateCatalina]) {
  try {
    results.push(await validate());
  } catch (error) {
    results.push({ page: validate.name, checks: [{ name: 'harness completed', pass: false, details: { error: String(error.stack || error) } }], events: [] });
  }
}
const failed = results.flatMap((result) => result.checks.filter((item) => !item.pass).map((item) => ({ page: result.page, check: item.name, details: item.details })));
const report = { started, base, endpoint, passed: failed.length === 0, totalChecks: results.reduce((sum, result) => sum + result.checks.length, 0), failed, results };
await fs.writeFile(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ passed: report.passed, totalChecks: report.totalChecks, failed, outDir }, null, 2));
ws.close();
process.exit(failed.length ? 1 : 0);
