import * as THREE from 'three';

export class CurvePath {
  constructor(points, type = 'gravity') {
    this.curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), false, 'centripetal', 0.28);
    this.length = this.curve.getLength();
    this.type = type;
  }
  point(u, target = new THREE.Vector3()) { return this.curve.getPointAt(THREE.MathUtils.clamp(u, 0, 1), target); }
  tangent(u, target = new THREE.Vector3()) { return this.curve.getTangentAt(THREE.MathUtils.clamp(u, 0, 1), target); }
}

export class ArcPath {
  constructor(center, radius, startAngle, endAngle, z, type = 'lift') {
    this.center = new THREE.Vector3(...center);
    this.radius = radius;
    this.startAngle = startAngle;
    this.endAngle = endAngle;
    this.z = z;
    this.length = Math.abs(endAngle - startAngle) * radius;
    this.type = type;
  }
  point(u, target = new THREE.Vector3()) {
    const angle = THREE.MathUtils.lerp(this.startAngle, this.endAngle, THREE.MathUtils.clamp(u, 0, 1));
    return target.set(this.center.x + Math.cos(angle) * this.radius, this.center.y + Math.sin(angle) * this.radius, this.z);
  }
  tangent(u, target = new THREE.Vector3()) {
    const angle = THREE.MathUtils.lerp(this.startAngle, this.endAngle, THREE.MathUtils.clamp(u, 0, 1));
    const sign = Math.sign(this.endAngle - this.startAngle) || 1;
    return target.set(-Math.sin(angle) * sign, Math.cos(angle) * sign, 0).normalize();
  }
}

function box(width, height, depth, material, position, rotation = [0, 0, 0], cast = true, receive = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

function cyl(radius, depth, material, position, rotation = [Math.PI / 2, 0, 0], segments = 48) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, depth, segments), material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function makeLabel(text, position, scale = 1, accent = '#f5b453') {
  const texture = canvasTexture(300, 88, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(7,10,14,.82)';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,.28)';
    ctx.lineWidth = 4;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    ctx.fillStyle = accent;
    ctx.font = '800 28px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 1);
  });
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.position.set(...position);
  sprite.scale.set(0.9 * scale, 0.26 * scale, 1);
  sprite.userData.label = true;
  return sprite;
}

function makeTwinRail(path, material, separation = 0.18, radius = 0.022, segments = 110) {
  const group = new THREE.Group();
  const pts = [];
  for (let i = 0; i <= segments; i++) pts.push(path.point(i / segments, new THREE.Vector3()));
  for (const side of [-1, 1]) {
    const railPts = pts.map((p) => new THREE.Vector3(p.x, p.y, p.z + side * separation * 0.5));
    const curve = new THREE.CatmullRomCurve3(railPts, false, 'centripetal', 0.2);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, segments, radius, 8, false), material);
    tube.castShadow = true;
    tube.receiveShadow = true;
    group.add(tube);
  }
  return group;
}

function createGear(radius, material, toothMaterial, cupMaterial) {
  const group = new THREE.Group();
  const body = cyl(radius, 0.15, material, [0, 0, 0], [Math.PI / 2, 0, 0], 72);
  group.add(body);
  const hub = cyl(radius * 0.22, 0.24, toothMaterial, [0, 0, 0.02], [Math.PI / 2, 0, 0], 36);
  group.add(hub);
  const toothMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.16, 0.15), toothMaterial, 20);
  const ringMesh = new THREE.InstancedMesh(new THREE.TorusGeometry(radius * 0.105, 0.018, 8, 24), cupMaterial, 6);
  const darkMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(radius * 0.09, radius * 0.09, 0.018, 24), new THREE.MeshBasicMaterial({ color: '#050607' }), 6);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2;
    dummy.position.set(Math.cos(angle) * (radius + 0.055), Math.sin(angle) * (radius + 0.055), 0);
    dummy.rotation.set(0, 0, angle);
    dummy.updateMatrix();
    toothMesh.setMatrixAt(i, dummy.matrix);
  }
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    dummy.position.set(Math.cos(angle) * radius * 0.68, Math.sin(angle) * radius * 0.68, 0.105);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    ringMesh.setMatrixAt(i, dummy.matrix);
    dummy.position.z = 0.1;
    dummy.rotation.set(Math.PI / 2, 0, 0);
    dummy.updateMatrix();
    darkMesh.setMatrixAt(i, dummy.matrix);
  }
  toothMesh.castShadow = ringMesh.castShadow = true;
  group.add(toothMesh, ringMesh, darkMesh);
  const spokes = new THREE.InstancedMesh(new THREE.BoxGeometry(radius * 0.52, 0.055, 0.035), toothMaterial, 6);
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    dummy.position.set(Math.cos(angle) * radius * 0.36, Math.sin(angle) * radius * 0.36, 0.095);
    dummy.rotation.set(0, 0, angle);
    dummy.updateMatrix();
    spokes.setMatrixAt(i, dummy.matrix);
  }
  spokes.castShadow = true;
  const groove = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.5, 0.018, 8, 64), cupMaterial);
  groove.position.z = 0.098;
  groove.castShadow = true;
  group.add(spokes, groove);
  return group;
}

function spiralPoints() {
  const points = [[-0.15, 3.38, 0.15], [0.02, 3.29, 0.34]];
  const turns = 2.65;
  const steps = 64;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = Math.PI + t * turns * Math.PI * 2;
    const radius = 0.83 - t * 0.12;
    points.push([
      0.86 + Math.cos(angle) * radius,
      3.22 - t * 2.42,
      0.35 + Math.sin(angle) * radius * 0.76
    ]);
  }
  points.push([1.78, 0.76, 0.42], [2.62, 0.68, 0.2]);
  return points;
}

function xyloPoints() {
  const points = [[-0.15, 3.38, 0.15], [0.02, 3.28, -0.28], [0.16, 3.12, -0.72]];
  for (let i = 0; i < 7; i++) {
    const x = 0.18 + i * 0.4;
    const y = 3.04 - i * 0.34;
    const z = -0.74 + (i % 2 ? 0.12 : -0.04);
    points.push([x + 0.15, y - 0.08, z], [x + 0.34, y - 0.18, z + (i % 2 ? -0.03 : 0.03)]);
  }
  points.push([2.92, 0.78, -0.38], [2.68, 0.68, 0.18]);
  return points;
}

export function buildMachine(scene) {
  const root = new THREE.Group();
  root.name = 'Kinesis machine';
  scene.add(root);

  const materials = {
    walnut: new THREE.MeshStandardMaterial({ color: '#4a2417', roughness: 0.52, metalness: 0.04 }),
    walnutDark: new THREE.MeshStandardMaterial({ color: '#24120d', roughness: 0.65 }),
    brass: new THREE.MeshStandardMaterial({ color: '#c89245', roughness: 0.28, metalness: 0.82 }),
    brassDark: new THREE.MeshStandardMaterial({ color: '#765022', roughness: 0.42, metalness: 0.72 }),
    steel: new THREE.MeshStandardMaterial({ color: '#9aa8ae', roughness: 0.24, metalness: 0.9 }),
    black: new THREE.MeshStandardMaterial({ color: '#090b0e', roughness: 0.55, metalness: 0.35 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#111417', roughness: 0.85 }),
    acrylic: new THREE.MeshPhysicalMaterial({ color: '#9cdfff', roughness: 0.08, metalness: 0, transparent: true, opacity: 0.16, transmission: 0.35 }),
    cyan: new THREE.MeshBasicMaterial({ color: '#76e7ff' }),
    amber: new THREE.MeshBasicMaterial({ color: '#f5b453' }),
    red: new THREE.MeshStandardMaterial({ color: '#a73832', roughness: 0.38, metalness: 0.28 })
  };

  const floorMat = new THREE.MeshStandardMaterial({ color: '#121820', roughness: 0.78, metalness: 0.02 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(18, 14), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.02;
  floor.receiveShadow = true;
  scene.add(floor);
  const backdrop = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), new THREE.MeshStandardMaterial({ color: '#0b1017', roughness: 0.86 }));
  backdrop.position.set(0, 4.2, -4.6);
  backdrop.receiveShadow = true;
  scene.add(backdrop);

  root.add(box(7.4, 0.34, 3.55, materials.walnut, [0, 0.17, 0], [0, 0, 0], true, true));
  root.add(box(7.4, 0.34, 3.55, materials.walnut, [0, 0.17, 0], [0, 0, 0], true, true));
  root.add(box(7.0, 0.08, 3.15, materials.walnutDark, [0, 0.38, 0], [0, 0, 0], true, true));

  const gear1Center = [-2.45, 1.15, -0.1];
  const gear2Center = [-1.4, 2.63, -0.1];
  const gear1 = createGear(0.95, materials.brassDark, materials.brass, materials.steel);
  const gear2 = createGear(0.95, materials.brassDark, materials.brass, materials.steel);
  gear1.position.set(...gear1Center);
  gear2.position.set(...gear2Center);
  root.add(gear1, gear2);
  root.add(cyl(0.11, 0.72, materials.steel, [-2.45, 1.15, -0.28], [Math.PI / 2, 0, 0], 32));
  root.add(cyl(0.11, 0.72, materials.steel, [-1.4, 2.63, -0.28], [Math.PI / 2, 0, 0], 32));

  const crank = new THREE.Group();
  crank.position.set(-3.18, 1.15, 0.72);
  crank.add(cyl(0.18, 0.16, materials.brass, [0, 0, 0], [Math.PI / 2, 0, 0], 32));
  crank.add(box(0.08, 0.58, 0.08, materials.steel, [0, 0.25, 0.08]));
  crank.add(cyl(0.07, 0.34, materials.walnut, [0, 0.54, 0.2], [Math.PI / 2, 0, 0], 24));
  root.add(crank);

  const paths = {
    lift1: new ArcPath(gear1Center, 0.78, -Math.PI / 2, -Math.PI * 1.5, 0.18),
    transfer1: new CurvePath([[-2.45, 1.93, 0.18], [-2.18, 1.92, 0.18], [-1.88, 1.82, 0.18], [-1.4, 1.85, 0.18]]),
    lift2: new ArcPath(gear2Center, 0.78, -Math.PI / 2, Math.PI / 2, 0.18),
    exit: new CurvePath([[-1.4, 3.41, 0.18], [-1.08, 3.48, 0.18], [-0.62, 3.43, 0.18], [-0.15, 3.38, 0.15]]),
    spiral: new CurvePath(spiralPoints()),
    xylo: new CurvePath(xyloPoints()),
    collector: new CurvePath([[2.68, 0.68, 0.18], [2.1, 0.61, 0.64], [1.2, 0.56, 0.76], [0.18, 0.54, 0.58], [-0.75, 0.49, 0.34], [-1.68, 0.42, 0.22], [-2.45, 0.37, 0.18]])
  };

  const railGroup = new THREE.Group();
  root.add(railGroup);
  for (const [name, path] of Object.entries(paths)) {
    const separation = name.startsWith('lift') ? 0.13 : 0.18;
    railGroup.add(makeTwinRail(path, name.startsWith('lift') ? materials.steel : materials.brass, separation, name === 'collector' ? 0.026 : 0.022, name === 'spiral' ? 160 : 100));
  }


  function addSupport(path, u, width = 0.026) {
    const p = path.point(u, new THREE.Vector3());
    const bottom = 0.42;
    const height = Math.max(0.08, p.y - bottom - 0.06);
    const post = cyl(width, height, materials.black, [p.x, bottom + height / 2, p.z], [0, 0, 0], 12);
    root.add(post);
    const foot = box(0.18, 0.035, 0.18, materials.black, [p.x, bottom + 0.01, p.z], [0, 0, 0], true, true);
    root.add(foot);
  }
  for (const u of [0.16, 0.43, 0.7, 0.9]) addSupport(paths.spiral, u, 0.022);
  for (const u of [0.16, 0.45, 0.72, 0.9]) addSupport(paths.xylo, u, 0.022);
  for (const u of [0.18, 0.48, 0.78]) addSupport(paths.collector, u, 0.026);
  for (const [x, y] of [[-2.45, 1.15], [-1.4, 2.63]]) {
    const height = y - 0.42;
    root.add(box(0.12, height, 0.12, materials.black, [x, 0.42 + height / 2, -0.42]));
    root.add(box(0.42, 0.09, 0.34, materials.black, [x, 0.45, -0.42]));
    root.add(box(0.1, 0.1, 0.48, materials.black, [x, y, -0.28]));
  }

  const bars = [];
  const noteColors = ['#e75348', '#f08b3f', '#f5c84f', '#7ccf68', '#44bdd4', '#6685ff', '#b879e8'];
  for (let i = 0; i < 7; i++) {
    const x = 0.18 + i * 0.4 + 0.24;
    const y = 3.04 - i * 0.34 - 0.15;
    const z = -0.74 + (i % 2 ? 0.12 : -0.04);
    const mat = new THREE.MeshStandardMaterial({ color: noteColors[i], roughness: 0.3, metalness: 0.36 });
    const bar = box(0.31, 0.055, 0.24, mat, [x, y, z], [0.05, 0, i % 2 ? -0.08 : 0.08], true, true);
    bar.userData.noteIndex = i;
    bars.push(bar);
    root.add(bar);
    root.add(box(0.035, 0.18, 0.035, materials.black, [x, y - 0.12, z], [0, 0, 0], true, true));
  }

  const flipflop = new THREE.Group();
  flipflop.position.set(-0.15, 3.38, 0.18);
  const flipMat = materials.red.clone();
  const paddle = box(0.1, 0.46, 0.08, flipMat, [0.11, -0.08, 0.02], [0, 0, -0.55], true, true);
  paddle.name = 'route paddle';
  flipflop.add(paddle);
  flipflop.add(cyl(0.075, 0.16, materials.steel, [0, 0, 0.02], [Math.PI / 2, 0, 0], 24));
  flipflop.userData.interactive = 'route';
  root.add(flipflop);

  const funnel = new THREE.Group();
  funnel.position.set(2.7, 0.72, 0.18);
  funnel.add(box(0.58, 0.06, 0.12, materials.brassDark, [0, 0, -0.28], [0, 0.15, 0], true, true));
  funnel.add(box(0.58, 0.06, 0.12, materials.brassDark, [0, 0, 0.28], [0, -0.15, 0], true, true));
  funnel.add(box(0.12, 0.06, 0.58, materials.brassDark, [0.28, 0, 0], [0, 0, 0], true, true));
  root.add(funnel);

  const plaqueTex = canvasTexture(700, 260, (ctx, w, h) => {
    ctx.fillStyle = '#15100b'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#c89245'; ctx.lineWidth = 10; ctx.strokeRect(12, 12, w - 24, h - 24);
    ctx.fillStyle = '#f3d49a'; ctx.textAlign = 'center';
    ctx.font = '900 64px Georgia,serif'; ctx.fillText('KINESIS', w / 2, 104);
    ctx.font = '700 25px system-ui'; ctx.fillText('six marble gravity engine · no. 03', w / 2, 166);
    ctx.font = '500 18px monospace'; ctx.fillText('alternate / spiral / pentatonic', w / 2, 210);
  });
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(1.65, 0.62), new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: 0.35, metalness: 0.15 }));
  plaque.position.set(0.25, 0.62, 1.79);
  plaque.rotation.x = -0.1;
  root.add(plaque);

  const gauge = new THREE.Group();
  gauge.position.set(-3.0, 0.78, 1.79);
  gauge.add(cyl(0.28, 0.07, materials.brass, [0, 0, 0], [Math.PI / 2, 0, 0], 48));
  const gaugeFace = new THREE.Mesh(new THREE.CircleGeometry(0.23, 48), new THREE.MeshBasicMaterial({ color: '#f0e5c8' }));
  gaugeFace.position.z = 0.045;
  gauge.add(gaugeFace);
  const needle = box(0.018, 0.17, 0.012, new THREE.MeshBasicMaterial({ color: '#a72420' }), [0, 0.06, 0.055], [0, 0, -0.65], false, false);
  gauge.add(needle);
  root.add(gauge);

  const labels = new THREE.Group();
  labels.add(makeLabel('GEAR LIFT', [-2.42, 2.55, 0.82], 0.86));
  labels.add(makeLabel('FLIP-FLOP', [-0.3, 3.85, 0.62], 0.78));
  labels.add(makeLabel('SPIRAL', [1.75, 2.65, 1.08], 0.76, '#76e7ff'));
  labels.add(makeLabel('XYLOPHONE', [1.65, 1.82, -1.1], 0.78, '#ff8b66'));
  labels.add(makeLabel('RETURN', [-0.25, 0.93, 1.05], 0.7));
  root.add(labels);

  const screwGeo = new THREE.CylinderGeometry(0.035, 0.035, 0.018, 16);
  const screwMesh = new THREE.InstancedMesh(screwGeo, materials.steel, 40);
  const dummy = new THREE.Object3D();
  let screwIndex = 0;
  for (const x of [-3.35, -1.7, 0, 1.7, 3.35]) for (const z of [-1.45, 1.45]) {
    for (const dx of [-0.09, 0.09]) {
      dummy.position.set(x + dx, 0.48, z);
      dummy.rotation.x = Math.PI / 2;
      dummy.updateMatrix();
      if (screwIndex < 40) screwMesh.setMatrixAt(screwIndex++, dummy.matrix);
    }
  }
  screwMesh.count = screwIndex;
  screwMesh.castShadow = true;
  root.add(screwMesh);

  const marbleMaterials = [
    new THREE.MeshPhysicalMaterial({ color: '#d9f6ff', roughness: 0.06, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.08 }),
    new THREE.MeshPhysicalMaterial({ color: '#ffbf62', roughness: 0.12, metalness: 0.18, clearcoat: 0.8 }),
    new THREE.MeshPhysicalMaterial({ color: '#77e5ff', roughness: 0.08, metalness: 0.08, clearcoat: 1 }),
    new THREE.MeshPhysicalMaterial({ color: '#f4f4f0', roughness: 0.05, metalness: 0.45, clearcoat: 0.7 }),
    new THREE.MeshPhysicalMaterial({ color: '#ff766c', roughness: 0.1, metalness: 0.12, clearcoat: 0.8 }),
    new THREE.MeshPhysicalMaterial({ color: '#b6ff9a', roughness: 0.08, metalness: 0.08, clearcoat: 1 })
  ];
  const marbleGeo = new THREE.SphereGeometry(0.105, 32, 20);
  const marbles = marbleMaterials.map((material, i) => {
    const mesh = new THREE.Mesh(marbleGeo, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    return {
      mesh,
      pathName: ['collector', 'lift1', 'transfer1', 'lift2', 'spiral', 'xylo'][i],
      u: [0.18, 0.36, 0.45, 0.5, 0.42, 0.34][i],
      speed: 0.65 + i * 0.04,
      lastTriggerIndex: 0,
      cycles: 0,
      id: i
    };
  });

  const graph = {
    collector: 'lift1',
    lift1: 'transfer1',
    transfer1: 'lift2',
    lift2: 'exit',
    exit: 'branch',
    spiral: 'collector',
    xylo: 'collector'
  };
  const triggers = {
    xylo: Array.from({ length: 7 }, (_, i) => ({ u: 0.1 + i * 0.105, type: 'note', note: i })),
    spiral: [{ u: 0.96, type: 'clack' }],
    collector: [{ u: 0.28, type: 'tick' }, { u: 0.68, type: 'tick' }],
    transfer1: [{ u: 0.85, type: 'tick' }]
  };

  return { root, materials, paths, graph, triggers, marbles, gears: [gear1, gear2], crank, flipflop, paddle, bars, labels, needle };
}
