import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export async function addBalconyDecor(scene, balcony, plants, renderer) {
  const loader = new THREE.TextureLoader().setPath('./weave/');
  const [map, normalMap, roughnessMap, aoMap] = await Promise.all(
    ['color', 'normal', 'roughness', 'ao'].map(name => loader.loadAsync(name + '.png'))
  );
  map.colorSpace = THREE.SRGBColorSpace;
  for (const texture of [map, normalMap, roughnessMap, aoMap]) {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(9, 8);
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  }
  const woven = new THREE.MeshStandardMaterial({
    map, normalMap, roughnessMap, aoMap, aoMapIntensity: .65,
    normalScale: new THREE.Vector2(.65, .65), roughness: 1, color: 0xd3c3a9
  });
  const rug = new THREE.Group();
  rug.name = 'Woven flax rug';
  rug.position.set(-5.28, .035, .83);
  const base = new THREE.Mesh(new RoundedBoxGeometry(4.18, .014, 3.76, 3, .006), woven);
  base.receiveShadow = true;
  rug.add(base);
  const borderMaterial = woven.clone();
  borderMaterial.color.set(0x646b61);
  for (const z of [-1.72, 1.72]) {
    const border = new THREE.Mesh(new THREE.BoxGeometry(4.04, .002, .065), borderMaterial);
    border.position.set(0, .008, z);
    border.receiveShadow = true;
    rug.add(border);
  }
  const thread = new THREE.MeshStandardMaterial({color: 0xb5a282, roughness: 1});
  const fringe = new THREE.InstancedMesh(new THREE.CylinderGeometry(.003, .003, .09, 4), thread, 160);
  const transform = new THREE.Object3D();
  for (let i = 0; i < 160; i++) {
    transform.position.set(-2.03 + (i % 80) * 4.06 / 79, .004, i < 80 ? -1.91 : 1.91);
    transform.rotation.set(Math.PI / 2, 0, Math.sin(i * 2.3) * .10);
    transform.updateMatrix();
    fringe.setMatrixAt(i, transform.matrix);
  }
  rug.add(fringe);
  scene.add(rug);

  // Reuse the scene's planted pots so the new cluster shares its materials and wind.
  for (const [name, x, z, scale] of [
    ['Plant_Corner_TerracottaHouseplant', -.95, -2.12, .8],
    ['Plant_Bookshelf_Fern', -1.65, -2.20, 1.15]
  ]) {
    const source = plants.getObjectByName(name);
    if (!source) continue;
    const plant = source.clone(true);
    plant.name = name + '_RailingCluster';
    plant.position.set(x, .035, z);
    plant.scale.multiplyScalar(scale);
    plants.add(plant);
  }

  const metal = new THREE.MeshStandardMaterial({color: 0x303c3c, metalness: .72, roughness: .42});
  const brass = new THREE.MeshStandardMaterial({color: 0x9b7544, metalness: .75, roughness: .38});
  const paperMap = map.clone();
  paperMap.repeat.set(3, 4);
  const paper = new THREE.MeshStandardMaterial({
    map: paperMap, color: 0xffe3ad, roughness: .94,
    emissive: 0xffb969, emissiveIntensity: .22,
    bumpMap: roughnessMap, bumpScale: .003
  });
  const lanternParts = [];
  balcony.traverse(node => {
    if (node.isMesh && /^(Shelf|Floor)_lantern/.test(node.name)) lanternParts.push(node);
  });
  for (const node of lanternParts) {
    node.material = /luminous_paper/.test(node.name) ? paper : metal;
    if (!/_(base|cap)$/.test(node.name)) continue;
    node.geometry.computeBoundingBox();
    const bounds = node.geometry.boundingBox;
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    node.geometry = new RoundedBoxGeometry(size.x, size.y, size.z, 3, Math.min(size.y * .22, .008));
    node.geometry.translate(...center.toArray());
  }
  for (const prefix of ['Floor', 'Shelf']) {
    const cap = balcony.getObjectByName(prefix + '_lantern_cap');
    if (!cap) continue;
    const scale = prefix === 'Shelf' ? .52 : 1;
    const detail = new THREE.Group();
    detail.name = prefix + ' lantern brasswork';
    detail.position.copy(cap.position);
    detail.scale.setScalar(scale);
    for (let i = -3; i <= 3; i++) {
      const vent = new THREE.Mesh(new RoundedBoxGeometry(.018, .012, .12, 2, .004), brass);
      vent.position.set(i * .034, .038, 0);
      detail.add(vent);
    }
    for (const x of [-.133, .133]) for (const z of [-.133, .133]) {
      const rivet = new THREE.Mesh(new THREE.SphereGeometry(.009, 8, 6), brass);
      rivet.position.set(x, .035, z);
      detail.add(rivet);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(.008, .35, .008), brass);
      trim.position.set(x, -.22, z);
      detail.add(trim);
    }
    balcony.add(detail);
  }
}
