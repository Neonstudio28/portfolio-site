const ROW_PHASE = { front: 0, A: 0.8, B: 2.1, C: 3.4, D: 4.7 };
const X_START = -7.43;
const X_END = -2.39;

function parseNodeName(rawName) {
  const name = rawName.replace(/\.(\d+)$/, '$1').replaceAll('_', ' ').replace(/\s+/g, ' ').trim();
  let match = name.match(/^Draped festoon cable (\d+)$/i);
  if (match) return { row: 'front', kind: 'cable', index: Number(match[1]) };

  match = name.match(/^Roof festoon cable ([A-D]) (\d+)$/i);
  if (match) return { row: match[1].toUpperCase(), kind: 'cable', index: Number(match[2]) };

  // GLTFLoader can turn Blender's Fairy_light_bulb.001 into Fairy_light_bulb001.
  match = name.match(/^Fairy light (drop|bulb)(\d*)$/i);
  if (match) return { row: 'front', kind: match[1].toLowerCase(), index: Number(match[2] || 0) };

  match = name.match(/^Roof fairy (drop|bulb) ([A-D]) (\d+)$/i);
  if (match) return { row: match[2].toUpperCase(), kind: match[1].toLowerCase(), index: Number(match[3]) };
  return null;
}

function cableOffset(x, row) {
  if (x <= X_START + 1e-5 || x >= X_END - 1e-5) return { y: 0, z: 0 };
  const u = Math.max(0, Math.min(1, (x - X_START) / (X_END - X_START)));
  const envelope = Math.sin(Math.PI * u);
  return { y: row.offset * envelope, z: row.offset * envelope * 0.72 };
}

function cableHeightAt(row, x) {
  const cables = row.cables;
  if (!cables.length) return { y: 3.25, z: -1.62 };
  let right = cables.findIndex((part) => part.base.x >= x);
  if (right < 0) right = cables.length - 1;
  if (right === 0) return { y: cables[0].base.y, z: cables[0].base.z };
  const a = cables[right - 1].base;
  const b = cables[right].base;
  const t = b.x === a.x ? 0 : Math.max(0, Math.min(1, (x - a.x) / (b.x - a.x)));
  return { y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t };
}

export function setupFestoonWind(THREE, root) {
  const rows = new Map();
  const fixtures = new Map();
  const animatedMeshes = [];
  const vec = () => new THREE.Vector3();

  root.updateWorldMatrix(true, true);
  root.traverse((node) => {
    if (!node.isMesh || !node.position) return;
    const match = parseNodeName(node.name || '');
    if (!match) return;

    let row = rows.get(match.row);
    if (!row) {
      row = { cables: [], offset: 0, velocity: 0, phase: ROW_PHASE[match.row] || 0 };
      rows.set(match.row, row);
    }

    if (match.kind === 'cable') {
      if (!node.geometry?.attributes?.position) return;
      node.updateWorldMatrix(true, false);
      const geometry = node.geometry.clone();
      node.geometry = geometry;
      const position = geometry.attributes.position;
      const original = new Float32Array(position.array);
      const normal = geometry.attributes.normal;
      const originalNormals = normal ? new Float32Array(normal.array) : null;
      if (!geometry.boundingSphere) geometry.computeBoundingSphere();
      if (geometry.boundingSphere) geometry.boundingSphere.radius += 0.06;
      const inverseWorld = node.matrixWorld.clone().invert();
      const worldVertices = new Array(position.count);
      const local = vec();
      for (let i = 0; i < position.count; i++) {
        local.fromBufferAttribute(position, i);
        const world = local.clone().applyMatrix4(node.matrixWorld);
        worldVertices[i] = { x: world.x, y: world.y, z: world.z };
      }
      const base = node.getWorldPosition(vec());
      row.cables.push({ node, index: match.index, base, position, original, normal, originalNormals, worldVertices, inverseWorld });
      animatedMeshes.push(node);
      return;
    }

    const key = `${match.row}:${match.index}`;
    let fixture = fixtures.get(key);
    if (!fixture) {
      const cablePoint = cableHeightAt(row, node.position.x);
      fixture = {
        row,
        index: match.index,
        phase: match.index * 0.71 + row.phase,
        anchor: new THREE.Vector3(node.position.x, cablePoint.y, cablePoint.z),
        angle: 0,
        velocity: 0,
        parts: [],
      };
      fixtures.set(key, fixture);
    }
    const part = {
      node,
      kind: match.kind,
      basePosition: node.position.clone(),
      baseQuaternion: node.quaternion.clone(),
    };
    fixture.parts.push(part);
    animatedMeshes.push(node);
  });

  for (const row of rows.values()) row.cables.sort((a, b) => a.index - b.index);
  for (const fixture of fixtures.values()) {
    const firstPart = fixture.parts[0];
    const cablePoint = cableHeightAt(fixture.row, firstPart.basePosition.x);
    fixture.anchor.set(firstPart.basePosition.x, cablePoint.y, cablePoint.z);
  }
  for (const mesh of animatedMeshes) mesh.castShadow = false;

  const rotateX = (v, angle) => new THREE.Vector3(
    v.x,
    v.y * Math.cos(angle) - v.z * Math.sin(angle),
    v.y * Math.sin(angle) + v.z * Math.cos(angle),
  );

  function restore() {
    for (const row of rows.values()) {
      row.offset = 0;
      row.velocity = 0;
      for (const cable of row.cables) {
        cable.position.array.set(cable.original);
        cable.position.needsUpdate = true;
        if (cable.normal && cable.originalNormals) {
          cable.normal.array.set(cable.originalNormals);
          cable.normal.needsUpdate = true;
        }
      }
    }
    for (const fixture of fixtures.values()) {
      fixture.angle = 0;
      fixture.velocity = 0;
      for (const part of fixture.parts) {
        part.node.position.copy(part.basePosition);
        part.node.quaternion.copy(part.baseQuaternion);
      }
    }
  }

  function update(delta, elapsedTime, reducedMotion) {
    if (reducedMotion) {
      restore();
      return;
    }

    const dt = Math.max(0, Math.min(0.1, Number.isFinite(delta) ? delta : 0));
    const time = Number.isFinite(elapsedTime) ? elapsedTime : 0;
    for (const row of rows.values()) {
      let remaining = dt;
      while (remaining > 0) {
        const step = Math.min(remaining, 1 / 60);
        const target = Math.sin(time * 0.82 + row.phase) * 0.034
          + Math.sin(time * 1.27 + row.phase * 0.7) * 0.008;
        row.velocity += ((target - row.offset) * 11 - row.velocity * 5.4) * step;
        row.offset += row.velocity * step;
        remaining -= step;
      }

      for (const cable of row.cables) {
        const position = cable.position;
        const movedWorld = vec();
        for (let i = 0; i < position.count; i++) {
          const v = cable.worldVertices[i];
          const offset = cableOffset(v.x, row);
          movedWorld.set(v.x, v.y + offset.y, v.z + offset.z).applyMatrix4(cable.inverseWorld);
          position.setXYZ(i, movedWorld.x, movedWorld.y, movedWorld.z);
        }
        position.needsUpdate = true;
        cable.node.geometry.computeVertexNormals();
      }
    }

    for (const fixture of fixtures.values()) {
      let remaining = dt;
      while (remaining > 0) {
        const step = Math.min(remaining, 1 / 60);
        const target = Math.sin(time * 1.15 + fixture.phase) * 0.075;
        fixture.velocity += ((target - fixture.angle) * 13 - fixture.velocity * 4.6) * step;
        fixture.angle += fixture.velocity * step;
        remaining -= step;
      }

      const anchorOffset = cableOffset(fixture.anchor.x, fixture.row);
      const anchor = new THREE.Vector3(
        fixture.anchor.x,
        fixture.anchor.y + anchorOffset.y,
        fixture.anchor.z + anchorOffset.z,
      );
      const swing = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), fixture.angle);
      for (const part of fixture.parts) {
        const relative = part.basePosition.clone().sub(fixture.anchor);
        const position = rotateX(relative, fixture.angle).add(anchor);
        part.node.position.copy(position);
        part.node.quaternion.copy(swing).multiply(part.baseQuaternion);
      }
    }
  }

  return { update };
}
