import * as THREE from '../three.js';
import { OUTFITS, QUINQUE_MAP } from '../config.js';
import {
  createToonMaterial,
  getV32Texture,
  createAnimeFaceTexture,
} from '../world/Textures.js';
import {
  cachedGeo,
  boxGeo,
  circleGeo,
  sphereGeo,
  loftRings,
  curvedShellGeo,
  hairStrandGeo,
  addSmoothMesh,
  getOutlineMats,
  shadeHex,
  sharedMat,
  disposeSubtree,
} from './GeometryCache.js';
import {
  buildKaguneMesh,
  animateKagune,
  buildBriefcaseMesh,
  buildQuinqueMesh,
  animateQuinque,
  buildMaskMesh,
  buildArmorMesh,
} from './KaguneQuinque.js';

function _resolveBodyMode(outfitId, faction) {
  if (outfitId === 'ward_drifter') return 'hoodie';
  if (outfitId === 'std_trench' || outfitId === 'special_coat' || outfitId === 'night_ops' || outfitId === 'aogiri_cloak') return 'trench';
  if (outfitId === 'night_suit' || outfitId === 'anteiku_waiter' || outfitId === 'tac_vest') return 'undersuit';
  return faction === 'ccg' ? 'trench' : 'hoodie';
}

function _buildHairStyleGeos(style) {
  const cap = cachedGeo('h_cap_base', () => loftRings([
    { y: -0.068, z: -0.028, rx: 0.102, rzF: 0.056, rzB: 0.102 },
    { y: -0.008, z: -0.018, rx: 0.118, rzF: 0.090, rzB: 0.120 },
    { y: 0.048, z: -0.008, rx: 0.126, rzF: 0.118, rzB: 0.130 },
    { y: 0.104, z: -0.008, rx: 0.116, rzF: 0.110, rzB: 0.124 },
    { y: 0.144, z: -0.006, rx: 0.078, rzF: 0.072, rzB: 0.086 },
    { y: 0.162, z: -0.003, rx: 0.016, rzF: 0.016, rzB: 0.016 },
  ], 14));

  const locks = [];
  const push = (id, pts, wr, wp, rd, opts = {}) => {
    locks.push({
      geo: cachedGeo(`hs_${style}_${id}`, () => hairStrandGeo(pts, wr, wp, rd, 5)),
      dark: !!opts.dark,
      inner: !!opts.inner,
    });
  };

  // Ortak ön kâkül & şakak tutamları
  const bangDrop = style === 'slick' ? 0.08 : style === 'bob' ? -0.004 : 0.020;
  const bangSweep = style === 'swept' ? 0.036 : style === 'slick' ? 0.0 : -0.008;
  if (style !== 'slick') {
    push('b0', [[0.004, 0.142, 0.062], [0.002 + bangSweep * 0.3, 0.114, 0.122], [-0.010 + bangSweep * 0.7, 0.068, 0.132], [-0.018 + bangSweep, bangDrop, 0.123]], 0.036, 0.044, 0.015, { inner: true });
    push('b1', [[-0.030, 0.140, 0.058], [-0.046 + bangSweep * 0.3, 0.108, 0.116], [-0.058 + bangSweep * 0.6, 0.064, 0.125], [-0.052 + bangSweep, bangDrop, 0.118]], 0.040, 0.048, 0.016, { inner: true });
    push('b2', [[0.036, 0.140, 0.056], [0.054 + bangSweep * 0.2, 0.106, 0.114], [0.066 + bangSweep * 0.5, 0.062, 0.124], [0.058 + bangSweep * 0.8, bangDrop - 0.004, 0.117]], 0.042, 0.050, 0.016, { inner: true });
    push('b3', [[-0.064, 0.132, 0.042], [-0.088, 0.094, 0.096], [-0.104, 0.042, 0.104], [-0.094, -0.014, 0.098]], 0.044, 0.052, 0.016);
    push('b4', [[0.068, 0.132, 0.040], [0.092, 0.094, 0.094], [0.106, 0.042, 0.102], [0.096, -0.012, 0.096]], 0.044, 0.052, 0.016);
    push('b5', [[0.022, 0.146, 0.072], [0.030 + bangSweep * 0.2, 0.122, 0.128], [0.028 + bangSweep * 0.4, 0.078, 0.137], [0.018 + bangSweep * 0.6, bangDrop + 0.014, 0.130]], 0.024, 0.030, 0.012, { inner: true });
  } else {
    // Geriye taranmış şık tepe dalgası
    for (const s of [-0.055, 0, 0.055]) {
      push(`sl_${s}`, [[s, 0.132, 0.078], [s * 1.05, 0.174, 0.028], [s * 1.1, 0.172, -0.058], [s * 1.15, 0.118, -0.142]], 0.056, 0.064, 0.018);
    }
  }

  // Yan çerçeve tutamları
  const sideLen = style === 'bob' ? -0.145 : style === 'slick' ? -0.032 : -0.082;
  for (const s of [-1, 1]) {
    push(`s1_${s}`, [[s * 0.082, 0.118, 0.015], [s * 0.122, 0.068, 0.052], [s * 0.128, -0.006, 0.056], [s * (style === 'bob' ? 0.116 : 0.104), sideLen, 0.048]], 0.046, 0.054, 0.017);
    push(`s2_${s}`, [[s * 0.090, 0.106, -0.020], [s * 0.132, 0.048, 0.008], [s * 0.136, -0.024, 0.010], [s * (style === 'bob' ? 0.124 : 0.112), sideLen - 0.014, 0.008]], 0.052, 0.058, 0.018, { dark: true });
    if (style === 'spiky') {
      push(`s3_${s}`, [[s * 0.080, 0.132, -0.005], [s * 0.138, 0.096, 0.020], [s * 0.162, 0.038, 0.012], [s * 0.150, -0.024, 0.000]], 0.044, 0.050, 0.016);
    }
  }

  // Tepe dikenleri (stilden stile belirgin siluet farkı)
  if (style === 'spiky') {
    push('c0', [[0.00, 0.144, -0.005], [-0.018, 0.184, 0.008], [-0.046, 0.202, -0.016], [-0.080, 0.204, -0.048]], 0.056, 0.064, 0.020);
    push('c1', [[0.020, 0.144, 0.000], [0.052, 0.182, -0.006], [0.086, 0.192, -0.032], [0.118, 0.182, -0.064]], 0.056, 0.064, 0.020);
    push('c2', [[-0.022, 0.142, -0.016], [-0.070, 0.176, -0.024], [-0.108, 0.178, -0.044], [-0.136, 0.154, -0.072]], 0.056, 0.064, 0.020);
    push('c3', [[0.00, 0.140, -0.028], [0.008, 0.172, -0.074], [0.014, 0.164, -0.128], [0.018, 0.122, -0.174]], 0.068, 0.076, 0.022);
    push('c4', [[0.040, 0.136, -0.038], [0.084, 0.156, -0.084], [0.126, 0.134, -0.132], [0.152, 0.084, -0.164]], 0.060, 0.068, 0.020);
    push('c5', [[-0.040, 0.136, -0.038], [-0.084, 0.156, -0.084], [-0.126, 0.134, -0.132], [-0.152, 0.084, -0.164]], 0.060, 0.068, 0.020);
    push('c6', [[0.00, 0.148, 0.032], [0.018, 0.178, 0.060], [0.044, 0.188, 0.092], [0.072, 0.170, 0.118]], 0.038, 0.044, 0.016, { inner: true });
  } else if (style === 'swept') {
    push('c0', [[-0.04, 0.146, 0.02], [0.01, 0.176, 0.00], [0.06, 0.178, -0.04], [0.11, 0.152, -0.09]], 0.056, 0.066, 0.020);
    push('c1', [[0.00, 0.144, -0.01], [0.04, 0.170, -0.05], [0.09, 0.158, -0.10], [0.13, 0.118, -0.14]], 0.060, 0.068, 0.020);
    push('c2', [[-0.05, 0.138, -0.02], [-0.08, 0.158, -0.06], [-0.10, 0.134, -0.11], [-0.11, 0.088, -0.14]], 0.056, 0.064, 0.018);
  }

  // Arka ense tutamları
  const backAngles = [-0.96, -0.58, -0.22, 0.14, 0.50, 0.88];
  const backDropBase = style === 'bob' ? -0.178 : style === 'slick' ? -0.082 : -0.126;
  backAngles.forEach((a, i) => {
    const sa = Math.sin(a), ca = Math.cos(a);
    const flare = style === 'spiky' ? (i % 2 === 0 ? 0.036 : 0.020) : 0.014;
    const drop = backDropBase - (i === 2 || i === 3 ? 0.020 : 0);
    push(`bk_${i}`, [
      [sa * 0.084, 0.090, -ca * 0.090],
      [sa * 0.128, 0.024, -ca * 0.134],
      [sa * (0.128 + flare * 0.4), -0.052, -ca * (0.132 + flare)],
      [sa * (0.108 + flare * 0.9), drop, -ca * (0.104 + flare * 1.4)],
    ], 0.064, 0.074, 0.021, { dark: i % 2 === 1 });
  });
  for (const a of [-0.46, 0, 0.46]) {
    const sa = Math.sin(a), ca = Math.cos(a);
    push(`bku_${a}`, [
      [sa * 0.064, 0.128, -ca * 0.074],
      [sa * 0.110, 0.088, -ca * 0.130],
      [sa * 0.140, 0.020, -ca * 0.160],
      [sa * 0.148, -0.044, -ca * 0.168],
    ], 0.068, 0.076, 0.022);
  }

  return { cap, locks };
}


// ==================== v3.3 Keyframe Animasyon Motoru ====================
const _TAU = Math.PI * 2;
function _wrapAngle(a) {
  return ((((a + Math.PI) % _TAU) + _TAU) % _TAU) - Math.PI;
}
function _ease(t, kind) {
  if (kind === 'in') return t * t;
  if (kind === 'out') { const k = 1 - t; return 1 - k * k * k; }
  if (kind === 'inOut') return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) * 0.5;
  return t;
}
const _NEUTRAL = {
  body: [0, 0, 0],
  bodyY: 0,
  torso: [0, 0, 0],
  head: [0, 0, 0],
  rArm: [0, 0, -0.10],
  rFore: -0.18,
  lArm: [0, 0, 0.10],
  lFore: -0.18,
  rLeg: [0, 0, 0],
  rShin: 0,
  lLeg: [0, 0, 0],
  lShin: 0,
  hand: [0, 0, 0],
  tailBack: 0.08,
};

export const ANIM_DURATIONS = {
  sword_1: 0.34,
  sword_2: 0.34,
  sword_3: 0.42,
  heavy_slam: 0.48,
  spin_360: 0.52,
  lance_1: 0.36,
  lance_2: 0.36,
  lance_3: 0.44,
  lance_skill: 0.52,
  narukami_bolt: 0.36,
  kajiri_shot: 0.34,
  kajiri_recoil: 0.52,
  kajiri_pad: 0.44,
  kajiri_barrage: 0.95,
  twin_1: 0.28,
  twin_2: 0.28,
  twin_3: 0.38,
  whip_1: 0.36,
  whip_2: 0.36,
  whip_3: 0.44,
  ranged_shot: 0.32,
  kagune_rinkaku_1: 0.34,
  kagune_rinkaku_2: 0.34,
  kagune_rinkaku_3: 0.42,
  kagune_rinkaku_skill: 0.54,
  kagune_ukaku_1: 0.30,
  kagune_ukaku_2: 0.30,
  kagune_ukaku_3: 0.38,
  kagune_ukaku_skill: 0.50,
  kagune_koukaku_skill: 0.52,
  kagune_bikaku_skill: 0.52,
  finisher: 0.68,
};

// Beklenti (anticipation) -> Patlama (snap) -> Takip (follow-through)
export const ANIM_CLIPS = {
  sword_1: [
    { t: 0.0, ease: 'in', p: { body: [0.08, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.8, -0.3, -0.25], rFore: -0.45, lArm: [-0.35, 0.2, 0.2], hand: [0.1, 0, -0.25] } },
    { t: 0.26, ease: 'out', p: { body: [0.14, -0.48, 0.04], torso: [0.06, -0.24, 0], head: [0, 0.45, 0], rArm: [-1.85, -0.68, -0.68], rFore: -0.65, lArm: [-0.72, -0.35, 0.32], hand: [0.22, -0.2, -0.45] } },
    { t: 0.52, ease: 'inOut', p: { body: [0.22, 0.52, -0.05], torso: [0.12, 0.26, 0], head: [0, -0.42, 0], rArm: [-1.05, 0.92, 0.28], rFore: -0.20, lArm: [0.32, 0.28, 0.42], hand: [0.35, 0.28, 0.35] } },
    { t: 1.0, ease: 'linear', p: { body: [0.06, 0.08, 0], torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.25, 0.12, -0.10], rFore: -0.22, lArm: [0, 0, 0.10], hand: [0, 0, 0] } },
  ],
  sword_2: [
    { t: 0.0, ease: 'in', p: { body: [0.14, 0.38, -0.03], torso: [0.06, 0.18, 0], head: [0, -0.32, 0], rArm: [-1.05, 0.78, 0.24], rFore: -0.32, lArm: [0.18, 0.2, 0.32], hand: [0.25, 0.2, 0.3] } },
    { t: 0.24, ease: 'out', p: { body: [0.16, 0.54, -0.04], torso: [0.08, 0.26, 0], head: [0, -0.46, 0], rArm: [-0.95, 1.02, 0.36], rFore: -0.58, lArm: [0.35, 0.32, 0.38], hand: [0.28, 0.32, 0.48] } },
    { t: 0.52, ease: 'inOut', p: { body: [0.20, -0.54, 0.05], torso: [0.10, -0.26, 0], head: [0, 0.46, 0], rArm: [-1.72, -0.78, -0.62], rFore: -0.18, lArm: [-0.75, -0.35, 0.28], hand: [0.18, -0.26, -0.42] } },
    { t: 1.0, ease: 'linear', p: { body: [0.06, -0.06, 0], torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.22, -0.08, -0.10], rFore: -0.22, lArm: [0, 0, 0.10], hand: [0, 0, 0] } },
  ],
  sword_3: [
    { t: 0.0, ease: 'in', p: { body: [0.04, -0.28, 0], bodyY: 0, torso: [-0.08, -0.14, 0], head: [0, 0.22, 0], rArm: [-1.45, -0.25, -0.32], rFore: -0.42, lArm: [-0.85, 0, 0.28], hand: [0, 0, 0], rLeg: [0.22, 0, -0.08], rShin: 0.25, lLeg: [-0.24, 0, 0.08], lShin: 0.20 } },
    { t: 0.28, ease: 'out', p: { body: [-0.14, -0.34, 0], bodyY: 0.22, torso: [-0.20, -0.18, 0], head: [0.12, 0.28, 0], rArm: [-2.55, 0.08, -0.18], rFore: -0.48, lArm: [-1.55, -0.22, 0.26], hand: [-0.15, 0, -0.12], rLeg: [0.35, 0, -0.10], rShin: 0.42, lLeg: [-0.36, 0, 0.10], lShin: 0.28 } },
    { t: 0.56, ease: 'inOut', p: { body: [0.36, 0.42, -0.04], bodyY: -0.08, torso: [0.22, 0.24, 0], head: [-0.18, -0.34, 0], rArm: [-0.52, 0.56, 0.14], rFore: -0.14, lArm: [0.46, 0.28, 0.42], hand: [0.42, 0.12, 0.18], rLeg: [-0.46, 0, -0.12], rShin: 0.36, lLeg: [0.44, 0, 0.12], lShin: 0.22 } },
    { t: 1.0, ease: 'linear', p: { body: [0.06, 0, 0], bodyY: 0, torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.20, 0, -0.10], rFore: -0.20, lArm: [0, 0, 0.10], hand: [0, 0, 0], rLeg: [0, 0, 0], rShin: 0, lLeg: [0, 0, 0], lShin: 0 } },
  ],
  heavy_slam: [
    { t: 0.0, ease: 'in', p: { body: [0.12, 0, 0], bodyY: -0.04, torso: [0.05, 0, 0], head: [0, 0, 0], rArm: [-1.1, 0, -0.28], rFore: -0.5, lArm: [-1.0, 0, 0.28], lFore: -0.5, hand: [0, 0, 0], rLeg: [0.2, 0, -0.14], rShin: 0.32, lLeg: [-0.22, 0, 0.14], lShin: 0.32, tailBack: 0.16 } },
    { t: 0.34, ease: 'out', p: { body: [-0.22, -0.22, 0], bodyY: 0.34, torso: [-0.28, -0.16, 0], head: [0.16, 0.18, 0], rArm: [-2.68, 0.14, -0.16], rFore: -0.36, lArm: [-2.42, -0.18, 0.18], lFore: -0.42, hand: [-0.2, 0, 0], rLeg: [0.42, 0, -0.16], rShin: 0.56, lLeg: [-0.45, 0, 0.16], lShin: 0.44, tailBack: 0.38 } },
    { t: 0.58, ease: 'inOut', p: { body: [0.46, 0.26, 0], bodyY: -0.18, torso: [0.30, 0.18, 0], head: [-0.24, -0.20, 0], rArm: [-0.36, 0.34, 0.08], rFore: -0.12, lArm: [0.38, 0.22, 0.46], lFore: -0.28, hand: [0.55, 0, 0.1], rLeg: [-0.56, 0, -0.18], rShin: 0.62, lLeg: [0.54, 0, 0.18], lShin: 0.36, tailBack: 0.55 } },
    { t: 1.0, ease: 'linear', p: { body: [0.06, 0, 0], bodyY: 0, torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.15, 0, -0.10], rFore: -0.18, lArm: [0, 0, 0.10], lFore: -0.18, hand: [0, 0, 0], rLeg: [0, 0, 0], rShin: 0, lLeg: [0, 0, 0], lShin: 0, tailBack: 0.10 } },
  ],
  spin_360: [
    { t: 0.0, ease: 'in', p: { body: [0.12, 0, 0], bodyY: 0, torso: [0.08, 0, 0], rArm: [-1.1, -0.5, -0.75], rFore: -0.35, lArm: [-0.6, 0.3, 0.65], hand: [0.25, 0, -0.4], rLeg: [-0.2, 0, -0.18], rShin: 0.28, lLeg: [0.22, 0, 0.18], lShin: 0.28, tailBack: 0.22 } },
    { t: 0.20, ease: 'out', p: { body: [0.20, -0.62, 0.06], bodyY: -0.06, torso: [0.14, -0.24, 0], rArm: [-1.32, -0.95, -1.18], rFore: -0.18, lArm: [-0.82, -0.25, 0.95], hand: [0.35, 0, -0.65], rLeg: [-0.28, 0, -0.22], rShin: 0.36, lLeg: [0.28, 0, 0.22], lShin: 0.36, tailBack: 0.42 } },
    { t: 0.68, ease: 'inOut', p: { body: [0.22, _TAU + 0.12, -0.06], bodyY: 0.06, torso: [0.16, 0.24, 0], rArm: [-1.42, 0.68, -1.25], rFore: -0.14, lArm: [-0.72, 0.45, 1.05], hand: [0.38, 0, 0.45], rLeg: [-0.32, 0, -0.20], rShin: 0.28, lLeg: [0.32, 0, 0.20], lShin: 0.28, tailBack: 0.62 } },
    { t: 1.0, ease: 'linear', p: { body: [0.08, _TAU, 0], bodyY: 0, torso: [0, 0, 0], rArm: [-0.2, 0, -0.10], rFore: -0.18, lArm: [0, 0, 0.10], hand: [0, 0, 0], rLeg: [0, 0, 0], rShin: 0, lLeg: [0, 0, 0], lShin: 0, tailBack: 0.12 } },
  ],
  lance_1: [
    { t: 0.0, ease: 'in', p: { body: [0.10, -0.22, 0], torso: [0.04, -0.12, 0], head: [0, 0.18, 0], rArm: [-0.4, -0.2, -0.22], rFore: -0.78, lArm: [-0.85, -0.18, 0.18], hand: [0.55, 0, 0] } },
    { t: 0.28, ease: 'out', p: { body: [0.06, -0.58, 0], torso: [0.0, -0.26, 0], head: [0, 0.52, 0], rArm: [0.42, -0.35, -0.35], rFore: -1.18, lArm: [-1.18, -0.32, 0.22], hand: [0.45, 0, 0] } },
    { t: 0.52, ease: 'inOut', p: { body: [0.32, 0.26, 0], torso: [0.18, 0.20, 0], head: [-0.14, -0.24, 0], rArm: [-1.42, 0.18, -0.14], rFore: -0.08, lArm: [0.55, 0.22, 0.42], hand: [0.85, 0, 0] } },
    { t: 1.0, ease: 'linear', p: { body: [0.06, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.22, 0, -0.10], rFore: -0.22, lArm: [0, 0, 0.10], hand: [0, 0, 0] } },
  ],
  lance_2: [
    { t: 0.0, ease: 'in', p: { body: [0.14, 0.12, 0], torso: [0.06, 0.08, 0], head: [0, -0.1, 0], rArm: [-0.95, 0.1, -0.24], rFore: -0.52, lArm: [-0.6, 0, 0.28], hand: [0.55, 0, 0] } },
    { t: 0.26, ease: 'out', p: { body: [0.10, -0.52, 0], torso: [0.04, -0.24, 0], head: [0, 0.46, 0], rArm: [-0.65, -0.68, -0.62], rFore: -0.82, lArm: [-0.95, -0.22, 0.25], hand: [0.52, 0, -0.35] } },
    { t: 0.52, ease: 'inOut', p: { body: [0.28, 0.42, 0], torso: [0.16, 0.24, 0], head: [-0.12, -0.36, 0], rArm: [-1.32, 0.72, 0.12], rFore: -0.12, lArm: [0.42, 0.24, 0.42], hand: [0.68, 0, 0.35] } },
    { t: 1.0, ease: 'linear', p: { body: [0.06, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.2, 0, -0.10], rFore: -0.20, lArm: [0, 0, 0.10], hand: [0, 0, 0] } },
  ],
  lance_3: [
    { t: 0.0, ease: 'in', p: { body: [0.08, -0.3, 0], bodyY: 0, torso: [0, -0.14, 0], head: [0, 0.28, 0], rArm: [0.15, -0.25, -0.32], rFore: -0.95, lArm: [-1.0, -0.2, 0.25], hand: [0.5, 0, 0], rLeg: [0.3, 0, -0.14], rShin: 0.32, lLeg: [-0.3, 0, 0.14], lShin: 0.34 } },
    { t: 0.30, ease: 'out', p: { body: [0.14, -0.72, 0], bodyY: -0.10, torso: [0.08, -0.30, 0], head: [0, 0.64, 0], rArm: [0.58, -0.38, -0.38], rFore: -1.32, lArm: [-1.35, -0.34, 0.26], hand: [0.45, 0, 0], rLeg: [0.48, 0, -0.18], rShin: 0.48, lLeg: [-0.48, 0, 0.18], lShin: 0.48 } },
    { t: 0.56, ease: 'inOut', p: { body: [0.48, 0.36, 0], bodyY: -0.12, torso: [0.26, 0.24, 0], head: [-0.26, -0.32, 0], rArm: [-1.62, 0.22, -0.08], rFore: -0.04, lArm: [0.78, 0.28, 0.46], hand: [1.02, 0, 0], rLeg: [-0.58, 0, -0.14], rShin: 0.42, lLeg: [0.62, 0, 0.14], lShin: 0.20 } },
    { t: 1.0, ease: 'linear', p: { body: [0.06, 0, 0], bodyY: 0, torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.18, 0, -0.10], rFore: -0.18, lArm: [0, 0, 0.10], hand: [0, 0, 0], rLeg: [0, 0, 0], rShin: 0, lLeg: [0, 0, 0], lShin: 0 } },
  ],
  lance_skill: [
    { t: 0.0, ease: 'in', p: { body: [0.10, -0.4, 0], bodyY: -0.06, torso: [0.06, -0.2, 0], head: [0, 0.36, 0], rArm: [0.35, -0.3, -0.36], rFore: -1.1, lArm: [-1.2, -0.2, 0.24], hand: [0.55, 0, 0], rLeg: [0.42, 0, -0.16], rShin: 0.45, lLeg: [-0.42, 0, 0.16], lShin: 0.45, tailBack: 0.24 } },
    { t: 0.34, ease: 'out', p: { body: [0.16, -0.78, 0], bodyY: -0.16, torso: [0.10, -0.32, 0], head: [-0.08, 0.70, 0], rArm: [0.68, -0.42, -0.40], rFore: -1.36, lArm: [-1.42, -0.32, 0.28], hand: [0.42, 0, 0], rLeg: [0.58, 0, -0.20], rShin: 0.62, lLeg: [-0.56, 0, 0.20], lShin: 0.56, tailBack: 0.38 } },
    { t: 0.58, ease: 'inOut', p: { body: [0.52, 0.38, 0], bodyY: -0.10, torso: [0.28, 0.26, 0], head: [-0.30, -0.34, 0], rArm: [-1.66, 0.24, -0.06], rFore: -0.04, lArm: [0.85, 0.30, 0.52], hand: [1.08, 0, 0], rLeg: [-0.64, 0, -0.16], rShin: 0.44, lLeg: [0.68, 0, 0.16], lShin: 0.18, tailBack: 0.58 } },
    { t: 1.0, ease: 'linear', p: { body: [0.06, 0, 0], bodyY: 0, torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.18, 0, -0.10], rFore: -0.18, lArm: [0, 0, 0.10], hand: [0, 0, 0], rLeg: [0, 0, 0], rShin: 0, lLeg: [0, 0, 0], lShin: 0, tailBack: 0.12 } },
  ],
  narukami_bolt: [
    { t: 0.0, ease: 'in', p: { body: [0.04, -0.24, 0], torso: [0, -0.12, 0], head: [0, 0.22, 0], rArm: [-0.95, -0.35, -0.35], rFore: -0.65, lArm: [-0.55, 0.1, 0.28], hand: [0.45, 0, 0] } },
    { t: 0.22, ease: 'out', p: { body: [-0.08, -0.46, 0], torso: [-0.08, -0.22, 0], head: [0.06, 0.42, 0], rArm: [-1.35, -0.48, -0.48], rFore: -0.92, lArm: [-1.05, -0.15, 0.34], hand: [0.55, 0, -0.18] } },
    { t: 0.46, ease: 'inOut', p: { body: [0.18, 0.24, 0], torso: [0.10, 0.16, 0], head: [-0.10, -0.20, 0], rArm: [-1.52, 0.08, -0.08], rFore: -0.06, lArm: [0.35, 0.25, 0.52], hand: [1.18, 0, 0] } },
    { t: 1.0, ease: 'linear', p: { body: [0.04, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.25, 0, -0.10], rFore: -0.18, lArm: [0, 0, 0.10], hand: [0, 0, 0] } },
  ],
  // Kajiri (-Y ekseni önkol boyunca: rArm.x = -1.52 öne nişan alır)
  kajiri_shot: [
    { t: 0.0, ease: 'in', p: { body: [0.06, -0.18, 0], torso: [0.04, -0.10, 0], head: [0, 0.16, 0], rArm: [-1.15, 0.05, -0.18], rFore: -0.24, lArm: [-0.55, 0.15, 0.30], lFore: -0.42 } },
    { t: 0.22, ease: 'out', p: { body: [0.12, -0.24, 0], torso: [0.06, -0.12, 0], head: [-0.04, 0.22, 0], rArm: [-1.54, 0.14, -0.12], rFore: -0.04, lArm: [-0.88, -0.35, 0.22], lFore: -0.58 } },
    { t: 0.44, ease: 'inOut', p: { body: [-0.08, -0.34, 0.03], torso: [-0.10, -0.18, 0], head: [0.06, 0.30, 0], rArm: [-1.74, 0.06, -0.16], rFore: -0.22, lArm: [0.18, 0.22, 0.44], lFore: -0.36 } },
    { t: 1.0, ease: 'linear', p: { body: [0.04, -0.04, 0], torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.35, 0, -0.10], rFore: -0.18, lArm: [0, 0, 0.10], lFore: -0.18 } },
  ],
  kajiri_recoil: [
    { t: 0.0, ease: 'in', p: { body: [0.18, -0.28, 0], bodyY: -0.06, torso: [0.10, -0.14, 0], head: [-0.08, 0.24, 0], rArm: [-1.45, 0.14, -0.12], rFore: -0.08, lArm: [-0.95, -0.38, 0.18], lFore: -0.62, rLeg: [0.36, 0, -0.16], rShin: 0.42, lLeg: [-0.38, 0, 0.16], lShin: 0.34, tailBack: 0.22 } },
    { t: 0.24, ease: 'out', p: { body: [0.24, -0.22, 0], bodyY: -0.10, torso: [0.14, -0.10, 0], head: [-0.10, 0.18, 0], rArm: [-1.56, 0.16, -0.10], rFore: -0.04, lArm: [-1.10, -0.45, 0.12], lFore: -0.52, rLeg: [0.44, 0, -0.18], rShin: 0.48, lLeg: [-0.44, 0, 0.18], lShin: 0.38, tailBack: 0.30 } },
    { t: 0.56, ease: 'inOut', p: { body: [-0.32, -0.42, 0.05], bodyY: 0.16, torso: [-0.22, -0.20, 0], head: [0.22, 0.36, 0], rArm: [-1.92, -0.05, -0.24], rFore: -0.30, lArm: [0.42, 0.28, 0.58], lFore: -0.26, rLeg: [-0.42, 0, -0.18], rShin: 0.28, lLeg: [0.46, 0, 0.18], lShin: 0.52, tailBack: 0.52 } },
    { t: 1.0, ease: 'linear', p: { body: [0.06, 0, 0], bodyY: 0, torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.35, 0, -0.10], rFore: -0.18, lArm: [0, 0, 0.10], lFore: -0.18, rLeg: [0, 0, 0], rShin: 0, lLeg: [0, 0, 0], lShin: 0, tailBack: 0.12 } },
  ],
  kajiri_pad: [
    { t: 0.0, ease: 'in', p: { body: [0.08, -0.14, 0], bodyY: 0, torso: [0.04, -0.08, 0], head: [0, 0.12, 0], rArm: [-0.95, 0, -0.16], rFore: -0.25, lArm: [-0.4, 0.1, 0.25], rLeg: [0.2, 0, -0.12], rShin: 0.22, lLeg: [-0.2, 0, 0.12], lShin: 0.22 } },
    { t: 0.32, ease: 'out', p: { body: [0.34, -0.24, 0], bodyY: -0.16, torso: [0.20, -0.12, 0], head: [-0.14, 0.20, 0], rArm: [-1.05, 0.12, -0.14], rFore: -0.10, lArm: [0.32, 0.22, 0.44], rLeg: [0.42, 0, -0.16], rShin: 0.56, lLeg: [-0.46, 0, 0.16], lShin: 0.48 } },
    { t: 0.62, ease: 'inOut', p: { body: [0.16, -0.12, 0], bodyY: -0.06, torso: [0.08, -0.06, 0], head: [-0.06, 0.10, 0], rArm: [-1.32, 0.08, -0.14], rFore: -0.08, lArm: [0.12, 0.12, 0.32], rLeg: [0.24, 0, -0.12], rShin: 0.28, lLeg: [-0.26, 0, 0.12], lShin: 0.24 } },
    { t: 1.0, ease: 'linear', p: { body: [0.04, 0, 0], bodyY: 0, torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.30, 0, -0.10], rFore: -0.18, lArm: [0, 0, 0.10], rLeg: [0, 0, 0], rShin: 0, lLeg: [0, 0, 0], lShin: 0 } },
  ],
  kajiri_barrage: [
    { t: 0.0, ease: 'out', p: { body: [0.16, -0.26, 0], bodyY: -0.08, torso: [0.08, -0.14, 0], head: [-0.08, 0.22, 0], rArm: [-1.42, 0.14, -0.12], rFore: -0.10, lArm: [-0.95, -0.38, 0.20], lFore: -0.58, rLeg: [0.38, 0, -0.18], rShin: 0.42, lLeg: [-0.40, 0, 0.18], lShin: 0.36, tailBack: 0.24 } },
    { t: 0.14, ease: 'linear', p: { body: [0.22, -0.32, 0], bodyY: -0.14, torso: [0.12, -0.16, 0], head: [-0.10, 0.28, 0], rArm: [-1.54, 0.16, -0.10], rFore: -0.04, lArm: [-1.06, -0.46, 0.14], lFore: -0.62, rLeg: [0.46, 0, -0.22], rShin: 0.50, lLeg: [-0.48, 0, 0.22], lShin: 0.42, tailBack: 0.36 } },
    { t: 0.86, ease: 'inOut', p: { body: [0.20, -0.32, 0], bodyY: -0.14, torso: [0.10, -0.16, 0], head: [-0.10, 0.28, 0], rArm: [-1.54, 0.16, -0.10], rFore: -0.04, lArm: [-1.06, -0.46, 0.14], lFore: -0.62, rLeg: [0.46, 0, -0.22], rShin: 0.50, lLeg: [-0.48, 0, 0.22], lShin: 0.42, tailBack: 0.36 } },
    { t: 1.0, ease: 'linear', p: { body: [0.04, 0, 0], bodyY: 0, torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.32, 0, -0.10], rFore: -0.18, lArm: [0, 0, 0.10], lFore: -0.18, rLeg: [0, 0, 0], rShin: 0, lLeg: [0, 0, 0], lShin: 0, tailBack: 0.10 } },
  ],
  twin_1: [
    { t: 0.0, ease: 'in', p: { body: [0.14, -0.32, 0], torso: [0.08, -0.16, 0], head: [0, 0.28, 0], rArm: [-1.1, -0.6, -0.55], rFore: -0.45, lArm: [-0.6, 0.4, 0.45], lFore: -0.6 } },
    { t: 0.28, ease: 'out', p: { body: [0.22, -0.48, 0], torso: [0.12, -0.22, 0], head: [0, 0.42, 0], rArm: [-1.55, -0.82, -0.78], rFore: -0.55, lArm: [-0.4, 0.55, 0.62], lFore: -0.72 } },
    { t: 0.56, ease: 'inOut', p: { body: [0.28, 0.46, 0], torso: [0.16, 0.24, 0], head: [0, -0.40, 0], rArm: [-1.05, 0.92, 0.28], rFore: -0.22, lArm: [-0.95, 0.25, 0.48], lFore: -0.45 } },
    { t: 1.0, ease: 'linear', p: { body: [0.08, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.2, 0, -0.10], rFore: -0.20, lArm: [-0.2, 0, 0.10], lFore: -0.20 } },
  ],
  twin_2: [
    { t: 0.0, ease: 'in', p: { body: [0.14, 0.32, 0], torso: [0.08, 0.16, 0], head: [0, -0.28, 0], rArm: [-0.6, -0.4, -0.45], rFore: -0.6, lArm: [-1.1, 0.6, 0.55], lFore: -0.45 } },
    { t: 0.28, ease: 'out', p: { body: [0.22, 0.48, 0], torso: [0.12, 0.22, 0], head: [0, -0.42, 0], rArm: [-0.4, -0.55, -0.62], rFore: -0.72, lArm: [-1.55, 0.82, 0.78], lFore: -0.55 } },
    { t: 0.56, ease: 'inOut', p: { body: [0.28, -0.46, 0], torso: [0.16, -0.24, 0], head: [0, 0.40, 0], rArm: [-0.95, -0.25, -0.48], rFore: -0.45, lArm: [-1.05, -0.92, -0.28], lFore: -0.22 } },
    { t: 1.0, ease: 'linear', p: { body: [0.08, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.2, 0, -0.10], rFore: -0.20, lArm: [-0.2, 0, 0.10], lFore: -0.20 } },
  ],
  twin_3: [
    { t: 0.0, ease: 'in', p: { body: [0.16, 0, 0], bodyY: 0, torso: [0.10, 0, 0], rArm: [-1.25, 0.72, 0.36], rFore: -0.65, lArm: [-1.25, -0.72, -0.36], lFore: -0.65 } },
    { t: 0.28, ease: 'out', p: { body: [0.28, 0, 0], bodyY: -0.10, torso: [0.18, 0, 0], rArm: [-1.45, 0.96, 0.44], rFore: -0.82, lArm: [-1.45, -0.96, -0.44], lFore: -0.82 } },
    { t: 0.56, ease: 'inOut', p: { body: [0.12, 0, 0], bodyY: 0.08, torso: [-0.08, 0, 0], rArm: [-1.20, -0.92, -1.05], rFore: -0.16, lArm: [-1.20, 0.92, 1.05], lFore: -0.16 } },
    { t: 1.0, ease: 'linear', p: { body: [0.06, 0, 0], bodyY: 0, torso: [0, 0, 0], rArm: [-0.2, 0, -0.10], rFore: -0.20, lArm: [-0.2, 0, 0.10], lFore: -0.20 } },
  ],
  whip_1: [
    { t: 0.0, ease: 'in', p: { body: [0.06, -0.28, 0], torso: [0, -0.14, 0], head: [0, 0.24, 0], rArm: [-0.8, -0.45, -0.55], rFore: -0.55, lArm: [-0.3, 0.2, 0.35] } },
    { t: 0.26, ease: 'out', p: { body: [0.10, -0.64, 0.06], torso: [0.04, -0.28, 0], head: [0, 0.56, 0], rArm: [-1.25, -1.05, -0.95], rFore: -0.45, lArm: [-0.65, -0.25, 0.48] } },
    { t: 0.52, ease: 'inOut', p: { body: [0.22, 0.56, -0.06], torso: [0.14, 0.26, 0], head: [0, -0.48, 0], rArm: [-1.38, 0.88, -0.22], rFore: -0.10, lArm: [0.42, 0.32, 0.62] } },
    { t: 1.0, ease: 'linear', p: { body: [0.04, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.2, 0, -0.10], rFore: -0.18, lArm: [0, 0, 0.10] } },
  ],
  whip_2: [
    { t: 0.0, ease: 'in', p: { body: [0.10, 0.38, -0.04], torso: [0.06, 0.18, 0], head: [0, -0.32, 0], rArm: [-1.1, 0.72, 0.20], rFore: -0.42, lArm: [0.2, 0.25, 0.45] } },
    { t: 0.26, ease: 'out', p: { body: [0.14, 0.62, -0.06], torso: [0.08, 0.28, 0], head: [0, -0.54, 0], rArm: [-0.95, 1.08, 0.36], rFore: -0.62, lArm: [0.42, 0.36, 0.55] } },
    { t: 0.52, ease: 'inOut', p: { body: [0.18, -0.58, 0.06], torso: [0.10, -0.26, 0], head: [0, 0.50, 0], rArm: [-1.52, -0.98, -0.92], rFore: -0.10, lArm: [-0.72, -0.28, 0.48] } },
    { t: 1.0, ease: 'linear', p: { body: [0.04, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.2, 0, -0.10], rFore: -0.18, lArm: [0, 0, 0.10] } },
  ],
  whip_3: [
    { t: 0.0, ease: 'in', p: { body: [-0.04, -0.22, 0], bodyY: 0, torso: [-0.08, -0.12, 0], head: [0, 0.20, 0], rArm: [-1.75, -0.35, -0.55], rFore: -0.45, lArm: [-0.85, 0, 0.48], tailBack: 0.20 } },
    { t: 0.30, ease: 'out', p: { body: [-0.20, -0.38, 0], bodyY: 0.16, torso: [-0.22, -0.20, 0], head: [0.14, 0.32, 0], rArm: [-2.62, -0.22, -0.42], rFore: -0.32, lArm: [-1.35, 0.15, 0.65], tailBack: 0.36 } },
    { t: 0.54, ease: 'inOut', p: { body: [0.36, 0.44, 0], bodyY: -0.10, torso: [0.24, 0.24, 0], head: [-0.20, -0.36, 0], rArm: [-0.62, 0.62, -0.15], rFore: -0.08, lArm: [0.55, 0.32, 0.68], tailBack: 0.54 } },
    { t: 1.0, ease: 'linear', p: { body: [0.04, 0, 0], bodyY: 0, torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.2, 0, -0.10], rFore: -0.18, lArm: [0, 0, 0.10], tailBack: 0.10 } },
  ],
  ranged_shot: [
    { t: 0.0, ease: 'in', p: { body: [0.06, -0.24, 0], torso: [0, -0.12, 0], head: [0, 0.22, 0], rArm: [-0.65, 0.12, -0.18], rFore: -0.82, lArm: [-0.85, -0.42, 0.18], lFore: -0.78, hand: [1.15, 0, 0] } },
    { t: 0.22, ease: 'out', p: { body: [0.10, -0.30, 0], torso: [0.04, -0.14, 0], head: [0, 0.28, 0], rArm: [-0.78, 0.18, -0.16], rFore: -0.72, lArm: [-1.05, -0.52, 0.14], lFore: -0.68, hand: [1.38, 0, 0] } },
    { t: 0.46, ease: 'inOut', p: { body: [-0.06, -0.34, 0], torso: [-0.08, -0.16, 0], head: [0.05, 0.30, 0], rArm: [-0.95, 0.14, -0.18], rFore: -0.92, lArm: [-1.18, -0.48, 0.16], lFore: -0.82, hand: [1.15, 0, 0] } },
    { t: 1.0, ease: 'linear', p: { body: [0.04, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.2, 0, -0.10], rFore: -0.18, lArm: [0, 0, 0.10], lFore: -0.18, hand: [0, 0, 0] } },
  ],
  kagune_rinkaku_1: [
    { t: 0.0, ease: 'in', p: { body: [0.16, -0.18, 0], torso: [0.08, -0.10, 0], head: [-0.06, 0.16, 0], rArm: [-0.85, -0.35, -0.45], rFore: -0.65, lArm: [-0.45, 0.2, 0.45], lFore: -0.55 } },
    { t: 0.26, ease: 'out', p: { body: [0.22, -0.42, 0], torso: [0.12, -0.22, 0], head: [-0.08, 0.38, 0], rArm: [-1.35, -0.65, -0.72], rFore: -0.78, lArm: [-0.35, 0.35, 0.62], lFore: -0.65 } },
    { t: 0.54, ease: 'inOut', p: { body: [0.34, 0.42, 0], torso: [0.20, 0.24, 0], head: [-0.18, -0.36, 0], rArm: [-1.12, 0.82, 0.25], rFore: -0.25, lArm: [0.45, 0.28, 0.55], lFore: -0.35 } },
    { t: 1.0, ease: 'linear', p: { body: [0.10, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.2, 0, -0.10], rFore: -0.18, lArm: [-0.2, 0, 0.10], lFore: -0.18 } },
  ],
  kagune_rinkaku_2: [
    { t: 0.0, ease: 'in', p: { body: [0.16, 0.22, 0], torso: [0.08, 0.12, 0], head: [-0.06, -0.18, 0], rArm: [-0.45, -0.2, -0.45], rFore: -0.55, lArm: [-0.85, 0.35, 0.45], lFore: -0.65 } },
    { t: 0.26, ease: 'out', p: { body: [0.22, 0.44, 0], torso: [0.12, 0.22, 0], head: [-0.08, -0.38, 0], rArm: [-0.35, -0.35, -0.62], rFore: -0.65, lArm: [-1.35, 0.65, 0.72], lFore: -0.78 } },
    { t: 0.54, ease: 'inOut', p: { body: [0.34, -0.42, 0], torso: [0.20, -0.24, 0], head: [-0.18, 0.36, 0], rArm: [0.45, -0.28, -0.55], rFore: -0.35, lArm: [-1.12, -0.82, -0.25], lFore: -0.25 } },
    { t: 1.0, ease: 'linear', p: { body: [0.10, 0, 0], torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.2, 0, -0.10], rFore: -0.18, lArm: [-0.2, 0, 0.10], lFore: -0.18 } },
  ],
  kagune_rinkaku_3: [
    { t: 0.0, ease: 'in', p: { body: [0.10, 0, 0], bodyY: 0, torso: [-0.06, 0, 0], rArm: [-1.05, 0.25, -0.45], rFore: -0.68, lArm: [-1.05, -0.25, 0.45], lFore: -0.68 } },
    { t: 0.28, ease: 'out', p: { body: [-0.16, 0, 0], bodyY: 0.14, torso: [-0.22, 0, 0], rArm: [-1.42, -0.52, -0.98], rFore: -0.55, lArm: [-1.42, 0.52, 0.98], lFore: -0.55 } },
    { t: 0.56, ease: 'inOut', p: { body: [0.42, 0, 0], bodyY: -0.10, torso: [0.28, 0, 0], rArm: [-1.05, 0.78, 0.22], rFore: -0.28, lArm: [-1.05, -0.78, -0.22], lFore: -0.28 } },
    { t: 1.0, ease: 'linear', p: { body: [0.10, 0, 0], bodyY: 0, torso: [0, 0, 0], rArm: [-0.2, 0, -0.10], rFore: -0.18, lArm: [-0.2, 0, 0.10], lFore: -0.18 } },
  ],
  kagune_rinkaku_skill: [
    { t: 0.0, ease: 'in', p: { body: [0.18, 0, 0], bodyY: -0.08, torso: [0.12, 0, 0], head: [-0.10, 0, 0], rArm: [-0.95, 0.52, -0.35], rFore: -0.82, lArm: [-0.95, -0.52, 0.35], lFore: -0.82, rLeg: [0.34, 0, -0.16], rShin: 0.44, lLeg: [-0.34, 0, 0.16], lShin: 0.44, tailBack: 0.22 } },
    { t: 0.30, ease: 'out', p: { body: [-0.28, 0, 0], bodyY: 0.24, torso: [-0.30, 0, 0], head: [-0.24, 0, 0], rArm: [-1.58, -0.68, -1.24], rFore: -0.45, lArm: [-1.58, 0.68, 1.24], lFore: -0.45, rLeg: [0.42, 0, -0.20], rShin: 0.52, lLeg: [-0.42, 0, 0.20], lShin: 0.52, tailBack: 0.42 } },
    { t: 0.56, ease: 'inOut', p: { body: [0.46, 0, 0], bodyY: -0.16, torso: [0.32, 0, 0], head: [-0.22, 0, 0], rArm: [-1.18, 0.58, 0.12], rFore: -0.32, lArm: [-1.18, -0.58, -0.12], lFore: -0.32, rLeg: [-0.52, 0, -0.20], rShin: 0.56, lLeg: [0.52, 0, 0.20], lShin: 0.34, tailBack: 0.62 } },
    { t: 1.0, ease: 'linear', p: { body: [0.08, 0, 0], bodyY: 0, torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.2, 0, -0.10], rFore: -0.18, lArm: [-0.2, 0, 0.10], lFore: -0.18, rLeg: [0, 0, 0], rShin: 0, lLeg: [0, 0, 0], lShin: 0, tailBack: 0.12 } },
  ],
  kagune_ukaku_1: [
    { t: 0.0, ease: 'in', p: { body: [0.22, -0.22, 0], torso: [0.12, -0.12, 0], rArm: [-0.8, -0.5, -0.55], rFore: -0.45, lArm: [0.3, 0.2, 0.55] } },
    { t: 0.24, ease: 'out', p: { body: [0.28, -0.44, 0], torso: [0.14, -0.20, 0], rArm: [-1.35, -0.78, -0.82], rFore: -0.62, lArm: [0.55, 0.25, 0.68] } },
    { t: 0.52, ease: 'inOut', p: { body: [0.34, 0.42, 0], torso: [0.18, 0.22, 0], rArm: [-1.15, 0.85, 0.25], rFore: -0.18, lArm: [-0.55, -0.2, 0.42] } },
    { t: 1.0, ease: 'linear', p: { body: [0.10, 0, 0], torso: [0, 0, 0], rArm: [-0.2, 0, -0.10], rFore: -0.18, lArm: [0, 0, 0.10] } },
  ],
  kagune_ukaku_2: [
    { t: 0.0, ease: 'in', p: { body: [0.22, 0.24, 0], torso: [0.12, 0.12, 0], rArm: [0.3, -0.2, -0.55], lArm: [-0.8, 0.5, 0.55], lFore: -0.45 } },
    { t: 0.24, ease: 'out', p: { body: [0.28, 0.44, 0], torso: [0.14, 0.20, 0], rArm: [0.55, -0.25, -0.68], lArm: [-1.35, 0.78, 0.82], lFore: -0.62 } },
    { t: 0.52, ease: 'inOut', p: { body: [0.34, -0.42, 0], torso: [0.18, -0.22, 0], rArm: [-0.55, 0.2, -0.42], lArm: [-1.15, -0.85, -0.25], lFore: -0.18 } },
    { t: 1.0, ease: 'linear', p: { body: [0.10, 0, 0], torso: [0, 0, 0], rArm: [0, 0, -0.10], lArm: [-0.2, 0, 0.10], lFore: -0.18 } },
  ],
  kagune_ukaku_3: [
    { t: 0.0, ease: 'in', p: { body: [0.14, 0, 0], bodyY: 0, torso: [0, 0, 0], rArm: [-1.1, 0.4, 0.2], rFore: -0.6, lArm: [-1.1, -0.4, -0.2], lFore: -0.6 } },
    { t: 0.28, ease: 'out', p: { body: [-0.14, 0, 0], bodyY: 0.18, torso: [-0.18, 0, 0], rArm: [-1.4, -0.65, -1.1], rFore: -0.25, lArm: [-1.4, 0.65, 1.1], lFore: -0.25 } },
    { t: 0.56, ease: 'inOut', p: { body: [0.22, 0, 0], bodyY: 0.04, torso: [0.12, 0, 0], rArm: [0.42, -0.35, -0.78], rFore: -0.18, lArm: [0.42, 0.35, 0.78], lFore: -0.18 } },
    { t: 1.0, ease: 'linear', p: { body: [0.08, 0, 0], bodyY: 0, torso: [0, 0, 0], rArm: [-0.15, 0, -0.10], rFore: -0.18, lArm: [-0.15, 0, 0.10], lFore: -0.18 } },
  ],
  kagune_ukaku_skill: [
    { t: 0.0, ease: 'in', p: { body: [0.18, 0, 0], bodyY: -0.06, torso: [0.10, 0, 0], head: [0, 0, 0], rArm: [-1.2, 0.62, 0.32], rFore: -0.78, lArm: [-1.2, -0.62, -0.32], lFore: -0.78, tailBack: 0.20 } },
    { t: 0.30, ease: 'out', p: { body: [-0.26, 0, 0], bodyY: 0.28, torso: [-0.26, 0, 0], head: [-0.18, 0, 0], rArm: [-1.35, -0.82, -1.32], rFore: -0.22, lArm: [-1.35, 0.82, 1.32], lFore: -0.22, tailBack: 0.55 } },
    { t: 0.62, ease: 'inOut', p: { body: [-0.18, 0, 0], bodyY: 0.16, torso: [-0.16, 0, 0], head: [-0.10, 0, 0], rArm: [0.35, -0.45, -1.05], rFore: -0.18, lArm: [0.35, 0.45, 1.05], lFore: -0.18, tailBack: 0.46 } },
    { t: 1.0, ease: 'linear', p: { body: [0.06, 0, 0], bodyY: 0, torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.15, 0, -0.10], rFore: -0.18, lArm: [-0.15, 0, 0.10], lFore: -0.18, tailBack: 0.12 } },
  ],
  kagune_koukaku_skill: [
    { t: 0.0, ease: 'in', p: { body: [0.12, -0.2, 0], bodyY: -0.06, torso: [0.06, -0.1, 0], head: [0, 0.16, 0], rArm: [-1.15, 0.52, -0.22], rFore: -0.88, lArm: [-0.85, -0.42, 0.24], lFore: -0.82, rLeg: [0.28, 0, -0.18], rShin: 0.38, lLeg: [-0.28, 0, 0.18], lShin: 0.38, tailBack: 0.20 } },
    { t: 0.32, ease: 'out', p: { body: [0.24, -0.34, 0], bodyY: -0.18, torso: [0.16, -0.18, 0], head: [-0.12, 0.28, 0], rArm: [-1.32, 0.85, 0.18], rFore: -1.08, lArm: [-1.05, -0.65, -0.10], lFore: -0.95, rLeg: [0.46, 0, -0.24], rShin: 0.58, lLeg: [-0.46, 0, 0.24], lShin: 0.58, tailBack: 0.30 } },
    { t: 0.58, ease: 'inOut', p: { body: [0.06, 0.22, 0], bodyY: 0.04, torso: [-0.12, 0.14, 0], head: [0.06, -0.16, 0], rArm: [-1.35, -0.78, -0.98], rFore: -0.20, lArm: [-1.15, 0.72, 0.92], lFore: -0.25, rLeg: [-0.42, 0, -0.24], rShin: 0.34, lLeg: [0.42, 0, 0.24], lShin: 0.34, tailBack: 0.58 } },
    { t: 1.0, ease: 'linear', p: { body: [0.06, 0, 0], bodyY: 0, torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.18, 0, -0.10], rFore: -0.18, lArm: [-0.18, 0, 0.10], lFore: -0.18, rLeg: [0, 0, 0], rShin: 0, lLeg: [0, 0, 0], lShin: 0, tailBack: 0.12 } },
  ],
  kagune_bikaku_skill: [
    { t: 0.0, ease: 'in', p: { body: [0.16, 0, 0], bodyY: 0, torso: [0.10, 0, 0], rArm: [-0.9, -0.5, -0.75], rFore: -0.35, lArm: [-0.8, 0.4, 0.72], rLeg: [-0.22, 0, -0.18], rShin: 0.30, lLeg: [0.22, 0, 0.18], lShin: 0.30, tailBack: 0.26 } },
    { t: 0.22, ease: 'out', p: { body: [0.28, -0.58, 0.06], bodyY: -0.10, torso: [0.18, -0.24, 0], rArm: [-1.15, -0.88, -1.08], rFore: -0.22, lArm: [-0.95, 0.32, 0.95], rLeg: [-0.34, 0, -0.24], rShin: 0.42, lLeg: [0.34, 0, 0.24], lShin: 0.42, tailBack: 0.45 } },
    { t: 0.70, ease: 'inOut', p: { body: [0.24, _TAU + 0.14, -0.06], bodyY: 0.10, torso: [0.14, 0.22, 0], rArm: [-1.25, 0.75, -1.12], rFore: -0.16, lArm: [-0.92, 0.55, 1.05], rLeg: [-0.30, 0, -0.20], rShin: 0.26, lLeg: [0.30, 0, 0.20], lShin: 0.26, tailBack: 0.65 } },
    { t: 1.0, ease: 'linear', p: { body: [0.06, _TAU, 0], bodyY: 0, torso: [0, 0, 0], rArm: [-0.18, 0, -0.10], rFore: -0.18, lArm: [-0.18, 0, 0.10], rLeg: [0, 0, 0], rShin: 0, lLeg: [0, 0, 0], lShin: 0, tailBack: 0.12 } },
  ],
  finisher: [
    { t: 0.0, ease: 'in', p: { body: [0.22, -0.45, 0], bodyY: -0.12, torso: [0.14, -0.22, 0], head: [-0.10, 0.38, 0], rArm: [-1.45, -0.75, -0.85], rFore: -0.55, lArm: [-0.85, -0.3, 0.42], lFore: -0.62, hand: [0.25, 0, -0.35], rLeg: [0.42, 0, -0.18], rShin: 0.48, lLeg: [-0.46, 0, 0.18], lShin: 0.46, tailBack: 0.32 } },
    { t: 0.26, ease: 'out', p: { body: [0.30, 0.58, -0.05], bodyY: 0.08, torso: [0.18, 0.26, 0], head: [-0.12, -0.48, 0], rArm: [-1.05, 0.96, 0.32], rFore: -0.18, lArm: [0.42, 0.32, 0.58], lFore: -0.28, hand: [0.42, 0.28, 0.42], rLeg: [-0.48, 0, -0.18], rShin: 0.36, lLeg: [0.48, 0, 0.18], lShin: 0.26, tailBack: 0.54 } },
    { t: 0.50, ease: 'out', p: { body: [-0.26, -0.22, 0], bodyY: 0.42, torso: [-0.28, -0.18, 0], head: [0.18, 0.20, 0], rArm: [-2.68, 0.12, -0.22], rFore: -0.32, lArm: [-2.28, -0.22, 0.32], lFore: -0.38, hand: [-0.18, 0, 0], rLeg: [0.48, 0, -0.16], rShin: 0.62, lLeg: [-0.48, 0, 0.16], lShin: 0.42, tailBack: 0.62 } },
    { t: 0.72, ease: 'inOut', p: { body: [0.48, 0.36, 0], bodyY: -0.18, torso: [0.30, 0.22, 0], head: [-0.26, -0.30, 0], rArm: [-0.38, 0.44, 0.12], rFore: -0.10, lArm: [0.58, 0.32, 0.62], lFore: -0.22, hand: [0.62, 0, 0.14], rLeg: [-0.60, 0, -0.20], rShin: 0.64, lLeg: [0.60, 0, 0.20], lShin: 0.28, tailBack: 0.68 } },
    { t: 1.0, ease: 'linear', p: { body: [0.06, 0, 0], bodyY: 0, torso: [0, 0, 0], head: [0, 0, 0], rArm: [-0.18, 0, -0.10], rFore: -0.18, lArm: [0, 0, 0.10], lFore: -0.18, hand: [0, 0, 0], rLeg: [0, 0, 0], rShin: 0, lLeg: [0, 0, 0], lShin: 0, tailBack: 0.12 } },
  ],
};

function _sampleClip(clip, u) {
  const c = Math.max(0, Math.min(1, u));
  let a = clip[0];
  let b = clip[clip.length - 1];
  for (let i = 0; i < clip.length - 1; i++) {
    if (c >= clip[i].t && c <= clip[i + 1].t) {
      a = clip[i];
      b = clip[i + 1];
      break;
    }
  }
  const span = Math.max(0.0001, b.t - a.t);
  const k = _ease(Math.max(0, Math.min(1, (c - a.t) / span)), a.ease || 'linear');
  const out = {};
  const keys = new Set([...Object.keys(a.p), ...Object.keys(b.p)]);
  for (const key of keys) {
    const va = a.p[key] !== undefined ? a.p[key] : _NEUTRAL[key];
    const vb = b.p[key] !== undefined ? b.p[key] : _NEUTRAL[key];
    if (Array.isArray(va)) {
      const len = va.length;
      const arr = new Array(len);
      for (let j = 0; j < len; j++) arr[j] = va[j] + (vb[j] - va[j]) * k;
      out[key] = arr;
    } else {
      out[key] = va + (vb - va) * k;
    }
  }
  return out;
}

export class CharacterRig {
  constructor(opts = {}) {
    this.faction = opts.faction || 'ghoul';
    this.scale = opts.scale || 1;
    this.archetype = opts.archetype || 'normal';
    this.oneEyed = opts.oneEyed !== undefined ? opts.oneEyed : true;
    this.outfitId = opts.outfitId || (this.faction === 'ghoul' ? 'ward_drifter' : 'std_trench');
    this.hairStyle = opts.hairStyle || (this.faction === 'ghoul' ? 'spiky' : 'swept');
    this.hairColor = opts.hairColor ?? (this.faction === 'ghoul' ? 0xeef3fa : 0xeef3fa);
    this.armorPrimary = opts.armorPrimary ?? null;
    this.armorEnergy = opts.armorEnergy ?? null;
    this._customCoat = opts.coatColor ?? null;
    this._customPants = opts.pantsColor ?? null;
    this._customAccent = opts.accentColor ?? null;

    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.root.scale.setScalar(this.scale);

    this.materials = [];
    this.outlines = [];
    this.armorOutlines = [];
    this.armorParts = [];
    this.outlinesVisible = true;
    this.armorActive = false;
    this.armorTier = 1;
    this.weaponDeployed = false;
    this.scannerHighlight = false;
    this.hitFlashTimer = 0;
    this.walkCycle = 0;
    this.anim = null;

    this.kaguneMesh = null;
    this.kaguneParent = this.body;
    this.maskMesh = null;
    this.quinqueMesh = null;
    this.quinqueOffhand = null;
    this.briefcase = null;
    this.armorMesh = null;
    this._lastKagune = null;
    this._lastQuinque = null;
    this._lastMaskId = null;

    // Zemin gölgesi
    const shadow = new THREE.Mesh(
      circleGeo(0.46, 16),
      sharedMat('char_shadow', () => new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false }))
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.03;
    this.root.add(shadow);

    // Ana kemik düğümleri (organic_rig_proto.mjs ~6,8 kafa oranları)
    this.torso = new THREE.Group();
    this.body.add(this.torso);

    this.tailBack = new THREE.Group();
    this.tailBack.position.set(0, 1.06, -0.02);
    this.body.add(this.tailBack);
    this.tailLeft = new THREE.Group();
    this.tailLeft.position.set(0.18, 1.02, 0.0);
    this.body.add(this.tailLeft);
    this.tailRight = new THREE.Group();
    this.tailRight.position.set(-0.18, 1.02, 0.0);
    this.body.add(this.tailRight);

    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.795, 0.008);
    this.body.add(this.headGroup);

    this.rightArm = new THREE.Group();
    this.rightArm.position.set(-0.248, 1.488, 0.002);
    this.rightForearm = new THREE.Group();
    this.rightForearm.position.set(0, -0.28, 0);
    this.handSocket = new THREE.Group();
    this.handSocket.position.set(0, -0.32, 0.028);
    this.rightForearm.add(this.handSocket);
    this.rightArm.add(this.rightForearm);
    this.body.add(this.rightArm);

    this.leftArm = new THREE.Group();
    this.leftArm.position.set(0.248, 1.488, 0.002);
    this.leftForearm = new THREE.Group();
    this.leftForearm.position.set(0, -0.28, 0);
    this.leftHandSocket = new THREE.Group();
    this.leftHandSocket.position.set(0, -0.32, 0.028);
    this.leftForearm.add(this.leftHandSocket);
    this.leftArm.add(this.leftForearm);
    this.body.add(this.leftArm);
    this.rightArm.rotation.z = -0.10;
    this.leftArm.rotation.z = 0.10;

    this.rightLeg = new THREE.Group();
    this.rightLeg.position.set(-0.104, 0.96, 0);
    this.rightShin = new THREE.Group();
    this.rightShin.position.set(0, -0.45, 0);
    this.rightLeg.add(this.rightShin);
    this.body.add(this.rightLeg);

    this.leftLeg = new THREE.Group();
    this.leftLeg.position.set(0.104, 0.96, 0);
    this.leftShin = new THREE.Group();
    this.leftShin.position.set(0, -0.45, 0);
    this.leftLeg.add(this.leftShin);
    this.body.add(this.leftLeg);

    this._bodyVisualNodes = [];
    this.hairGroup = new THREE.Group();
    this.headGroup.add(this.hairGroup);
    this.outfitExtras = new THREE.Group();
    this.torso.add(this.outfitExtras);
    this.hoodGroup = new THREE.Group();
    this.headGroup.add(this.hoodGroup);

    // Kafa tabanı ve yüz (sabit organik mesh)
    const olMats = getOutlineMats();
    const skinHex = 0xf6dac7;
    this.skinMat = this._mat(createToonMaterial({
      color: skinHex,
      map: getV32Texture('skin_head'),
      emissive: 0xd48c7a,
      emissiveIntensity: 0.34,
      rimColor: 0xffece0,
      rimStrength: 0.22,
      rimStepped: true,
    }));
    this.hairMat = this._mat(createToonMaterial({
      color: this.hairColor,
      map: getV32Texture('hair_strand'),
      emissive: shadeHex(this.hairColor, 0.14),
      emissiveIntensity: 0.18,
      rimColor: 0xffffff,
      rimStrength: 0.34,
      rimStepped: true,
      specStrength: 0.28,
    }));
    this.hairDarkMat = this._mat(createToonMaterial({
      color: shadeHex(this.hairColor, 0.80),
      map: getV32Texture('hair_strand'),
      emissive: shadeHex(this.hairColor, 0.08),
      emissiveIntensity: 0.14,
      rimColor: 0xdce6ff,
      rimStrength: 0.18,
      rimStepped: true,
    }));

    const neckGeo = cachedGeo('org_neck', () => loftRings([
      { y: 1.56, z: 0.004, rx: 0.060, rz: 0.060 },
      { y: 1.63, z: 0.006, rx: 0.052, rz: 0.054 },
      { y: 1.71, z: 0.008, rx: 0.050, rz: 0.052 },
    ], 10));
    this.neckMesh = this._smooth(this.torso, neckGeo, this.skinMat, { outline: 0.0028, outlineMat: olMats.skin });

    const headGeo = cachedGeo('org_head', () => loftRings([
      { y: -0.142, z: 0.022, rx: 0.016, rzF: 0.020, rzB: 0.015, jaw: 0.50 },
      { y: -0.120, z: 0.016, rx: 0.045, rzF: 0.050, rzB: 0.036, jaw: 0.42 },
      { y: -0.088, z: 0.009, rx: 0.076, rzF: 0.082, rzB: 0.062, jaw: 0.25 },
      { y: -0.054, z: 0.005, rx: 0.095, rzF: 0.098, rzB: 0.086, nose: 0.009 },
      { y: -0.020, z: 0.002, rx: 0.105, rzF: 0.106, rzB: 0.102, nose: 0.010 },
      { y: 0.018, z: 0.000, rx: 0.110, rzF: 0.110, rzB: 0.112 },
      { y: 0.062, z: -0.004, rx: 0.112, rzF: 0.106, rzB: 0.118 },
      { y: 0.105, z: -0.008, rx: 0.100, rzF: 0.094, rzB: 0.108 },
      { y: 0.136, z: -0.006, rx: 0.066, rzF: 0.060, rzB: 0.072 },
      { y: 0.148, z: -0.004, rx: 0.014, rzF: 0.014, rzB: 0.014 },
    ], 16));
    this.headMesh = this._smooth(this.headGroup, headGeo, this.skinMat, { outline: 0.0028, outlineMat: olMats.skin });
    for (const s of [-1, 1]) {
      this._smooth(this.headGroup, sphereGeo(0.023, 6, 5), this.skinMat, {
        pos: [s * 0.105, -0.014, -0.012],
        rot: [0.1, s * 0.25, s * -0.1],
        scale: [0.50, 1.32, 0.82],
        outline: 0.002,
        outlineMat: olMats.skin,
      });
    }

    const faceGeo = cachedGeo('org_face_overlay', () => curvedShellGeo(8, 8, (u, v) => {
      const ang = (u - 0.5) * 1.54;
      const y = -0.106 + v * 0.158;
      const sCurve = Math.sin(Math.min(1, v * 0.88 + 0.12) * Math.PI * 0.62);
      const rx = 0.066 + 0.045 * sCurve + 0.0045;
      const rz = 0.070 + 0.041 * sCurve + 0.0045;
      const zOff = (1 - v) * 0.009;
      return [Math.sin(ang) * rx, y, zOff + Math.cos(ang) * rz];
    }, 0, [0, -0.02, 0]));
    this.faceMat = new THREE.MeshBasicMaterial({
      map: createAnimeFaceTexture({ faction: this.faction, deployed: false, oneEyed: this.oneEyed, withMouth: true }),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    this.facePlane = new THREE.Mesh(faceGeo, this.faceMat);
    this.headGroup.add(this.facePlane);

    // Kıyafet & vücut malzemeleri (appearance değişiminde güncellenir)
    this.coatMat = this._mat(createToonMaterial({ color: 0xf0f3f9, rimStepped: true, rimColor: 0xdce6ff, rimStrength: 0.28 }));
    this.coatSolidMat = this._mat(createToonMaterial({ color: 0xf0f3f9, rimStepped: true, rimColor: 0xdce6ff, rimStrength: 0.24 }));
    this.pantsMat = this._mat(createToonMaterial({ color: 0x1c2230, map: getV32Texture('cloth_pants'), rimStepped: true, rimColor: 0x9cb4dc, rimStrength: 0.22 }));
    this.bootMat = this._mat(createToonMaterial({ color: 0x121620, emissive: 0x090b12, emissiveIntensity: 0.18, rimStepped: true, rimColor: 0xaabce0, rimStrength: 0.20, specStrength: 0.22 }));
    this.handMat = this._mat(createToonMaterial({ color: 0x151924, rimStepped: true }));
    this.darkMat = this._mat(createToonMaterial({ color: 0x121620, emissive: 0x06080d, emissiveIntensity: 0.16, rimStepped: true }));
    this.accentMat = this._mat(createToonMaterial({ color: 0xff2549, rimStepped: true }));
    this.trimMat = this._mat(createToonMaterial({ color: 0xd4dde8, specStrength: 0.62, rimStepped: true }));
    this.tailMat = this._mat(createToonMaterial({ color: 0xf0f3f9, map: getV32Texture('coat_tail'), rimStepped: true, rimColor: 0xdce6ff, rimStrength: 0.28 }));

    this.bodyMode = null;
    this.tbMesh = null;
    this.tlMesh = null;
    this.trMesh = null;

    this._applyOutfitAndRebuildBody();
    this._buildHair();
  }

  _getColorSpec() {
    if (this.armorPrimary === null && this.armorEnergy === null) return null;
    return {
      primary: this.armorPrimary ?? undefined,
      energy: this.armorEnergy ?? undefined,
    };
  }

  _resolveOutfit(id) {
    const list = OUTFITS[this.faction] || OUTFITS.ghoul;
    return list.find((o) => o.id === id) || list[0];
  }

  _mat(m) {
    m.userData = m.userData || {};
    m.userData.baseEmissive = m.emissive ? m.emissive.clone() : new THREE.Color(0x000000);
    m.userData.baseEmissiveInt = m.emissiveIntensity || 0;
    this.materials.push(m);
    return m;
  }

  _setBaseEmissive(m, hex, intensity) {
    if (!m || !m.emissive) return;
    m.emissive.setHex(hex);
    m.emissiveIntensity = intensity;
    m.userData.baseEmissive = m.emissive.clone();
    m.userData.baseEmissiveInt = intensity;
  }

  _smooth(parent, geo, mat, opts = {}) {
    const m = addSmoothMesh(parent, geo, mat, opts);
    for (let i = 0; i < m.children.length; i++) {
      if (m.children[i].userData?.isOutline) {
        m.children[i].visible = this.outlinesVisible;
        this.outlines.push(m.children[i]);
      }
    }
    return m;
  }

  _updateFaceTexture() {
    if (!this.faceMat) return;
    const hideMouth = this.armorActive;
    this.faceMat.map = createAnimeFaceTexture({
      faction: this.faction,
      deployed: this.weaponDeployed,
      oneEyed: this.oneEyed,
      withMouth: !hideMouth,
    });
    this.faceMat.needsUpdate = true;
    const maskFull = !!(this.maskMesh && this.maskMesh.visible && this.maskMesh.userData?.fullFace);
    this.facePlane.visible = !maskFull;
  }

  _applyOutfitAndRebuildBody() {
    const oDef = this._resolveOutfit(this.outfitId);
    const mode = _resolveBodyMode(this.outfitId, this.faction);
    const coatHex = this._customCoat ?? oDef.coat;
    const pantsHex = this._customPants ?? oDef.pants;
    const accentHex = this._customAccent ?? oDef.accent;
    this.baseCoatHex = coatHex;
    this.basePantsHex = pantsHex;
    this.baseMode = mode;

    if (!this.armorActive) {
      this.coatMat.color.setHex(coatHex);
      this.coatMat.map = getV32Texture(mode === 'hoodie' ? 'cloth_hoodie' : mode === 'trench' ? 'cloth_trench_top' : 'undersuit');
      this.coatMat.needsUpdate = true;
      this._setBaseEmissive(this.coatMat, shadeHex(coatHex, 0.14), 0.20);

      this.coatSolidMat.color.setHex(coatHex);
      this.coatSolidMat.map = getV32Texture(mode === 'undersuit' ? 'undersuit' : 'cloth_sleeve');
      this.coatSolidMat.needsUpdate = true;
      this._setBaseEmissive(this.coatSolidMat, shadeHex(coatHex, 0.14), 0.20);

      this.pantsMat.color.setHex(pantsHex);
      this.pantsMat.map = getV32Texture('cloth_pants');
      this.pantsMat.needsUpdate = true;
      this._setBaseEmissive(this.pantsMat, shadeHex(pantsHex, 0.14), 0.20);

      this.tailMat.color.setHex(coatHex);
      this._setBaseEmissive(this.tailMat, shadeHex(coatHex, 0.14), 0.20);
    }

    const bareHands = mode === 'hoodie' && !this.armorActive;
    this.handMat.color.setHex(bareHands ? 0xf6dac7 : 0x151924);
    this.accentMat.color.setHex(accentHex);

    if (this.bodyMode !== mode) {
      this.bodyMode = mode;
      this._rebuildBodyGeometry(mode, oDef);
    }
    this._syncHeadHairVisibility();
  }

  _rebuildBodyGeometry(mode, oDef) {
    // Eski vücut mesh'lerini temizle (silah/zırh soketlerine dokunmadan)
    for (const { parent, node } of this._bodyVisualNodes) {
      if (parent && node) parent.remove(node);
    }
    this._bodyVisualNodes.length = 0;
    this.outfitExtras.clear();
    this.hoodGroup.clear();
    if (this.tbMesh) {
      this.tailBack.remove(this.tbMesh);
      this.tbMesh = null;
    }

    // Dış hat listesini mevcut sahnede hâlâ bağlı olanlarla yenile
    const alive = [];
    for (const ol of this.outlines) {
      let cur = ol;
      while (cur.parent) cur = cur.parent;
      if (cur === this.root) alive.push(ol);
    }
    this.outlines = alive;

    const addPart = (parent, geo, mat, opts = {}) => {
      const m = this._smooth(parent, geo, mat, opts);
      this._bodyVisualNodes.push({ parent, node: m });
      return m;
    };

    const olMats = getOutlineMats();
    const luma = ((this.baseCoatHex >> 16) & 255) * 0.3 + ((this.baseCoatHex >> 8) & 255) * 0.59 + (this.baseCoatHex & 255) * 0.11;
    const olBody = luma > 120 ? olMats.armor : olMats.dark;
    const bulk = mode === 'hoodie' ? 0.024 : mode === 'trench' ? 0.012 : 0.0;
    const sleeveBulk = mode === 'hoodie' ? 0.016 : mode === 'trench' ? 0.009 : 0.0;
    const legBulk = mode === 'hoodie' ? 0.012 : 0.004;

    this.rightArm.position.x = -(0.248 + bulk * 0.5);
    this.leftArm.position.x = 0.248 + bulk * 0.5;

    const torsoGeo = cachedGeo(`org_torso_${mode}`, () => loftRings([
      { y: 0.90, z: 0.000, rx: 0.074, rzF: 0.066, rzB: 0.072 },
      { y: 0.96, z: 0.000, rx: 0.166 + bulk * 0.6, rzF: 0.106 + bulk * 0.5, rzB: 0.118 + bulk * 0.5 },
      { y: 1.05, z: 0.002, rx: 0.162 + bulk * 0.7, rzF: 0.108 + bulk * 0.6, rzB: 0.112 + bulk * 0.6 },
      { y: 1.16, z: 0.004, rx: 0.140 + bulk * 0.9, rzF: 0.102 + bulk * 0.9, rzB: 0.100 + bulk * 0.8, groove: 0.012 },
      { y: 1.28, z: 0.002, rx: 0.168 + bulk * 1.0, rzF: 0.116 + bulk * 0.9, rzB: 0.114 + bulk * 0.8, groove: 0.014 },
      { y: 1.40, z: 0.005, rx: 0.220 + bulk * 0.9, rzF: 0.138 + bulk * 0.9, rzB: 0.130 + bulk * 0.8, pec: mode === 'undersuit' ? 0.018 : 0.010, groove: 0.014 },
      { y: 1.50, z: 0.002, rx: 0.236 + bulk * 0.7, rzF: 0.130 + bulk * 0.8, rzB: 0.126 + bulk * 0.7, pec: 0.012, sq: 0.22 },
      { y: 1.56, z: 0.000, rx: 0.184 + bulk * 0.6, rzF: 0.100 + bulk * 0.6, rzB: 0.098 + bulk * 0.6 },
      { y: 1.60, z: 0.004, rx: 0.078 + bulk * 0.5, rzF: 0.072 + bulk * 0.5, rzB: 0.072 + bulk * 0.5 },
    ], 14));
    const tMesh = addPart(this.torso, torsoGeo, this.coatMat, { outline: 0.0052, outlineMat: olBody });
    tMesh.castShadow = true;

    // Kıyafet detayları
    if (mode === 'hoodie') {
      this._smooth(this.outfitExtras, cachedGeo('org_h_hem', () => loftRings([
        { y: 0.99, rx: 0.170, rzF: 0.120, rzB: 0.122 },
        { y: 1.05, rx: 0.178, rzF: 0.126, rzB: 0.126 },
      ], 14)), this.darkMat, { outline: 0.0036 });
      this._smooth(this.outfitExtras, boxGeo(0.014, 0.52, 0.012), this.trimMat, { pos: [0, 1.30, 0.148], outline: 0 });
      for (const s of [-1, 1]) {
        const strGeo = cachedGeo(`org_h_str_${s}`, () => hairStrandGeo([
          [s * 0.036, 1.56, 0.126], [s * 0.044, 1.48, 0.160], [s * 0.040, 1.40, 0.164], [s * 0.048, 1.34, 0.156],
        ], 0.010, 0.011, 0.005, 4, [0, 1.45, 0]));
        this._smooth(this.outfitExtras, strGeo, sharedMat('hood_string', () => createToonMaterial({ color: 0xd0d8e8 })), { outline: 0.0016 });
      }
      this._smooth(this.outfitExtras, cachedGeo('org_h_collar', () => loftRings([
        { y: 1.52, z: -0.008, rx: 0.192, rzF: 0.140, rzB: 0.160 },
        { y: 1.60, z: -0.008, rx: 0.166, rzF: 0.132, rzB: 0.156 },
        { y: 1.67, z: -0.006, rx: 0.140, rzF: 0.120, rzB: 0.148 },
      ], 14)), this.coatSolidMat, { outline: 0.0048 });

      // Kapüşon
      const hoodGeo = cachedGeo('org_hood', () => curvedShellGeo(12, 8, (u, v) => {
        const ang = (u - 0.5) * Math.PI * 1.46 + Math.PI;
        const y = -0.155 + v * 0.382;
        const arch = Math.sin(Math.min(1, v * 0.90 + 0.10) * Math.PI);
        const rx = 0.036 + arch * 0.154 + (1 - v) * 0.030;
        const rzF = 0.028 + arch * 0.128 + (1 - v) * 0.022;
        const rzB = 0.044 + arch * 0.174 + (1 - v) * 0.038;
        const sa = Math.sin(ang), ca = Math.cos(ang);
        return [sa * rx, y, ca * (ca > 0 ? rzF : rzB) - 0.012];
      }, 0.018, [0, 0.02, -0.01]));
      this._smooth(this.hoodGroup, hoodGeo, this.coatSolidMat, { outline: 0.005 });
      this._smooth(this.hoodGroup, sphereGeo(0.150, 10, 8), this.coatSolidMat, { pos: [0, 0.048, -0.058], scale: [1.06, 1.12, 1.14], outline: 0.0046 });
      const innerHood = new THREE.Mesh(sphereGeo(0.118, 8, 6), this.darkMat);
      innerHood.position.set(0, 0.0, 0.002);
      this.hoodGroup.add(innerHood);
    } else if (mode === 'trench') {
      const shirtMat = sharedMat('tr_shirt', () => createToonMaterial({ color: 0xf8faff, emissive: 0x1a1e28, emissiveIntensity: 0.18 }));
      const shirtGeo = cachedGeo('org_tr_shirt', () => curvedShellGeo(4, 5, (u, v) => {
        const w = 0.008 + v * 0.068;
        return [(u - 0.5) * 2 * w, 1.26 + v * 0.30, 0.148 + (1 - Math.abs(u - 0.5) * 2) * 0.014 - v * 0.024];
      }, 0, [0, 1.40, 0]));
      this.outfitExtras.add(new THREE.Mesh(shirtGeo, shirtMat));
      this._smooth(this.outfitExtras, boxGeo(0.024, 0.25, 0.012), this.accentMat, { pos: [0, 1.41, 0.154], rot: [0.06, 0, 0], outline: 0 });
      this._smooth(this.outfitExtras, boxGeo(0.028, 0.008, 0.015), this.trimMat, { pos: [0, 1.44, 0.156], outline: 0 });
      for (const s of [-1, 1]) {
        const lapGeo = cachedGeo(`org_tr_lap_${s}`, () => curvedShellGeo(3, 5, (u, v) => [
          s * (0.020 + v * 0.052 + u * 0.050), 1.26 + v * 0.29, 0.150 - u * 0.018 + (1 - v) * 0.006,
        ], 0.008, [0, 1.40, 0]));
        this._smooth(this.outfitExtras, lapGeo, this.coatSolidMat, { outline: 0.0026, outlineMat: olBody });
      }
      if (this.faction === 'ccg') {
        this._smooth(this.outfitExtras, boxGeo(0.024, 0.030, 0.010), this.trimMat, { pos: [0.108, 1.42, 0.144], rot: [0, 0.28, 0], outline: 0.0014 });
      }
      this._smooth(this.outfitExtras, cachedGeo('org_tr_col', () => loftRings([
        { y: 1.56, z: 0.002, rx: 0.094, rzF: 0.090, rzB: 0.094 },
        { y: 1.645, z: 0.002, rx: 0.086, rzF: 0.082, rzB: 0.090 },
      ], 14, { capTop: false })), this.coatSolidMat, { outline: 0.0034, outlineMat: olBody });
      this._smooth(this.outfitExtras, cachedGeo('org_tr_belt', () => loftRings([
        { y: 1.07, z: 0.003, rx: 0.174, rzF: 0.128, rzB: 0.124 },
        { y: 1.118, z: 0.003, rx: 0.172, rzF: 0.126, rzB: 0.122 },
      ], 14)), this.darkMat, { outline: 0.003 });
      this._smooth(this.outfitExtras, boxGeo(0.058, 0.052, 0.016), this.trimMat, { pos: [0, 1.094, 0.132], outline: 0.0016 });

      const coatTailGeo = cachedGeo('org_tr_tail_pivot', () => curvedShellGeo(14, 7, (u, v) => {
        const gap = 0.56 + (1 - v) * 0.36;
        const ang = gap + u * (Math.PI * 2 - gap * 2);
        const y = (0.34 + v * 0.75) - 1.06;
        const flare = 1 + Math.pow(1 - v, 1.25) * 0.68;
        const pleat = Math.sin(u * Math.PI * 5) * 0.011 * (1 - v);
        return [Math.sin(ang) * (0.170 * flare + pleat), y, Math.cos(ang) * (0.128 * flare + pleat)];
      }, 0.012, [0, -0.34, 0]));
      this.tbMesh = this._smooth(this.tailBack, coatTailGeo, this.tailMat, { outline: 0.0044, outlineMat: olBody });
      this.tbMesh.visible = !this.armorActive;
    } else if (oDef && oDef.id === 'anteiku_waiter') {
      const shirtMat = sharedMat('tr_shirt', () => createToonMaterial({ color: 0xf8faff, emissive: 0x1a1e28, emissiveIntensity: 0.18 }));
      this._smooth(this.outfitExtras, boxGeo(0.18, 0.36, 0.02), shirtMat, { pos: [0, 0.90, 0.122], outline: 0.002 });
      this._smooth(this.outfitExtras, boxGeo(0.055, 0.026, 0.016), this.accentMat, { pos: [0, 1.54, 0.095], outline: 0 });
    } else if (oDef && oDef.id === 'tac_vest') {
      this._smooth(this.outfitExtras, boxGeo(0.28, 0.22, 0.03), this.accentMat, { pos: [0, 1.36, 0.145], outline: 0.0024 });
      this._smooth(this.outfitExtras, boxGeo(0.08, 0.04, 0.036), this.trimMat, { pos: [0, 1.42, 0.148], outline: 0 });
    }

    // Kollar
    const upArmGeo = cachedGeo(`org_ua_${mode}`, () => loftRings([
      { y: -0.28, rx: 0.049 + sleeveBulk * 0.8, rz: 0.050 + sleeveBulk * 0.8 },
      { y: -0.18, rx: 0.057 + sleeveBulk * 0.9, rz: 0.059 + sleeveBulk * 0.9 },
      { y: -0.08, rx: 0.063 + sleeveBulk * 0.9, rz: 0.065 + sleeveBulk * 0.9 },
      { y: -0.01, rx: 0.067 + sleeveBulk * 0.8, rz: 0.067 + sleeveBulk * 0.8 },
    ], 10));
    const faGeo = cachedGeo(`org_fa_${mode}`, () => loftRings([
      { y: -0.26, rx: 0.036 + sleeveBulk * 0.5, rz: 0.034 + sleeveBulk * 0.5 },
      { y: -0.16, rx: 0.047 + sleeveBulk * 0.8, rz: 0.047 + sleeveBulk * 0.8 },
      { y: -0.06, rx: 0.054 + sleeveBulk * 0.8, rz: 0.054 + sleeveBulk * 0.8 },
      { y: 0.00, rx: 0.047 + sleeveBulk * 0.7, rz: 0.047 + sleeveBulk * 0.7 },
    ], 10));
    const handGeo = cachedGeo('org_hand', () => loftRings([
      { y: -0.375, z: 0.010, rx: 0.024, rz: 0.015 },
      { y: -0.332, z: 0.006, rx: 0.036, rz: 0.022 },
      { y: -0.288, z: 0.002, rx: 0.039, rz: 0.025 },
      { y: -0.258, z: 0.000, rx: 0.032, rz: 0.026 },
    ], 8));

    for (const s of [-1, 1]) {
      const arm = s < 0 ? this.rightArm : this.leftArm;
      const fa = s < 0 ? this.rightForearm : this.leftForearm;
      addPart(arm, sphereGeo(0.070 + sleeveBulk * 0.8, 9, 7), this.coatSolidMat, { pos: [s * 0.004, -0.008, 0], scale: [0.96, 1.04, 0.96], outline: 0.0044, outlineMat: olBody });
      addPart(arm, upArmGeo, this.coatSolidMat, { outline: 0.0044, outlineMat: olBody });
      addPart(arm, sphereGeo(0.047 + sleeveBulk * 0.7, 7, 5), this.coatSolidMat, { pos: [0, -0.28, 0], outline: 0 });
      addPart(fa, faGeo, this.coatSolidMat, { outline: 0.0042, outlineMat: olBody });
      if (mode === 'hoodie') {
        addPart(fa, cachedGeo('org_h_cuff', () => loftRings([
          { y: -0.265, rx: 0.040, rz: 0.038 }, { y: -0.225, rx: 0.044, rz: 0.042 },
        ], 10)), this.darkMat, { outline: 0.0028 });
      }
      addPart(fa, handGeo, this.handMat, { outline: 0.0030, outlineMat: mode === 'hoodie' ? olMats.skin : olMats.dark });
    }

    // Bacaklar & botlar
    const thighGeo = cachedGeo(`org_th_${mode}`, () => loftRings([
      { y: -0.45, rx: 0.063 + legBulk * 0.8, rzF: 0.065 + legBulk * 0.8, rzB: 0.063 + legBulk * 0.8 },
      { y: -0.28, rx: 0.079 + legBulk * 0.9, rzF: 0.083 + legBulk * 0.9, rzB: 0.079 + legBulk * 0.9 },
      { y: -0.10, rx: 0.090 + legBulk * 0.9, rzF: 0.094 + legBulk * 0.9, rzB: 0.092 + legBulk * 0.9 },
      { y: -0.01, rx: 0.090 + legBulk * 0.7, rzF: 0.090 + legBulk * 0.7, rzB: 0.094 + legBulk * 0.7 },
    ], 10));
    const shinGeo = cachedGeo(`org_sh_${mode}`, () => loftRings([
      { y: -0.42, rx: 0.049 + legBulk * 0.4, rzF: 0.051 + legBulk * 0.4, rzB: 0.049 + legBulk * 0.4 },
      { y: -0.28, rx: 0.057 + legBulk * 0.7, rzF: 0.055 + legBulk * 0.7, rzB: 0.065 + legBulk * 0.7 },
      { y: -0.13, rx: 0.065 + legBulk * 0.8, rzF: 0.061 + legBulk * 0.8, rzB: 0.077 + legBulk * 0.8 },
      { y: 0.00, rx: 0.059 + legBulk * 0.6, rzF: 0.061 + legBulk * 0.6, rzB: 0.059 + legBulk * 0.6 },
    ], 10));
    const bootGeo = cachedGeo('org_boot', () => loftRings([
      { y: -0.492, z: 0.044, rx: 0.057, rzF: 0.134, rzB: 0.074, sq: 0.35 },
      { y: -0.470, z: 0.036, rx: 0.058, rzF: 0.122, rzB: 0.072, sq: 0.30 },
      { y: -0.440, z: 0.016, rx: 0.054, rzF: 0.080, rzB: 0.060 },
      { y: -0.375, z: 0.004, rx: 0.054, rzF: 0.058, rzB: 0.056 },
    ], 10));
    const soleGeo = cachedGeo('org_sole', () => loftRings([
      { y: -0.512, z: 0.046, rx: 0.060, rzF: 0.140, rzB: 0.078, sq: 0.38 },
      { y: -0.490, z: 0.045, rx: 0.059, rzF: 0.137, rzB: 0.076, sq: 0.38 },
    ], 10));
    const soleMat = mode === 'hoodie' ? sharedMat('sneaker_sole', () => createToonMaterial({ color: 0xc8d2e2, specStrength: 0.15 })) : this.darkMat;

    for (const s of [-1, 1]) {
      const leg = s < 0 ? this.rightLeg : this.leftLeg;
      const shin = s < 0 ? this.rightShin : this.leftShin;
      addPart(leg, sphereGeo(0.082 + legBulk * 0.6, 8, 6), this.pantsMat, { pos: [0, -0.01, 0], outline: 0 });
      addPart(leg, thighGeo, this.pantsMat, { outline: 0.0046 });
      if (mode === 'hoodie') {
        addPart(leg, boxGeo(0.024, 0.14, 0.11), this.darkMat, { pos: [s * 0.092, -0.24, 0.0], outline: 0.0024 });
      }
      addPart(leg, sphereGeo(0.061 + legBulk * 0.6, 7, 5), this.pantsMat, { pos: [0, -0.45, 0.002], outline: 0 });
      addPart(shin, shinGeo, this.pantsMat, { outline: 0.0044 });
      addPart(shin, bootGeo, this.bootMat, { outline: 0.0042 });
      addPart(shin, soleGeo, soleMat, { outline: 0.0026 });
    }

    this.outfitExtras.visible = !this.armorActive;
  }

  _buildHair() {
    this.hairGroup.clear();
    const olMats = getOutlineMats();
    const { cap, locks } = _buildHairStyleGeos(this.hairStyle);
    const luma = ((this.hairColor >> 16) & 255) * 0.3 + ((this.hairColor >> 8) & 255) * 0.59 + (this.hairColor & 255) * 0.11;
    const olOut = luma > 100 ? olMats.hairOut : olMats.dark;
    const olIn = luma > 100 ? olMats.hairIn : olMats.hairOut;

    this._smooth(this.hairGroup, cap, this.hairDarkMat, { outline: 0.0034, outlineMat: olOut });
    for (const lk of locks) {
      this._smooth(this.hairGroup, lk.geo, lk.dark ? this.hairDarkMat : this.hairMat, {
        outline: lk.inner ? 0.0014 : 0.0028,
        outlineMat: lk.inner ? olIn : olOut,
      });
    }
    this._syncHeadHairVisibility();
  }

  _syncHeadHairVisibility() {
    const showHood = this.baseMode === 'hoodie' && !this.armorActive;
    if (this.hoodGroup) this.hoodGroup.visible = showHood;
    if (this.hairGroup) this.hairGroup.visible = !showHood;
    if (this.headMesh) this.headMesh.visible = true;
    this._updateFaceTexture();
  }

  setAppearance({ outfitId, hairStyle, hairColor, armorPrimary, armorEnergy } = {}) {
    let outfitChanged = false;
    let hairChanged = false;
    let colorChanged = false;

    if (outfitId && outfitId !== this.outfitId) {
      this.outfitId = outfitId;
      outfitChanged = true;
    }
    if (hairStyle && hairStyle !== this.hairStyle) {
      this.hairStyle = hairStyle;
      hairChanged = true;
    }
    if (hairColor !== undefined && hairColor !== this.hairColor) {
      this.hairColor = hairColor;
      this.hairMat.color.setHex(hairColor);
      this._setBaseEmissive(this.hairMat, shadeHex(hairColor, 0.14), 0.18);
      this.hairDarkMat.color.setHex(shadeHex(hairColor, 0.80));
      this._setBaseEmissive(this.hairDarkMat, shadeHex(hairColor, 0.08), 0.14);
      hairChanged = true;
    }
    if (armorPrimary !== undefined && armorPrimary !== this.armorPrimary) {
      this.armorPrimary = armorPrimary;
      colorChanged = true;
    }
    if (armorEnergy !== undefined && armorEnergy !== this.armorEnergy) {
      this.armorEnergy = armorEnergy;
      colorChanged = true;
    }

    if (outfitChanged) this._applyOutfitAndRebuildBody();
    if (hairChanged) this._buildHair();
    if (colorChanged) {
      if (this.armorActive) {
        this._clearArmor();
        this.setArmorActive(true, this.armorTier);
      }
      if (this._lastQuinque) this.setQuinque(...this._lastQuinque);
      if (this._lastKagune) this.setKagune(...this._lastKagune);
      if (this._lastMaskId) this.setMask(this._lastMaskId);
    }
  }

  setOutlineVisible(v) {
    this.outlinesVisible = !!v;
    for (let i = 0; i < this.outlines.length; i++) this.outlines[i].visible = this.outlinesVisible;
    for (let i = 0; i < this.armorOutlines.length; i++) this.armorOutlines[i].visible = this.outlinesVisible;
  }

  setKagune(rcType, tier = 1, deployed = false, chimeraRc = null) {
    this._lastKagune = [rcType, tier, deployed, chimeraRc];
    if (this.kaguneMesh) {
      this.kaguneParent.remove(this.kaguneMesh);
      disposeSubtree(this.kaguneMesh);
      this.kaguneMesh = null;
    }
    if (this.faction !== 'ghoul') return;
    this.kaguneMesh = buildKaguneMesh(rcType, tier, chimeraRc, this._getColorSpec());
    this.kaguneMesh.visible = deployed;
    this.kaguneParent = this.kaguneMesh.userData.attachToRightArm ? this.rightForearm : this.body;
    this.kaguneParent.add(this.kaguneMesh);
    this.weaponDeployed = deployed;
    this._updateFaceTexture();
  }

  setMask(maskId) {
    this._lastMaskId = maskId;
    if (this.maskMesh) {
      this.headGroup.remove(this.maskMesh);
      disposeSubtree(this.maskMesh);
      this.maskMesh = null;
    }
    if (this.faction !== 'ghoul') return;
    this.maskMesh = buildMaskMesh(maskId, this._getColorSpec());
    this.maskMesh.visible = !this.armorActive;
    this.headGroup.add(this.maskMesh);
    this._updateFaceTexture();
  }

  setQuinque(quinqueId, modeIdx = 0, level = 1, deployed = false, modId = 'none') {
    this._lastQuinque = [quinqueId, modeIdx, level, deployed, modId];
    if (this.quinqueMesh) {
      this.handSocket.remove(this.quinqueMesh);
      disposeSubtree(this.quinqueMesh);
      this.quinqueMesh = null;
    }
    if (this.quinqueOffhand) {
      this.leftHandSocket.remove(this.quinqueOffhand);
      disposeSubtree(this.quinqueOffhand);
      this.quinqueOffhand = null;
    }
    if (this.faction !== 'ccg') return;
    const colors = this._getColorSpec();
    this.quinqueMesh = buildQuinqueMesh(quinqueId, modeIdx, level, modId, false, colors);
    this.quinqueMesh.visible = deployed;
    this.handSocket.add(this.quinqueMesh);

    if (quinqueId === 'firtina_yarigi') {
      this.quinqueOffhand = buildQuinqueMesh(quinqueId, 0, level, modId, true, colors);
      this.quinqueOffhand.visible = deployed;
      this.leftHandSocket.add(this.quinqueOffhand);
    }

    const qDef = QUINQUE_MAP[quinqueId];
    const rarity = qDef ? qDef.rarity || 1 : 1;
    if (this.briefcase) {
      this.handSocket.remove(this.briefcase);
      disposeSubtree(this.briefcase);
    }
    this.briefcase = buildBriefcaseMesh(rarity);
    this.briefcase.visible = !deployed;
    this.handSocket.add(this.briefcase);
    this.weaponDeployed = deployed;
  }

  setWeaponDeployed(deployed) {
    this.weaponDeployed = deployed;
    if (this.kaguneMesh) this.kaguneMesh.visible = deployed;
    if (this.quinqueMesh) this.quinqueMesh.visible = deployed;
    if (this.quinqueOffhand) this.quinqueOffhand.visible = deployed;
    if (this.briefcase) this.briefcase.visible = !deployed;
    if (this.faction === 'ghoul') this._updateFaceTexture();
  }

  _applyArmorUndersuit(active) {
    if (!active) {
      this.coatMat.color.setHex(this.baseCoatHex);
      this.coatMat.map = getV32Texture(this.baseMode === 'hoodie' ? 'cloth_hoodie' : this.baseMode === 'trench' ? 'cloth_trench_top' : 'undersuit');
      this.coatMat.needsUpdate = true;
      this._setBaseEmissive(this.coatMat, shadeHex(this.baseCoatHex, 0.14), 0.20);

      this.coatSolidMat.color.setHex(this.baseCoatHex);
      this.coatSolidMat.map = getV32Texture(this.baseMode === 'undersuit' ? 'undersuit' : 'cloth_sleeve');
      this.coatSolidMat.needsUpdate = true;
      this._setBaseEmissive(this.coatSolidMat, shadeHex(this.baseCoatHex, 0.14), 0.20);

      this.pantsMat.color.setHex(this.basePantsHex);
      this.pantsMat.map = getV32Texture('cloth_pants');
      this.pantsMat.needsUpdate = true;
      this.handMat.color.setHex(this.baseMode === 'hoodie' ? 0xf6dac7 : 0x151924);
      return;
    }
    const suitHex = this.faction === 'ccg' ? 0x1d2332 : 0x1a1018;
    const legHex = this.faction === 'ccg' ? 0x161b28 : 0x140b12;
    this.coatMat.color.setHex(suitHex);
    this.coatMat.map = getV32Texture('undersuit');
    this.coatMat.needsUpdate = true;
    this._setBaseEmissive(this.coatMat, shadeHex(suitHex, 0.12), 0.18);

    this.coatSolidMat.color.setHex(suitHex);
    this.coatSolidMat.map = getV32Texture('undersuit');
    this.coatSolidMat.needsUpdate = true;
    this._setBaseEmissive(this.coatSolidMat, shadeHex(suitHex, 0.12), 0.18);

    this.pantsMat.color.setHex(legHex);
    this.pantsMat.map = getV32Texture('undersuit');
    this.pantsMat.needsUpdate = true;
    this.handMat.color.setHex(0x151924);
  }

  _clearArmor() {
    for (let i = 0; i < this.armorParts.length; i++) {
      const { parent, node } = this.armorParts[i];
      if (parent && node) parent.remove(node);
    }
    this.armorParts.length = 0;
    this.armorOutlines.length = 0;
    if (this.armorMesh) {
      this.body.remove(this.armorMesh);
      disposeSubtree(this.armorMesh);
      this.armorMesh = null;
    }
  }

  setArmorActive(active, tier = 1) {
    const isActive = !!active;
    this.armorActive = isActive;
    if (isActive) this.armorTier = tier;
    const type = this.faction === 'ghoul' ? 'kakuja' : 'arata';
    const colors = this._getColorSpec();
    const pHex = colors?.primary ?? (type === 'kakuja' ? 0x2a1420 : 0xf2f5fa);
    const eHex = colors?.energy ?? 0xff1e42;
    const wantKey = `${type}_${tier}_${pHex.toString(16)}_${eHex.toString(16)}`;

    if (isActive && (!this.armorMesh || this.armorMesh.userData?.colorKey !== wantKey)) {
      this._clearArmor();
      this.armorMesh = buildArmorMesh(type, tier, colors);
      this.body.add(this.armorMesh);
      const boneMap = {
        head: this.headGroup,
        rightArm: this.rightArm,
        rightForearm: this.rightForearm,
        leftArm: this.leftArm,
        leftForearm: this.leftForearm,
        rightLeg: this.rightLeg,
        rightShin: this.rightShin,
        leftLeg: this.leftLeg,
        leftShin: this.leftShin,
        tailBack: this.tailBack,
        tailLeft: this.tailLeft,
        tailRight: this.tailRight,
      };
      const sockets = this.armorMesh.userData?.sockets;
      if (sockets) {
        for (const [key, node] of Object.entries(sockets)) {
          const parent = boneMap[key];
          if (parent && node) {
            parent.add(node);
            this.armorParts.push({ parent, node });
          }
        }
      }
      const collectOutlines = (obj) => {
        if (!obj) return;
        if (obj.userData?.isOutline) {
          obj.visible = this.outlinesVisible;
          this.armorOutlines.push(obj);
        }
        if (obj.children) {
          for (let i = 0; i < obj.children.length; i++) collectOutlines(obj.children[i]);
        }
      };
      collectOutlines(this.armorMesh);
      for (let i = 0; i < this.armorParts.length; i++) collectOutlines(this.armorParts[i].node);
    }

    if (this.armorMesh) this.armorMesh.visible = isActive;
    for (let i = 0; i < this.armorParts.length; i++) this.armorParts[i].node.visible = isActive;
    if (this.tbMesh) this.tbMesh.visible = !isActive;
    if (this.outfitExtras) this.outfitExtras.visible = !isActive;
    if (this.maskMesh) this.maskMesh.visible = !isActive;
    this._applyArmorUndersuit(isActive);
    this._syncHeadHairVisibility();
  }

  setScannerHighlight(active) {
    this.scannerHighlight = !!active;
    for (const m of this.materials) {
      if (!m.emissive) continue;
      if (active) {
        m.emissive.setHex(0xff1e42);
        m.emissiveIntensity = 1.4;
      } else if (this.hitFlashTimer <= 0 && m.userData?.baseEmissive) {
        m.emissive.copy(m.userData.baseEmissive);
        m.emissiveIntensity = m.userData.baseEmissiveInt;
      }
    }
  }

  playAnim(name, duration) {
    const clip = ANIM_CLIPS[name];
    if (!clip) return false;
    const dur = Math.max(0.08, duration || ANIM_DURATIONS[name] || 0.36);
    const spinBoost = name === 'kajiri_barrage' ? 1.85 : name.startsWith('kajiri_') ? 1.25 : 0;
    this.anim = { name, clip, time: 0, duration: dur, spinBoost };
    return true;
  }

  stopAnim() {
    if (this.anim) {
      this.body.rotation.y = _wrapAngle(this.body.rotation.y);
      this.anim = null;
    }
  }

  flashHit(colorHex = 0xff3b5c) {
    this.hitFlashTimer = 0.14;
    for (const m of this.materials) {
      if (m.emissive) {
        m.emissive.setHex(colorHex);
        m.emissiveIntensity = 1.25;
      }
    }
  }

  update(dt, time, state) {
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      if (this.hitFlashTimer <= 0) this.setScannerHighlight(this.scannerHighlight);
    }

    if (state.isDead) {
      this.stopAnim();
      this.body.rotation.y = 0;
      this.body.rotation.z = 0;
      this.torso.rotation.set(0, 0, 0);
      this.body.rotation.x = Math.min(Math.PI * 0.48, this.body.rotation.x + dt * 5);
      this.body.position.y = Math.max(-0.35, this.body.position.y - dt * 1.6);
      return;
    }

    if (state.staggered || state.broken) {
      this.stopAnim();
      this.body.rotation.y = 0;
      this.body.rotation.z = 0;
      this.torso.rotation.set(0, 0, 0);
      this.body.rotation.x = state.broken ? 0.35 : -0.32;
      this.body.position.y = state.broken ? -0.28 : 0;
      this.rightArm.rotation.x = 0.4;
      this.leftArm.rotation.x = 0.4;
      return;
    }

    const decay = Math.min(1, dt * 14);
    const keep = 1 - decay;
    const lean = state.isDashing ? 0.36 : this.archetype === 'leaper' ? 0.22 : state.speedRatio * 0.14;
    this.body.rotation.x = lean;
    const isMoving = state.speedRatio > 0.08;

    if (isMoving) {
      this.walkCycle += dt * (8.5 + state.speedRatio * 6);
      const swing = Math.sin(this.walkCycle) * 0.62 * state.speedRatio;
      this.rightLeg.rotation.x = swing;
      this.leftLeg.rotation.x = -swing;
      this.rightShin.rotation.x = Math.max(0, -Math.cos(this.walkCycle)) * 0.52;
      this.leftShin.rotation.x = Math.max(0, Math.cos(this.walkCycle)) * 0.52;
      this.rightArm.rotation.x = -swing * 0.62;
      this.leftArm.rotation.x = swing * 0.62;
      this.rightForearm.rotation.x = -0.32;
      this.leftForearm.rotation.x = -0.32;
      this.body.position.y = Math.abs(Math.cos(this.walkCycle)) * 0.055;
    } else {
      this.rightLeg.rotation.x *= keep;
      this.leftLeg.rotation.x *= keep;
      this.rightShin.rotation.x *= keep;
      this.leftShin.rotation.x *= keep;
      this.rightArm.rotation.x *= keep;
      this.leftArm.rotation.x *= keep;
      this.rightForearm.rotation.x += (-0.18 - this.rightForearm.rotation.x) * decay;
      this.leftForearm.rotation.x += (-0.18 - this.leftForearm.rotation.x) * decay;
      const idleY = Math.sin(time * 2.8) * 0.020;
      this.body.position.y += (idleY - this.body.position.y) * decay;
    }

    // Dinamik dalgalanan organik palto eteği (bel pivotu y=1.06)
    const flare = 0.05 + state.speedRatio * 0.22 + (state.isDashing ? 0.20 : 0) + Math.sin(time * 4.8) * 0.03;
    this.tailBack.rotation.x = flare;

    let animState = null;
    let clipSpin = 0;
    const relaxUnused = (p) => {
      if (!p || !p.body) { this.body.rotation.y *= keep; this.body.rotation.z *= keep; }
      if (!p || !p.torso) { this.torso.rotation.x *= keep; this.torso.rotation.y *= keep; this.torso.rotation.z *= keep; }
      if (!p || !p.head) { this.headGroup.rotation.x *= keep; this.headGroup.rotation.y *= keep; this.headGroup.rotation.z *= keep; }
      if (!p || !p.rArm) { this.rightArm.rotation.y *= keep; this.rightArm.rotation.z += (-0.10 - this.rightArm.rotation.z) * decay; }
      if (!p || !p.lArm) { this.leftArm.rotation.y *= keep; this.leftArm.rotation.z += (0.10 - this.leftArm.rotation.z) * decay; }
      if (!p || !p.hand) { this.handSocket.rotation.x *= keep; this.handSocket.rotation.y *= keep; this.handSocket.rotation.z *= keep; }
      if (!p || !p.rLeg) { this.rightLeg.rotation.y *= keep; this.rightLeg.rotation.z *= keep; }
      if (!p || !p.lLeg) { this.leftLeg.rotation.y *= keep; this.leftLeg.rotation.z *= keep; }
      if (!p || p.tailBack === undefined) { this.tailLeft.rotation.z *= keep; this.tailRight.rotation.z *= keep; }
    };

    if (state.isParrying) {
      this.stopAnim();
      relaxUnused(null);
      this.rightArm.rotation.x = -1.35;
      this.rightArm.rotation.y = 0.72;
      this.rightForearm.rotation.x = -0.85;
      this.leftArm.rotation.x = -1.05;
      this.torso.rotation.y = -0.25;
    } else if (this.anim) {
      this.anim.time += dt;
      if (this.anim.time >= this.anim.duration) {
        this.body.rotation.y = _wrapAngle(this.body.rotation.y);
        this.anim = null;
        relaxUnused(null);
      } else {
        const prog = this.anim.time / this.anim.duration;
        const p = _sampleClip(this.anim.clip, prog);
        animState = { name: this.anim.name, progress: prog };
        clipSpin = this.anim.spinBoost || 0;
        relaxUnused(p);
        if (p.body) { this.body.rotation.set(p.body[0], p.body[1], p.body[2]); }
        if (p.bodyY !== undefined) this.body.position.y = p.bodyY;
        if (p.torso) this.torso.rotation.set(p.torso[0], p.torso[1], p.torso[2]);
        if (p.head) this.headGroup.rotation.set(p.head[0], p.head[1], p.head[2]);
        if (p.rArm) this.rightArm.rotation.set(p.rArm[0], p.rArm[1], p.rArm[2]);
        if (p.rFore !== undefined) this.rightForearm.rotation.x = p.rFore;
        if (p.lArm) this.leftArm.rotation.set(p.lArm[0], p.lArm[1], p.lArm[2]);
        if (p.lFore !== undefined) this.leftForearm.rotation.x = p.lFore;
        if (p.hand) this.handSocket.rotation.set(p.hand[0], p.hand[1], p.hand[2]);
        if (p.rLeg) this.rightLeg.rotation.set(p.rLeg[0], p.rLeg[1], p.rLeg[2]);
        if (p.rShin !== undefined) this.rightShin.rotation.x = p.rShin;
        if (p.lLeg) this.leftLeg.rotation.set(p.lLeg[0], p.lLeg[1], p.lLeg[2]);
        if (p.lShin !== undefined) this.leftShin.rotation.x = p.lShin;
        if (p.tailBack !== undefined) {
          this.tailBack.rotation.x = Math.max(flare, p.tailBack);
          const sideFlare = Math.max(0, p.tailBack - 0.14) * 0.42;
          this.tailLeft.rotation.z = sideFlare;
          this.tailRight.rotation.z = -sideFlare;
        }
        if (this.anim.name === 'kajiri_barrage' && prog > 0.10 && prog < 0.90) {
          const vib = Math.sin(time * 52) * 0.042;
          this.rightArm.rotation.x += vib;
          this.torso.rotation.x -= vib * 0.35;
        }
      }
    } else if (state.attackTimer > 0 && state.allowLegacyAttack !== false) {
      relaxUnused({ rArm: true, lArm: true, torso: true });
      this.rightArm.rotation.z += (-0.10 - this.rightArm.rotation.z) * decay;
      this.leftArm.rotation.z += (0.10 - this.leftArm.rotation.z) * decay;
      const p = 1 - Math.min(1, state.attackTimer / 0.34);
      const swing = Math.sin(p * Math.PI);
      if (state.comboStep === 1) {
        this.rightArm.rotation.x = -1.2 - swing * 0.85;
        this.rightArm.rotation.y = -0.9 + swing * 2.0;
        this.torso.rotation.y = 0.28 - swing * 0.56;
      } else if (state.comboStep === 2) {
        this.rightArm.rotation.x = -1.05 - swing * 0.9;
        this.rightArm.rotation.y = 0.9 - swing * 2.0;
        this.torso.rotation.y = -0.28 + swing * 0.56;
      } else {
        this.rightArm.rotation.x = -2.2 + swing * 1.65;
        this.rightArm.rotation.y = -0.3 + swing * 1.1;
        this.torso.rotation.y = swing * 0.36;
      }
      this.leftArm.rotation.x = this.quinqueOffhand ? -1.15 - swing * 0.9 : -0.45;
      this.rightForearm.rotation.x = -0.15;
    } else {
      relaxUnused(null);
    }

    if (this.armorMesh) {
      this.armorMesh.rotation.y = this.torso.rotation.y;
      this.armorMesh.rotation.x = this.torso.rotation.x * 0.5;
    }
    if (this.kaguneMesh) animateKagune(this.kaguneMesh, time, state.attackTimer, isMoving, animState);
    if (this.quinqueMesh) {
      const spinBoost = Math.max(state.spinBoost || 0, clipSpin, state.attackTimer > 0 ? 0.95 : 0);
      animateQuinque(this.quinqueMesh, time, state.attackTimer, { dt, spinBoost });
    }
  }

  dispose() {
    this._clearArmor();
    if (this.faceMat) this.faceMat.dispose();
    disposeSubtree(this.root);
    for (let i = 0; i < this.materials.length; i++) {
      const m = this.materials[i];
      if (m && !m.userData?.shared && typeof m.dispose === 'function') {
        if (m.map && !m.map.userData?.shared && typeof m.map.dispose === 'function') m.map.dispose();
        if (m.emissiveMap && !m.emissiveMap.userData?.shared && typeof m.emissiveMap.dispose === 'function') m.emissiveMap.dispose();
        m.dispose();
      }
    }
    this.materials.length = 0;
    this.outlines.length = 0;
  }
}
