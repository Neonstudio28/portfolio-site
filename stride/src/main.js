import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildTerrain, terrainHeight, Hexapod } from './robot.js';
import { StrideAudio } from './audio.js';

const canvas=document.getElementById('stage');
const scene=new THREE.Scene();
scene.background=new THREE.Color('#05080d');
scene.fog=new THREE.Fog('#05080d',9,20);
const camera=new THREE.PerspectiveCamera(43,innerWidth/innerHeight,.05,80);
const renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'});
renderer.setSize(innerWidth,innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.7));
renderer.outputColorSpace=THREE.SRGBColorSpace;
renderer.toneMapping=THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure=1.02;
renderer.shadowMap.enabled=true;
renderer.shadowMap.type=THREE.PCFSoftShadowMap;
renderer.info.autoReset=false;

scene.add(new THREE.HemisphereLight('#c2e9ff','#140b07',.72));
const key=new THREE.SpotLight('#ffd2a2',130,17,Math.PI/4.8,.5,1.25);
key.position.set(-4.3,6.2,4.5);key.target.position.set(0,.5,0);key.castShadow=true;key.shadow.mapSize.set(1024,1024);scene.add(key,key.target);
const rim=new THREE.PointLight('#63d8ff',30,9,1.8);rim.position.set(3.7,3.4,-2.8);scene.add(rim);
const floorGlow=new THREE.PointLight('#ff8148',10,6,2);floorGlow.position.set(-2.2,.5,2.2);scene.add(floorGlow);

buildTerrain(scene);
const robot=new Hexapod(scene);
const audio=new StrideAudio();

function box(w,h,d,mat,pos,rot=[0,0,0]){const m=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),mat);m.position.set(...pos);m.rotation.set(...rot);m.castShadow=m.receiveShadow=true;scene.add(m);return m}
const labMat=new THREE.MeshStandardMaterial({color:'#151f27',roughness:.55,metalness:.28});
const orangeMat=new THREE.MeshStandardMaterial({color:'#c85b32',roughness:.35,metalness:.42});
const cyanMat=new THREE.MeshBasicMaterial({color:'#76e7ff'});
for(const x of [-4.7,4.7])for(const z of [-4.7,4.7]){
  box(.18,1.15,.18,labMat,[x,.55,z]);
  box(.28,.05,.28,orangeMat,[x,1.15,z]);
  const lamp=new THREE.Mesh(new THREE.SphereGeometry(.065,16,10),cyanMat);lamp.position.set(x,1.25,z);scene.add(lamp);
}
for(const z of [-3.2,3.2]){
  box(.1,.8,.1,labMat,[-1.8,.4,z]);box(.1,.8,.1,labMat,[1.8,.4,z]);
  box(3.8,.08,.12,orangeMat,[0,.82,z]);
}
const cableMat=new THREE.MeshBasicMaterial({color:'#1f5764',transparent:true,opacity:.55});
for(const z of [-4.4,4.4]){
  const pts=[];for(let i=0;i<=32;i++){const x=-4.4+i/32*8.8;pts.push(new THREE.Vector3(x,.045,z+Math.sin(i*.7)*.05))}
  const curve=new THREE.CatmullRomCurve3(pts);scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve,64,.012,6),cableMat));
}


const waypointMarker=new THREE.Group();
const waypointRing=new THREE.Mesh(new THREE.TorusGeometry(.22,.012,8,42),new THREE.MeshBasicMaterial({color:'#76e7ff',transparent:true,opacity:.78}));
waypointRing.rotation.x=Math.PI/2;
const waypointDot=new THREE.Mesh(new THREE.SphereGeometry(.055,16,10),new THREE.MeshBasicMaterial({color:'#76e7ff'}));
waypointDot.position.y=.28;
waypointMarker.add(waypointRing,waypointDot);scene.add(waypointMarker);
const pulses=[];
for(let i=0;i<18;i++){
  const mat=new THREE.MeshBasicMaterial({color:i%2?'#76e7ff':'#ff8a3d',transparent:true,opacity:0,depthWrite:false});
  const ring=new THREE.Mesh(new THREE.TorusGeometry(.09,.008,8,30),mat);
  ring.rotation.x=Math.PI/2;ring.visible=false;scene.add(ring);pulses.push({ring,age:1});
}
function spawnPulse(pos){
  const pulse=pulses.find(p=>p.age>=1)||pulses[0];
  pulse.age=0;pulse.ring.visible=true;pulse.ring.position.set(pos.x,pos.y+.018,pos.z);
}

const composer=new EffectComposer(renderer);
composer.addPass(new RenderPass(scene,camera));
const bloom=new UnrealBloomPass(new THREE.Vector2(innerWidth,innerHeight),.11,.32,.86);
bloom.enabled=!new URLSearchParams(location.search).has('nobloom');composer.addPass(bloom);composer.addPass(new OutputPass());

const sim={running:true,speedScale:1,height:.78,gait:'tripod',autopilot:true,skeleton:false,time:0};
const keys=new Set();
const waypoints=[new THREE.Vector3(2.8,0,-2.6),new THREE.Vector3(3.2,0,2.4),new THREE.Vector3(-2.9,0,2.8),new THREE.Vector3(-3.2,0,-2.5)];
let waypointIndex=0;
const desiredVelocity=new THREE.Vector3();
function computeDesiredVelocity(){
  desiredVelocity.set(0,0,0);
  const manual=(keys.has('KeyW')?-1:0)+(keys.has('KeyS')?1:0);
  const strafe=(keys.has('KeyD')?1:0)+(keys.has('KeyA')?-1:0);
  if(!sim.autopilot&&(manual||strafe)){
    desiredVelocity.set(strafe,0,manual).normalize().multiplyScalar(.82*sim.speedScale);
    return;
  }
  if(sim.autopilot){
    const target=waypoints[waypointIndex];
    const dx=target.x-robot.position.x,dz=target.z-robot.position.z;
    const dist=Math.hypot(dx,dz);
    if(dist<.42){waypointIndex=(waypointIndex+1)%waypoints.length;return}
    desiredVelocity.set(dx/dist,0,dz/dist).multiplyScalar(.72*sim.speedScale);
  }
}

const orbit={target:new THREE.Vector3(0,.7,0),theta:.55,phi:1.1,radius:6.4,mode:'orbit',dragging:false,moved:0,x:0,y:0};
function cameraPreset(mode){
  orbit.mode=mode;
  if(mode==='orbit'){orbit.radius=6.4;orbit.phi=1.1;orbit.theta=.55}
  if(mode==='follow'){orbit.radius=3.4;orbit.phi=1.12}
  if(mode==='side'){orbit.radius=4.4;orbit.phi=1.34;orbit.theta=Math.PI/2}
  if(mode==='top'){orbit.radius=6.7;orbit.phi=.22}
  document.querySelectorAll('.cam').forEach(b=>b.classList.toggle('active',b.dataset.mode===mode));
}
function updateCamera(dt){
  if(orbit.mode==='follow'||orbit.mode==='side'||orbit.mode==='top')orbit.target.lerp(robot.position,.08);
  else orbit.target.lerp(new THREE.Vector3(0,.62,0),.04);
  const sp=Math.sin(orbit.phi);
  camera.position.set(orbit.target.x+orbit.radius*sp*Math.sin(orbit.theta),orbit.target.y+orbit.radius*Math.cos(orbit.phi),orbit.target.z+orbit.radius*sp*Math.cos(orbit.theta));
  camera.lookAt(orbit.target);
}
canvas.addEventListener('pointerdown',e=>{orbit.dragging=true;orbit.moved=0;orbit.x=e.clientX;orbit.y=e.clientY;canvas.setPointerCapture(e.pointerId)});
canvas.addEventListener('pointermove',e=>{if(!orbit.dragging)return;const dx=e.clientX-orbit.x,dy=e.clientY-orbit.y;orbit.moved+=Math.abs(dx)+Math.abs(dy);orbit.theta-=dx*.005;orbit.phi=THREE.MathUtils.clamp(orbit.phi-dy*.004,.18,1.48);orbit.x=e.clientX;orbit.y=e.clientY});
canvas.addEventListener('pointerup',()=>orbit.dragging=false);
canvas.addEventListener('wheel',e=>{e.preventDefault();orbit.radius=THREE.MathUtils.clamp(orbit.radius+e.deltaY*.005,2.3,11)},{passive:false});

const ui={power:document.getElementById('power'),sound:document.getElementById('sound'),autopilot:document.getElementById('autopilot'),speed:document.getElementById('speed'),speedOut:document.getElementById('speed-out'),height:document.getElementById('height'),heightOut:document.getElementById('height-out'),skeleton:document.getElementById('skeleton'),notesToggle:document.getElementById('notes-toggle'),notes:document.getElementById('notes'),reset:document.getElementById('reset'),gaitOut:document.getElementById('gait-out'),velOut:document.getElementById('vel-out'),stepsOut:document.getElementById('steps-out'),drawOut:document.getElementById('draw-out'),phase:document.getElementById('phase')};
function setRunning(v){sim.running=v;ui.power.textContent=v?'Running':'Paused';ui.power.classList.toggle('on',v)}
function setGait(gait){sim.gait=gait;robot.setGait(gait);ui.gaitOut.textContent=gait;document.querySelectorAll('#gaits button').forEach(b=>b.classList.toggle('active',b.dataset.gait===gait))}
function cycleGait(){setGait(sim.gait==='tripod'?'ripple':sim.gait==='ripple'?'wave':'tripod')}
function setSkeleton(v){sim.skeleton=v;robot.setSkeletonVisible(v);ui.skeleton.setAttribute('aria-pressed',String(v))}
ui.power.addEventListener('click',()=>setRunning(!sim.running));
ui.sound.addEventListener('click',()=>ui.sound.setAttribute('aria-pressed',String(audio.toggle())));
ui.autopilot.addEventListener('click',()=>{sim.autopilot=!sim.autopilot;ui.autopilot.setAttribute('aria-pressed',String(sim.autopilot))});
ui.speed.addEventListener('input',()=>{sim.speedScale=Number(ui.speed.value);ui.speedOut.textContent=sim.speedScale.toFixed(2)+'×'});
ui.height.addEventListener('input',()=>{sim.height=Number(ui.height.value);robot.clearance=sim.height;ui.heightOut.textContent=sim.height.toFixed(2)+'m'});
ui.skeleton.addEventListener('click',()=>setSkeleton(!sim.skeleton));
ui.notesToggle.addEventListener('click',()=>{ui.notes.hidden=!ui.notes.hidden;ui.notesToggle.setAttribute('aria-pressed',String(!ui.notes.hidden))});
ui.reset.addEventListener('click',()=>robot.reset());
document.querySelectorAll('#gaits button').forEach(b=>b.addEventListener('click',()=>setGait(b.dataset.gait)));
document.querySelectorAll('.cam').forEach(b=>b.addEventListener('click',()=>cameraPreset(b.dataset.mode)));
addEventListener('keydown',e=>{
  if(['KeyW','KeyA','KeyS','KeyD'].includes(e.code))keys.add(e.code);
  if(e.code==='Space'){e.preventDefault();setRunning(!sim.running)}
  if(e.key==='1')cameraPreset('orbit');if(e.key==='2')cameraPreset('follow');if(e.key==='3')cameraPreset('side');if(e.key==='4')cameraPreset('top');
  if(e.key.toLowerCase()==='g')cycleGait();if(e.key.toLowerCase()==='k')setSkeleton(!sim.skeleton);
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight)});

function drawPhase(){
  const ctx=ui.phase.getContext('2d');const w=ui.phase.width,h=ui.phase.height;ctx.clearRect(0,0,w,h);
  ctx.fillStyle='rgba(255,255,255,.04)';ctx.fillRect(0,0,w,h);
  ctx.font='700 10px JetBrains Mono,monospace';ctx.textBaseline='middle';
  const names=['LF','LM','LR','RF','RM','RR'];
  for(let i=0;i<6;i++){
    const y=14+i*16;const leg=robot.legs[i];
    ctx.fillStyle='#93a5ae';ctx.fillText(names[i],8,y);
    ctx.fillStyle='rgba(255,255,255,.08)';ctx.fillRect(38,y-5,190,10);
    ctx.fillStyle=leg.transfer?'#ff8a3d':'#76e7ff';ctx.fillRect(38,y-5,168*(leg.transfer?.28:.62),10);
    ctx.fillStyle='#fff';ctx.fillRect(38+168*leg.phase,y-7,2,14);
    ctx.fillStyle=leg.transfer?'#ff8a3d':'#76e7ff';ctx.fillText(leg.transfer?'trans':'stance',213,y);
  }
}

let last=performance.now()/1000,fps=60,metricTime=0;
function animate(){
  requestAnimationFrame(animate);
  const now=performance.now()/1000;const rawDt=now-last;const dt=Math.min(.045,rawDt);last=now;
  fps+=(1/Math.max(rawDt,.001)-fps)*.04;
  if(sim.running){
    sim.time+=dt;
    computeDesiredVelocity();
    robot.update(dt,desiredVelocity,sim.speedScale);
  }
  const stepping=robot.legs.filter(l=>l.transfer).length;
  audio.update(dt,Math.hypot(robot.velocity.x,robot.velocity.z),sim.running,stepping);
  while(robot.events.length)spawnPulse(robot.events.shift().position);
  for(const pulse of pulses){
    if(pulse.age>=1){pulse.ring.visible=false;continue}
    pulse.age+=dt*1.8;const u=Math.min(1,pulse.age);
    pulse.ring.scale.setScalar(1+u*1.7);pulse.ring.material.opacity=(1-u)*.42;
  }
  const target=waypoints[waypointIndex];
  waypointMarker.position.set(target.x,terrainHeight(target.x,target.z)+.04,target.z);
  waypointMarker.visible=sim.autopilot;
  waypointRing.rotation.z+=dt*1.6;
  updateCamera(dt);
  renderer.info.reset();composer.render();
  metricTime+=dt;
  if(metricTime>.25){
    metricTime=0;
    ui.velOut.textContent=Math.hypot(robot.velocity.x,robot.velocity.z).toFixed(2)+'m/s';
    ui.stepsOut.textContent=String(robot.stepCount);
    ui.drawOut.textContent=String(renderer.info.render.calls);
    drawPhase();
  }
}
setRunning(true);cameraPreset('orbit');drawPhase();animate();
window.__stride={scene,camera,renderer,robot,sim,audio,setGait,setRunning,cameraPreset,getStats:()=>({fps,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,running:sim.running,gait:sim.gait,steps:robot.stepCount,position:robot.position.toArray(),velocity:Math.hypot(robot.velocity.x,robot.velocity.z),legs:robot.legs.map(l=>({phase:l.phase,transfer:l.transfer,foot:l.foot.toArray(),ground:terrainHeight(l.foot.x,l.foot.z)}))})};
