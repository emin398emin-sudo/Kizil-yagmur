import * as THREE from '../three.js';
import { RC_TYPES, QUINQUE_MAP, QUINQUE_MOD_MAP, MASKS } from '../config.js';
import { createToonMaterial, getGlowTexture, getV32Texture, getBladeGlowTexture } from '../world/Textures.js';
import {
  cachedGeo,
  boxGeo,
  taperBoxGeo,
  cylGeo,
  coneGeo,
  octGeo,
  dodecaGeo,
  torusGeo,
  sphereGeo,
  extrudePolyGeo,
  loftRings,
  curvedShellGeo,
  normalOutlineGeo,
  addSmoothMesh,
  getOutlineMats,
  shadeHex,
  mixHex,
  sharedMat,
} from './GeometryCache.js';

function _glowSpriteMat(color, opacity = 0.45, depthTest = true) {
  return new THREE.SpriteMaterial({
    map: getGlowTexture(),
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    depthTest,
    blending: THREE.AdditiveBlending,
  });
}

function _isLightHex(hex) {
  const luma = ((hex >> 16) & 255) * 0.3 + ((hex >> 8) & 255) * 0.59 + (hex & 255) * 0.11;
  return luma > 120;
}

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

export function buildKaguneMesh(rcType, tier = 1, chimeraRc = null, colors = null) {
  const rc = RC_TYPES[rcType] || RC_TYPES.rinkaku;
  const chi = chimeraRc && RC_TYPES[chimeraRc] ? RC_TYPES[chimeraRc] : null;
  const group = new THREE.Group();
  const scale = 1 + (tier - 1) * 0.22;
  const customEnergy = colors?.energy ?? null;
  const baseCol = customEnergy ?? rc.color;
  const emCol = customEnergy ?? rc.emissive;
  const mainMat = glowMat(baseCol, emCol, 0.9 + (tier - 1) * 0.25);
  const darkMat = createToonMaterial({ color: shadeHex(baseCol, 0.22), emissive: emCol, emissiveIntensity: 0.28, rimColor: baseCol, rimStrength: 0.42, rimStepped: true });
  const nodeMat = new THREE.MeshBasicMaterial({ color: chi ? chi.color : mixHex(baseCol, 0xffffff, 0.45) });
  const ownedExtra = [];
  const parts = [];
  const unitCyl = cylGeo(0.78, 1.0, 1, 6, -Math.PI / 2);
  const unitCone = coneGeo(1.15, 1.55, 5, -Math.PI / 2);
  const nodeRing = torusGeo(0.95, 0.22, 4, 8);

  if (rcType === 'rinkaku') {
    const primaryHex = colors?.energy ?? 0x9333ea;
    const coreHex = chi ? chi.color : (colors?.energy ? mixHex(colors.energy, 0xffd6e0, 0.35) : 0xff1e42);
    const tipHex = mixHex(primaryHex, 0xffffff, 0.62);
    const olMats = getOutlineMats();
    const rkScale = tier === 1 ? 0.84 : tier === 2 ? 1.0 : 1.16;

    const spineMat = createToonMaterial({
      color: shadeHex(primaryHex, 0.22),
      emissive: shadeHex(coreHex, 0.48),
      emissiveIntensity: 0.46,
      rimColor: primaryHex,
      rimStrength: 0.58,
      rimStepped: true,
      specStrength: 0.55,
    });
    const crystalMat = createToonMaterial({
      color: primaryHex,
      emissive: primaryHex,
      emissiveIntensity: 0.62 + (tier - 1) * 0.14,
      rimColor: tipHex,
      rimStrength: 0.78,
      rimStepped: true,
      specStrength: 0.68,
    });
    const coreMat = new THREE.MeshBasicMaterial({ color: coreHex });
    const tipMat = new THREE.MeshBasicMaterial({ color: tipHex });
    const spTipMat = _glowSpriteMat(tipHex, 0.76, false);
    const spCoreMat = _glowSpriteMat(coreHex, 0.72, false);
    const burstMat = _glowSpriteMat(primaryHex, 0.50, true);
    const burstCoreMat = _glowSpriteMat(coreHex, 0.42, true);
    ownedExtra.push(spineMat, crystalMat, coreMat, tipMat, spTipMat, spCoreMat, burstMat, burstCoreMat);

    const rkRoot = new THREE.Group();
    rkRoot.position.y = 0.08;
    rkRoot.scale.setScalar(rkScale);
    group.add(rkRoot);

    const makeTendril = (arcId, segPts, basePos, rot, s) => {
      const tg = new THREE.Group();
      tg.position.set(basePos[0], basePos[1], basePos[2]);
      tg.rotation.set(rot[0], rot[1], rot[2]);
      const segs = [];
      for (let i = 0; i < segPts.length - 1; i++) {
        const a = segPts[i];
        const b = segPts[i + 1];
        const dx = (b[0] - a[0]) * s;
        const dy = b[1] - a[1];
        const len = Math.hypot(dx, dy);
        const ang = Math.atan2(-dx, dy);
        const t = i / (segPts.length - 1);
        const isTip = i === segPts.length - 2;
        const w = (0.14 - t * 0.03) * (isTip ? 0.9 : 1.0);

        const sg = new THREE.Group();
        sg.position.set(a[0] * s, a[1], a[2]);
        const baseX = a[3] || 0;
        sg.rotation.set(baseX, 0, ang);

        const keyPrefix = `rk_${arcId}_${i}_${s < 0 ? 'r' : 'l'}`;
        const pts = isTip
          ? [[0, -0.04], [w * 1.35 * s, len * 0.28], [w * 0.55 * s, len * 0.62], [w * 0.85 * s, len * 0.72], [0, len * 1.18], [-w * 0.65 * s, len * 0.45]]
          : [[0, -0.05], [w * 1.25 * s, len * 0.35], [w * 0.65 * s, len * 0.75], [w * 1.1 * s, len * 0.98], [0, len * 1.08], [-w * 0.75 * s, len * 0.62], [-w * 0.55 * s, len * 0.22]];
        addSmoothMesh(sg, extrudePolyGeo(keyPrefix + '_b', pts, 0.022, 0.012), isTip ? tipMat : crystalMat, {
          outline: 0.0042,
          outlineMat: olMats.dark,
        });

        const cPts = [[0, 0.02], [w * 0.48 * s, len * 0.45], [0, len * 0.96], [-w * 0.32 * s, len * 0.45]];
        const cMesh = new THREE.Mesh(extrudePolyGeo(keyPrefix + '_c', cPts, 0.032, 0.005), coreMat);
        sg.add(cMesh);

        if (!isTip) {
          const sp = new THREE.Mesh(octGeo(1), spineMat);
          sp.position.set(-w * 0.18 * s, len * 0.42, 0);
          sp.scale.set(w * 0.44, w * 1.16, w * 0.35);
          sg.add(sp);
        }
        if (i >= 1) {
          const spark = new THREE.Sprite(isTip ? spTipMat : spCoreMat);
          spark.position.set(w * 1.65 * s, len * 0.75, 0.06);
          const sc = isTip ? 0.18 : 0.12;
          spark.scale.set(sc, sc, 1);
          sg.add(spark);
        }
        tg.add(sg);
        segs.push({ node: sg, baseX, baseZ: ang });
      }
      rkRoot.add(tg);
      parts.push({ root: tg, segs, side: s, baseRotX: rot[0], baseRotY: rot[1], baseRotZ: rot[2], isV32: true });
    };

    const upperArc = [[0.0, 0.0, 0.0, 0], [0.36, 0.40, -0.05, 0.08], [0.80, 0.68, 0.02, 0.12], [1.12, 0.56, 0.16, 0.16], [0.98, 0.10, 0.32, 0.18]];
    const lowerArc = [[0.0, 0.0, 0.0, 0], [0.42, -0.08, -0.04, -0.04], [0.86, -0.32, 0.06, 0.05], [1.06, -0.72, 0.22, 0.10]];
    makeTendril('up', upperArc, [-0.12, 1.34, -0.22], [0, 0.14, 0.08], -1);
    makeTendril('up', upperArc, [0.12, 1.36, -0.22], [0, -0.14, -0.08], 1);
    if (tier >= 2) {
      makeTendril('lo', lowerArc, [-0.12, 1.08, -0.22], [0, 0.18, -0.06], -1);
      makeTendril('lo', lowerArc, [0.12, 1.08, -0.22], [0, -0.18, 0.06], 1);
    }
    if (tier >= 3) {
      const midArc = [[0.0, 0.0, 0.0, 0.06], [0.44, 0.18, -0.12, 0.10], [0.92, 0.26, -0.08, 0.14], [1.22, -0.12, 0.12, 0.18]];
      makeTendril('md', midArc, [-0.14, 1.22, -0.26], [0.06, 0.28, 0.0], -1);
      makeTendril('md', midArc, [0.14, 1.22, -0.26], [0.06, -0.28, 0.0], 1);
    }

    const burst = new THREE.Sprite(burstMat);
    burst.position.set(0, 1.22, -0.34);
    burst.scale.set(1.75, 1.65, 1);
    rkRoot.add(burst);
    const burstCore = new THREE.Sprite(burstCoreMat);
    burstCore.position.set(0, 1.22, -0.30);
    burstCore.scale.set(0.92, 0.88, 1);
    rkRoot.add(burstCore);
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

  group.userData = { rcType, tier, parts, attachToRightArm: false, ownedMaterials: [mainMat, darkMat, nodeMat, ...ownedExtra] };
  return group;
}

function _snapCurve(u) {
  const c = Math.max(0, Math.min(1, u));
  if (c < 0.28) return -(c / 0.28) * 0.42;
  if (c < 0.54) {
    const k = (c - 0.28) / 0.26;
    return -0.42 + (1 - Math.pow(1 - k, 3)) * 1.48;
  }
  const k = (c - 0.54) / 0.46;
  return 1.06 * Math.pow(1 - k, 2);
}

export function animateKagune(group, time, attackTimer, isMoving, animState = null) {
  if (!group || !group.visible) return;
  const { rcType, parts } = group.userData;
  const aName = animState?.name || '';
  const aProg = animState ? Math.max(0, Math.min(1, animState.progress || 0)) : -1;
  const isFin = aName === 'finisher';
  const isHeavy = aName === 'heavy_slam';
  const atk = attackTimer > 0 ? Math.sin(Math.min(1, attackTimer / 0.34) * Math.PI) : 0;
  const amp = isMoving ? 0.17 : 0.1;

  if (rcType === 'rinkaku') {
    const isSkill = aName === 'kagune_rinkaku_skill' || isFin || isHeavy;
    const isStep1 = aName === 'kagune_rinkaku_1';
    const isStep2 = aName === 'kagune_rinkaku_2';
    const isStep3 = aName === 'kagune_rinkaku_3';
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      let drive = atk;
      let lift = 0;
      if (aProg >= 0 && (isSkill || isStep1 || isStep2 || isStep3)) {
        const stag = isSkill ? i * 0.045 : (i % 2) * 0.035;
        const w = _snapCurve((aProg - stag) / Math.max(0.25, 1 - stag));
        const lead = isSkill || isStep3 || (isStep1 && i % 2 === 0) || (isStep2 && i % 2 === 1);
        drive = lead ? w * (isSkill ? 1.38 : 1.08) : w * 0.38;
        lift = isSkill ? (aProg < 0.32 ? -0.55 * (aProg / 0.32) : _snapCurve(aProg) * 0.65) : 0;
      }
      if (p.isV32) {
        p.root.rotation.y = p.baseRotY + Math.sin(time * 3.8 + i * 1.1) * 0.14 - p.side * drive * 0.96;
        p.root.rotation.x = p.baseRotX + Math.cos(time * 2.9 + i) * 0.08 + drive * 0.48 + lift;
        p.root.rotation.z = (p.baseRotZ || 0) + Math.sin(time * 3.2 + i) * 0.06 + (isSkill ? p.side * drive * 0.22 : 0);
        for (let s = 0; s < p.segs.length; s++) {
          const seg = p.segs[s];
          const whip = aProg >= 0 && (isSkill || isStep1 || isStep2 || isStep3)
            ? Math.sin(aProg * Math.PI * 2 - s * 0.75 - i * 0.3) * (isSkill ? 0.36 : 0.22)
            : 0;
          seg.node.rotation.y = Math.sin(time * 4.6 + i - s * 0.65) * (amp * 0.72) - p.side * whip * 0.45;
          seg.node.rotation.x = seg.baseX + Math.cos(time * 3.6 + i - s * 0.5) * (amp * 0.45) + whip * 0.65;
        }
      } else {
        p.root.rotation.y = p.baseRotY + Math.sin(time * 4.4 + i) * 0.18 - p.side * drive * 1.18;
        p.root.rotation.x = p.baseRotX + Math.cos(time * 3.2 + i) * 0.12 - drive * 0.92 + lift * 0.6;
        p.segs.forEach((seg, s) => {
          seg.rotation.y = Math.sin(time * 5.2 + i - s * 0.7) * amp;
          seg.rotation.x = Math.cos(time * 4.0 + i - s * 0.6) * (amp * 0.8) + (s === 1 ? -drive * 0.52 : 0);
        });
      }
    }
  } else if (rcType === 'ukaku') {
    const isSkill = aName === 'kagune_ukaku_skill' || isFin || isHeavy;
    const isBasic = aName.startsWith('kagune_ukaku_');
    const flare = aProg >= 0 && (isSkill || isBasic)
      ? Math.max(-0.25, _snapCurve(aProg)) * (isSkill ? 1.15 : 0.78)
      : atk * 0.65;
    const flutter = isSkill ? Math.sin(time * 28) * 0.12 : 0;
    for (const p of parts) {
      p.wing.rotation.y = p.side * (0.25 + Math.sin(time * 7.2) * 0.15 + flare + flutter);
      p.wing.rotation.z = p.side * (Math.cos(time * 5.6) * 0.08 + flare * 0.24);
    }
  } else if (rcType === 'koukaku') {
    const p = parts[0];
    if (p) {
      const isSkill = aName === 'kagune_koukaku_skill' || isFin || isHeavy;
      const drive = aProg >= 0 && (isSkill || aName.startsWith('lance_'))
        ? _snapCurve(aProg) * (isSkill ? 1.45 : 1.05)
        : atk;
      p.arm.rotation.z = time * 1.2 + drive * (isSkill ? 7.8 : 5.2);
      p.arm.position.z = 0.06 + Math.max(-0.08, drive) * (isSkill ? 0.44 : 0.32);
    }
  } else if (rcType === 'bikaku') {
    const p = parts[0];
    if (p) {
      const isSkill = aName === 'kagune_bikaku_skill' || aName === 'spin_360' || isFin || isHeavy;
      const drive = aProg >= 0 && (isSkill || aName.startsWith('sword_'))
        ? _snapCurve(aProg) * (isSkill ? 1.45 : 1.05)
        : atk;
      p.root.rotation.y = Math.sin(time * 3.8) * 0.42 + drive * (isSkill ? 3.8 : 2.7);
      p.segs.forEach((seg, s) => {
        seg.rotation.y = Math.sin(time * 4.6 - s * 0.65) * 0.18 + drive * 0.16;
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

export function buildQuinqueMesh(quinqueId, modeIdx = 0, level = 1, modId = 'none', isOffhand = false, colors = null) {
  const def = QUINQUE_MAP[quinqueId] || QUINQUE_MAP.demir_dis;
  const mod = QUINQUE_MOD_MAP[modId] || QUINQUE_MOD_MAP.none;
  const glowColor = colors?.energy ?? mod.color ?? def.color;
  const primaryColor = colors?.primary ?? 0xeef1f6;
  const g = new THREE.Group();
  const ownedExtra = [];
  const steel = createToonMaterial({ color: primaryColor, rimColor: glowColor, rimStrength: 0.30, rimStepped: true, specStrength: 0.48 });
  const dark = createToonMaterial({ color: 0x192030, specStrength: 0.22 });
  const wrap = createToonMaterial({ color: 0x0e121c });
  const edge = glowMat(glowColor, glowColor, 0.95 + (level - 1) * 0.2);
  const mode = def.modes[modeIdx % def.modes.length];
  const chainPivots = [];
  const coreMeshes = [];
  let drillPivot = null;

  const addHilt = (len = 0.36, guardW = 0.24) => {
    const grip = new THREE.Mesh(cylGeo(0.036, 0.04, len, 6, Math.PI / 2), wrap);
    const pommel = new THREE.Mesh(octGeo(0.055), edge);
    pommel.position.z = -len * 0.55;
    const guard = new THREE.Mesh(taperBoxGeo(0.09, 0.08, guardW, 0.1, 0.18), dark);
    guard.rotation.z = Math.PI / 2;
    guard.position.z = len * 0.5;
    g.add(grip, pommel, guard);
  };

  if (quinqueId === 'narukami') {
    const coreHex = mixHex(glowColor, 0xffd8b8, 0.48);
    const olMats = getOutlineMats();
    const pearl = createToonMaterial({ color: primaryColor, emissive: shadeHex(primaryColor, 0.14), emissiveIntensity: 0.20, rimColor: 0xffffff, rimStrength: 0.34, rimStepped: true, specStrength: 0.56 });
    const pearlMid = createToonMaterial({ color: shadeHex(primaryColor, 0.78), emissive: shadeHex(primaryColor, 0.08), emissiveIntensity: 0.16, rimStepped: true, specStrength: 0.42 });
    const wine = createToonMaterial({ color: shadeHex(glowColor, 0.42), emissive: glowColor, emissiveIntensity: 0.52, rimColor: coreHex, rimStrength: 0.62, rimStepped: true, specStrength: 0.65 });
    const crystal = new THREE.MeshBasicMaterial({ color: 0xffffff, map: getBladeGlowTexture(glowColor) });
    const hot = new THREE.MeshBasicMaterial({ color: coreHex });
    const whiteHot = new THREE.MeshBasicMaterial({ color: 0xfff0e6 });
    const spMat = _glowSpriteMat(coreHex, 0.72, false);
    const auraMat = _glowSpriteMat(glowColor, 0.26, true);
    ownedExtra.push(pearl, pearlMid, wine, crystal, hot, whiteHot, spMat, auraMat);
    const olUse = _isLightHex(primaryColor) ? olMats.armor : olMats.dark;

    const sw = new THREE.Group();
    sw.rotation.x = Math.PI / 2;
    sw.scale.setScalar(mode.id === 'lightning' ? 0.72 : 0.78);
    sw.position.set(0, 0, 0.08);
    g.add(sw);

    addSmoothMesh(sw, cylGeo(0.030, 0.036, 0.42, 6), dark, { pos: [0, -0.21, 0], outline: 0.004, outlineMat: olMats.dark });
    for (let i = 0; i < 4; i++) {
      addSmoothMesh(sw, cylGeo(0.039, 0.039, 0.025, 6), pearlMid, { pos: [0, -0.07 - i * 0.09, 0], rot: [0, 0, 0.22], outline: 0 });
    }
    const pommel = extrudePolyGeo('nk_pommel', [[0, -0.14], [0.055, -0.04], [0.035, 0.03], [-0.035, 0.03], [-0.055, -0.04]], 0.04, 0.01);
    addSmoothMesh(sw, pommel, pearl, { pos: [0, -0.45, 0], outline: 0.004, outlineMat: olUse });

    const guardPts = [
      [-0.07, -0.04], [-0.18, -0.09], [-0.30, -0.22], [-0.36, -0.16],
      [-0.25, -0.02], [-0.31, 0.08], [-0.16, 0.11], [-0.09, 0.24],
      [0.0, 0.34],
      [0.09, 0.24], [0.16, 0.11], [0.34, 0.14], [0.24, 0.02],
      [0.32, -0.11], [0.24, -0.16], [0.15, -0.05], [0.07, -0.04],
    ];
    addSmoothMesh(sw, extrudePolyGeo('nk_guard', guardPts, 0.048, 0.014), pearl, { pos: [0, 0.02, 0], outline: 0.0042, outlineMat: olUse });

    addSmoothMesh(sw, octGeo(0.074), dark, { pos: [0, 0.09, 0], scale: [0.95, 1.38, 1.02], outline: 0 });
    const gem = new THREE.Mesh(octGeo(0.056), crystal);
    gem.position.set(0, 0.09, 0); gem.scale.set(0.92, 1.38, 1.25); sw.add(gem);
    const gemCore = new THREE.Mesh(octGeo(0.028), whiteHot);
    gemCore.position.set(0, 0.09, 0); gemCore.scale.set(0.82, 1.25, 1.55); sw.add(gemCore);
    coreMeshes.push(gem);

    const ricassoPts = [
      [-0.075, 0.18], [-0.13, 0.30], [-0.08, 0.46], [-0.10, 0.56],
      [-0.035, 0.72], [0, 0.86], [0.035, 0.72], [0.10, 0.56],
      [0.08, 0.46], [0.13, 0.30], [0.075, 0.18],
    ];
    addSmoothMesh(sw, extrudePolyGeo('nk_ricasso', ricassoPts, 0.032, 0.010), pearl, { outline: 0.0038, outlineMat: olUse });

    const bladePts = [
      [-0.09, 0.22], [-0.15, 0.42], [-0.11, 0.50], [-0.165, 0.68],
      [-0.105, 0.78], [-0.135, 1.02], [-0.08, 1.28], [-0.095, 1.36],
      [-0.045, 1.62], [0.0, 1.88],
      [0.045, 1.62], [0.095, 1.36], [0.08, 1.28], [0.135, 1.02],
      [0.105, 0.78], [0.165, 0.68], [0.11, 0.50], [0.15, 0.42], [0.09, 0.22],
    ];
    const outerB = addSmoothMesh(sw, extrudePolyGeo('nk_blade', bladePts, 0.018, 0.014), wine, { outline: 0.0036, outlineMat: olMats.dark });
    const innerBladePts = [
      [-0.055, 0.28], [-0.10, 0.46], [-0.07, 0.56], [-0.11, 0.72],
      [-0.075, 1.04], [-0.05, 1.36], [0.0, 1.78],
      [0.05, 1.36], [0.075, 1.04], [0.11, 0.72], [0.07, 0.56], [0.10, 0.46], [0.055, 0.28],
    ];
    const innerB = new THREE.Mesh(extrudePolyGeo('nk_inner', innerBladePts, 0.024, 0.008), crystal);
    sw.add(innerB);
    const corePts = [[-0.022, 0.34], [-0.034, 0.72], [-0.020, 1.26], [0, 1.72], [0.020, 1.26], [0.034, 0.72], [0.022, 0.34]];
    const coreB = new THREE.Mesh(extrudePolyGeo('nk_core', corePts, 0.044, 0.004), hot);
    sw.add(coreB);
    coreMeshes.push(outerB, innerB);

    if (mode.id === 'lightning') {
      for (const s of [-1, 1]) {
        const prong = new THREE.Mesh(extrudePolyGeo('nk_prong_' + s, [[0, 0.24], [s * 0.24, 0.95], [s * 0.14, 1.52], [s * 0.06, 0.92]], 0.02, 0.006), hot);
        sw.add(prong);
      }
    }
    const sparkPts = [[0.14, 0.85, 0.04, 0.14], [-0.12, 1.18, -0.02, 0.11], [0.09, 1.48, 0.03, 0.12], [-0.08, 0.62, 0.05, 0.10], [0.02, 1.82, 0, 0.22]];
    for (const [x, y, z, s] of sparkPts) {
      const sp = new THREE.Sprite(spMat);
      sp.position.set(x, y, z); sp.scale.set(s, s, 1); sw.add(sp);
    }
    const aura = new THREE.Sprite(auraMat);
    aura.position.set(0, 0.95, 0); aura.scale.set(0.85, 1.75, 1); sw.add(aura);
  } else if (quinqueId === 'kajiri') {
    // Chuu Hachikawa'nın kolu saran döner matkap biçimli Ukaku Quinque'si
    const isShock = mode.id === 'shock';
    const activeGlow = isShock ? mixHex(glowColor, 0xffe066, 0.52) : glowColor;
    const coreHex = mixHex(activeGlow, 0xffffff, 0.55);
    const olMats = getOutlineMats();
    const ivory = createToonMaterial({ color: primaryColor, emissive: shadeHex(primaryColor, 0.12), emissiveIntensity: 0.18, rimColor: activeGlow, rimStrength: 0.36, rimStepped: true, specStrength: 0.58 });
    const ivoryShade = createToonMaterial({ color: shadeHex(primaryColor, 0.78), emissive: shadeHex(primaryColor, 0.06), emissiveIntensity: 0.12, rimStepped: true, specStrength: 0.42 });
    const energyMat = glowMat(activeGlow, activeGlow, isShock ? 1.45 : 1.15);
    const hotMat = new THREE.MeshBasicMaterial({ color: coreHex });
    const spMat = _glowSpriteMat(coreHex, isShock ? 0.85 : 0.68, false);
    const auraMat = _glowSpriteMat(activeGlow, isShock ? 0.38 : 0.24, true);
    ownedExtra.push(ivory, ivoryShade, energyMat, hotMat, spMat, auraMat);
    const olUse = _isLightHex(primaryColor) ? olMats.armor : olMats.dark;

    // Sabit önkol manşeti (handSocket -Y ekseni önkol boyunca uzanır)
    const cuff = new THREE.Group();
    cuff.position.set(0, 0.02, 0);
    g.add(cuff);
    addSmoothMesh(cuff, cylGeo(0.088, 0.106, 0.30, 10), dark, { pos: [0, 0.15, 0], outline: 0.0036, outlineMat: olMats.dark });
    addSmoothMesh(cuff, cylGeo(0.112, 0.132, 0.18, 10), ivory, { pos: [0, 0.06, 0], outline: 0.004, outlineMat: olUse });
    addSmoothMesh(cuff, torusGeo(0.098, 0.018, 5, 12, Math.PI * 2), ivoryShade, { pos: [0, 0.27, 0], rot: [Math.PI / 2, 0, 0], outline: 0 });
    const collarRing = new THREE.Mesh(torusGeo(0.136, 0.016, 5, 14), energyMat);
    collarRing.rotation.x = Math.PI / 2;
    collarRing.position.y = -0.02;
    cuff.add(collarRing);
    coreMeshes.push(collarRing);

    const finGeo = extrudePolyGeo('kj_fin', [[0.0, 0.09], [0.072, -0.02], [0.048, -0.14], [0.0, -0.08]], 0.022, 0.006);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const fin = new THREE.Group();
      fin.rotation.y = a;
      fin.position.y = 0.05;
      addSmoothMesh(fin, finGeo, i % 2 === 0 ? ivory : ivoryShade, { pos: [0.105, 0, 0], outline: 0.003, outlineMat: olUse });
      if (isShock) {
        const prong = new THREE.Mesh(coneGeo(0.016, 0.16, 4, Math.PI), hotMat);
        prong.position.set(0.158, -0.08, 0);
        prong.rotation.z = -0.22;
        fin.add(prong);
      }
      cuff.add(fin);
    }

    // Dönen spiral matkap gövdesi
    drillPivot = new THREE.Group();
    drillPivot.position.set(0, -0.04, 0);
    g.add(drillPivot);

    addSmoothMesh(drillPivot, cylGeo(0.148, 0.118, 0.22, 12), ivory, { pos: [0, -0.11, 0], outline: 0.004, outlineMat: olUse });
    addSmoothMesh(drillPivot, cylGeo(0.114, 0.074, 0.22, 12), ivoryShade, { pos: [0, -0.32, 0], outline: 0.0038, outlineMat: olUse });
    addSmoothMesh(drillPivot, coneGeo(0.072, 0.26, 12, Math.PI), ivory, { pos: [0, -0.55, 0], outline: 0.0036, outlineMat: olUse });

    // Enerji kanalı halkaları
    const rings = [[-0.04, 0.150, 0.014], [-0.21, 0.122, 0.013], [-0.42, 0.080, 0.012]];
    for (const [ry, rr, rt] of rings) {
      const rg = new THREE.Mesh(torusGeo(rr, rt, 5, 14), energyMat);
      rg.rotation.x = Math.PI / 2;
      rg.position.y = ry;
      drillPivot.add(rg);
      coreMeshes.push(rg);
    }

    // 3 helisel dış matkap kanadı + 3 parlayan enerji damarı (paylaşılan önbellekli geometri)
    for (let k = 0; k < 3; k++) {
      const baseA = (k * Math.PI * 2) / 3;
      const fluteGeo = cachedGeo(`kj_flute_${k}`, () => {
        const pts = [];
        const steps = 10;
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const ang = baseA + u * Math.PI * 2.55;
          const rad = (1 - u * 0.86) * 0.156;
          pts.push(new THREE.Vector3(Math.cos(ang) * rad, -0.02 - u * 0.60, Math.sin(ang) * rad));
        }
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.020, 5, false);
      });
      addSmoothMesh(drillPivot, fluteGeo, ivory, { outline: 0.0028, outlineMat: olUse });

      const veinGeo = cachedGeo(`kj_vein_${k}`, () => {
        const pts = [];
        const steps = 10;
        for (let s = 0; s <= steps; s++) {
          const u = s / steps;
          const ang = baseA + Math.PI / 3 + u * Math.PI * 2.55;
          const rad = (1 - u * 0.86) * 0.144;
          pts.push(new THREE.Vector3(Math.cos(ang) * rad, -0.03 - u * 0.58, Math.sin(ang) * rad));
        }
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, 0.009, 4, false);
      });
      const vein = new THREE.Mesh(veinGeo, hotMat);
      drillPivot.add(vein);
      coreMeshes.push(vein);
    }

    // Sivri enerji ucu ve parıltı
    const tip = new THREE.Mesh(coneGeo(0.030, 0.14, 6, Math.PI), hotMat);
    tip.position.y = -0.71;
    drillPivot.add(tip);
    coreMeshes.push(tip);

    const tipSp = new THREE.Sprite(spMat);
    tipSp.position.set(0, -0.72, 0);
    tipSp.scale.set(isShock ? 0.30 : 0.22, isShock ? 0.30 : 0.22, 1);
    drillPivot.add(tipSp);

    const aura = new THREE.Sprite(auraMat);
    aura.position.set(0, -0.34, 0);
    aura.scale.set(0.58, 0.92, 1);
    drillPivot.add(aura);
  } else if (mode.id === 'rifle') {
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
    const olMats = getOutlineMats();
    const sc = new THREE.Group();
    sc.rotation.x = Math.PI / 2;
    sc.scale.setScalar(0.86);
    g.add(sc);
    addSmoothMesh(sc, cylGeo(0.028, 0.036, 2.05, 6), dark, { pos: [0, 0.75, 0], outline: 0.004, outlineMat: olMats.dark });
    const neck = extrudePolyGeo('sc_neck', [[-0.08, -0.12], [0.14, -0.08], [0.18, 0.12], [-0.04, 0.18], [-0.16, 0.06]], 0.05, 0.012);
    addSmoothMesh(sc, neck, steel, { pos: [0, 1.72, 0], outline: 0.004, outlineMat: olMats.armor });
    const orb = new THREE.Mesh(octGeo(0.06), edge);
    orb.position.set(0.02, 1.72, 0); orb.scale.set(1, 1.2, 0.7); sc.add(orb);
    const bladePts = [[0.08, 1.82], [0.42, 1.88], [0.78, 1.74], [1.06, 1.42], [1.14, 1.08], [0.98, 1.30], [0.72, 1.54], [0.42, 1.66], [0.12, 1.66]];
    addSmoothMesh(sc, extrudePolyGeo('sc_blade', bladePts, 0.024, 0.012), steel, { outline: 0.0038, outlineMat: olMats.armor });
    const edgePts = [[0.14, 1.68], [0.44, 1.68], [0.73, 1.56], [0.99, 1.32], [1.12, 1.12], [0.96, 1.26], [0.69, 1.48], [0.40, 1.60], [0.14, 1.62]];
    const eMesh = new THREE.Mesh(extrudePolyGeo('sc_edge', edgePts, 0.028, 0.005), edge);
    sc.add(eMesh);
    coreMeshes.push(orb, eMesh);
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
    const chipMat = new THREE.MeshBasicMaterial({ color: mod.color });
    ownedExtra.push(chipMat);
    const chip = new THREE.Mesh(octGeo(0.065), chipMat);
    if (quinqueId === 'kajiri') chip.position.set(0, 0.16, 0.12);
    else chip.position.set(0, 0.1, 0.22);
    g.add(chip);
  }

  g.userData = { quinqueId, chainPivots, coreMeshes, drillPivot, ownedMaterials: [steel, dark, wrap, edge, ...ownedExtra] };
  return g;
}

export function animateQuinque(group, time, attackTimer, opts = null) {
  if (!group || !group.visible || !group.userData) return;
  const { chainPivots, drillPivot } = group.userData;
  if (drillPivot) {
    const dt = opts && typeof opts.dt === 'number' ? Math.max(0, Math.min(0.1, opts.dt)) : 0.016;
    const boost = opts && typeof opts.spinBoost === 'number' && opts.spinBoost > 0
      ? opts.spinBoost
      : (attackTimer > 0 ? 1.0 : 0);
    const speed = 2.4 + boost * 16.5;
    drillPivot.rotation.y = (drillPivot.rotation.y + dt * speed) % (Math.PI * 200);
  }
  if (chainPivots && chainPivots.length > 0) {
    const atk = attackTimer > 0 ? Math.sin(Math.min(1, attackTimer / 0.34) * Math.PI) : 0;
    const amp = 0.12 + atk * 0.38;
    for (let i = 0; i < chainPivots.length; i++) {
      chainPivots[i].rotation.y = Math.sin(time * (8 + atk * 10) - i * 0.65) * amp;
      chainPivots[i].rotation.x = Math.cos(time * 6 - i * 0.5) * (0.08 + atk * 0.15);
    }
  }
}

export function buildMaskMesh(maskId, colors = null) {
  const def = MASKS.find((m) => m.id === maskId) || MASKS[0];
  const g = new THREE.Group();
  const olMats = getOutlineMats();
  const energyHex = colors?.energy ?? 0xff1e42;
  const ownedMaterials = [];
  const own = (m) => { ownedMaterials.push(m); return m; };

  if (def.id === 'phantom') {
    const maskGeo = cachedGeo('mask_phantom_shell', () => curvedShellGeo(10, 10, (u, v) => {
      const nu = (u - 0.5) * 2;
      const nv = (v - 0.5) * 2;
      const ang = nu * 1.18;
      const y = -0.146 + v * 0.292;
      const wScale = nv < 0 ? (0.38 + 0.62 * Math.pow(1 + nv, 0.58)) : (0.90 + 0.10 * Math.cos(nv * Math.PI * 0.5));
      const rx = 0.122 * wScale;
      const rz = 0.124 * wScale;
      const ridge = Math.max(0, 1 - Math.abs(nu) * 2.6) * 0.022 * (1 - Math.abs(nv - 0.1) * 0.5);
      return [Math.sin(ang) * rx, y, (1 - v) * 0.012 + 0.014 + Math.cos(ang) * rz + ridge];
    }, 0.007, [0, 0, 0]));
    const maskMat = own(createToonMaterial({
      color: 0xffffff,
      map: getV32Texture('mask_phantom'),
      emissive: energyHex,
      emissiveMap: getV32Texture('mask_phantom_em'),
      emissiveIntensity: 1.75,
      rimColor: 0xf0e4ff,
      rimStrength: 0.34,
      rimStepped: true,
      specStrength: 0.55,
    }));
    addSmoothMesh(g, maskGeo, maskMat, { outline: 0.0032, outlineMat: olMats.armor });
    g.userData = { ownedMaterials, fullFace: true };
    return g;
  }

  // Mevcut maskeleri organik (~0.29 boy) kafaya oranla
  const inner = new THREE.Group();
  inner.scale.setScalar(0.58);
  inner.position.set(0, 0.0, 0.012);
  g.add(inner);

  const baseMat = own(createToonMaterial({ color: def.color, rimStepped: true, specStrength: 0.28 }));
  const glowAcc = def.id === 'oni' || def.id === 'centipede' || def.id === 'crow' || def.id === 'rabbit';
  const accCol = colors?.energy && glowAcc ? colors.energy : def.accent;
  const accMat = own(createToonMaterial({ color: accCol, emissive: glowAcc ? accCol : 0x000000, emissiveIntensity: glowAcc ? 0.65 : 0, rimStepped: true }));

  if (def.id === 'zipper') {
    const lower = new THREE.Mesh(taperBoxGeo(0.41, 0.22, 0.34, 0.19, 0.18), baseMat);
    lower.position.set(0, -0.08, 0.11);
    const strap = new THREE.Mesh(boxGeo(0.42, 0.06, 0.4), baseMat);
    strap.position.set(0, 0.04, 0);
    const patch = new THREE.Mesh(boxGeo(0.14, 0.12, 0.05), baseMat);
    patch.position.set(-0.09, 0.04, 0.21);
    inner.add(lower, strap, patch);
    for (let i = -3; i <= 3; i++) {
      const tooth = new THREE.Mesh(boxGeo(0.032, 0.055, 0.035), accMat);
      tooth.position.set(i * 0.042, -0.08, 0.22);
      inner.add(tooth);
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
      const innerEar = new THREE.Mesh(boxGeo(0.036, 0.24, 0.02), accMat);
      innerEar.position.set(0, 0, 0.02);
      ear.add(innerEar);
      const eye = new THREE.Mesh(boxGeo(0.08, 0.03, 0.02), accMat);
      eye.position.set(s * 0.095, 0.04, 0.25);
      inner.add(ear, eye);
    }
    inner.add(face, nose);
  } else if (def.id === 'crow') {
    const face = new THREE.Mesh(taperBoxGeo(0.42, 0.14, 0.32, 0.12, 0.34), baseMat);
    face.position.set(0, -0.01, 0.19);
    const beakTop = new THREE.Mesh(coneGeo(0.08, 0.28, 4, Math.PI / 2), accMat);
    beakTop.position.set(0, -0.02, 0.34);
    beakTop.rotation.x = 0.12;
    const beakBot = new THREE.Mesh(coneGeo(0.05, 0.16, 4, Math.PI / 2), baseMat);
    beakBot.position.set(0, -0.08, 0.3);
    inner.add(face, beakTop, beakBot);
  } else if (def.id === 'oni') {
    const face = new THREE.Mesh(taperBoxGeo(0.44, 0.15, 0.35, 0.13, 0.32), baseMat);
    face.position.set(0, -0.02, 0.18);
    const slitMat = own(new THREE.MeshBasicMaterial({ color: energyHex }));
    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(coneGeo(0.05, 0.28, 5), accMat);
      horn.position.set(s * 0.14, 0.24, 0.14);
      horn.rotation.z = s * -0.35;
      horn.rotation.x = 0.28;
      const fang = new THREE.Mesh(coneGeo(0.024, 0.08, 4), accMat);
      fang.position.set(s * 0.08, -0.1, 0.25);
      const slit = new THREE.Mesh(boxGeo(0.09, 0.028, 0.02), slitMat);
      slit.position.set(s * 0.1, 0.04, 0.255);
      inner.add(horn, fang, slit);
    }
    inner.add(face);
  } else if (def.id === 'centipede') {
    const lower = new THREE.Mesh(taperBoxGeo(0.42, 0.2, 0.3, 0.16, 0.24), baseMat);
    lower.position.set(0, -0.06, 0.14);
    const crest = new THREE.Mesh(coneGeo(0.11, 0.28, 4), baseMat);
    crest.position.set(0.14, 0.18, 0.14);
    crest.rotation.z = -0.45;
    const slitMat = own(new THREE.MeshBasicMaterial({ color: energyHex }));
    const slit = new THREE.Mesh(boxGeo(0.14, 0.036, 0.03), slitMat);
    slit.position.set(0.08, 0.05, 0.24);
    inner.add(lower, crest, slit);
    for (let i = -2; i <= 2; i++) {
      const mand = new THREE.Mesh(coneGeo(0.028, 0.12, 4), accMat);
      mand.position.set(i * 0.065, -0.12, 0.24);
      mand.rotation.x = 0.9;
      inner.add(mand);
    }
  } else {
    const band = new THREE.Mesh(boxGeo(0.41, 0.1, 0.41), baseMat);
    band.position.set(0, 0.035, 0.01);
    const patch = new THREE.Mesh(boxGeo(0.14, 0.12, 0.055), accMat);
    patch.position.set(-0.095, 0.035, 0.21);
    inner.add(band, patch);
  }
  g.userData = { ownedMaterials, fullFace: def.id === 'rabbit' || def.id === 'crow' || def.id === 'oni' };
  return g;
}

function createArmorSockets() {
  return {
    head: new THREE.Group(),
    rightArm: new THREE.Group(),
    rightForearm: new THREE.Group(),
    leftArm: new THREE.Group(),
    leftForearm: new THREE.Group(),
    rightLeg: new THREE.Group(),
    rightShin: new THREE.Group(),
    leftLeg: new THREE.Group(),
    leftShin: new THREE.Group(),
    tailBack: new THREE.Group(),
    tailLeft: new THREE.Group(),
    tailRight: new THREE.Group(),
  };
}

// v3.2 Cilalı Organik Arata (Proto / II) & Kakuja (Yarım / Tam) Zırhları
export function buildArmorMesh(type, tier = 1, colors = null) {
  const g = new THREE.Group();
  const ownedMaterials = [];
  const sockets = createArmorSockets();
  const isKakuja = type === 'kakuja';
  const isTier2 = tier >= 2;
  const olMats = getOutlineMats();
  const own = (m) => { ownedMaterials.push(m); return m; };

  const primary = colors?.primary ?? (isKakuja ? 0x2a1420 : 0xf2f5fa);
  const energy = colors?.energy ?? 0xff1e42;
  const core = mixHex(energy, 0xffd6b8, 0.50);
  const olArmor = _isLightHex(primary) ? olMats.armor : olMats.dark;

  const toon = (opts) => own(createToonMaterial({ rimStepped: true, ...opts }));
  const glow = own(new THREE.MeshBasicMaterial({ color: energy }));
  const hot = own(new THREE.MeshBasicMaterial({ color: core }));
  const dark = toon({ color: 0x181c28, specStrength: 0.35 });
  const ruby = toon({ color: shadeHex(energy, 0.55), emissive: energy, emissiveIntensity: 0.90, rimColor: core, rimStrength: 0.65, specStrength: 0.75 });

  // Paylaşımlı organik zırh geometrileri (tablet FPS dostu!)
  const collarGeo = cachedGeo('ar_collar', () => curvedShellGeo(12, 4, (u, v) => {
    const gap = 0.24;
    const ang = gap + u * (Math.PI * 2 - gap * 2);
    const y = 1.545 + v * 0.138;
    const r = 0.094 - v * 0.010 + Math.pow(v, 2) * 0.010;
    return [Math.sin(ang) * r, y, 0.004 + Math.cos(ang) * r];
  }, 0.012, [0, 1.61, 0]));
  const yokeGeo = cachedGeo('ar_yoke', () => loftRings([
    { y: 1.505, z: 0.002, rx: 0.238, rzF: 0.138, rzB: 0.134, sq: 0.22 },
    { y: 1.555, z: 0.002, rx: 0.196, rzF: 0.114, rzB: 0.112, sq: 0.18 },
    { y: 1.582, z: 0.004, rx: 0.106, rzF: 0.096, rzB: 0.096 },
  ], 14));
  const chestGeo = cachedGeo('ar_chest', () => curvedShellGeo(9, 6, (u, v) => {
    const nu = (u - 0.5) * 2;
    const y = 1.18 + v * 0.37;
    const wSpan = (0.168 + v * 0.080) * (1 - Math.pow(Math.max(0, v - 0.82) * 1.1, 2));
    const ang = nu * (1.00 + v * 0.26);
    const rz = 0.130 + Math.sin(v * Math.PI * 0.78) * 0.040;
    const yDip = -Math.pow(1 - Math.abs(nu), 1.6) * (1 - v) * 0.068;
    const crest = (1 - Math.abs(nu)) * 0.018 * Math.sin(v * Math.PI);
    return [Math.sin(ang) * wSpan, y + yDip, Math.cos(ang) * rz + crest];
  }, 0.016, [0, 1.36, 0]));
  const spineTroughGeo = cachedGeo('ar_spine_tr', () => loftRings([
    { y: 1.12, z: -0.112, rx: 0.028, rz: 0.022 },
    { y: 1.28, z: -0.128, rx: 0.052, rz: 0.028 },
    { y: 1.44, z: -0.144, rx: 0.068, rz: 0.030 },
    { y: 1.56, z: -0.118, rx: 0.044, rz: 0.024 },
  ], 8));
  const beltGeo = cachedGeo('ar_belt', () => loftRings([
    { y: 1.045, rx: 0.174, rzF: 0.124, rzB: 0.124 },
    { y: 1.098, rx: 0.172, rzF: 0.122, rzB: 0.122 },
  ], 14));
  const tailGeo = cachedGeo('ar_tail_pivot', () => curvedShellGeo(14, 7, (u, v) => {
    const gap = 0.72 + (1 - v) * 0.38;
    const ang = gap + u * (Math.PI * 2 - gap * 2);
    const y = (0.28 + v * 0.78) - 1.06; // tailBack pivot y=1.06
    const flare = 1 + Math.pow(1 - v, 1.25) * 0.78;
    const fold = Math.sin(u * Math.PI * 5) * 0.013 * (1 - v);
    return [Math.sin(ang) * (0.174 * flare + fold), y, Math.cos(ang) * (0.130 * flare + fold)];
  }, 0.014, [0, -0.38, 0]));

  const chestMat = toon({
    color: primary,
    map: getV32Texture(isKakuja ? 'kakuja_plate' : 'arata_chest'),
    emissive: energy,
    emissiveMap: getV32Texture(isKakuja ? 'kakuja_plate_em' : 'arata_chest_em'),
    emissiveIntensity: isKakuja ? 1.95 : 1.85,
    rimColor: isKakuja ? core : 0xffffff,
    rimStrength: isKakuja ? 0.52 : 0.36,
    specStrength: 0.50,
  });
  const backMat = toon({
    color: primary,
    map: getV32Texture(isKakuja ? 'kakuja_plate' : 'arata_back'),
    emissive: energy,
    emissiveMap: getV32Texture(isKakuja ? 'kakuja_plate_em' : 'arata_back_em'),
    emissiveIntensity: 1.85,
    rimColor: isKakuja ? core : 0xffffff,
    rimStrength: 0.40,
    specStrength: 0.46,
  });
  const pldMat = toon({
    color: primary,
    map: getV32Texture(isKakuja ? 'kakuja_plate' : 'arata_pauldron'),
    emissive: energy,
    emissiveMap: getV32Texture(isKakuja ? 'kakuja_plate_em' : 'arata_pauldron_em'),
    emissiveIntensity: 1.85,
    rimColor: isKakuja ? core : 0xffffff,
    rimStrength: 0.42,
    specStrength: 0.52,
  });
  const plateMat = toon({
    color: primary,
    map: getV32Texture(isKakuja ? 'kakuja_plate' : 'arata_plate'),
    emissive: energy,
    emissiveMap: getV32Texture(isKakuja ? 'kakuja_plate_em' : 'arata_plate_em'),
    emissiveIntensity: 1.75,
    rimColor: isKakuja ? core : 0xffffff,
    rimStrength: 0.36,
    specStrength: 0.46,
  });
  const pearl = toon({ color: primary, map: getV32Texture('arata_porcelain'), emissive: shadeHex(primary, 0.14), emissiveIntensity: 0.20, rimColor: 0xffffff, rimStrength: 0.34, specStrength: 0.38 });
  const pearlMid = toon({ color: shadeHex(primary, 0.78), map: getV32Texture('arata_porcelain'), emissive: shadeHex(primary, 0.08), emissiveIntensity: 0.16, rimColor: 0xdce6ff, rimStrength: 0.24, specStrength: 0.32 });
  const tailMat = toon({
    color: primary,
    map: getV32Texture('arata_tail'),
    emissive: energy,
    emissiveMap: getV32Texture('arata_tail_em'),
    emissiveIntensity: 1.05,
    rimColor: isKakuja ? core : 0xffffff,
    rimStrength: 0.30,
    specStrength: 0.14,
  });
  const cGlowMat = own(_glowSpriteMat(energy, 0.34, true));
  const sGlowMat = own(_glowSpriteMat(energy, 0.28, true));

  // 1. Yaka + omuz köprüsü + göğüs zırhı
  addSmoothMesh(g, collarGeo, pearl, { outline: 0.004, outlineMat: olArmor });
  addSmoothMesh(g, yokeGeo, pearlMid, { outline: 0.0042, outlineMat: olArmor });
  addSmoothMesh(g, chestGeo, chestMat, { outline: 0.0048, outlineMat: olArmor });

  // Göğüs çekirdeği
  addSmoothMesh(g, octGeo(0.052), dark, { pos: [0, 1.40, 0.168], scale: [1.0, 1.38, 0.50], outline: 0.0022 });
  const coreOuter = new THREE.Mesh(octGeo(0.040), glow);
  coreOuter.position.set(0, 1.40, 0.182); coreOuter.scale.set(0.95, 1.32, 0.62); g.add(coreOuter);
  const coreIn = new THREE.Mesh(octGeo(0.020), hot);
  coreIn.position.set(0, 1.40, 0.194); coreIn.scale.set(0.85, 1.15, 0.72); g.add(coreIn);
  const cGlow = new THREE.Sprite(cGlowMat);
  cGlow.position.set(0, 1.40, 0.23); cGlow.scale.set(0.36, 0.40, 1); g.add(cGlow);

  // 2. Sırt plakaları + parlayan omurga + 6 V-omurga kaburgası
  for (const s of [-1, 1]) {
    const bkGeo = cachedGeo(`ar_back_${s}`, () => curvedShellGeo(6, 5, (u, v) => {
      const y = 1.24 + v * 0.33;
      const ang = Math.PI + s * (0.28 + u * 0.94);
      const rx = 0.192 + v * 0.058;
      const rz = 0.136 + Math.sin(v * Math.PI * 0.8) * 0.028;
      const ridge = Math.sin(u * Math.PI) * 0.015 * Math.sin(v * Math.PI);
      return [Math.sin(ang) * rx, y, Math.cos(ang) * (rz + ridge)];
    }, 0.015, [0, 1.40, 0]));
    addSmoothMesh(g, bkGeo, backMat, { outline: 0.0044, outlineMat: olArmor });
  }
  g.add(new THREE.Mesh(spineTroughGeo, ruby));
  const sGlow = new THREE.Sprite(sGlowMat);
  sGlow.position.set(0, 1.38, -0.20); sGlow.scale.set(0.46, 0.78, 1); g.add(sGlow);

  for (let i = 0; i < 6; i++) {
    const vGeo = cachedGeo(`ar_vert_${i}`, () => {
      const t = i / 5;
      const yBase = 1.14 + t * 0.39;
      const zCurve = -0.124 - Math.sin(t * Math.PI * 0.82) * 0.034;
      const w = 0.052 + Math.sin(t * Math.PI * 0.85) * 0.056;
      return curvedShellGeo(4, 2, (u, v) => {
        const nu = (0.5 - u) * 2;
        const x = nu * w * (0.70 + v * 0.42);
        const y = yBase + v * 0.048 + Math.abs(nu) * 0.042;
        const z = zCurve - (1 - Math.abs(nu)) * 0.026 - v * 0.012;
        return [x, y, z];
      }, 0.014, [0, yBase + 0.03, 0]);
    });
    addSmoothMesh(g, vGeo, i % 2 === 0 ? pearl : pearlMid, { outline: 0.0034, outlineMat: olArmor });
  }

  // 3. Karın segmentleri + mekanik kemer
  for (let i = 0; i < 2; i++) {
    const abGeo = cachedGeo(`ar_ab_${i}`, () => {
      const y = 1.11 + i * 0.055;
      return loftRings([
        { y, rx: 0.158 + i * 0.004, rzF: 0.116, rzB: 0.116 },
        { y: y + 0.040, rx: 0.160 + i * 0.006, rzF: 0.120, rzB: 0.118 },
      ], 14);
    });
    addSmoothMesh(g, abGeo, pearlMid, { outline: 0.0032, outlineMat: olArmor });
  }
  addSmoothMesh(g, beltGeo, dark, { outline: 0.0038 });
  addSmoothMesh(g, boxGeo(0.072, 0.056, 0.022), pearl, { pos: [0, 1.072, 0.130], outline: 0.0024, outlineMat: olArmor });
  const bGem = new THREE.Mesh(boxGeo(0.034, 0.020, 0.026), glow);
  bGem.position.set(0, 1.072, 0.132); g.add(bGem);

  // 4. Omuzluklar, kolçaklar, eldiven koruyucular (kemik soketlerine bağlı!)
  for (const s of [-1, 1]) {
    const sideKey = s < 0 ? 'right' : 'left';
    const sideArm = sockets[sideKey + 'Arm'];
    const sideFa = sockets[sideKey + 'Forearm'];

    const rubyWingGeo = cachedGeo(`ar_rwing_${s}`, () => curvedShellGeo(6, 4, (u, v) => {
      const ang = (u - 0.5) * 2.35;
      const y = -0.158 + v * 0.112;
      const r = 0.094 + Math.sin(v * Math.PI) * 0.016;
      return [s * (0.018 + Math.cos(ang) * r), y, Math.sin(ang) * r];
    }, 0.012, [0, -0.10, 0]));
    addSmoothMesh(sideArm, rubyWingGeo, ruby, { outline: 0.0026 });

    const pldGeo = cachedGeo(`ar_pld_${s}`, () => curvedShellGeo(7, 5, (u, v) => {
      const ang = (u - 0.5) * 2.75;
      const y = -0.078 + v * 0.188;
      const flare = (1 - v) * 0.038;
      const capCurve = Math.sin(Math.min(1, v * 0.85 + 0.15) * Math.PI * 0.72);
      const r = 0.108 + capCurve * 0.026 + flare;
      const shrinkTop = 1 - v * 0.22;
      const crest = (1 - Math.abs(u - 0.5) * 2) * 0.032 * v + 0.016 * v;
      return [s * (0.016 + Math.cos(ang) * r * shrinkTop), y + crest, Math.sin(ang) * r * (1 - v * 0.24)];
    }, 0.017, [0, 0.0, 0]));
    addSmoothMesh(sideArm, pldGeo, pldMat, { outline: 0.0046, outlineMat: olArmor });

    const crestGeo = cachedGeo(`ar_pcrest_${s}`, () => curvedShellGeo(4, 3, (u, v) => {
      const ang = (u - 0.5) * 1.45;
      const y = 0.015 + v * 0.108;
      const r = 0.118 + (1 - v) * 0.024;
      return [s * (0.022 + Math.cos(ang) * r * (1 - v * 0.30)), y, Math.sin(ang) * r * (1 - v * 0.30)];
    }, 0.012, [0, 0.05, 0]));
    addSmoothMesh(sideArm, crestGeo, pearlMid, { outline: 0.0032, outlineMat: olArmor });

    if (isTier2 || isKakuja) {
      // Yükseltilmiş omuz kanadı / diken
      addSmoothMesh(sideArm, coneGeo(0.036, isTier2 ? 0.30 : 0.20, 4), isTier2 ? ruby : pearl, {
        pos: [s * 0.13, 0.14, -0.02],
        rot: [-0.28, 0, s * -0.58],
        outline: 0.0028,
        outlineMat: olMats.dark,
      });
    }

    const bicepGeo = cachedGeo(`ar_bicep_${s}`, () => curvedShellGeo(5, 3, (u, v) => {
      const ang = (u - 0.5) * 2.2;
      return [s * (0.006 + Math.cos(ang) * (0.068 + v * 0.006)), -0.245 + v * 0.088, Math.sin(ang) * (0.068 + v * 0.006)];
    }, 0.010, [0, -0.20, 0]));
    addSmoothMesh(sideArm, bicepGeo, pearlMid, { outline: 0.003, outlineMat: olArmor });

    const vamGeo = cachedGeo(`ar_vam_${s}`, () => curvedShellGeo(6, 5, (u, v) => {
      const ang = (u - 0.5) * 2.85;
      const y = -0.245 + v * 0.228;
      const r = 0.054 + v * 0.019;
      return [s * (0.006 + Math.cos(ang) * r), y, Math.sin(ang) * r];
    }, 0.012, [0, -0.13, 0]));
    addSmoothMesh(sideFa, vamGeo, plateMat, { outline: 0.0038, outlineMat: olArmor });
    addSmoothMesh(sideFa, boxGeo(0.056, 0.026, 0.044), pearl, { pos: [s * 0.010, -0.312, 0.010], outline: 0.0022, outlineMat: olArmor });
    addSmoothMesh(sideFa, sphereGeo(0.044, 7, 5), pearl, { pos: [s * 0.034, -0.006, -0.028], scale: [1.15, 0.90, 0.95], outline: 0.003, outlineMat: olArmor });
  }

  // 5. Dalgalanan uzun Arata / Tam Kakuja eteği (tailBack soketine bağlı)
  if (!isKakuja || isTier2) {
    addSmoothMesh(sockets.tailBack, tailGeo, tailMat, { outline: 0.0046, outlineMat: olArmor });
  }

  // 6. Kalça, dizlik, kaval zırhı ve bot burunları
  for (const s of [-1, 1]) {
    const sideKey = s < 0 ? 'right' : 'left';
    const legNode = sockets[sideKey + 'Leg'];
    const shinNode = sockets[sideKey + 'Shin'];

    if (!isKakuja || isTier2) {
      const thighGeo = cachedGeo(`ar_thigh_${s}`, () => curvedShellGeo(5, 4, (u, v) => {
        const ang = (u - 0.5) * 2.05;
        return [s * (0.008 + Math.cos(ang) * (0.092 + v * 0.016)), -0.34 + v * 0.26, Math.sin(ang) * (0.092 + v * 0.016)];
      }, 0.012, [0, -0.21, 0]));
      addSmoothMesh(legNode, thighGeo, plateMat, { outline: 0.0034, outlineMat: olArmor });
    }
    addSmoothMesh(legNode, octGeo(0.068), pearl, { pos: [0, -0.445, 0.052], scale: [0.92, 1.32, 0.58], outline: 0.0036, outlineMat: olArmor });
    const kGem = new THREE.Mesh(octGeo(0.032), glow);
    kGem.position.set(0, -0.445, 0.078); kGem.scale.set(0.65, 1.05, 0.45); legNode.add(kGem);

    const shinGeo = cachedGeo('ar_shin', () => curvedShellGeo(6, 5, (u, v) => {
      const ang = (u - 0.5) * 2.60;
      const r = 0.068 + v * 0.016;
      return [Math.sin(ang) * r, -0.39 + v * 0.35, 0.008 + Math.cos(ang) * r];
    }, 0.013, [0, -0.21, 0]));
    addSmoothMesh(shinNode, shinGeo, plateMat, { outline: 0.0038, outlineMat: olArmor });
    addSmoothMesh(shinNode, sphereGeo(0.056, 8, 6), pearlMid, { pos: [0, -0.478, 0.118], scale: [1.0, 0.52, 1.38], outline: 0.003, outlineMat: olArmor });
  }

  // 7. Baş: Arata çene yarım maskesi (+ II için boynuzlu alın tacı) / Kakuja kırkayak tacı & yarım maske
  const jawGeo = cachedGeo('ar_jaw_mask', () => curvedShellGeo(8, 5, (u, v) => {
    const nu = (u - 0.5) * 2;
    const ang = nu * 1.24;
    const y = -0.146 + v * 0.120;
    const wScale = 0.36 + 0.64 * Math.pow(v, 0.58);
    const rx = 0.106 * wScale + 0.007;
    const rz = 0.108 * wScale + 0.009;
    const ridge = (1 - Math.abs(nu)) * 0.014 * Math.sin(v * Math.PI * 0.85);
    return [Math.sin(ang) * rx, y, (1 - v) * 0.018 + Math.cos(ang) * rz + ridge];
  }, 0.007, [0, -0.08, 0]));
  const jawMat = toon({
    color: primary,
    map: getV32Texture(isKakuja ? 'kakuja_plate' : 'mask_arata_jaw'),
    emissive: energy,
    emissiveMap: getV32Texture(isKakuja ? 'kakuja_plate_em' : 'mask_arata_jaw_em'),
    emissiveIntensity: 1.65,
    rimColor: 0xffffff,
    rimStrength: 0.32,
    specStrength: 0.42,
  });
  addSmoothMesh(sockets.head, jawGeo, jawMat, { outline: 0.0030, outlineMat: olArmor });
  for (const s of [-1, 1]) {
    addSmoothMesh(sockets.head, cachedGeo('ar_vent', () => {
      const vg = new THREE.CylinderGeometry(0.022, 0.026, 0.018, 8);
      vg.rotateZ(Math.PI / 2);
      return vg;
    }), dark, { pos: [s * 0.072, -0.082, 0.068], rot: [0, s * -0.52, 0], outline: 0.002 });
  }

  if (isTier2 && !isKakuja) {
    // Arata II alın V-tacı
    for (const s of [-1, 1]) {
      addSmoothMesh(sockets.head, coneGeo(0.022, 0.18, 4), ruby, {
        pos: [s * 0.055, 0.145, 0.095],
        rot: [-0.35, 0, s * -0.52],
        outline: 0.002,
      });
    }
  } else if (isKakuja) {
    // Kakuja asimetrik yüz kırkayak tacı & Tam Kakuja ışık halkası
    for (const s of isTier2 ? [-1, 1] : [1]) {
      addSmoothMesh(sockets.head, coneGeo(0.028, isTier2 ? 0.24 : 0.16, 4), pearl, {
        pos: [s * 0.078, 0.135, 0.082],
        rot: [-0.25, 0, s * -0.48],
        outline: 0.0025,
        outlineMat: olMats.dark,
      });
    }
    if (isTier2) {
      const halo = new THREE.Mesh(torusGeo(0.34, 0.016, 5, 18), glow);
      halo.position.set(0, 1.72, -0.24);
      g.add(halo);
    }
  }

  const colorKey = `${type}_${tier}_${primary.toString(16)}_${energy.toString(16)}`;
  g.userData = { type, tier, colorKey, keepFaceVisible: true, sockets, ownedMaterials };
  return g;
}
