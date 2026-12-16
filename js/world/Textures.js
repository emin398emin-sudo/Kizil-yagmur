import * as THREE from '../three.js';

let cachedGradient = null;
let cachedGlow = null;
const facadeCache = [];
const outfitTexCache = new Map();
const armorTexCache = new Map();
const faceTexCache = new Map();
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
  // 4 basamaklı anime cel-shading rampası
  const data = new Uint8Array([
    68, 68, 68, 255,
    128, 128, 128, 255,
    196, 196, 196, 255,
    255, 255, 255, 255,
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
  const { rimColor, rimStrength, ...rest } = opts;
  const mat = new THREE.MeshToonMaterial({
    gradientMap: getToonGradient(),
    ...rest,
  });
  // İsteğe bağlı neon-noir kenar parıltısı (rim light)
  if (rimColor !== undefined && rimStrength > 0) {
    const col = new THREE.Color(rimColor);
    mat.onBeforeCompile = (shader) => {
      if (!shader || !shader.fragmentShader) return;
      shader.uniforms.uRimColor = { value: col };
      shader.uniforms.uRimStrength = { value: rimStrength };
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform vec3 uRimColor;\nuniform float uRimStrength;'
        )
        .replace(
          '#include <dithering_fragment>',
          'float rimF = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewPosition)), 0.0), 2.8);\ngl_FragColor.rgb += uRimColor * rimF * uRimStrength;\n#include <dithering_fragment>'
        );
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
  g.addColorStop(0.0, '#04060c');
  g.addColorStop(0.38, '#0a1020');
  g.addColorStop(0.68, '#17152a');
  g.addColorStop(0.86, '#281326');
  g.addColorStop(1.0, '#090c14');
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
  ctx.fillStyle = '#141822';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 1400; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    const v = 16 + ((i * 29) % 22);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 9})`;
    ctx.fillRect(x, y, 2, 2);
  }
  ctx.fillStyle = 'rgba(46, 64, 98, 0.2)';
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
  ctx.fillStyle = '#11151f';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(210, 224, 245, 0.46)';
  ctx.fillRect(10, 0, 5, 256);
  ctx.fillRect(241, 0, 5, 256);

  ctx.fillStyle = 'rgba(255, 196, 86, 0.6)';
  for (let y = 16; y < 256; y += 64) {
    ctx.fillRect(125, y, 6, 36);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return applyAniso(tex, maxAniso);
}

// v3.0: { map, emissiveMap } — sadece pencereler parlar, duvarlar karanlık kalır!
export function createBuildingFacade(variant = 0, maxAniso = 4) {
  const idx = variant % 4;
  if (facadeCache[idx]) return facadeCache[idx];
  const palettes = [
    { wall: '#171c29', trim: '#232a3d', win: ['#ffe3a3', '#8cd8ff', '#ff7597', '#1a2030'] },
    { wall: '#1c1f2b', trim: '#2a2f40', win: ['#ffd180', '#5cd6ff', '#1d2233', '#151926'] },
    { wall: '#181a24', trim: '#282436', win: ['#ff8fb1', '#8ce8ff', '#ffe9b8', '#141722'] },
    { wall: '#1e1922', trim: '#322636', win: ['#ffbe76', '#ff5777', '#1c1926', '#181a24'] },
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
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = p.trim;
  for (let y = 0; y < 256; y += 32) {
    ctx.fillRect(0, y, 256, 3);
  }

  const cols = 6;
  const rows = 8;
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const seed = (idx * 31 + r * 17 + col * 43) % 100;
      const lit = seed < 40;
      const winCol = p.win[seed % (p.win.length - 1)];
      ctx.fillStyle = lit ? winCol : '#0c0f17';
      const x = 14 + col * 39;
      const y = 8 + r * 32;
      ctx.fillRect(x, y, 24, 18);
      if (lit) {
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(x + 2, y + 2, 20, 4);
        ectx.fillStyle = winCol;
        ectx.fillRect(x + 1, y + 1, 22, 16);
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
  ctx.fillStyle = '#181e2c';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#0c1018';
  ctx.lineWidth = 3;
  for (let i = 0; i <= 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(256, i); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(47, 214, 255, 0.05)';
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
  ctx.fillStyle = isKak ? '#1c050c' : '#181426';
  ctx.fillRect(0, 0, 128, 128);

  if (isKak) {
    // Koyu kızıl kitin kaburga ve parlayan RC damarları
    ctx.strokeStyle = '#4a0919';
    ctx.lineWidth = 4;
    for (let y = 16; y < 128; y += 22) {
      ctx.beginPath(); ctx.moveTo(0, y + 8); ctx.lineTo(64, y - 6); ctx.lineTo(128, y + 8); ctx.stroke();
    }
    ctx.strokeStyle = '#ff1e42';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(64, 0); ctx.lineTo(54, 40); ctx.lineTo(74, 80); ctx.lineTo(64, 128);
    ctx.moveTo(20, 24); ctx.lineTo(58, 48);
    ctx.moveTo(108, 24); ctx.lineTo(70, 48);
    ctx.stroke();
  } else {
    // Arata geometrik koyu indigo-mor plakalar ve neon devre çizgileri
    ctx.strokeStyle = '#2d2547';
    ctx.lineWidth = 3;
    ctx.strokeRect(8, 8, 112, 52);
    ctx.strokeRect(8, 68, 112, 52);
    ctx.beginPath(); ctx.moveTo(64, 8); ctx.lineTo(64, 120); ctx.stroke();
    ctx.strokeStyle = '#ff2549';
    ctx.lineWidth = 2;
    ctx.strokeRect(18, 18, 36, 32);
    ctx.strokeRect(74, 18, 36, 32);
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
  ctx.fillStyle = '#3b241d';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#4c2e25';
  for (let y = 0; y < 256; y += 16) {
    const off = (y / 16) % 2 === 0 ? 0 : 16;
    for (let x = -16; x < 256; x += 32) {
      ctx.fillRect(x + off, y + 1, 29, 13);
    }
  }
  ctx.fillStyle = '#24150f';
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
  ctx.fillStyle = '#1b2636';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 18; y < 240; y += 36) {
    const g = ctx.createLinearGradient(0, y, 256, y);
    g.addColorStop(0, '#2a5678');
    g.addColorStop(0.5, '#58c7f3');
    g.addColorStop(1, '#254c6b');
    ctx.fillStyle = g;
    ctx.fillRect(14, y, 228, 18);
  }
  ctx.fillStyle = '#141d2b';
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
