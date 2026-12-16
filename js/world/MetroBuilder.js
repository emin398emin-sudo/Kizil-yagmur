import * as THREE from '../three.js';
import { METRO_ZONE, TOWER_ZONE } from '../config.js';
import { createToonMaterial, createMetroTileTexture, createNeonSignTexture } from './Textures.js';
import { _createInteractBeacon } from './WorldBuilder.js';

export function buildMetroZone(parent, collision, maxAniso = 4) {
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const tileTex = createMetroTileTexture(maxAniso);
  const beacons = [];

  // Zemin ve tavan
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(66, 38),
    createToonMaterial({ map: tileTex, color: 0xffffff })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  parent.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(66, 38),
    createToonMaterial({ color: 0x0c101a })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 9.5;
  parent.add(ceiling);

  // Çevre duvarları
  const wallMat = createToonMaterial({ color: 0x161b29 });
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

  // Sarı/neon platform güvenlik şeritleri
  const stripMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
  for (const sz of [-11.5, 11.5]) {
    const s = new THREE.Mesh(unitBox, stripMat);
    s.position.set(0, 0.03, sz);
    s.scale.set(60, 0.04, 0.35);
    parent.add(s);
  }

  // Fayans kolonlar (çarpışmalı)
  const colMat = createToonMaterial({ color: 0x222a3e });
  const colGlow = new THREE.MeshBasicMaterial({ color: 0xff2549 });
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

  // Park edilmiş karanlık metro vagonu (kuzey rayı)
  const carMat = createToonMaterial({ color: 0x10141f });
  const winMat = new THREE.MeshBasicMaterial({ color: 0x2fd6ff });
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

  // Tavan neon lambaları
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xdbeeff });
  for (let x = -22; x <= 22; x += 11) {
    const l = new THREE.Mesh(unitBox, lampMat);
    l.position.set(x, 9.1, 0);
    l.scale.set(3.8, 0.18, 0.45);
    parent.add(l);
  }

  // Tabelalar
  const signA = new THREE.Mesh(
    new THREE.PlaneGeometry(8.5, 2.0),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('AOGİRİ DEPOSU', '#ff2549', '#1a060e') })
  );
  signA.position.set(31.6, 5.2, 0);
  signA.rotation.y = -Math.PI / 2;
  parent.add(signA);

  const signExit = new THREE.Mesh(
    new THREE.PlaneGeometry(6.2, 1.5),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('ÇIKIŞ • 20. BÖLGE', '#2fd6ff', '#071824') })
  );
  signExit.position.set(-31.6, 4.6, 0);
  signExit.rotation.y = Math.PI / 2;
  parent.add(signExit);

  // İç mekan ışıkları
  const l1 = new THREE.PointLight(0xff2549, 46, 38, 1.4);
  l1.position.set(14, 7.2, 0);
  const l2 = new THREE.PointLight(0x2fd6ff, 40, 36, 1.4);
  l2.position.set(-16, 7.2, 0);
  parent.add(l1, l2);

  // Çıkış işareti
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

  // Sekizgen çatı / Kızıl Kule arenası
  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(24, 25, 1.2, 8),
    createToonMaterial({ color: 0x181320 })
  );
  deck.position.y = -0.6;
  deck.receiveShadow = true;
  parent.add(deck);

  const ringOuter = new THREE.Mesh(
    new THREE.RingGeometry(18.5, 19.3, 32),
    new THREE.MeshBasicMaterial({ color: 0xff2549, transparent: true, opacity: 0.72, side: THREE.DoubleSide })
  );
  ringOuter.rotation.x = -Math.PI / 2;
  ringOuter.position.y = 0.04;
  parent.add(ringOuter);

  const ringInner = new THREE.Mesh(
    new THREE.RingGeometry(7.5, 7.9, 24),
    new THREE.MeshBasicMaterial({ color: 0x2fd6ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  ringInner.rotation.x = -Math.PI / 2;
  ringInner.position.y = 0.04;
  parent.add(ringInner);

  // 8 köşe neon sütunu
  const pMat = createToonMaterial({ color: 0x23172b });
  const gMat = new THREE.MeshBasicMaterial({ color: 0xff2549 });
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
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('KIZIL KULE • ARENA', '#ff2549', '#1b040c') })
  );
  sign.position.set(0, 7.2, -21);
  parent.add(sign);

  const topLight = new THREE.PointLight(0xff2549, 65, 55, 1.2);
  topLight.position.set(0, 12, 0);
  parent.add(topLight);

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
