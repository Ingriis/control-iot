// Las cotas internas están en milímetros. +Z es el frente e Y es vertical.
export const nominalDimensions = Object.freeze({ length: 0.118, width: 0.038, height: 0.065 });

// Recorrido provisional para inspeccionar el mecanismo virtual.
export const previewForkTravel = 18;

export function createForkliftModel(THREE) {
  const root = new THREE.Group();
  root.name = 'forklift_unit_1';
  root.scale.setScalar(0.001);

  const paint = (color, metalness, roughness) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
  const yellow = paint(0xfeb700, 0.25, 0.32);
  const steel = paint(0xa4a7aa, 0.75, 0.35);
  const black = paint(0x17191a, 0.2, 0.43);
  const rubber = paint(0x171717, 0, 0.92);
  const red = paint(0xa71117, 0.2, 0.3);
  const lens = paint(0xf9f4da, 0.1, 0.22);

  function group(parent, name, x = 0, y = 0, z = 0) {
    const node = new THREE.Group();
    node.name = name;
    node.position.set(x, y, z);
    parent.add(node);
    return node;
  }

  function mesh(parent, geometry, material, x, y, z) {
    const node = new THREE.Mesh(geometry, material);
    node.position.set(x, y, z);
    node.castShadow = true;
    node.receiveShadow = true;
    parent.add(node);
    return node;
  }

  function box(parent, material, w, h, d, x, y, z) {
    return mesh(parent, new THREE.BoxGeometry(w, h, d), material, x, y, z);
  }

  function axleCylinder(parent, material, radius, width, x) {
    const cylinder = mesh(parent, new THREE.CylinderGeometry(radius, radius, width, 32), material, x, 0, 0);
    cylinder.rotation.z = Math.PI / 2;
  }

  const chassis = group(root, 'chassis');
  box(chassis, black, 28, 9, 62, 0, 11, -10);
  box(chassis, yellow, 35, 13, 19, 0, 25.5, -37);
  box(chassis, black, 34, 8, 7, 0, 14, -44.5);
  for (const side of [-1, 1]) {
    box(chassis, red, 8, 3, 1, side * 10, 21, -47.5);
    box(chassis, yellow, 3, 7, 33, side * 15, 16, -11);
    box(chassis, yellow, 4, 3, 14, side * 15, 24, 13);
  }
  box(chassis, black, 14, 5, 0.6, 0, 28.5, -46.8);
  box(chassis, black, 6, 4, 2, 11, 53, 0);
  box(chassis, lens, 4.4, 2.7, 1, 11, 53, 1.2);

  const wheels = {};
  for (const [end, z, radius] of [['front', 10, 10], ['rear', -34, 8]]) {
    for (const [side, sign] of [['left', 1], ['right', -1]]) {
      const name = `wheel_${end}_${side}`;
      const wheel = group(chassis, name, sign * 15.5, radius, z);
      wheels[name] = wheel;
      axleCylinder(wheel, rubber, radius, 6.6, 0);
      axleCylinder(wheel, steel, 0.64 * radius, 0.7, sign * 3.15);
      for (let index = 0; index < 16; index += 1) {
        const angle = index * Math.PI / 8;
        const tread = box(wheel, rubber, 6, 0.7, 1.65, 0,
          Math.cos(angle) * (radius - 0.48), Math.sin(angle) * (radius - 0.48));
        tread.rotation.x = angle;
      }
    }
  }

  const cab = group(chassis, 'overhead_guard');
  for (const x of [-15, 15]) {
    box(cab, steel, 3, 35, 3, x, 46, -31).rotation.x = 0.10;
    box(cab, steel, 3, 42, 3, x, 43, 5).rotation.x = -0.23;
    box(cab, steel, 3, 2.5, 36, x, 63.75, -15);
  }
  for (let z = -32; z <= 2; z += 5) box(cab, steel, 29, 2, 2, 0, 64, z);
  box(chassis, black, 13, 3, 12, 0, 28, -19);
  box(chassis, black, 12, 12, 3, 0, 34, -24).rotation.x = 0.15;
  box(chassis, black, 4, 10, 4, 0, 31, 5).rotation.x = 0.30;
  const steeringWheel = mesh(chassis, new THREE.TorusGeometry(4.5, 0.65, 8, 24), black, 0, 37, 3.5);
  steeringWheel.rotation.x = Math.PI / 3;

  const mast = group(chassis, 'mast', 0, 0, 24);
  for (const x of [-10, 10]) {
    box(mast, black, 4, 49, 6, x, 29.5, 0);
    box(mast, steel, 1.4, 45, 1.4, x * 0.76, 29, 2.3);
  }
  box(mast, black, 28, 3, 8, 0, 53, 0);
  box(mast, black, 23, 3, 5, 0, 10, 0);

  if (typeof document !== 'undefined') {
    function decal(parent, label, width, height, x, y, z, yaw) {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 64;
      const context = canvas.getContext('2d');
      context.fillStyle = '#181918';
      context.fillRect(0, 0, 256, 64);
      context.fillStyle = '#ffbc22';
      context.fillRect(0, 57, 256, 7);
      context.fillStyle = '#f7f6ef';
      context.font = 'bold 38px sans-serif';
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      context.fillText(label, 128, 29, 240);
      const map = new THREE.CanvasTexture(canvas);
      map.colorSpace = THREE.SRGBColorSpace;
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshStandardMaterial({ map, roughness: 0.7 }));
      plate.position.set(x, y, z);
      plate.rotation.y = yaw;
      parent.add(plate);
    }

    decal(chassis, 'FORKLIFT', 14, 3.8, 0, 28.5, -47.13, Math.PI);
    for (const sign of [-1, 1]) decal(chassis, 'FINE 01', 16, 4.2, sign * 16.51, 16.2, -12, sign * Math.PI / 2);
  }

  const carriage = group(mast, 'fork_carriage', 0, 0, 4);
  box(carriage, steel, 28, 2.4, 2.3, 0, 29, 0);
  box(carriage, steel, 28, 2.5, 2.3, 0, 16, 0);
  for (const x of [-13, -9, -4.5, 0, 4.5, 9, 13]) box(carriage, steel, 1.6, 13, 2, x, 22.5, 0);
  for (const [side, x] of [['left', 10], ['right', -10]]) {
    const fork = group(carriage, `fork_${side}`, x, 0, 1);
    box(fork, steel, 3.2, 16, 2, 0, 9.5, 0);
    box(fork, steel, 3.2, 1.6, 42, 0, 1.5, 20);
  }

  function setForkHeight(meters) {
    if (!Number.isFinite(meters)) return;
    carriage.position.y = THREE.MathUtils.clamp(meters * 1000, 0, previewForkTravel);
  }

  function setLights(on) {
    lens.emissive.setHex(on ? 0xffefb0 : 0x000000);
    lens.emissiveIntensity = 2.5;
    red.emissive.setHex(on ? 0xff1528 : 0x000000);
    red.emissiveIntensity = 1.7;
  }

  return { root, carriage, wheels, setForkHeight, setLights };
}
