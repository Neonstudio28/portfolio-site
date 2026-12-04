import * as THREE from 'three';

export function findVisibleDisplayFace(mesh, camera) {
  const geometry = mesh.geometry;
  const position = geometry?.attributes?.position;
  if (!position || position.count < 6) throw new Error('Laptop_Mesh_1 has no readable screen geometry.');
  const index = geometry.index;
  const triangleCount = index ? index.count / 3 : position.count / 3;
  const candidates = new Map();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const edgeA = new THREE.Vector3(), edgeB = new THREE.Vector3(), normal = new THREE.Vector3();
  const centroid = new THREE.Vector3();
  const readVertex = (target, vertexIndex) => target.fromBufferAttribute(position, vertexIndex);
  const facePlaneStep = 0.01;

  for (let t = 0; t < triangleCount; t++) {
    const ia = index ? index.getX(t * 3) : t * 3;
    const ib = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const ic = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    readVertex(a, ia); readVertex(b, ib); readVertex(c, ic);
    edgeA.subVectors(b, a); edgeB.subVectors(c, a);
    normal.crossVectors(edgeA, edgeB);
    const twiceArea = normal.length();
    if (twiceArea < 1e-9) continue;
    const area = twiceArea * 0.5;
    normal.multiplyScalar(1 / twiceArea);
    centroid.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    const plane = normal.dot(centroid);
    const key = [normal.x, normal.y, normal.z].map(v => Math.round(v * 10)).join(':') + ':' + Math.round(plane / facePlaneStep);
    let group = candidates.get(key);
    if (!group) {
      group = { area: 0, normal: new THREE.Vector3(), center: new THREE.Vector3(), points: [] };
      candidates.set(key, group);
    }
    group.area += area;
    group.normal.addScaledVector(normal, area);
    group.center.addScaledVector(centroid, area);
    group.points.push(a.clone(), b.clone(), c.clone());
  }

  mesh.updateWorldMatrix(true, false);
  const cameraLocal = mesh.worldToLocal(camera.getWorldPosition(new THREE.Vector3()));
  let best = null;
  for (const group of candidates.values()) {
    if (group.area < 0.04) continue;
    const faceNormal = group.normal.normalize();
    const planeCenter = group.center.multiplyScalar(1 / group.area);
    const xAxis = new THREE.Vector3(1, 0, 0).projectOnPlane(faceNormal);
    if (xAxis.lengthSq() < 1e-5) xAxis.set(0, 1, 0).projectOnPlane(faceNormal);
    xAxis.normalize();
    const yAxis = new THREE.Vector3().crossVectors(faceNormal, xAxis).normalize();
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const point of group.points) {
      const dx = point.dot(xAxis), dy = point.dot(yAxis);
      minX = Math.min(minX, dx); maxX = Math.max(maxX, dx);
      minY = Math.min(minY, dy); maxY = Math.max(maxY, dy);
    }
    const width = maxX - minX, height = maxY - minY;
    const viewDirection = cameraLocal.clone().sub(planeCenter).normalize();
    const facing = faceNormal.dot(viewDirection);
    const score = group.area * Math.max(0, facing);
    if (width < 0.35 || height < 0.2 || width / height < 1.1 || width / height > 2.4) continue;
    if (!best || score > best.score) {
      best = { score, area: group.area, normal: faceNormal.clone(), planeCenter: planeCenter.clone(),
        xAxis, yAxis, minX, maxX, minY, maxY, width, height, facing };
    }
  }
  if (!best || best.facing < 0.05) throw new Error('Could not identify the laptop LCD face toward the balcony camera.');

  const centerX = (best.minX + best.maxX) * 0.5;
  const centerY = (best.minY + best.maxY) * 0.5;
  const planeOffset = best.normal.dot(best.planeCenter);
  const center = best.xAxis.clone().multiplyScalar(centerX)
    .addScaledVector(best.yAxis, centerY)
    .addScaledVector(best.normal, planeOffset);
  return { center, normal: best.normal, xAxis: best.xAxis, yAxis: best.yAxis,
    width: best.width, height: best.height, faceArea: best.area, facing: best.facing };
}

export function findRecessedScreenPanel(mesh, face) {
  const geometry = mesh.geometry;
  const position = geometry?.attributes?.position;
  if (!position) throw new Error('Laptop_Mesh_1 has no readable display geometry.');
  const index = geometry.index;
  const triangleCount = index ? index.count / 3 : position.count / 3;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const edgeA = new THREE.Vector3(), edgeB = new THREE.Vector3(), normal = new THREE.Vector3();
  const centroid = new THREE.Vector3();
  const readVertex = (target, vertexIndex) => target.fromBufferAttribute(position, vertexIndex);
  const faceCenterX = face.center.dot(face.xAxis);
  const faceCenterY = face.center.dot(face.yAxis);
  const frontFaces = [];

  for (let t = 0; t < triangleCount; t++) {
    const ia = index ? index.getX(t * 3) : t * 3;
    const ib = index ? index.getX(t * 3 + 1) : t * 3 + 1;
    const ic = index ? index.getX(t * 3 + 2) : t * 3 + 2;
    readVertex(a, ia); readVertex(b, ib); readVertex(c, ic);
    edgeA.subVectors(b, a); edgeB.subVectors(c, a);
    normal.crossVectors(edgeA, edgeB);
    const twiceArea = normal.length();
    if (twiceArea < 1e-9) continue;
    normal.multiplyScalar(1 / twiceArea);
    if (normal.dot(face.normal) < 0.995) continue;
    centroid.copy(a).add(b).add(c).multiplyScalar(1 / 3);
    if (Math.abs(centroid.dot(face.xAxis) - faceCenterX) > face.width * 0.55
      || Math.abs(centroid.dot(face.yAxis) - faceCenterY) > face.height * 0.55) continue;
    frontFaces.push({ depth: face.normal.dot(centroid), vertices: [a.clone(), b.clone(), c.clone()] });
  }
  if (!frontFaces.length) throw new Error('No display-facing triangles were found.');

  const frontDepth = frontFaces.reduce((maximum, triangle) => Math.max(maximum, triangle.depth), -Infinity);
  const recess = Math.max(0.0015, face.width * 0.0025);
  const panelFaces = frontFaces.filter(triangle => triangle.depth <= frontDepth - recess);
  if (panelFaces.length < 4) throw new Error('The recessed LCD panel could not be isolated.');

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let minDepth = Infinity, maxDepth = -Infinity;
  for (const triangle of panelFaces) {
    for (const point of triangle.vertices) {
      const x = point.dot(face.xAxis), y = point.dot(face.yAxis), depth = face.normal.dot(point);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      minDepth = Math.min(minDepth, depth); maxDepth = Math.max(maxDepth, depth);
    }
  }
  const width = maxX - minX, height = maxY - minY;
  if (width < face.width * 0.5 || height < face.height * 0.3
    || width > face.width * 1.001 || height > face.height * 1.001) {
    throw new Error(`The recovered LCD panel has invalid bounds (${width.toFixed(3)} x ${height.toFixed(3)}).`);
  }
  const center = face.xAxis.clone().multiplyScalar((minX + maxX) * 0.5)
    .addScaledVector(face.yAxis, (minY + maxY) * 0.5)
    .addScaledVector(face.normal, (minDepth + maxDepth) * 0.5);
  return { center, normal: face.normal.clone(), xAxis: face.xAxis.clone(), yAxis: face.yAxis.clone(),
    width, height, frontDepth };
}
