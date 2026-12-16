import * as THREE from '../three.js';
import { WORLD, LANDMARKS, OVERPASS, SECTORS } from '../config.js';
import {
  createToonMaterial,
  createAsphaltTexture,
  createRoadTexture,
  createBuildingFacade,
  createNeonSignTexture,
  createAnteikuTexture,
  createCcgTexture,
  createSkyDomeTexture,
  getGlowTexture,
} from './Textures.js';

const NEON_LABELS = [
  ['20. BÖLGE', '#2fd6ff', 0x2fd6ff],
  ['RAMEN', '#ff2549', 0xff2549],
  ['ECZANE', '#2ed573', 0x2ed573],
  ['KAHVE', '#ff9f43', 0xff9f43],
  ['GECE BAR', '#ff4da6', 0xff4da6],
  ['KİTAP', '#ffd166', 0xffd166],
  ['OTEL', '#6c5ce7', 0x6c5ce7],
  ['MÜZİK', '#00d2d3', 0x00d2d3],
  ['TEHLİKE', '#ff3838', 0xff3838],
  ['KAFE', '#ffbe76', 0xffbe76],
];

function makeInstanced(parent, geo, mat, transforms, castShadow = false, receiveShadow = false) {
  if (transforms.length === 0) return null;
  const im = new THREE.InstancedMesh(geo, mat, transforms.length);
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  let hasColor = false;
  for (let i = 0; i < transforms.length; i++) {
    const t = transforms[i];
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.set(t.rx || 0, t.ry || 0, t.rz || 0);
    dummy.scale.set(t.sx ?? 1, t.sy ?? 1, t.sz ?? 1);
    dummy.updateMatrix();
    im.setMatrixAt(i, dummy.matrix);
    if (t.color !== undefined) {
      col.setHex(t.color);
      im.setColorAt(i, col);
      hasColor = true;
    }
  }
  im.instanceMatrix.needsUpdate = true;
  if (hasColor && im.instanceColor) im.instanceColor.needsUpdate = true;
  im.castShadow = castShadow;
  im.receiveShadow = receiveShadow;
  parent.add(im);
  return im;
}

export function buildWorld(parent, collision, maxAniso = 4) {
  const glowTex = getGlowTexture();
  const beacons = [];
  const buildings = [];
  const breakables = [];
  const unitBox = new THREE.BoxGeometry(1, 1, 1);

  // 0. Gökyüzü kubbesi (oyuncuyu takip eder)
  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(320, 16, 12),
    new THREE.MeshBasicMaterial({ map: createSkyDomeTexture(), side: THREE.BackSide, fog: false, depthWrite: false })
  );
  parent.add(skyDome);

  // 1. Ana zemin ve caddeler
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.size + 40, WORLD.size + 40),
    createToonMaterial({ map: createAsphaltTexture(maxAniso), color: 0xffffff })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  parent.add(ground);

  const roadTex = createRoadTexture(maxAniso);
  roadTex.repeat.set(1, 14);
  const roadMat = createToonMaterial({ map: roadTex });
  const roadNS = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.roadWidth, WORLD.size), roadMat);
  roadNS.rotation.x = -Math.PI / 2;
  roadNS.position.y = 0.015;
  roadNS.receiveShadow = true;
  parent.add(roadNS);

  const roadEW = new THREE.Mesh(new THREE.PlaneGeometry(WORLD.roadWidth, WORLD.size), roadMat);
  roadEW.rotation.x = -Math.PI / 2;
  roadEW.rotation.z = Math.PI / 2;
  roadEW.position.y = 0.018;
  roadEW.receiveShadow = true;
  parent.add(roadEW);

  // 2. Merkez Yağmur Meydanı + anıt
  const plaza = new THREE.Mesh(
    new THREE.PlaneGeometry(WORLD.plazaHalf * 2, WORLD.plazaHalf * 2),
    createToonMaterial({ color: 0x343f56 })
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = 0.022;
  plaza.receiveShadow = true;
  parent.add(plaza);

  const fountainBase = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.8, 0.7, 12),
    createToonMaterial({ color: 0x424e68 })
  );
  fountainBase.position.set(0, 0.35, 0);
  fountainBase.castShadow = true;
  fountainBase.receiveShadow = true;
  parent.add(fountainBase);

  const fountainWater = new THREE.Mesh(
    new THREE.CylinderGeometry(2.9, 2.9, 0.75, 12),
    new THREE.MeshBasicMaterial({ color: 0x1f6e9c })
  );
  fountainWater.position.set(0, 0.38, 0);
  parent.add(fountainWater);

  const obelisk = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.1, 0),
    new THREE.MeshBasicMaterial({ color: 0xff2b55 })
  );
  obelisk.scale.set(0.65, 2.5, 0.65);
  obelisk.position.set(0, 3.4, 0);
  parent.add(obelisk);
  beacons.push({ mesh: obelisk, type: 'spin', baseY: 3.4 });

  const plazaRing = new THREE.Mesh(
    new THREE.RingGeometry(11, 11.45, 32),
    new THREE.MeshBasicMaterial({ color: 0xff2549, transparent: true, opacity: 0.44, side: THREE.DoubleSide })
  );
  plazaRing.rotation.x = -Math.PI / 2;
  plazaRing.position.y = 0.03;
  parent.add(plazaRing);
  collision.addCircleAsBox(0, 0, 3.6, 5, false);

  // 3. Yaya geçitleri (InstancedMesh)
  const stripeTransforms = [];
  const pushCross = (x, z, horiz) => {
    for (let i = -5; i <= 5; i++) {
      stripeTransforms.push({
        x: x + (horiz ? 0 : i * 1.3),
        y: 0.028,
        z: z + (horiz ? i * 1.3 : 0),
        sx: horiz ? 3.2 : 0.7,
        sy: 1,
        sz: horiz ? 0.7 : 3.2,
      });
    }
  };
  pushCross(0, -25.5, false);
  pushCross(0, 25.5, false);
  pushCross(-25.5, 0, true);
  pushCross(25.5, 0, true);
  const stripeGeo = new THREE.PlaneGeometry(1, 1);
  stripeGeo.rotateX(-Math.PI / 2);
  makeInstanced(parent, stripeGeo, new THREE.MeshBasicMaterial({ color: 0xcfd8e8, transparent: true, opacity: 0.55 }), stripeTransforms);

  // 4. Kaldırımlar
  const swTransforms = [
    [-9.8, -68, 3.2, 88], [9.8, -68, 3.2, 88],
    [-9.8, 68, 3.2, 88], [9.8, 68, 3.2, 88],
    [-68, -9.8, 88, 3.2], [-68, 9.8, 88, 3.2],
    [68, -9.8, 88, 3.2], [68, 9.8, 88, 3.2],
  ].map(([x, z, w, d]) => ({ x, y: 0.07, z, sx: w, sy: 0.14, sz: d }));
  makeInstanced(parent, unitBox, createToonMaterial({ color: 0x3e4960 }), swTransforms, false, true);

  // 5. ANTEIKU (Ghoul Üssü)
  const anteiku = new THREE.Mesh(
    unitBox,
    createToonMaterial({ map: createAnteikuTexture(), color: 0xffffff, emissive: 0x2b1408, emissiveIntensity: 0.5 })
  );
  anteiku.position.set(-42, 5, 44);
  anteiku.scale.set(16, 10, 12);
  anteiku.castShadow = true;
  anteiku.receiveShadow = true;
  parent.add(anteiku);
  collision.addBox(-42, 44, 16, 12, 10, true);
  buildings.push({ x: -42, z: 44, w: 16, d: 12, color: '#ffae34' });

  const awning = new THREE.Mesh(unitBox, createToonMaterial({ color: 0x7c1c1c }));
  awning.position.set(-42, 4.1, 36.8);
  awning.scale.set(16.6, 0.5, 3.2);
  awning.rotation.x = 0.25;
  parent.add(awning);

  const anteikuSign = new THREE.Mesh(
    new THREE.PlaneGeometry(8.5, 2.2),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('ANTEIKU', '#ffb347', '#261208') })
  );
  anteikuSign.position.set(-42, 5.7, 37.8);
  anteikuSign.rotation.y = Math.PI;
  parent.add(anteikuSign);

  const anteikuLight = new THREE.PointLight(0xffa43b, 18, 28, 1.8);
  anteikuLight.position.set(-42, 6, 33);
  parent.add(anteikuLight);
  beacons.push(_createInteractBeacon(parent, LANDMARKS.anteiku.x, LANDMARKS.anteiku.z, 0xffae34));

  // 6. CCG 20. BÖLGE ŞUBESİ (CCG Üssü)
  const ccgTower = new THREE.Mesh(
    unitBox,
    createToonMaterial({ map: createCcgTexture(), color: 0xdbeeff, emissive: 0x0a253a, emissiveIntensity: 0.55 })
  );
  ccgTower.position.set(46, 13, -48);
  ccgTower.scale.set(22, 26, 16);
  ccgTower.castShadow = true;
  ccgTower.receiveShadow = true;
  parent.add(ccgTower);
  collision.addBox(46, -48, 22, 16, 26, true);
  buildings.push({ x: 46, z: -48, w: 22, d: 16, color: '#2fd6ff' });

  const ccgCanopy = new THREE.Mesh(unitBox, createToonMaterial({ color: 0x26384d }));
  ccgCanopy.position.set(46, 4.4, -38.4);
  ccgCanopy.scale.set(12, 0.7, 4);
  parent.add(ccgCanopy);

  const ccgSign = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 2.6),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('CCG • 20. BÖLGE', '#2fd6ff', '#071824') })
  );
  ccgSign.position.set(46, 6.6, -39.8);
  parent.add(ccgSign);

  const ccgLight = new THREE.PointLight(0x4cc4f0, 14, 28, 1.8);
  ccgLight.position.set(46, 7, -34);
  parent.add(ccgLight);
  beacons.push(_createInteractBeacon(parent, LANDMARKS.ccg.x, LANDMARKS.ccg.z, 0x2fd6ff));

  // 6b. 20. BÖLGE METRO İSTASYONU GİRİŞİ (Act 2!)
  const mx = LANDMARKS.metro.x;
  const mz = LANDMARKS.metro.z;
  const metroRoof = new THREE.Mesh(unitBox, createToonMaterial({ color: 0x1a2234 }));
  metroRoof.position.set(mx, 3.6, mz - 3.8);
  metroRoof.scale.set(7.2, 0.5, 5.2);
  parent.add(metroRoof);
  const metroBack = new THREE.Mesh(unitBox, createToonMaterial({ color: 0x101522 }));
  metroBack.position.set(mx, 1.8, mz - 6.1);
  metroBack.scale.set(7.0, 3.6, 0.6);
  parent.add(metroBack);
  for (const sx of [-3.2, 3.2]) {
    const wall = new THREE.Mesh(unitBox, createToonMaterial({ color: 0x151b2a }));
    wall.position.set(mx + sx, 1.8, mz - 3.8);
    wall.scale.set(0.45, 3.6, 5.0);
    parent.add(wall);
  }
  const metroStair = new THREE.Mesh(unitBox, createToonMaterial({ color: 0x0b0e16 }));
  metroStair.position.set(mx, 0.15, mz - 3.6);
  metroStair.scale.set(5.6, 0.3, 4.2);
  parent.add(metroStair);
  const metroSign = new THREE.Mesh(
    new THREE.PlaneGeometry(6.4, 1.5),
    new THREE.MeshBasicMaterial({ map: createNeonSignTexture('METRO • 20. BÖLGE', '#a855f7', '#13071f') })
  );
  metroSign.position.set(mx, 4.5, mz - 1.15);
  parent.add(metroSign);
  const metroLight = new THREE.PointLight(0xa855f7, 12, 22, 1.8);
  metroLight.position.set(mx, 3.2, mz - 2.0);
  parent.add(metroLight);
  collision.addBox(mx, mz - 6.1, 7.2, 0.9, 4.0, true);
  collision.addBox(mx - 3.2, mz - 3.8, 0.7, 5.0, 4.0, false);
  collision.addBox(mx + 3.2, mz - 3.8, 0.7, 5.0, 4.0, false);
  buildings.push({ x: mx, z: mz - 3.8, w: 7.2, d: 5.2, color: '#a855f7' });
  beacons.push(_createInteractBeacon(parent, mx, mz, 0xa855f7));

  // 7. GÜNEY ÜST GEÇİDİ (v3.0: rampa yan korkulukları + neon şeritler + yan çarpışma duvarları!)
  const op = OVERPASS;
  const deckMat = createToonMaterial({ color: 0x252d3f });
  const deckW = op.deckHalfX * 2;
  const deckD = op.zMax - op.zMin;
  const rampHyp = Math.hypot(op.rampLen, op.height);
  const rampAng = Math.atan2(op.height, op.rampLen);
  const wRampX = -op.deckHalfX - op.rampLen * 0.5;
  const eRampX = op.deckHalfX + op.rampLen * 0.5;

  const bridgeParts = [
    { x: 0, y: op.height - 0.25, z: op.zCenter, sx: deckW, sy: 0.5, sz: deckD },
    { x: wRampX, y: op.height * 0.5 - 0.22, z: op.zCenter, sx: rampHyp, sy: 0.45, sz: deckD, rz: rampAng },
    { x: eRampX, y: op.height * 0.5 - 0.22, z: op.zCenter, sx: rampHyp, sy: 0.45, sz: deckD, rz: -rampAng },
    // Rampa altı destek etekleri
    { x: wRampX + 2.8, y: op.height * 0.28, z: op.zCenter, sx: op.rampLen * 0.62, sy: op.height * 0.56, sz: deckD - 0.4 },
    { x: eRampX - 2.8, y: op.height * 0.28, z: op.zCenter, sx: op.rampLen * 0.62, sy: op.height * 0.56, sz: deckD - 0.4 },
    // 4 taşıyıcı kolon
    { x: -12.5, y: op.height * 0.5, z: op.zMin + 0.6, sx: 1.1, sy: op.height, sz: 1.1 },
    { x: -12.5, y: op.height * 0.5, z: op.zMax - 0.6, sx: 1.1, sy: op.height, sz: 1.1 },
    { x: 12.5, y: op.height * 0.5, z: op.zMin + 0.6, sx: 1.1, sy: op.height, sz: 1.1 },
    { x: 12.5, y: op.height * 0.5, z: op.zMax - 0.6, sx: 1.1, sy: op.height, sz: 1.1 },
    // Orta tabliye yan korkulukları
    { x: 0, y: op.height + 0.55, z: op.zMin + 0.12, sx: deckW, sy: 0.9, sz: 0.22 },
    { x: 0, y: op.height + 0.55, z: op.zMax - 0.12, sx: deckW, sy: 0.9, sz: 0.22 },
    // Batı rampası eğimli yan korkulukları
    { x: wRampX, y: op.height * 0.5 + 0.52, z: op.zMin + 0.12, sx: rampHyp, sy: 0.9, sz: 0.22, rz: rampAng },
    { x: wRampX, y: op.height * 0.5 + 0.52, z: op.zMax - 0.12, sx: rampHyp, sy: 0.9, sz: 0.22, rz: rampAng },
    // Doğu rampası eğimli yan korkulukları
    { x: eRampX, y: op.height * 0.5 + 0.52, z: op.zMin + 0.12, sx: rampHyp, sy: 0.9, sz: 0.22, rz: -rampAng },
    { x: eRampX, y: op.height * 0.5 + 0.52, z: op.zMax - 0.12, sx: rampHyp, sy: 0.9, sz: 0.22, rz: -rampAng },
  ];
  makeInstanced(parent, unitBox, deckMat, bridgeParts, true, true);

  const railGlow = [
    { x: 0, y: op.height + 1.04, z: op.zMin + 0.12, sx: deckW, sy: 0.1, sz: 0.26, color: 0xff2549 },
    { x: 0, y: op.height + 1.04, z: op.zMax - 0.12, sx: deckW, sy: 0.1, sz: 0.26, color: 0x2fd6ff },
    { x: 0, y: op.height + 0.02, z: op.zCenter, sx: deckW, sy: 0.04, sz: 0.18, color: 0xffae34 },
    { x: wRampX, y: op.height * 0.5 + 1.0, z: op.zMin + 0.12, sx: rampHyp, sy: 0.1, sz: 0.26, rz: rampAng, color: 0xff2549 },
    { x: wRampX, y: op.height * 0.5 + 1.0, z: op.zMax - 0.12, sx: rampHyp, sy: 0.1, sz: 0.26, rz: rampAng, color: 0x2fd6ff },
    { x: eRampX, y: op.height * 0.5 + 1.0, z: op.zMin + 0.12, sx: rampHyp, sy: 0.1, sz: 0.26, rz: -rampAng, color: 0xff2549 },
    { x: eRampX, y: op.height * 0.5 + 1.0, z: op.zMax - 0.12, sx: rampHyp, sy: 0.1, sz: 0.26, rz: -rampAng, color: 0x2fd6ff },
  ];
  makeInstanced(parent, unitBox, new THREE.MeshBasicMaterial({ color: 0xffffff }), railGlow);

  collision.addCircleAsBox(-12.5, op.zMin + 0.6, 0.7, op.height, false);
  collision.addCircleAsBox(-12.5, op.zMax - 0.6, 0.7, op.height, false);
  collision.addCircleAsBox(12.5, op.zMin + 0.6, 0.7, op.height, false);
  collision.addCircleAsBox(12.5, op.zMax - 0.6, 0.7, op.height, false);
  collision.addBox(0, op.zMin + 0.12, deckW, 0.4, op.height + 2.2, false, 2.4);
  collision.addBox(0, op.zMax - 0.12, deckW, 0.4, op.height + 2.2, false, 2.4);
  // Rampa yan duvar/korkuluk çarpışmaları (giriş uçları x=-36 ve x=+36 tamamen açık!)
  collision.addBox(wRampX, op.zMin + 0.12, op.rampLen - 0.2, 0.4, op.height + 2.2, false, 0);
  collision.addBox(wRampX, op.zMax - 0.12, op.rampLen - 0.2, 0.4, op.height + 2.2, false, 0);
  collision.addBox(eRampX, op.zMin + 0.12, op.rampLen - 0.2, 0.4, op.height + 2.2, false, 0);
  collision.addBox(eRampX, op.zMax - 0.12, op.rampLen - 0.2, 0.4, op.height + 2.2, false, 0);

  // 7b. YÜKSELTİLMİŞ METRO VİYADÜĞÜ VE GEÇEN TREN (z = 66, y = 15.5)
  const viaZ = 66;
  const viaY = 15.5;
  const viaParts = [
    { x: 0, y: viaY, z: viaZ, sx: 260, sy: 0.9, sz: 4.4 },
    { x: 0, y: viaY + 0.65, z: viaZ - 2.05, sx: 260, sy: 0.65, sz: 0.28 },
    { x: 0, y: viaY + 0.65, z: viaZ + 2.05, sx: 260, sy: 0.65, sz: 0.28 },
  ];
  const viaPillars = [-106, -62, -16, 16, 56, 102];
  for (const px of viaPillars) {
    viaParts.push({ x: px, y: viaY * 0.5, z: viaZ, sx: 1.8, sy: viaY, sz: 1.8 });
    collision.addCircleAsBox(px, viaZ, 1.0, viaY, true);
  }
  makeInstanced(parent, unitBox, createToonMaterial({ color: 0x2e3950 }), viaParts, false, false);

  const trainGroup = new THREE.Group();
  const carMat = createToonMaterial({ color: 0x111722 });
  const winMat = new THREE.MeshBasicMaterial({ color: 0x74e3ff });
  const headMat = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });
  for (let c = 0; c < 4; c++) {
    const cx = -c * 13.4;
    const car = new THREE.Mesh(unitBox, carMat);
    car.position.set(cx, 1.8, 0);
    car.scale.set(12.2, 2.7, 3.1);
    const strip = new THREE.Mesh(unitBox, winMat);
    strip.position.set(cx, 2.05, 0);
    strip.scale.set(11.4, 0.85, 3.22);
    trainGroup.add(car, strip);
  }
  const headLamp = new THREE.Mesh(unitBox, headMat);
  headLamp.position.set(6.2, 1.5, 0);
  headLamp.scale.set(0.25, 0.55, 2.2);
  trainGroup.add(headLamp);
  trainGroup.position.set(-160, viaY + 0.45, viaZ);
  parent.add(trainGroup);
  let trainX = -160;
  let trainRumbleSent = false;

  // 8. Şehir binaları (v3.0: emissiveMap pencereler + tam boy düz koyu çatı kapağı!)
  const buildingSpecs = [
    [-36, -34, 14, 12, 20], [-56, -32, 12, 14, 24], [-78, -32, 14, 16, 28],
    [-36, -58, 12, 12, 16], [-78, -58, 14, 14, 22], [-34, -84, 16, 16, 30],
    [-58, -86, 14, 16, 26], [-84, -84, 16, 16, 34], [-96, -18, 12, 14, 20],
    [26, -78, 16, 14, 30], [50, -82, 18, 16, 36], [78, -78, 16, 16, 28],
    [82, -46, 16, 18, 32], [84, -22, 14, 12, 22],
    [-28, 78, 14, 14, 20], [-50, 78, 16, 14, 24], [-76, 74, 16, 16, 28],
    [-76, 44, 16, 16, 22], [-76, 20, 14, 12, 18], [-96, 42, 12, 18, 26],
    [24, 34, 12, 10, 14], [24, 78, 14, 14, 22], [52, 84, 20, 14, 24],
    [84, 76, 16, 16, 26], [84, 48, 14, 18, 20], [84, 22, 14, 12, 18],
  ];

  const buckets = [[], [], [], []];
  const roofTransforms = [];
  const reflectionTransforms = [];

  buildingSpecs.forEach(([x, z, w, d, h], idx) => {
    buckets[idx % 4].push({ x, y: h * 0.5, z, sx: w, sy: h, sz: d });
    // Tam boy koyu çatı kapağı + HVAC kutusu
    roofTransforms.push({ x, y: h + 0.175, z, sx: w + 0.24, sy: 0.35, sz: d + 0.24 });
    roofTransforms.push({ x: x + w * 0.12, y: h + 1.05, z: z - d * 0.1, sx: w * 0.35, sy: 1.5, sz: d * 0.35 });

    if (idx % 2 === 0) {
      const [label, colCss, colHex] = NEON_LABELS[idx % NEON_LABELS.length];
      const vertical = idx % 4 === 0;
      const sTex = createNeonSignTexture(label, colCss, '#0a0812', vertical);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(vertical ? 1.8 : 5.4, vertical ? 6.2 : 1.7),
        new THREE.MeshBasicMaterial({ map: sTex })
      );
      const faceZ = z > 0 ? -(d * 0.5 + 0.25) : d * 0.5 + 0.25;
      sign.position.set(x, Math.min(h - 3, 7 + (idx % 3) * 2.5), z + faceZ);
      if (z > 0) sign.rotation.y = Math.PI;
      parent.add(sign);

      reflectionTransforms.push({
        x, y: 0.036, z: z + faceZ + (z > 0 ? -4.2 : 4.2),
        sx: vertical ? 4.2 : 8.5, sy: 1, sz: 6.5, color: colHex,
      });
    }

    collision.addBox(x, z, w, d, h, true);
    buildings.push({ x, z, w, d, color: '#273046' });
  });

  for (let v = 0; v < 4; v++) {
    const { map, emissiveMap } = createBuildingFacade(v, maxAniso);
    makeInstanced(
      parent,
      unitBox,
      createToonMaterial({ map, emissive: 0xffffff, emissiveMap, emissiveIntensity: 1.05, color: 0xeaf0ff }),
      buckets[v],
      true,
      true
    );
  }
  makeInstanced(parent, unitBox, createToonMaterial({ color: 0x262f42 }), roofTransforms);

  // 9. Konteynerler, otomatlar ve park edilmiş araçlar
  const cCols = [0x6e2329, 0x20405a, 0x2f4836, 0x5c3e1e];
  const containers = [
    [36, 36, 0], [64, 34, Math.PI / 2], [66, 60, 0], [42, 68, 0],
    [40, 26, 0], [72, 46, Math.PI / 2],
  ];
  const propBoxes = [];
  containers.forEach(([x, z, rot], i) => {
    propBoxes.push({ x, y: 1.45, z, sx: 7.2, sy: 2.9, sz: 2.8, ry: rot, color: cCols[i % cCols.length] });
    collision.addBox(x, z, rot === 0 ? 7.2 : 2.8, rot === 0 ? 2.8 : 7.2, 2.9, false);
  });

  const vendGlow = [];
  const vendCoords = [
    [-11.2, -30, Math.PI / 2, 0x2fd6ff], [11.2, -54, -Math.PI / 2, 0xff4d6d],
    [-11.2, 40, Math.PI / 2, 0xffbe76], [11.2, 34, -Math.PI / 2, 0x2ed573],
    [-34, 11.2, 0, 0x2fd6ff], [38, -11.2, Math.PI, 0xff4d6d],
  ];
  vendCoords.forEach(([x, z, ry, col]) => {
    propBoxes.push({ x, y: 1.0, z, sx: 1.0, sy: 2.0, sz: 0.75, ry, color: 0x222938 });
    vendGlow.push({ x: x + Math.sin(ry) * 0.4, y: 1.05, z: z + Math.cos(ry) * 0.4, sx: 0.76, sy: 1.4, sz: 0.08, ry, color: col });
    collision.addBox(x, z, 1.0, 1.0, 2.0, false);
  });

  const cars = [
    [6.2, -32, 0, 0x283044], [-6.2, -62, Math.PI, 0x451f27],
    [6.2, 38, 0, 0x24343d], [-6.2, 72, Math.PI, 0x1e222e],
    [34, 6.2, Math.PI / 2, 0x2f3640], [-54, -6.2, -Math.PI / 2, 0x3b2c35],
    [30, -38, 0, 0xd4e2f0],
  ];
  cars.forEach(([x, z, rot, col], i) => {
    const isVan = i === 6;
    propBoxes.push({ x, y: isVan ? 1.05 : 0.72, z, sx: 2.0, sy: isVan ? 1.5 : 0.85, sz: isVan ? 4.8 : 4.2, ry: rot, color: col });
    if (!isVan) {
      propBoxes.push({ x: x - Math.sin(rot) * 0.2, y: 1.42, z: z - Math.cos(rot) * 0.2, sx: 1.75, sy: 0.62, sz: 2.1, ry: rot, color: 0x111622 });
    }
    const tailDist = isVan ? -2.42 : -2.12;
    vendGlow.push({ x: x + Math.sin(rot) * tailDist, y: 0.75, z: z + Math.cos(rot) * tailDist, sx: 1.7, sy: 0.16, sz: 0.1, ry: rot, color: 0xff2244 });
    const cw = Math.abs(Math.sin(rot)) > 0.5 ? 4.4 : 2.1;
    const cd = Math.abs(Math.sin(rot)) > 0.5 ? 2.1 : 4.4;
    collision.addBox(x, z, cw, cd, 1.8, false);
  });

  makeInstanced(parent, unitBox, createToonMaterial({ color: 0xffffff }), propBoxes, true, true);
  makeInstanced(parent, unitBox, new THREE.MeshBasicMaterial({ color: 0xffffff }), vendGlow);

  // 9b. Kırılabilir sokak kasaları (küçük RC/Bütçe/can düşürür)
  const crateMat = createToonMaterial({ color: 0x5c3c24 });
  const crateBandMat = createToonMaterial({ color: 0xffae34, emissive: 0x442200 });
  const crateCoords = [
    [-14, 16], [14, -14], [14, 16], [-14, -14],
    [48, 34], [58, 48], [-48, -44], [-38, -22],
    [32, -26], [-28, 22], [18, -42], [-18, 42],
  ];
  crateCoords.forEach(([x, z], idx) => {
    const g = new THREE.Group();
    const box = new THREE.Mesh(unitBox, crateMat);
    box.scale.set(0.95, 0.95, 0.95);
    const band = new THREE.Mesh(unitBox, crateBandMat);
    band.scale.set(1.0, 0.18, 1.0);
    g.add(box, band);
    g.position.set(x, 0.48, z);
    parent.add(g);
    const tag = `crate_${idx}`;
    collision.addBox(x, z, 0.98, 0.98, 1.0, false, 0, tag);
    breakables.push({ id: tag, mesh: g, position: new THREE.Vector3(x, 0, z), broken: false, respawnTimer: 0, collision });
  });

  // 9c. Şemsiyeli sivil NPC'ler (InstancedMesh: gövde + şemsiye)
  const CIV_COUNT = 14;
  const civBody = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.24, 1.45, 6), createToonMaterial({ color: 0xffffff }), CIV_COUNT);
  const civUmb = new THREE.InstancedMesh(new THREE.ConeGeometry(0.68, 0.34, 7), createToonMaterial({ color: 0xffffff }), CIV_COUNT);
  parent.add(civBody, civUmb);
  const civDummy = new THREE.Object3D();
  const civCol = new THREE.Color();
  const civColors = [0x334155, 0x475569, 0x3b2f3d, 0x2c3e50, 0x4a3b32];
  const umbColors = [0xe2e8f0, 0xff4d6d, 0x38bdf8, 0xfbbf24, 0xc084fc, 0x1e293b];
  const civilians = [];
  for (let i = 0; i < CIV_COUNT; i++) {
    const onNS = i % 2 === 0;
    const lane = (i % 4 < 2 ? -1 : 1) * 9.8;
    const posAlong = -82 + ((i * 23) % 164);
    const x = onNS ? lane : posAlong;
    const z = onNS ? posAlong : lane;
    civCol.setHex(civColors[i % civColors.length]);
    civBody.setColorAt(i, civCol);
    civCol.setHex(umbColors[i % umbColors.length]);
    civUmb.setColorAt(i, civCol);
    civilians.push({
      idx: i,
      x: Math.abs(x) < 24 && Math.abs(z) < 24 ? (onNS ? lane : 34) : x,
      z: Math.abs(x) < 24 && Math.abs(z) < 24 ? (onNS ? 34 : lane) : z,
      onNS,
      lane,
      dir: i % 3 === 0 ? -1 : 1,
      speed: 1.7 + (i % 4) * 0.25,
      fleeTimer: 0,
      fleeX: 0,
      fleeZ: 0,
      respawnTimer: 0,
      alive: true,
    });
  }
  if (civBody.instanceColor) civBody.instanceColor.needsUpdate = true;
  if (civUmb.instanceColor) civUmb.instanceColor.needsUpdate = true;

  // 10. Sokak lambaları + ışık havuzları + direk çarpışmaları!
  const poleT = [], bulbT = [], coneT = [], puddleT = [];
  const addLamp = (x, z, col, puddleSize = 7.4) => {
    poleT.push({ x, y: 3.2, z });
    bulbT.push({ x, y: 6.4, z, color: col });
    coneT.push({ x, y: 3.2, z, color: col });
    puddleT.push({ x, y: 0.032, z, sx: puddleSize, sy: 1, sz: puddleSize, color: col });
    collision.addCircleAsBox(x, z, 0.22, 6.4, false);
  };
  for (let d = -96; d <= 96; d += 24) {
    if (Math.abs(d) <= 22) continue;
    addLamp(-10.2, d, d > 0 ? 0xffc978 : 0x8be0ff);
    addLamp(10.2, d, d < 0 ? 0x8be0ff : 0xff8aa3);
    addLamp(d, -10.2, 0x8be0ff);
    addLamp(d, 10.2, 0xffc978);
  }
  [[-20, -20, 0xff4d6d], [20, -20, 0x4cc9f0], [-20, 20, 0xffbe76], [20, 20, 0xff4d6d]].forEach(([x, z, col]) => {
    addLamp(x, z, col, 8.5);
  });

  makeInstanced(parent, new THREE.CylinderGeometry(0.09, 0.14, 6.4, 6), createToonMaterial({ color: 0x364158 }), poleT);
  makeInstanced(parent, new THREE.SphereGeometry(0.24, 6, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), bulbT);
  makeInstanced(
    parent,
    new THREE.ConeGeometry(3.2, 6.2, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.14, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    coneT
  );
  makeInstanced(
    parent,
    stripeGeo,
    new THREE.MeshBasicMaterial({ map: glowTex, color: 0xffffff, transparent: true, opacity: 0.30, depthWrite: false, blending: THREE.AdditiveBlending }),
    puddleT.concat(reflectionTransforms)
  );

  // 11. Çevre silüet gökdelenleri + 2 uzak Tokyo radyo kulesi
  const silT = [];
  for (let i = -126; i <= 126; i += 18) {
    const h1 = 36 + ((Math.abs(i) * 13) % 40);
    const h2 = 34 + ((Math.abs(i) * 19) % 44);
    silT.push({ x: i, y: h1 / 2, z: -126, sx: 16, sy: h1, sz: 14 });
    silT.push({ x: i, y: h2 / 2, z: 126, sx: 16, sy: h2, sz: 14 });
    silT.push({ x: -126, y: h2 / 2, z: i, sx: 14, sy: h2, sz: 16 });
    silT.push({ x: 126, y: h1 / 2, z: i, sx: 14, sy: h1, sz: 16 });
  }
  makeInstanced(parent, unitBox, new THREE.MeshBasicMaterial({ color: 0x1b263e }), silT);

  const towerGeo = new THREE.ConeGeometry(4.5, 92, 4);
  const towerMat = new THREE.MeshBasicMaterial({ color: 0x222c46, fog: false });
  const blinkMat = new THREE.MeshBasicMaterial({ color: 0xff1e38, fog: false });
  [[95, -142], [-108, 138]].forEach(([tx, tz]) => {
    const spire = new THREE.Mesh(towerGeo, towerMat);
    spire.position.set(tx, 46, tz);
    parent.add(spire);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(1.1, 6, 6), blinkMat);
    tip.position.set(tx, 93, tz);
    parent.add(tip);
    beacons.push({ mesh: tip, type: 'blink' });
  });

  // 11b. Trafik ışıkları (merkez meydan giriş köşeleri)
  const tlPoleMat = createToonMaterial({ color: 0x2e384d });
  const tlBoxMat = createToonMaterial({ color: 0x151b28 });
  const tlRedMat = new THREE.MeshBasicMaterial({ color: 0xff2e4c });
  const tlAmberMat = new THREE.MeshBasicMaterial({ color: 0xffc845 });
  const tlGreenMat = new THREE.MeshBasicMaterial({ color: 0x2ee59d });
  const trafficCoords = [[-11.2, -24.0, 0], [11.2, -24.0, Math.PI], [-11.2, 24.0, 0], [11.2, 24.0, Math.PI]];
  const tlPoleGeo = new THREE.CylinderGeometry(0.11, 0.15, 5.4, 6);
  const tlBulbGeo = new THREE.SphereGeometry(0.16, 6, 6);
  trafficCoords.forEach(([tx, tz, rot]) => {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(tlPoleGeo, tlPoleMat);
    pole.position.y = 2.7;
    const arm = new THREE.Mesh(unitBox, tlPoleMat);
    arm.scale.set(2.4, 0.14, 0.14);
    arm.position.set(1.15, 5.1, 0);
    const head = new THREE.Mesh(unitBox, tlBoxMat);
    head.scale.set(1.3, 0.48, 0.36);
    head.position.set(1.75, 5.1, 0);
    const rB = new THREE.Mesh(tlBulbGeo, tlRedMat); rB.position.set(1.38, 5.1, 0.18);
    const aB = new THREE.Mesh(tlBulbGeo, tlAmberMat); aB.position.set(1.75, 5.1, 0.18);
    const gB = new THREE.Mesh(tlBulbGeo, tlGreenMat); gB.position.set(2.12, 5.1, 0.18);
    g.add(pole, arm, head, rB, aB, gB);
    g.position.set(tx, 0, tz);
    g.rotation.y = rot;
    parent.add(g);
    collision.addCircleAsBox(tx, tz, 0.24, 5.4, false);
  });

  // 11c. Park edilmiş 2 devriye aracı (kırmızı/mavi çakar lambalı)
  const patrolBeacons = [];
  const pBodyMat = createToonMaterial({ color: 0xeaf0f8 });
  const pDarkMat = createToonMaterial({ color: 0x161c2a });
  const pRedMat = new THREE.MeshBasicMaterial({ color: 0xff1e42 });
  const pBlueMat = new THREE.MeshBasicMaterial({ color: 0x2fd6ff });
  const patrolSpecs = [[-6.2, -30, 0], [6.2, 29, Math.PI]];
  patrolSpecs.forEach(([px, pz, rot], idx) => {
    const pg = new THREE.Group();
    const lower = new THREE.Mesh(unitBox, pDarkMat);
    lower.scale.set(2.05, 0.56, 4.35);
    lower.position.y = 0.56;
    const mid = new THREE.Mesh(unitBox, pBodyMat);
    mid.scale.set(2.0, 0.42, 4.25);
    mid.position.y = 0.96;
    const cabin = new THREE.Mesh(unitBox, pBodyMat);
    cabin.scale.set(1.72, 0.56, 2.05);
    cabin.position.set(0, 1.44, -0.15);
    const barR = new THREE.Mesh(unitBox, pRedMat.clone());
    barR.scale.set(0.46, 0.16, 0.26);
    barR.position.set(-0.28, 1.80, -0.05);
    const barB = new THREE.Mesh(unitBox, pBlueMat.clone());
    barB.scale.set(0.46, 0.16, 0.26);
    barB.position.set(0.28, 1.80, -0.05);
    const glowR = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff1e42, transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending }));
    glowR.scale.set(2.4, 2.4, 1);
    glowR.position.copy(barR.position);
    const glowB = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0x2fd6ff, transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending }));
    glowB.scale.set(2.4, 2.4, 1);
    glowB.position.copy(barB.position);
    pg.add(lower, mid, cabin, barR, barB, glowR, glowB);
    pg.position.set(px, 0, pz);
    pg.rotation.y = rot;
    parent.add(pg);
    collision.addBox(px, pz, 2.15, 4.45, 1.85, false);
    patrolBeacons.push({ barR, barB, glowR, glowB, phase: idx * Math.PI });
  });

  // 11d. 4 Bölge Kontrol (Sector) halkaları + ışık sütunları
  const sectorVisuals = SECTORS.map((sec) => {
    const ringMat = new THREE.MeshBasicMaterial({ color: 0xffae34, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false });
    const ring = new THREE.Mesh(new THREE.RingGeometry(sec.radius - 0.55, sec.radius, 36), ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(sec.x, 0.045, sec.z);
    parent.add(ring);
    const pillarMat = new THREE.MeshBasicMaterial({ color: 0xffae34, transparent: true, opacity: 0.075, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(sec.radius * 0.22, sec.radius * 0.36, 26, 16, 1, true), pillarMat);
    pillar.position.set(sec.x, 13, sec.z);
    parent.add(pillar);
    return { id: sec.id, ring, ringMat, pillar, pillarMat };
  });

  // 11e. 3D Görev Yön Oku (oyuncu üstü) + Hedef Işık Sütunu
  const wpArrow = new THREE.Group();
  const wpConeMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.92, depthWrite: false });
  const wpConeGeo = new THREE.ConeGeometry(0.24, 0.62, 6);
  wpConeGeo.rotateX(Math.PI / 2);
  const wpCone = new THREE.Mesh(wpConeGeo, wpConeMat);
  wpCone.position.set(0, 0, 0.95);
  wpArrow.add(wpCone);
  wpArrow.visible = false;
  parent.add(wpArrow);

  const wpBeamMat = new THREE.MeshBasicMaterial({ color: 0xffd166, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const wpBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 1.35, 42, 12, 1, true), wpBeamMat);
  wpBeam.visible = false;
  parent.add(wpBeam);

  // 12. Sisli dolunay (oyuncuyu XZ ekseninde takip eder, kamera far kesmez!)
  const moonGroup = new THREE.Group();
  const moonMat = new THREE.MeshBasicMaterial({ color: 0xffe8e0, fog: false });
  const moon = new THREE.Mesh(new THREE.SphereGeometry(11, 16, 16), moonMat);
  moon.position.set(-85, 108, -135);
  moonGroup.add(moon);

  const haloMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xff6b81, transparent: true, opacity: 0.34, fog: false, blending: THREE.AdditiveBlending });
  const moonHalo = new THREE.Sprite(haloMat);
  moonHalo.scale.set(58, 58, 1);
  moonHalo.position.copy(moon.position);
  moonGroup.add(moonHalo);
  parent.add(moonGroup);

  return {
    buildings,
    breakables,
    civilians,
    setBloodMoon(active) {
      moonMat.color.setHex(active ? 0xff2244 : 0xffe8e0);
      haloMat.color.setHex(active ? 0xff002b : 0xff6b81);
      haloMat.opacity = active ? 0.62 : 0.34;
      skyDome.material.color.setHex(active ? 0xff7a90 : 0xffffff);
    },
    updateSectors(capturedArr, activeSectorId, time) {
      const capSet = new Set(Array.isArray(capturedArr) ? capturedArr : []);
      for (let i = 0; i < sectorVisuals.length; i++) {
        const sv = sectorVisuals[i];
        const isCap = capSet.has(sv.id);
        const isAct = activeSectorId === sv.id;
        const col = isCap ? 0x2ee59d : isAct ? 0xff2549 : 0xffae34;
        sv.ringMat.color.setHex(col);
        sv.pillarMat.color.setHex(col);
        const pulse = isAct ? 0.5 + 0.5 * Math.sin(time * 7) : 0.5 + 0.5 * Math.sin(time * 2 + i);
        sv.ringMat.opacity = isCap ? 0.24 : isAct ? (0.48 + pulse * 0.36) : (0.28 + pulse * 0.18);
        sv.pillarMat.opacity = isCap ? 0.03 : isAct ? (0.10 + pulse * 0.09) : (0.045 + pulse * 0.03);
      }
    },
    updateWaypoint(playerPos, target, time, colorHex = 0xffd166) {
      if (!playerPos || !target) {
        wpArrow.visible = false;
        wpBeam.visible = false;
        return;
      }
      const dx = target.x - playerPos.x;
      const dz = target.z - playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d < 4.5) {
        wpArrow.visible = false;
        wpBeam.visible = false;
        return;
      }
      wpConeMat.color.setHex(colorHex);
      wpBeamMat.color.setHex(colorHex);
      wpArrow.visible = true;
      wpArrow.position.set(playerPos.x, (playerPos.y || 0) + 2.45 + Math.sin(time * 4.5) * 0.08, playerPos.z);
      wpArrow.rotation.y = Math.atan2(dx, dz);
      wpBeam.visible = d > 9.0;
      wpBeam.position.set(target.x, 21, target.z);
      wpBeamMat.opacity = 0.11 + Math.sin(time * 3.2) * 0.05;
    },
    breakProp(prop) {
      if (!prop || prop.broken) return false;
      prop.broken = true;
      prop.mesh.visible = false;
      prop.respawnTimer = 45;
      collision.removeByTag(prop.id);
      return true;
    },
    update(time, dt = 0.016, focusPos = null, combatThreatPos = null, onTrainPass = null) {
      if (focusPos) {
        skyDome.position.set(focusPos.x, 0, focusPos.z);
        moonGroup.position.set(focusPos.x, 0, focusPos.z);
      }

      for (let i = 0; i < beacons.length; i++) {
        const b = beacons[i];
        if (b.type === 'spin') {
          b.mesh.rotation.y = time * 0.9;
          b.mesh.position.y = b.baseY + Math.sin(time * 2.2) * 0.35;
        } else if (b.type === 'ring') {
          const s = 1 + Math.sin(time * 3.5) * 0.14;
          b.mesh.scale.set(s, s, 1);
          b.pillar.material.opacity = 0.12 + Math.sin(time * 3.5) * 0.06;
        } else if (b.type === 'blink') {
          b.mesh.visible = Math.sin(time * 3.2) > 0;
        }
      }

      // Devriye araçları kırmızı/mavi çakar
      for (let i = 0; i < patrolBeacons.length; i++) {
        const pb = patrolBeacons[i];
        const redOn = Math.sin(time * 9.5 + pb.phase) > 0;
        pb.barR.visible = redOn;
        pb.glowR.visible = redOn;
        pb.barB.visible = !redOn;
        pb.glowB.visible = !redOn;
      }

      // Trafik ışığı döngüsü
      const tlCycle = time % 9;
      tlRedMat.color.setHex(tlCycle < 4.2 ? 0xff2e4c : 0x3b121a);
      tlAmberMat.color.setHex(tlCycle >= 4.2 && tlCycle < 5.0 ? 0xffc845 : 0x3a2e10);
      tlGreenMat.color.setHex(tlCycle >= 5.0 ? 0x2ee59d : 0x103828);

      // Metro treni animasyonu
      trainX += 26 * dt;
      if (trainX > 185) {
        trainX = -210;
        trainRumbleSent = false;
      }
      trainGroup.position.x = trainX;
      if (!trainRumbleSent && focusPos && Math.abs(trainX - focusPos.x) < 18 && Math.abs(viaZ - focusPos.z) < 42) {
        trainRumbleSent = true;
        if (onTrainPass) onTrainPass();
      }

      // Kırılan kasaların yeniden doğması
      for (let i = 0; i < breakables.length; i++) {
        const bp = breakables[i];
        if (bp.broken) {
          bp.respawnTimer -= dt;
          if (bp.respawnTimer <= 0) {
            bp.broken = false;
            bp.mesh.visible = true;
            collision.addBox(bp.position.x, bp.position.z, 0.98, 0.98, 1.0, false, 0, bp.id);
          }
        }
      }

      // Şemsiyeli siviller
      for (let i = 0; i < CIV_COUNT; i++) {
        const c = civilians[i];
        if (!c.alive) {
          c.respawnTimer -= dt;
          if (c.respawnTimer <= 0) c.alive = true;
          civDummy.position.set(0, -10, 0);
          civDummy.scale.set(0, 0, 0);
          civDummy.updateMatrix();
          civBody.setMatrixAt(i, civDummy.matrix);
          civUmb.setMatrixAt(i, civDummy.matrix);
          continue;
        }
        if (combatThreatPos) {
          const dx = c.x - combatThreatPos.x;
          const dz = c.z - combatThreatPos.z;
          const d = Math.hypot(dx, dz);
          if (d < 13 && d > 0.01) {
            c.fleeTimer = 2.8;
            c.fleeX = dx / d;
            c.fleeZ = dz / d;
          }
        }
        if (c.fleeTimer > 0) {
          c.fleeTimer -= dt;
          c.x += c.fleeX * 4.8 * dt;
          c.z += c.fleeZ * 4.8 * dt;
        } else if (c.onNS) {
          c.z += c.dir * c.speed * dt;
          if (Math.abs(c.z) > 96) c.dir *= -1;
          c.x += (c.lane - c.x) * Math.min(1, dt * 1.5);
        } else {
          c.x += c.dir * c.speed * dt;
          if (Math.abs(c.x) > 96) c.dir *= -1;
          c.z += (c.lane - c.z) * Math.min(1, dt * 1.5);
        }
        c.x = Math.max(-104, Math.min(104, c.x));
        c.z = Math.max(-104, Math.min(104, c.z));

        const bob = Math.abs(Math.sin(time * 5.2 + i)) * 0.05;
        civDummy.scale.set(1, 1, 1);
        civDummy.rotation.set(0, 0, 0);
        civDummy.position.set(c.x, 0.72 + bob, c.z);
        civDummy.updateMatrix();
        civBody.setMatrixAt(i, civDummy.matrix);

        civDummy.position.set(c.x, 1.72 + bob, c.z);
        civDummy.updateMatrix();
        civUmb.setMatrixAt(i, civDummy.matrix);
      }
      civBody.instanceMatrix.needsUpdate = true;
      civUmb.instanceMatrix.needsUpdate = true;
    },
  };
}

export function _createInteractBeacon(parent, x, z, color) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(1.5, 2.0, 24),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, 0.05, z);
  parent.add(ring);

  const pillar = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 1.4, 4.5, 16, 1, true),
    new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.14,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    })
  );
  pillar.position.set(x, 2.25, z);
  parent.add(pillar);
  return { mesh: ring, pillar, type: 'ring' };
}
