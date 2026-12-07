import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const MERGEABLE_TYPES = new Set(['MeshStandardMaterial', 'MeshPhysicalMaterial', 'MeshBasicMaterial', 'LineBasicMaterial']);

export function optimizeStaticMeshes(root) {
  root.updateMatrixWorld(true);
  const buckets = new Map();
  const removals = [];

  root.traverse((object) => {
    if (!object.isMesh || object.isInstancedMesh) return;
    if (hasDynamicAncestor(object)) return;
    const material = object.material;
    if (Array.isArray(material) || !material || !MERGEABLE_TYPES.has(material.type)) return;
    if (material.transparent || material.alphaMap) return;
    if (!object.geometry?.attributes?.position || !object.geometry.attributes.normal) return;
    const attributeKey = Object.keys(object.geometry.attributes).sort().join(',') + (object.geometry.index ? '|indexed' : '|flat');
    const key = `${material.uuid}|${attributeKey}`;
    if (!buckets.has(key)) buckets.set(key, { material, geometries: [], meshes: [] });
    const bucket = buckets.get(key);
    const geometry = object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    bucket.geometries.push(geometry);
    bucket.meshes.push(object);
    removals.push(object);
  });

  const mergedRoot = new THREE.Group();
  mergedRoot.name = 'merged static alley geometry';
  let mergedCount = 0;
  let removedCount = 0;
  for (const bucket of buckets.values()) {
    if (bucket.geometries.length < 2) continue;
    const merged = mergeGeometries(bucket.geometries, false);
    if (!merged) continue;
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    const mesh = new THREE.Mesh(merged, bucket.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mergedRoot.add(mesh);
    mergedCount++;
    for (const original of bucket.meshes) {
      original.parent?.remove(original);
      removedCount++;
    }
  }
  root.add(mergedRoot);
  let strippedGroups = 0;
  root.traverse((object) => {
    if (!object.isMesh || Array.isArray(object.material) || !object.geometry?.groups?.length) return;
    strippedGroups += object.geometry.groups.length;
    object.geometry.groups = [];
  });
  return { mergedCount, removedCount, strippedGroups };
}

function hasDynamicAncestor(object) {
  let current = object;
  while (current) {
    const data = current.userData ?? {};
    if (data.dynamic || data.chef || data.walkingParts || data.catParts || data.fan || data.swing) return true;
    current = current.parent;
  }
  return false;
}
