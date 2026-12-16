import * as THREE from '../three.js';

let cachedGradient = null;
let cachedGlow = null;
const facadeCache = [];
const outfitTexCache = new Map();
const armorTexCache = new Map();
const faceTexCache = new Map();
const v32TexCache = new Map();
const bladeTexCache = new Map();
const animeFaceCache = new Map();
let cachedSky = null;
let cachedMetroTile = null;

function markShared(tex) {
  tex.userData = tex.userData || {};
  tex.userData.shared = true;
  return tex;
}

export function applyAniso(tex, maxAniso = 4) {
  if (tex && typeof maxAniso === 'number' && maxAniso > 1) {
    tex.anisotropy = Math.min(4, maxAniso);
  }
  return tex;
}

export function getToonGradient() {
  if (cachedGradient) return cachedGradient;
  // v3.2: Çivit-lacivert gölgeli 4 basamaklı cilalı anime cel-shading rampası
  const data = new Uint8Array([
    76, 80, 114, 255,
    136, 144, 182, 255,
    206, 212, 232, 255,
    255, 252, 248, 255,
  ]);
  const tex = new THREE.DataTexture(data, 4, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  cachedGradient = markShared(tex);
  return tex;
}

export function createToonMaterial(opts = {}) {
  const { rimColor, rimStrength = 0, rimStepped = false, specStrength = 0, ...rest } = opts;
  const mat = new THREE.MeshToonMaterial({
    gradientMap: getToonGradient(),
    ...rest,
  });
  const hasRim = rimColor !== undefined && rimStrength > 0;
  const hasSpec = specStrength > 0;
  if (hasRim || hasSpec) {
    const col = new THREE.Color(hasRim ? rimColor : 0xffffff);
    const cacheKey = `toon_v32_${hasRim ? 1 : 0}_${rimStepped ? 1 : 0}_${hasSpec ? 1 : 0}`;
    mat.customProgramCacheKey = () => cacheKey;
    mat.onBeforeCompile = (shader) => {
      if (!shader || !shader.fragmentShader) return;
      let uniformsDecl = '#include <common>\n';
      let inject = '';
      if (hasRim) {
        shader.uniforms.uRimColor = { value: col };
        shader.uniforms.uRimStrength = { value: rimStrength };
        uniformsDecl += 'uniform vec3 uRimColor;\nuniform float uRimStrength;\n';
        if (rimStepped) {
          inject += 'float vRimRaw = 1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0);\n';
          inject += 'float vRimF = smoothstep(0.54, 0.66, vRimRaw);\n';
        } else {
          inject += 'float vRimF = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), 2.8);\n';
        }
        inject += 'gl_FragColor.rgb += uRimColor * vRimF * uRimStrength;\n';
      }
      if (hasSpec) {
        shader.uniforms.uSpecStrength = { value: specStrength };
        uniformsDecl += 'uniform float uSpecStrength;\n';
        inject += 'vec3 vSpecV = normalize(vViewPosition);\n';
        inject += 'vec3 vSpecL = normalize(vec3(-0.35, 0.72, 0.58));\n';
        inject += 'vec3 vSpecH = normalize(vSpecV + vSpecL);\n';
        inject += 'float vSpecNdH = max(dot(normalize(vNormal), vSpecH), 0.0);\n';
        inject += 'float vSpecBand = smoothstep(0.89, 0.94, vSpecNdH);\n';
        inject += 'gl_FragColor.rgb += vec3(1.0, 0.98, 0.96) * vSpecBand * uSpecStrength * 0.62;\n';
      }
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', uniformsDecl)
        .replace('#include <dithering_fragment>', inject + '#include <dithering_fragment>');
    };
  }
  return mat;
}

export function getGlowTexture() {
  if (cachedGlow) return cachedGlow;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.28, 'rgba(255,255,255,0.64)');
  g.addColorStop(0.65, 'rgba(255,255,255,0.14)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGlow = markShared(tex);
  return tex;
}

export function createSkyDomeTexture() {
  if (cachedSky) return cachedSky;
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0.0, '#16223d');
  g.addColorStop(0.32, '#24385e');
  g.addColorStop(0.58, '#3c4e74');
  g.addColorStop(0.80, '#6e5a78');
  g.addColorStop(1.0, '#2b3650');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  cachedSky = markShared(tex);
  return tex;
}

export function createAsphaltTexture(maxAniso = 4) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d3548';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1400; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const v = 38 + ((i * 29) % 26);
    ctx.fillStyle = `rgb(${v},${v + 5},${v + 14})`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.fillStyle = 'rgba(110, 148, 198, 0.34)';
  for (let i = 0; i < 12; i++) {
    ctx.beginPath();
    ctx.ellipse((i * 53 + 20) % 256, (i * 91 + 30) % 256, 18 + (i % 16), 8 + (i % 10), i * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.colorSpace = THREE.SRGBColorSpace;
  return applyAniso(tex, maxAniso);
}

export function createRoadTexture(maxAniso = 4) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#262e40';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(226, 236, 252, 0.62)';
  ctx.fillRect(10, 0, 5, 256);
  ctx.fillRect(241, 0, 5, 256);

  ctx.fillStyle = 'rgba(255, 206, 102, 0.78)';
  for (let y = 16; y < 256; y += 64) {
    ctx.fillRect(125, y, 6, 36);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return applyAniso(tex, maxAniso);
}

export function createBuildingFacade(variant = 0, maxAniso = 4) {
  const idx = variant % 4;
  if (facadeCache[idx]) return facadeCache[idx];
  const palettes = [
    { wall: '#3f4b64', amb: '#2c364c', trim: '#566584', win: ['#ffe0a3', '#8ad8f5', '#f28cb6', '#283248'] },
    { wall: '#4a5368', amb: '#333b4e', trim: '#626d88', win: ['#ffd58a', '#78cef0', '#2b344a', '#242c40'] },
    { wall: '#3d4558', amb: '#2b3244', trim: '#545d78', win: ['#f59ec0', '#96e2f8', '#ffe6b8', '#262e42'] },
    { wall: '#504658', amb: '#383042', trim: '#6a5b76', win: ['#f7c986', '#ef7696', '#2f293d', '#282334'] },
  ];
  const p = palettes[idx];
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');

  const ec = document.createElement('canvas');
  ec.width = 256;
  ec.height = 256;
  const ectx = ec.getContext('2d');

  ctx.fillStyle = p.wall;
  ctx.fillRect(0, 0, 256, 256);
  ectx.fillStyle = p.amb;
  ectx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = p.trim;
  for (let y = 0; y < 256; y += 32) ctx.fillRect(0, y, 256, 4);
  for (let x = 0; x < 256; x += 64) {
    ctx.fillRect(x, 0, 5, 256);
    ectx.fillStyle = '#1b2232';
    ectx.fillRect(x, 0, 5, 256);
  }
  ctx.strokeStyle = '#1d2434';
  ctx.lineWidth = 2;
  for (let y = 32; y < 256; y += 32) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
  }

  const cols = 4;
  const rows = 6;
  const cellW = 64;
  const cellH = 42;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const seed = (idx * 37 + r * 19 + col * 53) % 100;
      const isGround = r === rows - 1;
      const lit = isGround ? seed < 78 : seed < 55;
      const winCol = isGround ? (col % 2 === 0 ? '#ffd894' : '#8ce0ff') : p.win[seed % (p.win.length - 1)];
      const x = 14 + col * cellW;
      const y = 8 + r * cellH;
      ctx.fillStyle = '#1c2333';
      ctx.fillRect(x - 2, y - 2, 40, isGround ? 31 : 28);
      ectx.fillStyle = '#141a28';
      ectx.fillRect(x - 2, y - 2, 40, isGround ? 31 : 28);
      ctx.fillStyle = lit ? winCol : '#263046';
      ctx.fillRect(x, y, 36, isGround ? 27 : 24);
      if (lit) {
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(x + 2, y + 2, 32, 6);
        ectx.fillStyle = winCol;
        ectx.fillRect(x + 1, y + 1, 34, isGround ? 25 : 22);
        ctx.fillStyle = 'rgba(20,26,38,0.45)';
        ctx.fillRect(x + 17, y, 2, isGround ? 27 : 24);
        ectx.fillStyle = '#20283a';
        ectx.fillRect(x + 17, y, 2, isGround ? 27 : 24);
      }
    }
  }

  const map = new THREE.CanvasTexture(c);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);
  map.colorSpace = THREE.SRGBColorSpace;
  applyAniso(map, maxAniso);

  const emissiveMap = new THREE.CanvasTexture(ec);
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.RepeatWrapping;
  emissiveMap.repeat.set(2, 2);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  applyAniso(emissiveMap, maxAniso);

  facadeCache[idx] = { map: markShared(map), emissiveMap: markShared(emissiveMap) };
  return facadeCache[idx];
}

export function createMetroTileTexture(maxAniso = 4) {
  if (cachedMetroTile) return cachedMetroTile;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2d3850';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#1b2334';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(76, 224, 255, 0.08)';
  ctx.fillRect(4, 4, 56, 56);
  ctx.fillRect(132, 132, 56, 56);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  applyAniso(tex, maxAniso);
  cachedMetroTile = markShared(tex);
  return tex;
}

export function createOutfitTexture(faction, outfitId, coatHex, accentHex, trimHex) {
  const key = `${faction}_${outfitId}_${coatHex}_${accentHex}_${trimHex}`;
  if (outfitTexCache.has(key)) return outfitTexCache.get(key);
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const hex = (n) => `#${(n >>> 0).toString(16).padStart(6, '0')}`;
  const coat = hex(coatHex);
  const acc = hex(accentHex);
  const trim = hex(trimHex);

  ctx.fillStyle = coat;
  ctx.fillRect(0, 0, 128, 128);

  // Dikiş çizgileri
  ctx.strokeStyle = 'rgba(0,0,0,0.38)';
  ctx.lineWidth = 2;
  ctx.strokeRect(4, 4, 120, 120);
  ctx.beginPath(); ctx.moveTo(64, 0); ctx.lineTo(64, 128); ctx.stroke();

  if (outfitId === 'anteiku_waiter') {
    // Beyaz V gömlek + kravat + alt önlük
    ctx.fillStyle = '#f2ede6';
    ctx.beginPath(); ctx.moveTo(42, 0); ctx.lineTo(86, 0); ctx.lineTo(64, 54); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#18181f';
    ctx.fillRect(60, 0, 8, 42);
    ctx.fillStyle = '#2b1b15';
    ctx.fillRect(0, 86, 128, 42);
    ctx.fillStyle = trim;
    ctx.fillRect(0, 84, 128, 4);
  } else if (outfitId === 'std_trench' || outfitId === 'special_coat') {
    // CCG yakalık, kravat, çift sıra düğme ve kemer
    ctx.fillStyle = '#0f172a';
    ctx.beginPath(); ctx.moveTo(42, 0); ctx.lineTo(86, 0); ctx.lineTo(64, 48); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath(); ctx.moveTo(48, 0); ctx.lineTo(80, 0); ctx.lineTo(64, 42); ctx.closePath(); ctx.fill();
    ctx.fillStyle = acc;
    ctx.fillRect(60, 0, 8, 38);
    ctx.fillStyle = outfitId === 'special_coat' ? '#ffb703' : '#334155';
    for (let y = 32; y <= 76; y += 18) {
      ctx.fillRect(42, y, 6, 6);
      ctx.fillRect(80, y, 6, 6);
    }
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 86, 128, 12);
    ctx.fillStyle = trim;
    ctx.fillRect(54, 85, 20, 14);
  } else if (outfitId === 'tac_vest' || outfitId === 'night_ops') {
    // Zırhlı yelek panelleri + neon şeritler
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(16, 14, 40, 34);
    ctx.fillRect(72, 14, 40, 34);
    ctx.fillRect(16, 56, 40, 26);
    ctx.fillRect(72, 56, 40, 26);
    ctx.fillStyle = acc;
    ctx.fillRect(16, 46, 40, 3);
    ctx.fillRect(72, 46, 40, 3);
    ctx.fillStyle = '#0b101a';
    ctx.fillRect(0, 90, 128, 12);
    ctx.fillStyle = trim;
    ctx.fillRect(56, 89, 16, 14);
  } else if (outfitId === 'aogiri_cloak' || outfitId === 'ward_drifter') {
    // V yaka neon trim + orta şerit + kemer
    ctx.fillStyle = acc;
    ctx.beginPath(); ctx.moveTo(36, 0); ctx.lineTo(92, 0); ctx.lineTo(64, 56); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#09070c';
    ctx.beginPath(); ctx.moveTo(46, 0); ctx.lineTo(82, 0); ctx.lineTo(64, 42); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim;
    ctx.fillRect(61, 52, 6, 76);
    ctx.fillStyle = '#0c0d14';
    ctx.fillRect(0, 88, 128, 10);
  } else {
    // night_suit: sade şık Ghoul tulumu
    ctx.fillStyle = acc;
    ctx.fillRect(0, 0, 128, 12);
    ctx.fillRect(60, 12, 8, 74);
    ctx.fillStyle = '#07080d';
    ctx.fillRect(0, 86, 128, 11);
    ctx.fillStyle = trim;
    ctx.fillRect(56, 85, 16, 13);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  markShared(tex);
  outfitTexCache.set(key, tex);
  return tex;
}

export function createArmorTexture(kind = 'arata') {
  if (armorTexCache.has(kind)) return armorTexCache.get(kind);
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const isKak = kind === 'kakuja';

  if (isKak) {
    // Okunaklı koyu bordo kitin plakaları ve ince parlak çatlaklar
    ctx.fillStyle = '#4e1420';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = -12; y < 140; y += 20) {
      ctx.fillStyle = (y / 20) % 2 === 0 ? '#5e1a28' : '#3d0e18';
      ctx.beginPath();
      ctx.moveTo(0, y + 6); ctx.lineTo(64, y + 18); ctx.lineTo(128, y + 6);
      ctx.lineTo(128, y + 20); ctx.lineTo(64, y + 32); ctx.lineTo(0, y + 20);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#180409'; ctx.lineWidth = 2.5; ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 36, 66, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(64, 0); ctx.lineTo(59, 44); ctx.lineTo(69, 86); ctx.lineTo(64, 128);
    ctx.stroke();
  } else {
    // Arata: temiz koyu arduvaz-indigo fasetli metal paneller (kare kutu yok!)
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, '#5a5375');
    g.addColorStop(0.5, '#433d5a');
    g.addColorStop(1, '#2f2a42');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    // İnce V-şevron panel derzleri
    ctx.strokeStyle = '#191626';
    ctx.lineWidth = 3;
    for (let y = 24; y < 120; y += 30) {
      ctx.beginPath();
      ctx.moveTo(4, y - 8); ctx.lineTo(64, y + 8); ctx.lineTo(124, y - 8);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(165, 155, 210, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(64, 0); ctx.lineTo(64, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  markShared(tex);
  armorTexCache.set(kind, tex);
  return tex;
}

export function createFaceTexture(faction, deployed = false, oneEyed = true) {
  const key = `${faction}_${deployed ? 1 : 0}_${oneEyed ? 1 : 0}`;
  if (faceTexCache.has(key)) return faceTexCache.get(key);
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ebd0be';
  ctx.fillRect(0, 0, 128, 128);

  // Hafif anime yanak gölgesi
  ctx.fillStyle = 'rgba(180, 120, 100, 0.14)';
  ctx.fillRect(0, 88, 128, 40);

  const drawEye = (cx, isKakugan) => {
    // Kaş
    ctx.fillStyle = '#1b1d26';
    ctx.fillRect(cx - 16, 40, 32, 4);
    // Sklera
    ctx.fillStyle = isKakugan ? '#070408' : '#ffffff';
    ctx.fillRect(cx - 14, 52, 28, 16);
    // İris
    ctx.fillStyle = isKakugan ? '#ff123c' : faction === 'ccg' ? '#214066' : '#2d3142';
    ctx.beginPath();
    ctx.arc(cx, 60, isKakugan ? 6.2 : 5.8, 0, Math.PI * 2);
    ctx.fill();
    // Göz bebeği / parlama
    ctx.fillStyle = isKakugan ? '#ffd6de' : '#0b0e14';
    ctx.beginPath();
    ctx.arc(cx, 60, isKakugan ? 2.2 : 2.6, 0, Math.PI * 2);
    ctx.fill();
    if (!isKakugan) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(cx - 4, 55, 3, 3);
    }
    // Üst kirpik
    ctx.fillStyle = '#090a10';
    ctx.fillRect(cx - 15, 50, 30, 4);
  };

  if (faction === 'ghoul') {
    const active = deployed;
    drawEye(40, active && !oneEyed);
    drawEye(88, active || oneEyed);
  } else {
    drawEye(40, false);
    drawEye(88, false);
  }

  // Burun & ciddi ağız çizgisi
  ctx.fillStyle = 'rgba(120, 72, 58, 0.45)';
  ctx.fillRect(63, 74, 2, 7);
  ctx.fillStyle = 'rgba(95, 52, 46, 0.65)';
  ctx.fillRect(54, 94, 20, 3);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  markShared(tex);
  faceTexCache.set(key, tex);
  return tex;
}

export function createNeonSignTexture(text, color = '#ff2549', bg = '#12060d', vertical = false) {
  const c = document.createElement('canvas');
  c.width = vertical ? 96 : 320;
  c.height = vertical ? 320 : 96;
  const ctx = c.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, c.width, c.height);

  ctx.strokeStyle = color;
  ctx.lineWidth = 6;
  ctx.strokeRect(5, 5, c.width - 10, c.height - 10);

  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = color;
  ctx.shadowBlur = 16;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (vertical) {
    const chars = [...text];
    const step = (c.height - 44) / Math.max(chars.length, 1);
    const fontSize = Math.min(34, Math.max(18, Math.floor(step * 0.82)));
    ctx.font = `900 ${fontSize}px system-ui, sans-serif`;
    chars.forEach((ch, idx) => {
      ctx.fillText(ch, c.width / 2, 26 + step * idx + step * 0.5);
    });
  } else {
    ctx.font = '900 36px system-ui, sans-serif';
    ctx.fillText(text, c.width / 2, c.height / 2 + 2, c.width - 28);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createAnteikuTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#5a3a30';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#6f4638';
  for (let y = 0; y < 256; y += 16) {
    const off = (y / 16) % 2 === 0 ? 0 : 16;
    for (let x = -16; x < 256; x += 32) {
      ctx.fillRect(x + off, y + 1, 29, 13);
    }
  }
  ctx.fillStyle = '#3c241a';
  ctx.fillRect(0, 128, 256, 128);
  const drawWarmWin = (x, y, w, h) => {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#ffd88a');
    g.addColorStop(1, '#ff9c38');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#2c1810';
    ctx.lineWidth = 4;
    ctx.strokeRect(x, y, w, h);
    ctx.beginPath(); ctx.moveTo(x + w / 2, y); ctx.lineTo(x + w / 2, y + h); ctx.stroke();
  };
  drawWarmWin(20, 148, 72, 76);
  drawWarmWin(164, 148, 72, 76);
  drawWarmWin(104, 152, 48, 92);
  drawWarmWin(28, 36, 54, 62);
  drawWarmWin(102, 36, 54, 62);
  drawWarmWin(176, 36, 54, 62);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCcgTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#2f4058';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 18; y < 240; y += 36) {
    const g = ctx.createLinearGradient(0, y, 256, y);
    g.addColorStop(0, '#2a5678');
    g.addColorStop(0.5, '#58c7f3');
    g.addColorStop(1, '#254c6b');
    ctx.fillStyle = g;
    ctx.fillRect(14, y, 228, 18);
  }
  ctx.fillStyle = '#243248';
  for (let x = 0; x <= 256; x += 64) {
    ctx.fillRect(x - 5, 0, 10, 256);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


// ==================== v3.2 Cilalı Organik Prosedürel Canvas2D Dokular ====================
function _makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function _vgrad(ctx, w, h, cTop, cBot) {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, cTop);
  g.addColorStop(1, cBot);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function _poly(ctx, pts, fill, stroke, lw = 2) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw; ctx.stroke(); }
}

function _line(ctx, pts, stroke, lw = 2) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function _glowLine(ctx, pts, lw, alpha = 1.0) {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = `rgba(255,255,255,${(alpha * 0.28).toFixed(2)})`;
  ctx.lineWidth = lw + 6;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 7;
  ctx.strokeStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
  ctx.lineWidth = lw;
  ctx.stroke();
  ctx.restore();
}

function _toTex(c, isColor = true) {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  return markShared(tex);
}

export function getV32Texture(key) {
  if (v32TexCache.has(key)) return v32TexCache.get(key);
  let tex = null;

  if (key === 'arata_porcelain') {
    const [c, ctx] = _makeCanvas(128, 128);
    _vgrad(ctx, 128, 128, '#ffffff', '#d6dae4');
    _line(ctx, [[0, 10], [128, 10]], '#c3c8d4', 2);
    _line(ctx, [[0, 118], [128, 118]], '#afb6c4', 2);
    tex = _toTex(c);
  } else if (key === 'arata_chest') {
    const [c, ctx] = _makeCanvas(256, 256);
    _vgrad(ctx, 256, 256, '#fefeff', '#ced4e0');
    for (let k = 0; k < 14; k++) {
      ctx.strokeStyle = `rgba(110,118,136,${((14 - k) * 4.2 / 255).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.strokeRect(k + 0.5, k + 0.5, 255 - k * 2, 255 - k * 2);
    }
    const cx = 128;
    for (const s of [-1, 1]) {
      _poly(ctx, [[cx + s * 14, 42], [cx + s * 92, 56], [cx + s * 112, 118], [cx + s * 64, 152], [cx + s * 18, 118]], '#eef1f8');
      _poly(ctx, [[cx + s * 22, 134], [cx + s * 78, 162], [cx + s * 58, 222], [cx + s * 10, 204]], '#d8deea');
      _line(ctx, [[cx + s * 14, 42], [cx + s * 92, 56], [cx + s * 112, 118], [cx + s * 64, 152], [cx + s * 18, 118]], '#6c7486', 3);
      _line(ctx, [[cx + s * 64, 152], [cx + s * 108, 186]], '#7a8294', 2);
      _line(ctx, [[cx + s * 18, 118], [cx + s * 54, 224]], '#747c8e', 2);
      _line(ctx, [[cx + s * 18, 108], [cx + s * 58, 92], [cx + s * 102, 52]], '#484e60', 7);
      _line(ctx, [[cx + s * 58, 92], [cx + s * 108, 116]], '#4e5466', 5);
      _line(ctx, [[cx + s * 16, 122], [cx + s * 52, 154], [cx + s * 34, 218]], '#4e5466', 5);
      ctx.fillStyle = '#7e8698';
      for (const [rx, ry] of [[28, 114], [86, 68], [98, 124], [48, 206]]) {
        ctx.beginPath(); ctx.arc(cx + s * rx, ry, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
    _line(ctx, [[128, 20], [128, 244]], '#70788a', 3);
    tex = _toTex(c);
  } else if (key === 'arata_chest_em') {
    const [c, ctx] = _makeCanvas(256, 256);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 256, 256);
    const cx = 128;
    for (const s of [-1, 1]) {
      _glowLine(ctx, [[cx + s * 18, 108], [cx + s * 58, 92], [cx + s * 102, 52]], 6, 1.0);
      _glowLine(ctx, [[cx + s * 58, 92], [cx + s * 108, 116]], 4, 0.95);
      _glowLine(ctx, [[cx + s * 16, 122], [cx + s * 52, 154], [cx + s * 34, 218]], 4, 0.95);
    }
    tex = _toTex(c);
  } else if (key === 'arata_back') {
    const [c, ctx] = _makeCanvas(256, 256);
    _vgrad(ctx, 256, 256, '#fefeff', '#ccd2e0');
    _poly(ctx, [[24, 28], [220, 48], [232, 168], [118, 228], [20, 184]], '#ecf0f8', '#6c7488', 3);
    _line(ctx, [[22, 66], [116, 108], [198, 198]], '#484e60', 8);
    _line(ctx, [[48, 96], [196, 112]], '#7a8294', 2);
    _line(ctx, [[84, 158], [218, 142]], '#7a8294', 2);
    for (let k = 0; k < 12; k++) {
      ctx.strokeStyle = `rgba(112,120,138,${((12 - k) * 4 / 255).toFixed(3)})`;
      ctx.strokeRect(k + 0.5, k + 0.5, 255 - k * 2, 255 - k * 2);
    }
    tex = _toTex(c);
  } else if (key === 'arata_back_em') {
    const [c, ctx] = _makeCanvas(256, 256);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 256, 256);
    _glowLine(ctx, [[22, 66], [116, 108], [198, 198]], 6, 1.0);
    _glowLine(ctx, [[116, 108], [222, 92]], 2.5, 0.82);
    tex = _toTex(c);
  } else if (key === 'arata_pauldron') {
    const [c, ctx] = _makeCanvas(256, 256);
    _vgrad(ctx, 256, 256, '#ffffff', '#ced4e2');
    _line(ctx, [[16, 186], [128, 206], [240, 186]], '#444a5c', 9);
    _line(ctx, [[12, 202], [128, 222], [244, 202]], '#60687a', 3);
    _line(ctx, [[28, 112], [128, 136], [228, 112]], '#788092', 3);
    _line(ctx, [[128, 18], [128, 238]], '#7e8698', 2);
    for (let k = 0; k < 10; k++) {
      ctx.strokeStyle = `rgba(110,118,136,${((10 - k) * 4 / 255).toFixed(3)})`;
      ctx.strokeRect(k + 0.5, k + 0.5, 255 - k * 2, 255 - k * 2);
    }
    tex = _toTex(c);
  } else if (key === 'arata_pauldron_em') {
    const [c, ctx] = _makeCanvas(256, 256);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 256, 256);
    _glowLine(ctx, [[16, 186], [128, 206], [240, 186]], 5, 1.0);
    tex = _toTex(c);
  } else if (key === 'arata_plate') {
    const [c, ctx] = _makeCanvas(256, 256);
    _vgrad(ctx, 256, 256, '#fefeff', '#cad0de');
    for (const s of [-1, 1]) {
      _line(ctx, [[128 + s * 36, 16], [128 + s * 48, 128], [128 + s * 28, 240]], '#70788a', 3);
      _line(ctx, [[128 + s * 82, 48], [128 + s * 82, 208]], '#868ea0', 2);
    }
    _line(ctx, [[20, 56], [128, 74], [236, 56]], '#747c8e', 3);
    _line(ctx, [[24, 204], [128, 218], [232, 204]], '#747c8e', 3);
    _line(ctx, [[128, 36], [128, 222]], '#4a5064', 7);
    tex = _toTex(c);
  } else if (key === 'arata_plate_em') {
    const [c, ctx] = _makeCanvas(256, 256);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 256, 256);
    _glowLine(ctx, [[128, 36], [128, 222]], 5, 1.0);
    _glowLine(ctx, [[106, 70], [128, 86], [150, 70]], 3, 0.86);
    tex = _toTex(c);
  } else if (key === 'arata_tail' || key === 'coat_tail') {
    const withSeams = key === 'arata_tail';
    const [c, ctx] = _makeCanvas(512, 256);
    _vgrad(ctx, 512, 256, '#f2f5fa', '#c2cad8');
    // Dikey kumaş pilileri
    for (let x = 0; x < 512; x += 2) {
      const xn = x / 512;
      const folds = (0.5 + 0.5 * Math.sin(xn * Math.PI * 10)) * 0.65 + (0.5 + 0.5 * Math.sin(xn * Math.PI * 22 + 1.1)) * 0.35;
      const dark = (1 - folds) * 0.22;
      const fg = ctx.createLinearGradient(0, 0, 0, 256);
      fg.addColorStop(0, `rgba(28,34,52,${(dark * 0.35).toFixed(3)})`);
      fg.addColorStop(1, `rgba(28,34,52,${dark.toFixed(3)})`);
      ctx.fillStyle = fg;
      ctx.fillRect(x, 0, 2, 256);
    }
    const topSh = ctx.createLinearGradient(0, 0, 0, 26);
    topSh.addColorStop(0, 'rgba(20,26,42,0.28)');
    topSh.addColorStop(1, 'rgba(20,26,42,0)');
    ctx.fillStyle = topSh; ctx.fillRect(0, 0, 512, 26);
    const botSh = ctx.createLinearGradient(0, 228, 0, 256);
    botSh.addColorStop(0, 'rgba(20,26,42,0)');
    botSh.addColorStop(1, 'rgba(20,26,42,0.26)');
    ctx.fillStyle = botSh; ctx.fillRect(0, 228, 512, 28);
    _line(ctx, [[6, 0], [6, 256]], '#4e566a', 8);
    _line(ctx, [[505, 0], [505, 256]], '#4e566a', 8);
    _line(ctx, [[0, 248], [512, 248]], '#565e72', 7);
    if (withSeams) {
      for (const sx of [118, 256, 394]) _line(ctx, [[sx, 0], [sx, 244]], 'rgba(122,130,148,0.75)', 2);
      _line(ctx, [[256, 136], [256, 256]], 'rgba(64,72,90,0.9)', 4);
      _line(ctx, [[0, 46], [128, 66], [256, 54], [384, 66], [512, 46]], 'rgba(116,124,142,0.86)', 3);
    }
    tex = _toTex(c);
  } else if (key === 'arata_tail_em') {
    const [c, ctx] = _makeCanvas(512, 256);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 512, 256);
    _glowLine(ctx, [[0, 240], [512, 240]], 3, 0.82);
    _glowLine(ctx, [[14, 12], [14, 240]], 2, 0.72);
    _glowLine(ctx, [[497, 12], [497, 240]], 2, 0.72);
    tex = _toTex(c);
  } else if (key === 'hair_strand') {
    const [c, ctx] = _makeCanvas(128, 256);
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.0, '#b4bacb');
    g.addColorStop(0.22, '#d8deec');
    g.addColorStop(0.30, '#ffffff');
    g.addColorStop(0.40, '#ccd3e4');
    g.addColorStop(0.62, '#e2e7f4');
    g.addColorStop(1.0, '#d8deec');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 256);
    for (let x = 0; x < 128; x += 2) {
      const a = 0.04 + 0.06 * (0.5 + 0.5 * Math.sin((x / 128) * Math.PI * 24));
      ctx.fillStyle = x % 4 === 0 ? `rgba(255,255,255,${a.toFixed(3)})` : `rgba(45,52,78,${(a * 0.85).toFixed(3)})`;
      ctx.fillRect(x, 0, 2, 256);
    }
    tex = _toTex(c);
  } else if (key === 'skin_head') {
    const [c, ctx] = _makeCanvas(128, 128);
    _vgrad(ctx, 128, 128, '#fffaf6', '#f8e2d8');
    tex = _toTex(c);
  } else if (key === 'cloth_hoodie' || key === 'cloth_trench_top' || key === 'cloth_sleeve' || key === 'cloth_pants') {
    const w = key === 'cloth_sleeve' ? 128 : 256;
    const h = 256;
    const [c, ctx] = _makeCanvas(w, h);
    _vgrad(ctx, w, h, '#f2f4f8', '#bac0ce');
    const amp = key === 'cloth_trench_top' ? 0.08 : 0.14;
    for (let y = 0; y < h; y += 8) {
      for (let x = 0; x < w; x += 8) {
        const w1 = Math.sin((x / w) * Math.PI * 8 + (y / h) * Math.PI * 3) * 0.5;
        const w2 = Math.sin((y / h) * Math.PI * 12 - (x / w) * Math.PI * 4) * 0.35;
        const a = Math.max(0, (0.5 - 0.5 * (w1 + w2)) * amp);
        ctx.fillStyle = `rgba(24,30,48,${a.toFixed(3)})`;
        ctx.fillRect(x, y, 8, 8);
      }
    }
    if (key === 'cloth_hoodie') {
      _line(ctx, [[64, 0], [64, 256]], 'rgba(158,166,184,0.48)', 2);
      _line(ctx, [[192, 0], [192, 256]], 'rgba(158,166,184,0.48)', 2);
      _line(ctx, [[72, 185], [184, 185]], 'rgba(154,162,180,0.48)', 2);
      _line(ctx, [[72, 185], [46, 232]], 'rgba(154,162,180,0.48)', 2);
      _line(ctx, [[184, 185], [210, 232]], 'rgba(154,162,180,0.48)', 2);
    } else if (key === 'cloth_trench_top') {
      _line(ctx, [[86, 40], [86, 256]], 'rgba(156,164,180,0.72)', 2);
      _line(ctx, [[170, 40], [170, 256]], 'rgba(156,164,180,0.72)', 2);
      ctx.fillStyle = 'rgba(64,72,90,0.9)';
      for (const bx of [106, 150]) {
        for (const by of [152, 188, 222]) {
          ctx.beginPath(); ctx.arc(bx, by, 5, 0, Math.PI * 2); ctx.fill();
        }
      }
      _line(ctx, [[128, 118], [128, 256]], 'rgba(140,148,164,0.82)', 2);
    } else if (key === 'cloth_pants') {
      _line(ctx, [[64, 0], [64, 256]], 'rgba(128,136,152,0.62)', 2);
      _line(ctx, [[192, 0], [192, 256]], 'rgba(128,136,152,0.62)', 2);
    }
    tex = _toTex(c);
  } else if (key === 'undersuit') {
    const [c, ctx] = _makeCanvas(128, 128);
    ctx.fillStyle = '#dce0ea';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 8) _line(ctx, [[0, y], [128, y]], '#b6bcca', 2);
    for (let x = 0; x < 128; x += 16) _line(ctx, [[x, 0], [x, 128]], '#c0c6d4', 1);
    tex = _toTex(c);
  } else if (key === 'mask_arata_jaw') {
    const [c, ctx] = _makeCanvas(256, 256);
    _vgrad(ctx, 256, 256, '#fcfeff', '#ced4e2');
    _line(ctx, [[128, 16], [128, 244]], '#60687c', 4);
    for (const s of [-1, 1]) _line(ctx, [[128 + s * 36, 70], [128 + s * 104, 48]], '#444a5c', 9);
    for (const y of [84, 138, 186]) _line(ctx, [[12, y - 28], [128, y], [244, y - 28]], '#747c90', 3);
    for (const y of [122, 144, 166]) {
      _line(ctx, [[92, y], [122, y + 6]], '#262c3a', 4);
      _line(ctx, [[164, y], [134, y + 6]], '#262c3a', 4);
    }
    tex = _toTex(c);
  } else if (key === 'mask_arata_jaw_em') {
    const [c, ctx] = _makeCanvas(256, 256);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 256, 256);
    for (const s of [-1, 1]) {
      _glowLine(ctx, [[128 + s * 36, 70], [128 + s * 104, 48]], 6, 1.0);
      _glowLine(ctx, [[128 + s * 52, 164], [128 + s * 96, 148]], 3, 0.78);
    }
    tex = _toTex(c);
  } else if (key === 'mask_phantom') {
    const [c, ctx] = _makeCanvas(512, 512);
    _vgrad(ctx, 512, 512, '#faf6f2', '#e4deda');
    const ng = ctx.createLinearGradient(226, 0, 286, 0);
    ng.addColorStop(0, 'rgba(182,174,184,0)');
    ng.addColorStop(0.5, 'rgba(182,174,184,0.16)');
    ng.addColorStop(1, 'rgba(182,174,184,0)');
    ctx.fillStyle = ng; ctx.fillRect(226, 70, 60, 360);
    _line(ctx, [[256, 110], [256, 360]], 'rgba(255,255,255,0.76)', 5);
    for (const s of [-1, 1]) {
      const cx = 256 + s * 98;
      _poly(ctx, [
        [cx - s * 62, 236], [cx - s * 18, 176], [cx + s * 78, 142],
        [cx + s * 44, 210], [cx + s * 68, 254], [cx - s * 6, 268], [cx - s * 52, 296],
      ], '#c4122c');
      _poly(ctx, [[cx + s * 46, 272], [cx + s * 82, 292], [cx + s * 36, 294]], 'rgba(172,16,38,0.9)');
      _poly(ctx, [[cx - s * 38, 224], [cx, 198], [cx + s * 38, 208], [cx + s * 18, 244], [cx - s * 22, 244]], '#0c0a12');
      ctx.fillStyle = '#f82444';
      ctx.beginPath(); ctx.arc(cx, 224, 8, 0, Math.PI * 2); ctx.fill();
    }
    _poly(ctx, [[246, 382], [256, 434], [266, 382], [256, 370]], '#bc122c');
    _poly(ctx, [[250, 82], [256, 126], [262, 82]], '#bc122c');
    tex = _toTex(c);
  } else if (key === 'mask_phantom_em') {
    const [c, ctx] = _makeCanvas(512, 512);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 512, 512);
    for (const s of [-1, 1]) {
      const cx = 256 + s * 98;
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.32)';
      ctx.beginPath(); ctx.arc(cx, 224, 15, 0, Math.PI * 2); ctx.fill();
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(cx, 224, 9, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    tex = _toTex(c);
  } else if (key === 'kakuja_plate') {
    const [c, ctx] = _makeCanvas(256, 256);
    _vgrad(ctx, 256, 256, '#e6e8f0', '#969cb0');
    for (let y = 32; y < 256; y += 36) {
      _line(ctx, [[8, y - 14], [128, y + 10], [248, y - 14]], '#404458', 4);
    }
    _line(ctx, [[128, 10], [116, 84], [136, 158], [122, 246]], '#2e3242', 8);
    _line(ctx, [[116, 84], [48, 122]], '#2e3242', 6);
    _line(ctx, [[136, 158], [208, 192]], '#2e3242', 6);
    tex = _toTex(c);
  } else if (key === 'kakuja_plate_em') {
    const [c, ctx] = _makeCanvas(256, 256);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, 256, 256);
    _glowLine(ctx, [[128, 10], [116, 84], [136, 158], [122, 246]], 6, 1.0);
    _glowLine(ctx, [[116, 84], [48, 122]], 4, 0.92);
    _glowLine(ctx, [[136, 158], [208, 192]], 4, 0.92);
    for (const y of [68, 140, 212]) _glowLine(ctx, [[32, y - 8], [128, y + 6], [224, y - 8]], 2.5, 0.72);
    tex = _toTex(c);
  } else {
    const [c, ctx] = _makeCanvas(32, 32);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 32, 32);
    tex = _toTex(c);
  }

  v32TexCache.set(key, tex);
  return tex;
}

export function getBladeGlowTexture(energyHex = 0xff1e42) {
  const k = (energyHex >>> 0).toString(16).padStart(6, '0');
  if (bladeTexCache.has(k)) return bladeTexCache.get(k);
  const r = (energyHex >> 16) & 255;
  const g = (energyHex >> 8) & 255;
  const b = energyHex & 255;
  const lo = `rgb(${Math.round(r * 0.52)},${Math.round(g * 0.45)},${Math.round(b * 0.5)})`;
  const mid = `rgb(${r},${g},${b})`;
  const hi = `rgb(${Math.min(255, Math.round(r * 0.5 + 150))},${Math.min(255, Math.round(g * 0.5 + 145))},${Math.min(255, Math.round(b * 0.5 + 135))})`;
  const [c, ctx] = _makeCanvas(128, 128);
  const vg = ctx.createLinearGradient(0, 128, 0, 0);
  vg.addColorStop(0, lo);
  vg.addColorStop(0.55, mid);
  vg.addColorStop(1, hi);
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, 128, 128);
  const hg = ctx.createLinearGradient(0, 0, 128, 0);
  hg.addColorStop(0, 'rgba(0,0,0,0.42)');
  hg.addColorStop(0.35, 'rgba(255,255,255,0.12)');
  hg.addColorStop(0.5, 'rgba(255,255,255,0.62)');
  hg.addColorStop(0.65, 'rgba(255,255,255,0.12)');
  hg.addColorStop(1, 'rgba(0,0,0,0.42)');
  ctx.fillStyle = hg;
  ctx.fillRect(0, 0, 128, 128);
  const tex = _toTex(c);
  bladeTexCache.set(k, tex);
  return tex;
}

export function createAnimeFaceTexture({ faction = 'ccg', deployed = false, oneEyed = false, withMouth = true } = {}) {
  const key = `${faction}_${deployed ? 1 : 0}_${oneEyed ? 1 : 0}_${withMouth ? 1 : 0}`;
  if (animeFaceCache.has(key)) return animeFaceCache.get(key);
  const [c, ctx] = _makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  // Kâkül altı yumuşak gölge
  const fg = ctx.createLinearGradient(0, 0, 0, 175);
  fg.addColorStop(0, 'rgba(116,78,92,0.22)');
  fg.addColorStop(1, 'rgba(116,78,92,0)');
  ctx.fillStyle = fg;
  ctx.fillRect(40, 0, 432, 175);

  // Hafif sıcak yanak tonu
  for (const s of [-1, 1]) {
    const cx = 256 + s * 116;
    const bg = ctx.createRadialGradient(cx, 255, 6, cx, 255, 50);
    bg.addColorStop(0, 'rgba(228,128,118,0.20)');
    bg.addColorStop(1, 'rgba(228,128,118,0)');
    ctx.fillStyle = bg;
    ctx.fillRect(cx - 52, 210, 104, 90);
  }

  for (const s of [-1, 1]) {
    const isLeftEye = s === -1;
    const isKakugan = faction === 'ghoul' && deployed && (!oneEyed || isLeftEye);
    const isRuby = isKakugan || (faction === 'ghoul' && isLeftEye && oneEyed) || (faction === 'ccg' && isLeftEye);
    const irisTop = isRuby ? '#760a1c' : '#16387a';
    const irisBot = isRuby ? '#f82a4a' : '#4ea8f2';
    const cx = 256 + s * 108;
    const cy = 200;

    // Kaş
    _poly(ctx, [
      [cx - s * 62, cy - 38], [cx + s * 6, cy - 60], [cx + s * 68, cy - 52],
      [cx + s * 62, cy - 42], [cx + s * 4, cy - 46], [cx - s * 58, cy - 28],
    ], 'rgba(42,46,62,0.96)');
    // Çift göz kapağı çizgisi
    _line(ctx, [[cx - s * 48, cy - 22], [cx - s * 12, cy - 36], [cx + s * 46, cy - 34]], 'rgba(118,78,72,0.65)', 4);
    // Sklera (Kakugan aktifken siyah!)
    const sclera = [
      [cx - s * 54, cy + 8], [cx - s * 18, cy - 24], [cx + s * 48, cy - 26],
      [cx + s * 58, cy - 2], [cx + s * 22, cy + 20], [cx - s * 32, cy + 18],
    ];
    _poly(ctx, sclera, isKakugan ? '#0c080e' : '#f8f7fc');
    if (!isKakugan) {
      _poly(ctx, [
        [cx - s * 52, cy + 4], [cx - s * 18, cy - 24], [cx + s * 48, cy - 26],
        [cx + s * 52, cy - 8], [cx + s * 10, cy - 10], [cx - s * 28, cy - 4],
      ], 'rgba(208,212,228,0.68)');
    } else {
      // İnce kızıl damarlar
      _line(ctx, [[cx - s * 44, cy + 2], [cx - s * 26, cy - 6]], 'rgba(255,34,68,0.65)', 2);
      _line(ctx, [[cx + s * 42, cy - 10], [cx + s * 24, cy + 4]], 'rgba(255,34,68,0.65)', 2);
    }

    // Gradyan iris
    const ir = 24;
    const ig = ctx.createLinearGradient(cx, cy - ir, cx, cy + ir);
    ig.addColorStop(0, irisTop);
    ig.addColorStop(1, irisBot);
    ctx.fillStyle = ig;
    ctx.beginPath(); ctx.ellipse(cx, cy, ir * 0.96, ir, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = isKakugan ? '#ff2a4b' : 'rgba(18,14,24,0.96)';
    ctx.lineWidth = isKakugan ? 5 : 4;
    ctx.stroke();

    // Alt yansıma yayı
    ctx.strokeStyle = isRuby ? 'rgba(255,210,220,0.82)' : 'rgba(200,240,255,0.82)';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(cx, cy + 2, 15, 0.3, Math.PI - 0.3); ctx.stroke();

    // Göz bebeği
    ctx.fillStyle = '#0c0a12';
    ctx.beginPath(); ctx.ellipse(cx, cy, 9, 10.5, 0, 0, Math.PI * 2); ctx.fill();

    // Çift asimetrik ışık parlaması
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(cx - 9, cy - 10, 6.5, 6, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath(); ctx.arc(cx + 10, cy + 8, 3.5, 0, Math.PI * 2); ctx.fill();

    // Üst kirpik
    _poly(ctx, [
      [cx - s * 60, cy + 10], [cx - s * 22, cy - 30], [cx + s * 52, cy - 32],
      [cx + s * 66, cy - 8], [cx + s * 48, cy - 16], [cx - s * 16, cy - 14],
    ], '#0e101a');
    // Alt kirpik
    _line(ctx, [[cx - s * 36, cy + 19], [cx + s * 30, cy + 20]], 'rgba(52,42,54,0.82)', 4);
  }

  if (withMouth) {
    _poly(ctx, [[256, 252], [249, 298], [261, 304]], 'rgba(176,128,112,0.58)');
    ctx.fillStyle = 'rgba(255,246,240,0.48)';
    ctx.beginPath(); ctx.ellipse(261, 290, 3.5, 4.5, 0, 0, Math.PI * 2); ctx.fill();
    _line(ctx, [[214, 362], [256, 369], [298, 358]], '#74342e', 8);
    _line(ctx, [[242, 388], [270, 388]], 'rgba(182,128,118,0.48)', 5);
  }

  const tex = _toTex(c);
  animeFaceCache.set(key, tex);
  return tex;
}
