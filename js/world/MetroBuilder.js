import * as THREE from '../three.js';
import { METRO_ZONE, TOWER_ZONE } from '../config.js';
import { createToonMaterial, createMetroTileTexture, createNeonSignTexture } from './Textures.js';
import { _createInteractBeacon } from './WorldBuilder.js';

export function buildMetroZone(parent, collision, maxAniso = 4) {
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const tileTex = createMetroTileTexture(maxAniso);
  const beacons = [];

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(66, 38),
    createToonMaterial({ map: tileTex, color: 0xffffff })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  parent.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(66, 38),
    createToonMaterial({ color: 0x222c40 })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 9.5;
  parent.add(ceiling);

  const wallMat = createToonMaterial({ color: 0x323e56 });
  const walls = [
    [0, -18.5, 66, 1.2],
    [0, 18.5, 66, 1.2],
    [-32.5, 0, 1.2, 38],
    [32.5, 0, 1.2, 38],
  ];
  for (const [x, z, w, d] of walls) {
    const m = new THREE.Mesh(unitBox, wallMat);
    m.position.set(x, 4.75, z);
    m.scale.set(w, 9.5, d);
    parent.add(m);
  }

  const stripMat = new THREE.MeshBasicMaterial({ color: 0xffc436 });
  for (const sz of [-11.5, 11.5]) {
    const s = new THREE.Mesh(unitBox, stripMat);
    s.position.set(0, 0.03, sz);
    s.scale.set(60, 0.04, 0.35);
    parent.add(s);
  }

  const colMat = createToonMaterial({ color: 0x3e4c66 });
  const colGlow = new THREE.MeshBasicMaterial({ color: 0xff3b5c });
  for (let x = -18; x <= 18; x += 12) {
    for (const z of [-7.5, 7.5]) {
      const col = new THREE.Mesh(unitBox, colMat);
      col.position.set(x, 4.75, z);
      col.scale.set(1.5, 9.5, 1.5);
      parent.add(col);
      const band = new THREE.Mesh(unitBox, colGlow);
      band.position.set(x, 3.2, z);
      band.scale.set(1.58, 0.18, 1.58);
      parent.add(band);
      collision.addBox(x, z, 1.6, 1.6, 9.5, true);
    }
  }

  const carMat = createToonMaterial({ color: 0x222c3e });
  const winMat = new THREE.MeshBasicMaterial({ color: 0x5be0ff });
  for (let i = -1; i <= 1; i++) {
    const car = new THREE.Mesh(unitBox, carMat);
    car.position.set(i * 15.5, 1.9, -14.8);
    car.scale.set(14.2, 3.4, 3.4);
    parent.add(car);
    const win = new THREE.Mesh(unitBox, winMat);
    win.position.set(i * 15.5, 2.3, -13.05);
    win.scale.set(13.0, 0.9, 0.12);
    parent.add(win);
  }
  collision.addBox(0, -14.8, 46, 3.8, 4.0, true);

  const lampMat = new THREE.MeshBasicMaterial({ color: 0xeef6ff });
  for (let x = -22; x <= 22; x += 11) {
    const l = new THREE.Mesh(unitBox, lampMat);
    l.position.set(x, 9.1, 0);
    l.scale.set(3.8, 0.18, 0.45);
    parent.add(l);
  }

  const signA = new THREE.Mesh(
    new THREE.PlaneGeometry(8.5, 2.0),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('AOGİRİ DEPOSU', '#ff3b5c', '#260b16') })
  );
  signA.position.set(31.6, 5.2, 0);
  signA.rotation.y = -Math.PI / 2;
  parent.add(signA);

  const signExit = new THREE.Mesh(
    new THREE.PlaneGeometry(6.2, 1.5),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('ÇIKIŞ • 20. BÖLGE', '#4ce0ff', '#0f283a') })
  );
  signExit.position.set(-31.6, 4.6, 0);
  signExit.rotation.y = Math.PI / 2;
  parent.add(signExit);

  const l1 = new THREE.PointLight(0xff4769, 72, 46, 1.25);
  l1.position.set(14, 7.2, 0);
  const l2 = new THREE.PointLight(0x4ce0ff, 66, 44, 1.25);
  l2.position.set(-16, 7.2, 0);
  const lMid = new THREE.PointLight(0x9ec5ff, 42, 42, 1.2);
  lMid.position.set(0, 8.2, 2);
  parent.add(l1, l2, lMid);

  beacons.push(_createInteractBeacon(parent, METRO_ZONE.exitX, METRO_ZONE.exitZ, 0x2fd6ff));

  return {
    update(time) {
      for (const b of beacons) {
        const s = 1 + Math.sin(time * 3.5) * 0.14;
        b.mesh.scale.set(s, s, 1);
        b.pillar.material.opacity = 0.14 + Math.sin(time * 3.5) * 0.06;
      }
    },
  };
}

export function buildTowerZone(parent, collision) {
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const beacons = [];

  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(24, 25, 1.2, 8),
    createToonMaterial({ color: 0x2e263c })
  );
  deck.position.y = -0.6;
  deck.receiveShadow = true;
  parent.add(deck);

  const ringOuter = new THREE.Mesh(
    new THREE.RingGeometry(18.5, 19.3, 32),
    new THREE.MeshBasicMaterial({ color: 0xff3b5c, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
  );
  ringOuter.rotation.x = -Math.PI / 2;
  ringOuter.position.y = 0.04;
  parent.add(ringOuter);

  const ringInner = new THREE.Mesh(
    new THREE.RingGeometry(7.5, 7.9, 24),
    new THREE.MeshBasicMaterial({ color: 0x4ce0ff, transparent: true, opacity: 0.52, side: THREE.DoubleSide })
  );
  ringInner.rotation.x = -Math.PI / 2;
  ringInner.position.y = 0.04;
  parent.add(ringInner);

  const pMat = createToonMaterial({ color: 0x3b2b4a });
  const gMat = new THREE.MeshBasicMaterial({ color: 0xff3b5c });
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = Math.cos(ang) * 21.5;
    const z = Math.sin(ang) * 21.5;
    const col = new THREE.Mesh(unitBox, pMat);
    col.position.set(x, 4.5, z);
    col.scale.set(1.6, 9, 1.6);
    parent.add(col);
    const strip = new THREE.Mesh(unitBox, gMat);
    strip.position.set(x, 4.5, z);
    strip.scale.set(0.32, 8.6, 1.72);
    strip.rotation.y = -ang;
    parent.add(strip);
    collision.addCircleAsBox(x, z, 1.1, 9, true);
  }

  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(10, 2.2),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('KIZIL KULE • ARENA', '#ff3b5c', '#290c18') })
  );
  sign.position.set(0, 7.2, -21);
  parent.add(sign);

  const topLight = new THREE.PointLight(0xff5a7a, 95, 64, 1.15);
  topLight.position.set(0, 12, 0);
  const rimLight = new THREE.PointLight(0x9ec5ff, 48, 56, 1.2);
  rimLight.position.set(-10, 10, 12);
  parent.add(topLight, rimLight);

  beacons.push(_createInteractBeacon(parent, TOWER_ZONE.exitX, TOWER_ZONE.exitZ, 0xffae34));

  return {
    update(time) {
      ringOuter.rotation.z = time * 0.12;
      ringInner.rotation.z = -time * 0.22;
      for (const b of beacons) {
        const s = 1 + Math.sin(time * 3.5) * 0.14;
        b.mesh.scale.set(s, s, 1);
      }
    },
  };
}
