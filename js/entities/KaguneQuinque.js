import * as THREE from '../three.js';
import { RC_TYPES, QUINQUE_MAP, QUINQUE_MOD_MAP, MASKS } from '../config.js';
import { createToonMaterial, createArmorTexture, getGlowTexture } from '../world/Textures.js';
import {
  boxGeo,
  taperBoxGeo,
  cylGeo,
  coneGeo,
  octGeo,
  dodecaGeo,
  torusGeo,
  sharedMat,
} from './GeometryCache.js';

function glowMat(color, emissive = color, intensity = 0.95, opacity = 1) {
  return createToonMaterial({
    color,
    emissive,
    emissiveIntensity: intensity,
    transparent: opacity < 1,
    opacity,
  });
}

function outlineMat() {
  return sharedMat('outline_black', () => new THREE.MeshBasicMaterial({ color: 0x05060a, side: THREE.BackSide }));
}

function addOutline(parent, mesh, pad = 1.09) {
  const om = new THREE.Mesh(mesh.geometry, outlineMat());
  om.position.copy(mesh.position);
  om.rotation.copy(mesh.rotation);
  om.scale.copy(mesh.scale).multiplyScalar(pad);
  om.userData.isOutline = true;
  parent.add(om);
  return om;
}

export function buildKaguneMesh(rcType, tier = 1, chimeraRc = null) {
  const rc = RC_TYPES[rcType] || RC_TYPES.rinkaku;
  const chi = chimeraRc && RC_TYPES[chimeraRc] ? RC_TYPES[chimeraRc] : null;
  const group = new THREE.Group();
  const scale = 1 + (tier - 1) * 0.22;
  const mainMat = glowMat(rc.color, rc.emissive, 0.9 + (tier - 1) * 0.25);
  const darkMat = createToonMaterial({ color: 0x22050e, emissive: rc.emissive, emissiveIntensity: 0.28, rimColor: rc.color, rimStrength: 0.35 });
  const nodeMat = new THREE.MeshBasicMaterial({ color: chi ? chi.color : 0xff9eb5 });
  const parts = [];
  const unitCyl = cylGeo(0.78, 1.0, 1, 6, -Math.PI / 2);
  const unitCone = coneGeo(1.15, 1.55, 5, -Math.PI / 2);
  const nodeRing = torusGeo(0.95, 0.22, 4, 8);

  if (rcType === 'rinkaku') {
    const count = tier === 1 ? 2 : tier === 2 ? 4 : 6;
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      const root = new THREE.Group();
      root.position.set(side * (0.14 + row * 0.05), 0.94 + row * 0.08, -0.2);
      root.rotation.y = side * (0.38 + row * 0.3);
      root.rotation.x = -0.32 - row * 0.2;

      const segs = [];
      let parent = root;
      const segCount = 5 + (tier >= 3 ? 1 : 0);
      for (let s = 0; s < segCount; s++) {
        const len = (0.46 - s * 0.032) * scale;
        const r = (0.092 - s * 0.011) * scale;
        const pivot = new THREE.Group();
        pivot.position.set(0, 0, s === 0 ? 0 : -len * 0.88);
        const isTip = s === segCount - 1;
        const mesh = new THREE.Mesh(isTip ? unitCone : unitCyl, isTip ? (chi ? nodeMat : mainMat) : s % 2 === 0 ? mainMat : darkMat);
        mesh.scale.set(r, r * (isTip ? 1.15 : 0.92), len);
        mesh.position.z = -len * 0.5;
        pivot.add(mesh);

        if (!isTip && (s % 2 === 0 || tier >= 2)) {
          const collar = new THREE.Mesh(nodeRing, nodeMat);
          collar.scale.setScalar(r * 1.02);
          collar.position.z = -len * 0.82;
          pivot.add(collar);
        }
        // Evre II+ kanca diken
        if (tier >= 2 && s >= 2 && !isTip) {
          const fin = new THREE.Mesh(coneGeo(r * 0.5, len * 0.55, 4), darkMat);
          fin.position.set(0, r * 1.15, -len * 0.45);
          fin.rotation.x = -0.7;
          pivot.add(fin);
        }
        parent.add(pivot);
        segs.push(pivot);
        parent = pivot;
      }
      group.add(root);
      parts.push({ root, segs, side, row, baseRotY: root.rotation.y, baseRotX: root.rotation.x });
    }
  } else if (rcType === 'ukaku') {
    const feathers = tier === 1 ? 3 : tier === 2 ? 5 : 7;
    const fMat = glowMat(rc.color, rc.emissive, 1.05, 0.9);
    const fGeo = coneGeo(0.13, 1, 4);
    for (const side of [-1, 1]) {
      const wing = new THREE.Group();
      wing.position.set(side * 0.2, 1.34, -0.22);
      // İç kanat omurgası
      const spine = new THREE.Mesh(cylGeo(0.03, 0.065, 1.05 * scale, 5), darkMat);
      spine.rotation.z = side * -1.05;
      spine.position.set(side * 0.42 * scale, 0.24 * scale, -0.14);
      wing.add(spine);

      for (let f = 0; f < feathers; f++) {
        const t = f / Math.max(1, feathers - 1);
        const h = (0.78 + Math.sin(t * Math.PI) * 0.98) * scale;
        const blade = new THREE.Mesh(fGeo, f === 0 && chi ? nodeMat : fMat);
        blade.scale.set(scale * 0.95, h, scale * 0.55);
        blade.rotation.z = side * -(0.52 + t * 1.18);
        blade.rotation.x = -0.28 - t * 0.22;
        blade.position.set(side * (0.28 + t * 0.5) * scale, (0.38 - t * 0.5) * scale, -0.18 - t * 0.22);
        wing.add(blade);
        // İkinci iç katman kristal tüy
        if (tier >= 2 && f % 2 === 0) {
          const inner = new THREE.Mesh(fGeo, darkMat);
          inner.scale.set(scale * 0.6, h * 0.62, scale * 0.4);
          inner.rotation.copy(blade.rotation);
          inner.position.set(blade.position.x * 0.72, blade.position.y + 0.06, blade.position.z + 0.08);
          wing.add(inner);
        }
      }
      group.add(wing);
      parts.push({ wing, side });
    }
  } else if (rcType === 'koukaku') {
    // Sağ kola (rightArm) bağlı sarmal matkap-kılıç!
    const arm = new THREE.Group();
    arm.position.set(-0.04, -0.34, 0.06);
    const guard = new THREE.Mesh(cylGeo(0.24, 0.16, 0.46, 6, Math.PI / 2), darkMat);
    guard.scale.setScalar(scale);
    arm.add(guard);

    const blade = new THREE.Mesh(coneGeo(0.22, 1.55, 6, Math.PI / 2), mainMat);
    blade.scale.setScalar(scale);
    blade.position.z = 0.88 * scale;
    arm.add(blade);

    // Sarmal parlayan nervür halkaları
    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(torusGeo((0.18 - r * 0.045) * scale, 0.028 * scale, 4, 8), nodeMat);
      rib.position.z = (0.42 + r * 0.34) * scale;
      rib.rotation.y = 0.28 * (r % 2 === 0 ? 1 : -1);
      arm.add(rib);
    }

    if (tier >= 2) {
      const shield = new THREE.Mesh(taperBoxGeo(0.14, 0.62, 0.1, 0.46, 0.88), darkMat);
      shield.scale.set(1, scale, scale);
      shield.position.set(-0.22 * scale, 0.06, 0.28);
      arm.add(shield);
      const sRim = new THREE.Mesh(boxGeo(0.16, 0.72, 0.08), mainMat);
      sRim.position.set(-0.22 * scale, 0.06, 0.56);
      arm.add(sRim);
    }
    if (tier >= 3) {
      const ridge = new THREE.Mesh(octGeo(0.2), nodeMat);
      ridge.scale.set(0.9, 1.35, 1.1).multiplyScalar(scale);
      ridge.position.set(-0.1, 0.32, 0.12);
      arm.add(ridge);
    }
    group.add(arm);
    parts.push({ arm });
    group.userData = { rcType, tier, parts, attachToRightArm: true, ownedMaterials: [mainMat, darkMat, nodeMat] };
    return group;
  } else {
    // Bikaku: sırt dikenli ve çatallı balta uçlu zırhlı kuyruk
    const root = new THREE.Group();
    root.position.set(0, 0.84, -0.22);
    const segs = [];
    let parent = root;
    const segCount = 6 + (tier - 1);
    for (let s = 0; s < segCount; s++) {
      const len = 0.44 * scale;
      const r = (0.14 - s * 0.014) * scale;
      const pivot = new THREE.Group();
      pivot.position.set(0, 0, s === 0 ? 0 : -len * 0.85);
      const isTip = s === segCount - 1;
      const mesh = new THREE.Mesh(isTip ? unitCone : unitCyl, s % 2 === 0 ? mainMat : darkMat);
      mesh.scale.set(r, r * 0.88, len);
      mesh.position.z = -len * 0.5;
      pivot.add(mesh);

      if (!isTip) {
        const dorsal = new THREE.Mesh(coneGeo(r * 0.45, r * 1.5, 4), nodeMat);
        dorsal.position.set(0, r * 1.15, -len * 0.5);
        dorsal.rotation.x = -0.5;
        pivot.add(dorsal);
      } else {
        // Çatallı balta ucu
        for (const sx of [-1, 1]) {
          const axe = new THREE.Mesh(coneGeo(r * 1.1, len * 1.1, 4), chi ? nodeMat : mainMat);
          axe.position.set(sx * r * 0.9, 0, -len * 0.55);
          axe.rotation.z = sx * -1.1;
          axe.rotation.x = -Math.PI / 2;
          pivot.add(axe);
        }
      }
      parent.add(pivot);
      segs.push(pivot);
      parent = pivot;
    }
    group.add(root);
    parts.push({ root, segs });
  }

  // Chimera ikincil RC omuz kristal vurgusu
  if (chi) {
    const chiMat = glowMat(chi.color, chi.emissive, 1.25);
    for (const s of [-1, 1]) {
      const crys = new THREE.Mesh(coneGeo(0.08, 0.34, 4), chiMat);
      crys.position.set(s * 0.36, 1.52, -0.18);
      crys.rotation.z = s * -0.55;
      crys.rotation.x = -0.35;
      group.add(crys);
    }
  }

  if (tier >= 3) {
    const aura = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getGlowTexture(),
        color: rc.color,
        transparent: true,
        opacity: 0.48,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    aura.scale.set(3.0, 3.0, 1);
    aura.position.set(0, 1.18, -0.4);
    group.add(aura);
  }

  group.userData = { rcType, tier, parts, attachToRightArm: false, ownedMaterials: [mainMat, darkMat, nodeMat] };
  return group;
}

export function animateKagune(group, time, attackTimer, isMoving) {
  if (!group || !group.visible) return;
  const { rcType, parts } = group.userData;
  const atk = attackTimer > 0 ? Math.sin((attackTimer / 0.34) * Math.PI) : 0;
  const amp = isMoving ? 0.17 : 0.1;

  if (rcType === 'rinkaku') {
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      p.root.rotation.y = p.baseRotY + Math.sin(time * 4.4 + i) * 0.18 - p.side * atk * 1.15;
      p.root.rotation.x = p.baseRotX + Math.cos(time * 3.2 + i) * 0.12 - atk * 0.9;
      p.segs.forEach((seg, s) => {
        seg.rotation.y = Math.sin(time * 5.2 + i - s * 0.7) * amp;
        seg.rotation.x = Math.cos(time * 4.0 + i - s * 0.6) * (amp * 0.8) + (s === 1 ? -atk * 0.5 : 0);
      });
    }
  } else if (rcType === 'ukaku') {
    for (const p of parts) {
      p.wing.rotation.y = p.side * (0.25 + Math.sin(time * 7.2) * 0.15 + atk * 0.65);
      p.wing.rotation.z = p.side * Math.cos(time * 5.6) * 0.08;
    }
  } else if (rcType === 'koukaku') {
    const p = parts[0];
    if (p) {
      p.arm.rotation.z = time * 1.2 + atk * 5.2;
      p.arm.position.z = 0.06 + atk * 0.32;
    }
  } else if (rcType === 'bikaku') {
    const p = parts[0];
    if (p) {
      p.root.rotation.y = Math.sin(time * 3.8) * 0.42 + atk * 2.7;
      p.segs.forEach((seg, s) => {
        seg.rotation.y = Math.sin(time * 4.6 - s * 0.65) * 0.18;
        seg.rotation.x = 0.1 + Math.cos(time * 3.2 - s * 0.5) * 0.06;
      });
    }
  }
}

export function buildBriefcaseMesh(rarity = 1) {
  const g = new THREE.Group();
  const trimCol = rarity >= 3 ? 0xffb703 : rarity === 2 ? 0xb185ff : 0x2fd6ff;
  const body = new THREE.Mesh(boxGeo(0.15, 0.4, 0.56), createToonMaterial({ color: rarity >= 3 ? 0x2b3140 : 0xd5dee8 }));
  body.position.set(0, -0.22, 0.04);
  const stripe = new THREE.Mesh(boxGeo(0.168, 0.055, 0.58), new THREE.MeshBasicMaterial({ color: trimCol }));
  stripe.position.set(0, -0.22, 0.04);
  const handle = new THREE.Mesh(boxGeo(0.05, 0.08, 0.18), createToonMaterial({ color: 0x161b26 }));
  handle.position.set(0, -0.01, 0.04);
  const latchMat = createToonMaterial({ color: trimCol });
  const l1 = new THREE.Mesh(boxGeo(0.17, 0.05, 0.06), latchMat);
  l1.position.set(0, -0.06, -0.14);
  const l2 = l1.clone();
  l2.position.z = 0.22;
  // Köşe koruyucular
  const cMat = createToonMaterial({ color: 0x182030 });
  for (const sy of [-0.4, -0.04]) {
    for (const sz of [-0.23, 0.31]) {
      const corner = new THREE.Mesh(boxGeo(0.165, 0.055, 0.055), cMat);
      corner.position.set(0, sy, sz);
      g.add(corner);
    }
  }
  g.add(body, stripe, handle, l1, l2);
  return g;
}

export function buildQuinqueMesh(quinqueId, modeIdx = 0, level = 1, modId = 'none', isOffhand = false) {
  const def = QUINQUE_MAP[quinqueId] || QUINQUE_MAP.demir_dis;
  const mod = QUINQUE_MOD_MAP[modId] || QUINQUE_MOD_MAP.none;
  const glowColor = mod.color ?? def.color;
  const g = new THREE.Group();
  const steel = createToonMaterial({ color: 0xdbe3ee, rimColor: glowColor, rimStrength: 0.25 });
  const dark = createToonMaterial({ color: 0x192030 });
  const wrap = createToonMaterial({ color: 0x0e121c });
  const edge = glowMat(glowColor, glowColor, 0.9 + (level - 1) * 0.2);
  const mode = def.modes[modeIdx % def.modes.length];
  const chainPivots = [];
  const coreMeshes = [];

  const addHilt = (len = 0.36, guardW = 0.24) => {
    const grip = new THREE.Mesh(cylGeo(0.036, 0.04, len, 6, Math.PI / 2), wrap);
    const pommel = new THREE.Mesh(octGeo(0.055), edge);
    pommel.position.z = -len * 0.55;
    const guard = new THREE.Mesh(taperBoxGeo(0.09, 0.08, guardW, 0.1, 0.18), dark);
    guard.rotation.z = Math.PI / 2;
    guard.position.z = len * 0.5;
    g.add(grip, pommel, guard);
  };

  if (mode.id === 'rifle') {
    const stock = new THREE.Mesh(taperBoxGeo(0.1, 0.16, 0.12, 0.22, 0.56), dark);
    stock.rotation.x = Math.PI / 2;
    const barrel = new THREE.Mesh(cylGeo(0.042, 0.065, 1.4, 6, Math.PI / 2), steel);
    barrel.position.z = 0.85;
    const shroud = new THREE.Mesh(boxGeo(0.11, 0.11, 0.92), dark);
    shroud.position.set(0, 0.02, 0.62);
    const core = new THREE.Mesh(boxGeo(0.055, 0.065, 1.15), edge);
    core.position.set(0, 0.095, 0.78);
    const scope = new THREE.Mesh(cylGeo(0.035, 0.035, 0.32, 6, Math.PI / 2), edge);
    scope.position.set(0, 0.155, 0.28);
    coreMeshes.push(core);
    g.add(stock, barrel, shroud, core, scope);
  } else if (mode.id === 'shield') {
    const isAegis = quinqueId === 'aegis_isik';
    if (isAegis) {
      // Holografik altıgen enerji kalkanı
      const hub = new THREE.Mesh(cylGeo(0.18, 0.14, 0.18, 6, Math.PI / 2), dark);
      hub.rotation.y = Math.PI / 2;
      hub.position.set(0.14, 0.08, 0.32);
      const holoMat = glowMat(glowColor, glowColor, 1.15, 0.62);
      const hex = new THREE.Mesh(cylGeo(0.68, 0.68, 0.06, 6), holoMat);
      hex.rotation.z = Math.PI / 2;
      hex.position.set(0.18, 0.08, 0.34);
      const rim = new THREE.Mesh(torusGeo(0.68, 0.04, 4, 6), edge);
      rim.rotation.y = Math.PI / 2;
      rim.position.set(0.18, 0.08, 0.34);
      coreMeshes.push(hex);
      g.add(hub, hex, rim);
    } else {
      const plate = new THREE.Mesh(taperBoxGeo(0.14, 0.94, 0.14, 0.54, 1.32), steel);
      plate.position.set(0.14, 0.06, 0.36);
      const frame = new THREE.Mesh(boxGeo(0.17, 1.16, 0.12), dark);
      frame.position.set(0.14, 0.08, 0.78);
      const trim = new THREE.Mesh(boxGeo(0.19, 1.1, 0.08), edge);
      trim.position.set(0.14, 0.08, 0.8);
      const emblem = new THREE.Mesh(octGeo(0.16), edge);
      emblem.position.set(0.22, 0.2, 0.36);
      g.add(plate, frame, trim, emblem);
    }
  } else if (mode.id === 'lance') {
    const isAegis = quinqueId === 'aegis_isik';
    const shaft = new THREE.Mesh(cylGeo(0.042, 0.056, 2.25, 6, Math.PI / 2), dark);
    shaft.position.z = 0.85;
    const coneGuard = new THREE.Mesh(coneGeo(0.22, 0.45, 6, Math.PI / 2), steel);
    coneGuard.position.z = 0.38;
    const tip = new THREE.Mesh(coneGeo(isAegis ? 0.17 : 0.14, 0.92, isAegis ? 4 : 6, Math.PI / 2), edge);
    tip.position.z = 2.3;
    const ring = new THREE.Mesh(torusGeo(0.14, 0.025, 4, 8), edge);
    ring.position.z = 1.82;
    coreMeshes.push(tip);
    g.add(shaft, coneGuard, tip, ring);
    if (isAegis) {
      for (const s of [-1, 1]) {
        const wing = new THREE.Mesh(coneGeo(0.06, 0.55, 4, Math.PI / 2), edge);
        wing.position.set(s * 0.16, 0, 1.72);
        wing.rotation.y = s * 0.22;
        g.add(wing);
      }
    }
  } else if (mode.id === 'scythe') {
    const shaft = new THREE.Mesh(cylGeo(0.04, 0.052, 2.45, 6, Math.PI / 2), dark);
    shaft.position.z = 0.92;
    const neck = new THREE.Mesh(octGeo(0.11), edge);
    neck.position.z = 2.08;
    // Kavisli çift parçalı hilal tırpan ağzı
    const b1 = new THREE.Mesh(taperBoxGeo(0.58, 0.08, 0.46, 0.1, 0.2), steel);
    b1.position.set(0.28, 0.02, 2.06);
    b1.rotation.y = 0.28;
    const b2 = new THREE.Mesh(coneGeo(0.13, 0.68, 4), edge);
    b2.rotation.z = -Math.PI / 2 - 0.38;
    b2.rotation.y = 0.48;
    b2.position.set(0.76, -0.06, 1.88);
    const hEdge = new THREE.Mesh(boxGeo(0.6, 0.06, 0.11), edge);
    hEdge.position.set(0.28, -0.09, 2.04);
    hEdge.rotation.y = 0.28;
    g.add(shaft, neck, b1, b2, hEdge);
  } else if (mode.id === 'greatsword') {
    // Baykuş Kıyıcı: devasa fasetli, kanatlı koruyuculu büyük kılıç
    addHilt(0.56, 0.46);
    const coreSlot = new THREE.Mesh(boxGeo(0.09, 0.14, 1.65), edge);
    coreSlot.position.set(0, 0.02, 1.18);
    const blade = new THREE.Mesh(taperBoxGeo(0.08, 0.34, 0.1, 0.42, 1.82), steel);
    blade.rotation.x = Math.PI / 2;
    blade.position.z = 1.22;
    const tip = new THREE.Mesh(coneGeo(0.22, 0.56, 4, Math.PI / 2), edge);
    tip.scale.set(0.42, 1, 1);
    tip.position.z = 2.38;
    const spine = new THREE.Mesh(boxGeo(0.12, 0.08, 2.0), edge);
    spine.position.set(0, 0.2, 1.28);
    coreMeshes.push(coreSlot, spine);
    g.add(blade, tip, coreSlot, spine);
  } else if (mode.id === 'whip') {
    // Esnek mafsallı zincir-kamçı (savurmada dalgalanır!)
    addHilt(0.32, 0.22);
    let parent = g;
    const segCount = quinqueId === 'gumus_tirpan' ? 8 : 7;
    for (let i = 0; i < segCount; i++) {
      const piv = new THREE.Group();
      piv.position.set(0, 0, i === 0 ? 0.2 : 0.28);
      const isTip = i === segCount - 1;
      const geo = isTip ? coneGeo(0.075, 0.36, 4, Math.PI / 2) : taperBoxGeo(0.055, 0.085, 0.075, 0.11, 0.26);
      const m = new THREE.Mesh(geo, i % 2 === 0 ? steel : edge);
      if (!isTip) m.rotation.x = Math.PI / 2;
      m.position.z = 0.14;
      piv.add(m);
      parent.add(piv);
      chainPivots.push(piv);
      parent = piv;
    }
  } else {
    // Kılıç / hançer / çift bıçak (sivri uçlu & pahlı)
    const isTwin = mode.id === 'twin';
    const len = isOffhand ? 0.85 : mode.id === 'dagger' ? 0.86 : isTwin ? 1.22 : 1.42;
    addHilt(0.34, isOffhand ? 0.18 : 0.26);
    const blade = new THREE.Mesh(taperBoxGeo(0.042, 0.11, 0.068, 0.18, len), steel);
    blade.rotation.x = Math.PI / 2;
    blade.position.z = 0.18 + len * 0.5;
    const tip = new THREE.Mesh(coneGeo(0.085, 0.34, 4, Math.PI / 2), edge);
    tip.scale.set(0.48, 1, 1);
    tip.position.z = 0.18 + len + 0.16;
    const glowEdge = new THREE.Mesh(boxGeo(0.078, 0.045, len + 0.1), edge);
    glowEdge.position.set(0, 0.078, 0.2 + len * 0.5);
    coreMeshes.push(glowEdge);
    g.add(blade, tip, glowEdge);
    if (isOffhand) {
      g.rotation.y = Math.PI; // Ters tutuş hançer!
      g.position.z = -0.06;
    }
  }

  // Modül çipi yuva kristali
  if (mod.color !== null) {
    const chip = new THREE.Mesh(octGeo(0.07), new THREE.MeshBasicMaterial({ color: mod.color }));
    chip.position.set(0, 0.1, 0.22);
    g.add(chip);
  }

  g.userData = { chainPivots, coreMeshes, ownedMaterials: [steel, dark, wrap, edge] };
  return g;
}

export function animateQuinque(group, time, attackTimer) {
  if (!group || !group.visible || !group.userData) return;
  const { chainPivots } = group.userData;
  if (chainPivots && chainPivots.length > 0) {
    const atk = attackTimer > 0 ? Math.sin((attackTimer / 0.34) * Math.PI) : 0;
    const amp = 0.12 + atk * 0.38;
    for (let i = 0; i < chainPivots.length; i++) {
      chainPivots[i].rotation.y = Math.sin(time * (8 + atk * 10) - i * 0.65) * amp;
      chainPivots[i].rotation.x = Math.cos(time * 6 - i * 0.5) * (0.08 + atk * 0.15);
    }
  }
}

export function buildMaskMesh(maskId) {
  const def = MASKS.find((m) => m.id === maskId) || MASKS[0];
  const g = new THREE.Group();
  const baseMat = createToonMaterial({ color: def.color });
  const glowAcc = def.id === 'oni' || def.id === 'centipede' || def.id === 'crow' || def.id === 'rabbit';
  const accMat = createToonMaterial({ color: def.accent, emissive: glowAcc ? def.accent : 0x000000, emissiveIntensity: glowAcc ? 0.55 : 0 });

  if (def.id === 'zipper') {
    const lower = new THREE.Mesh(taperBoxGeo(0.41, 0.22, 0.34, 0.19, 0.18), baseMat);
    lower.position.set(0, -0.08, 0.11);
    const strap = new THREE.Mesh(boxGeo(0.42, 0.06, 0.4), baseMat);
    strap.position.set(0, 0.04, 0);
    const patch = new THREE.Mesh(boxGeo(0.14, 0.12, 0.05), baseMat);
    patch.position.set(-0.09, 0.04, 0.21);
    g.add(lower, strap, patch);
    for (let i = -3; i <= 3; i++) {
      const tooth = new THREE.Mesh(boxGeo(0.032, 0.055, 0.035), accMat);
      tooth.position.set(i * 0.042, -0.08, 0.22);
      g.add(tooth);
    }
  } else if (def.id === 'rabbit') {
    const face = new THREE.Mesh(taperBoxGeo(0.41, 0.13, 0.33, 0.12, 0.32), baseMat);
    face.position.set(0, 0.0, 0.18);
    const nose = new THREE.Mesh(octGeo(0.035), accMat);
    nose.position.set(0, -0.03, 0.25);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(taperBoxGeo(0.05, 0.035, 0.085, 0.045, 0.36), baseMat);
      ear.position.set(s * 0.12, 0.34, 0.08);
      ear.rotation.z = s * -0.18;
      ear.rotation.x = -0.18;
      const inner = new THREE.Mesh(boxGeo(0.036, 0.24, 0.02), accMat);
      inner.position.set(0, 0, 0.02);
      ear.add(inner);
      const eye = new THREE.Mesh(boxGeo(0.08, 0.03, 0.02), accMat);
      eye.position.set(s * 0.095, 0.04, 0.25);
      g.add(ear, eye);
    }
    g.add(face, nose);
  } else if (def.id === 'crow') {
    const face = new THREE.Mesh(taperBoxGeo(0.42, 0.14, 0.32, 0.12, 0.34), baseMat);
    face.position.set(0, -0.01, 0.19);
    const beakTop = new THREE.Mesh(coneGeo(0.08, 0.28, 4, Math.PI / 2), accMat);
    beakTop.position.set(0, -0.02, 0.34);
    beakTop.rotation.x = 0.12;
    const beakBot = new THREE.Mesh(coneGeo(0.05, 0.16, 4, Math.PI / 2), baseMat);
    beakBot.position.set(0, -0.08, 0.3);
    g.add(face, beakTop, beakBot);
  } else if (def.id === 'oni') {
    const face = new THREE.Mesh(taperBoxGeo(0.44, 0.15, 0.35, 0.13, 0.32), baseMat);
    face.position.set(0, -0.02, 0.18);
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(coneGeo(0.05, 0.28, 5), accMat);
      horn.position.set(s * 0.14, 0.24, 0.14);
      horn.rotation.z = s * -0.35;
      horn.rotation.x = 0.28;
      const fang = new THREE.Mesh(coneGeo(0.024, 0.08, 4), accMat);
      fang.position.set(s * 0.08, -0.1, 0.25);
      const slit = new THREE.Mesh(boxGeo(0.09, 0.028, 0.02), new THREE.MeshBasicMaterial({ color: 0xff1e42 }));
      slit.position.set(s * 0.1, 0.04, 0.255);
      g.add(horn, fang, slit);
    }
    g.add(face);
  } else if (def.id === 'centipede') {
    const lower = new THREE.Mesh(taperBoxGeo(0.42, 0.2, 0.3, 0.16, 0.24), baseMat);
    lower.position.set(0, -0.06, 0.14);
    const crest = new THREE.Mesh(coneGeo(0.11, 0.28, 4), baseMat);
    crest.position.set(0.14, 0.18, 0.14);
    crest.rotation.z = -0.45;
    const slit = new THREE.Mesh(boxGeo(0.14, 0.036, 0.03), new THREE.MeshBasicMaterial({ color: 0xff123c }));
    slit.position.set(0.08, 0.05, 0.24);
    g.add(lower, crest, slit);
    for (let i = -2; i <= 2; i++) {
      const mand = new THREE.Mesh(coneGeo(0.028, 0.12, 4), accMat);
      mand.position.set(i * 0.065, -0.12, 0.24);
      mand.rotation.x = 0.9;
      g.add(mand);
    }
  } else {
    const band = new THREE.Mesh(boxGeo(0.41, 0.1, 0.41), baseMat);
    band.position.set(0, 0.035, 0.01);
    const patch = new THREE.Mesh(boxGeo(0.14, 0.12, 0.055), accMat);
    patch.position.set(-0.095, 0.035, 0.21);
    g.add(band, patch);
  }
  g.userData = { ownedMaterials: [baseMat, accMat] };
  return g;
}

// Onaylı parlayan neon-noir düşük poligonlu zırh tasarımları (Yarım/Tam Kakuja & Arata Proto/II)
export function buildArmorMesh(type, tier = 1) {
  const g = new THREE.Group();
  const ownedMaterials = [];
  const isKakuja = type === 'kakuja';
  const isTier2 = tier >= 2;

  if (isKakuja) {
    const tex = createArmorTexture('kakuja');
    const shell = createToonMaterial({
      color: 0xffffff,
      map: tex,
      emissive: 0x550016,
      emissiveIntensity: isTier2 ? 0.78 : 0.55,
      rimColor: 0xff1e42,
      rimStrength: isTier2 ? 0.65 : 0.42,
    });
    const darkChitin = createToonMaterial({ color: 0x16040a, emissive: 0x380010, emissiveIntensity: 0.45 });
    const glow = glowMat(0xff1e42, 0xff002b, isTier2 ? 1.5 : 1.2);
    const bright = new THREE.MeshBasicMaterial({ color: 0xff5a7a });
    ownedMaterials.push(shell, darkChitin, glow, bright);

    if (!isTier2) {
      // YARIM KAKUJA: asimetrik çatlak yarım maske, tek dev dikenli omuz, tek pençe eldiven, çapraz kaburga
      const halfMask = new THREE.Mesh(taperBoxGeo(0.24, 0.26, 0.2, 0.24, 0.38), shell);
      halfMask.position.set(0.12, 1.72, 0.1);
      addOutline(g, halfMask, 1.08);
      const eyeSlit = new THREE.Mesh(boxGeo(0.13, 0.04, 0.04), bright);
      eyeSlit.position.set(0.12, 1.76, 0.24);
      const diagRib = new THREE.Mesh(taperBoxGeo(0.56, 0.4, 0.42, 0.36, 0.58), shell);
      diagRib.position.set(0.06, 1.2, 0.03);
      diagRib.rotation.z = -0.18;
      // Tek dev dikenli sol omuzluk
      const pauldron = new THREE.Mesh(dodecaGeo(0.28), darkChitin);
      pauldron.position.set(0.46, 1.54, 0);
      pauldron.scale.set(1.25, 0.9, 1.1);
      addOutline(g, pauldron, 1.09);
      for (let k = 0; k < 3; k++) {
        const sp = new THREE.Mesh(coneGeo(0.075, 0.46 - k * 0.06, 4), k === 0 ? glow : darkChitin);
        sp.position.set(0.56 + k * 0.04, 1.72 - k * 0.08, -0.06 + k * 0.08);
        sp.rotation.z = -0.65 - k * 0.25;
        g.add(sp);
      }
      // Tek pençe eldiven (sol kol hizası)
      const claw = new THREE.Mesh(taperBoxGeo(0.22, 0.22, 0.26, 0.26, 0.34), darkChitin);
      claw.position.set(0.4, 0.96, 0.08);
      for (let f = -1; f <= 1; f++) {
        const tip = new THREE.Mesh(coneGeo(0.035, 0.24, 4), glow);
        tip.position.set(0.4 + f * 0.06, 0.74, 0.14);
        tip.rotation.x = Math.PI + 0.25;
        g.add(tip);
      }
      const vein = new THREE.Mesh(boxGeo(0.05, 0.52, 0.05), glow);
      vein.position.set(0.14, 1.2, 0.24);
      g.add(halfMask, eyeSlit, diagRib, pauldron, claw, vein);
    } else {
      // TAM KAKUJA: devasa fasetli kabuk, çok yarıklı canavar miğfer, sırt kırkayak-kaburga hale kemeri, pençeler
      const chest = new THREE.Mesh(taperBoxGeo(0.76, 0.48, 0.52, 0.38, 0.78), shell);
      chest.position.set(0, 1.22, 0.02);
      addOutline(g, chest, 1.07);
      const core = new THREE.Mesh(octGeo(0.14), bright);
      core.scale.set(0.9, 1.35, 0.5);
      core.position.set(0, 1.28, 0.26);
      const helm = new THREE.Mesh(taperBoxGeo(0.48, 0.5, 0.38, 0.42, 0.52), darkChitin);
      helm.position.set(0, 1.79, 0.04);
      addOutline(g, helm, 1.08);
      // Çok yarıklı parlayan gözler & çene
      for (const s of [-1, 1]) {
        const slit1 = new THREE.Mesh(boxGeo(0.14, 0.038, 0.04), bright);
        slit1.position.set(s * 0.11, 1.84, 0.28);
        slit1.rotation.z = s * -0.22;
        const slit2 = new THREE.Mesh(boxGeo(0.09, 0.026, 0.04), glow);
        slit2.position.set(s * 0.1, 1.77, 0.27);
        const horn = new THREE.Mesh(coneGeo(0.075, 0.52, 4), glow);
        horn.position.set(s * 0.18, 2.1, -0.02);
        horn.rotation.z = s * -0.42;
        horn.rotation.x = -0.35;
        // Çift dev dikenli omuzluk
        const pauldron = new THREE.Mesh(dodecaGeo(0.32), shell);
        pauldron.position.set(s * 0.54, 1.56, 0);
        pauldron.scale.set(1.3, 0.95, 1.15);
        addOutline(g, pauldron, 1.08);
        const pSpike = new THREE.Mesh(coneGeo(0.09, 0.62, 4), darkChitin);
        pSpike.position.set(s * 0.74, 1.82, -0.05);
        pSpike.rotation.z = s * -0.82;
        // Göğüs RC damar şeritleri
        const vein = new THREE.Mesh(boxGeo(0.055, 0.62, 0.05), glow);
        vein.position.set(s * 0.22, 1.22, 0.25);
        vein.rotation.z = s * 0.14;
        // Pençeli eldiven & dizlik
        const gaunt = new THREE.Mesh(taperBoxGeo(0.22, 0.22, 0.28, 0.28, 0.36), darkChitin);
        gaunt.position.set(s * 0.44, 0.94, 0.08);
        const greave = new THREE.Mesh(taperBoxGeo(0.24, 0.26, 0.2, 0.24, 0.44), darkChitin);
        greave.position.set(s * 0.17, 0.34, 0.02);
        g.add(slit1, slit2, horn, pauldron, pSpike, vein, gaunt, greave);
      }
      // Kırkayak-omurga hale kemeri (omuz arkasında kavisli 10 diken!)
      const arch = new THREE.Mesh(torusGeo(0.92, 0.07, 5, 16, Math.PI * 1.15), darkChitin);
      arch.position.set(0, 1.58, -0.36);
      arch.rotation.z = -Math.PI * 0.075;
      g.add(arch);
      for (let i = 0; i < 9; i++) {
        const ang = (i / 8) * Math.PI * 1.1 - Math.PI * 0.05;
        const rib = new THREE.Mesh(coneGeo(0.07, 0.56, 4), i % 2 === 0 ? glow : darkChitin);
        rib.position.set(Math.cos(ang) * 0.96, 1.58 + Math.sin(ang) * 0.96, -0.38);
        rib.rotation.z = ang - Math.PI / 2;
        rib.rotation.x = -0.22;
        g.add(rib);
      }
      g.add(chest, core, helm);
    }

    const aura = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getGlowTexture(),
        color: 0xff1e42,
        transparent: true,
        opacity: isTier2 ? 0.52 : 0.32,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    aura.scale.set(isTier2 ? 3.8 : 2.6, isTier2 ? 3.8 : 2.6, 1);
    aura.position.set(0, 1.35, -0.15);
    g.add(aura);
  } else {
    // ARATA PROTO & ARATA II (koyu indigo-mor/antrasit fasetli zırh + parlayan kızıl/camgöbeği neon!)
    const tex = createArmorTexture('arata');
    const shell = createToonMaterial({
      color: 0xffffff,
      map: tex,
      emissive: 0x1b1236,
      emissiveIntensity: 0.55,
      rimColor: isTier2 ? 0x2fd6ff : 0xff2549,
      rimStrength: 0.62,
    });
    const darkPlate = createToonMaterial({ color: 0x12101d });
    const crimson = glowMat(0xff2549, 0xff0033, isTier2 ? 1.45 : 1.25);
    const cyan = glowMat(0x2fd6ff, 0x00d9ff, 1.4);
    ownedMaterials.push(shell, darkPlate, crimson, cyan);

    const chest = new THREE.Mesh(taperBoxGeo(isTier2 ? 0.74 : 0.68, 0.44, 0.48, 0.36, 0.74), shell);
    chest.position.set(0, 1.2, 0.02);
    addOutline(g, chest, 1.07);

    // Sekizgen parlayan kızıl göğüs çekirdeği
    const core = new THREE.Mesh(octGeo(isTier2 ? 0.14 : 0.11), crimson);
    core.scale.set(1, 1, 0.45);
    core.position.set(0, 1.3, 0.25);
    const coreRing = new THREE.Mesh(torusGeo(isTier2 ? 0.15 : 0.12, 0.025, 4, 8), isTier2 ? cyan : darkPlate);
    coreRing.position.set(0, 1.3, 0.24);
    g.add(chest, core, coreRing);

    // Miğfer & vizör
    const helm = new THREE.Mesh(taperBoxGeo(0.46, 0.46, 0.38, 0.42, 0.48), shell);
    helm.position.set(0, 1.77, 0.02);
    addOutline(g, helm, 1.08);
    const visor = new THREE.Mesh(boxGeo(0.36, isTier2 ? 0.075 : 0.06, 0.05), crimson);
    visor.position.set(0, 1.78, 0.25);
    g.add(helm, visor);

    if (isTier2) {
      const visorCyan = new THREE.Mesh(boxGeo(0.28, 0.028, 0.06), cyan);
      visorCyan.position.set(0, 1.825, 0.255);
      g.add(visorCyan);
    }

    for (const s of [-1, 1]) {
      // Açılı samuray omuzlukları
      const pauldron = new THREE.Mesh(taperBoxGeo(0.34, 0.38, 0.22, 0.28, 0.28), darkPlate);
      pauldron.position.set(s * (isTier2 ? 0.5 : 0.46), 1.54, 0);
      pauldron.rotation.z = s * -0.45;
      addOutline(g, pauldron, 1.08);
      const pStrip = new THREE.Mesh(boxGeo(0.32, 0.045, 0.4), isTier2 ? cyan : crimson);
      pStrip.position.copy(pauldron.position);
      pStrip.position.y += 0.08;
      pStrip.rotation.z = pauldron.rotation.z;
      g.add(pauldron, pStrip);

      // Göğüs yan şeritleri
      const vStrip = new THREE.Mesh(boxGeo(0.045, 0.54, 0.045), isTier2 && s === 1 ? cyan : crimson);
      vStrip.position.set(s * 0.2, 1.18, 0.24);
      vStrip.rotation.z = s * 0.16;
      g.add(vStrip);

      // Arka omuz yüzgeçleri
      const fin = new THREE.Mesh(taperBoxGeo(0.08, 0.24, 0.06, 0.08, isTier2 ? 0.88 : 0.48), shell);
      fin.position.set(s * (isTier2 ? 0.38 : 0.28), isTier2 ? 1.78 : 1.62, -0.3);
      fin.rotation.z = s * -0.38;
      fin.rotation.x = -0.35;
      const finEdge = new THREE.Mesh(boxGeo(0.09, isTier2 ? 0.82 : 0.44, 0.05), isTier2 ? cyan : crimson);
      finEdge.position.set(fin.position.x, fin.position.y, fin.position.z - 0.1);
      finEdge.rotation.copy(fin.rotation);
      g.add(fin, finEdge);

      // Ön kol ve kaval zırhı
      const gaunt = new THREE.Mesh(taperBoxGeo(0.2, 0.2, 0.17, 0.17, 0.32), darkPlate);
      gaunt.position.set(s * 0.4, 0.96, 0.04);
      const greave = new THREE.Mesh(taperBoxGeo(0.22, 0.24, 0.19, 0.22, 0.44), darkPlate);
      greave.position.set(s * 0.16, 0.32, 0.02);
      const gStrip = new THREE.Mesh(boxGeo(0.04, 0.36, 0.26), isTier2 ? cyan : crimson);
      gStrip.position.copy(greave.position);
      g.add(gaunt, greave, gStrip);

      // Arata II boynuzlu miğfer taçları
      if (isTier2) {
        const horn = new THREE.Mesh(coneGeo(0.055, 0.44, 4), cyan);
        horn.position.set(s * 0.19, 2.08, 0.06);
        horn.rotation.z = s * -0.48;
        horn.rotation.x = 0.25;
        g.add(horn);
      }
    }

    const aura = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: getGlowTexture(),
        color: isTier2 ? 0x2fd6ff : 0xff2549,
        transparent: true,
        opacity: isTier2 ? 0.42 : 0.26,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    aura.scale.set(isTier2 ? 3.5 : 2.5, isTier2 ? 3.5 : 2.5, 1);
    aura.position.set(0, 1.35, -0.1);
    g.add(aura);
  }

  g.userData = { type, tier, ownedMaterials };
  return g;
}
