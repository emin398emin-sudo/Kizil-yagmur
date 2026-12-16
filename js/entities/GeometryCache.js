import * as THREE from '../three.js';

const cache = new Map();
const matCache = new Map();
const edgesCache = new WeakMap();
const outlineGeoCache = new WeakMap();

export function cachedGeo(key, factory) {
  let g = cache.get(key);
  if (!g) {
    g = factory();
    g.userData = g.userData || {};
    g.userData.shared = true;
    cache.set(key, g);
  }
  return g;
}

const cached = cachedGeo;

export function sharedMat(key, factory) {
  let m = matCache.get(key);
  if (!m) {
    m = factory();
    m.userData = m.userData || {};
    m.userData.shared = true;
    matCache.set(key, m);
  }
  return m;
}

export function shadeHex(hex, factor) {
  const r = Math.min(255, Math.max(0, Math.round(((hex >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((hex >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((hex & 255) * factor)));
  return (r << 16) | (g << 8) | b;
}

export function mixHex(a, b, t) {
  const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
  const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
  const r = Math.min(255, Math.max(0, Math.round(ar + (br - ar) * t)));
  const g = Math.min(255, Math.max(0, Math.round(ag + (bg - ag) * t)));
  const bl = Math.min(255, Math.max(0, Math.round(ab + (bb - ab) * t)));
  return (r << 16) | (g << 8) | bl;
}

export function getOutlineMats() {
  return {
    armor: sharedMat('ol_armor', () => new THREE.MeshBasicMaterial({ color: 0x1e2438, side: THREE.BackSide })),
    dark: sharedMat('ol_dark', () => new THREE.MeshBasicMaterial({ color: 0x080a12, side: THREE.BackSide })),
    skin: sharedMat('ol_skin', () => new THREE.MeshBasicMaterial({ color: 0x62423c, side: THREE.BackSide })),
    hairOut: sharedMat('ol_hair_out', () => new THREE.MeshBasicMaterial({ color: 0x2a3248, side: THREE.BackSide })),
    hairIn: sharedMat('ol_hair_in', () => new THREE.MeshBasicMaterial({ color: 0x525d78, side: THREE.BackSide })),
  };
}

export function boxGeo(w, h, d) {
  return cached(`b_${w}_${h}_${d}`, () => new THREE.BoxGeometry(w, h, d));
}

export function taperBoxGeo(wTop, dTop, wBot, dBot, h) {
  return cached(`tb_${wTop}_${dTop}_${wBot}_${dBot}_${h}`, () => {
    const g = new THREE.BoxGeometry(1, h, 1);
    const pos = g.attributes && g.attributes.position;
    if (pos && typeof pos.getY === 'function') {
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i);
        const top = y > 0;
        pos.setX(i, pos.getX(i) * (top ? wTop : wBot));
        pos.setZ(i, pos.getZ(i) * (top ? dTop : dBot));
      }
      pos.needsUpdate = true;
      if (typeof g.computeVertexNormals === 'function') g.computeVertexNormals();
    }
    return g;
  });
}

export function cylGeo(rt, rb, h, seg = 6, rotX = 0) {
  return cached(`c_${rt}_${rb}_${h}_${seg}_${rotX}`, () => {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg);
    if (rotX) g.rotateX(rotX);
    return g;
  });
}

export function coneGeo(r, h, seg = 5, rotX = 0) {
  return cached(`k_${r}_${h}_${seg}_${rotX}`, () => {
    const g = new THREE.ConeGeometry(r, h, seg);
    if (rotX) g.rotateX(rotX);
    return g;
  });
}

export function capsuleGeo(r, len, capSeg = 3, radSeg = 6) {
  return cached(`cp_${r}_${len}_${capSeg}_${radSeg}`, () => new THREE.CapsuleGeometry(r, len, capSeg, radSeg));
}

export function sphereGeo(r, wSeg = 8, hSeg = 6) {
  return cached(`sp_${r}_${wSeg}_${hSeg}`, () => new THREE.SphereGeometry(r, wSeg, hSeg));
}

export function octGeo(r) {
  return cached(`o_${r}`, () => new THREE.OctahedronGeometry(r, 0));
}

export function dodecaGeo(r) {
  return cached(`dd_${r}`, () => new THREE.DodecahedronGeometry(r, 0));
}

export function torusGeo(r, tube, radSeg = 5, tubSeg = 12, arc = Math.PI * 2) {
  return cached(`to_${r}_${tube}_${radSeg}_${tubSeg}_${arc.toFixed(2)}`, () => new THREE.TorusGeometry(r, tube, radSeg, tubSeg, arc));
}

export function planeGeo(w, h, rotX = 0) {
  return cached(`pl_${w}_${h}_${rotX}`, () => {
    const g = new THREE.PlaneGeometry(w, h);
    if (rotX) g.rotateX(rotX);
    return g;
  });
}

export function circleGeo(r, seg = 16) {
  return cached(`ci_${r}_${seg}`, () => new THREE.CircleGeometry(r, seg));
}

export function ringGeo(rIn, rOut, seg = 20, thetaStart = 0, thetaLen = Math.PI * 2) {
  return cached(`rg_${rIn}_${rOut}_${seg}_${thetaStart.toFixed(2)}_${thetaLen.toFixed(2)}`, () => {
    const g = new THREE.RingGeometry(rIn, rOut, seg, 1, thetaStart, thetaLen);
    g.rotateX(-Math.PI / 2);
    return g;
  });
}

export function extrudePolyGeo(key, pts, depth, bevel = 0.01, centerZ = true) {
  return cached(`ep_${key}`, () => {
    const vecs = pts.map(([x, y]) => new THREE.Vector2(x, y));
    const sh = new THREE.Shape(vecs);
    const g = new THREE.ExtrudeGeometry(sh, {
      depth,
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel * 0.85,
      bevelSegments: 1,
    });
    if (centerZ) g.translate(0, 0, -depth * 0.5);
    // Normalize UV to 0..1 bounding box so blade gradients map cleanly
    g.computeBoundingBox();
    const bb = g.boundingBox;
    const uv = g.attributes.uv;
    if (bb && uv) {
      const dx = Math.max(1e-4, bb.max.x - bb.min.x);
      const dy = Math.max(1e-4, bb.max.y - bb.min.y);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        uv.setXY(i, (pos.getX(i) - bb.min.x) / dx, (pos.getY(i) - bb.min.y) / dy);
      }
      uv.needsUpdate = true;
    }
    return g;
  });
}

// Normal yönünde şişirilmiş önbellekli BackSide anime dış hat geometrisi
export function normalOutlineGeo(geo, thickness) {
  if (!geo || !geo.attributes || !geo.attributes.position) return geo;
  const tKey = thickness.toFixed(4);
  let byT = outlineGeoCache.get(geo);
  if (!byT) {
    byT = new Map();
    outlineGeoCache.set(geo, byT);
  }
  let og = byT.get(tKey);
  if (og) return og;

  const posAttr = geo.attributes.position;
  if (!geo.attributes.normal) geo.computeVertexNormals();
  const nrmAttr = geo.attributes.normal;
  const n = posAttr.count;
  const buckets = new Map();
  const keyOf = (i) =>
    `${Math.round(posAttr.array[i * 3] * 2000)},${Math.round(posAttr.array[i * 3 + 1] * 2000)},${Math.round(posAttr.array[i * 3 + 2] * 2000)}`;
  for (let i = 0; i < n; i++) {
    const k = keyOf(i);
    let b = buckets.get(k);
    if (!b) {
      b = [0, 0, 0];
      buckets.set(k, b);
    }
    b[0] += nrmAttr.array[i * 3];
    b[1] += nrmAttr.array[i * 3 + 1];
    b[2] += nrmAttr.array[i * 3 + 2];
  }
  const outPos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const b = buckets.get(keyOf(i));
    const l = Math.hypot(b[0], b[1], b[2]) || 1;
    outPos[i * 3] = posAttr.array[i * 3] + (b[0] / l) * thickness;
    outPos[i * 3 + 1] = posAttr.array[i * 3 + 1] + (b[1] / l) * thickness;
    outPos[i * 3 + 2] = posAttr.array[i * 3 + 2] + (b[2] / l) * thickness;
  }
  og = new THREE.BufferGeometry();
  og.setAttribute('position', new THREE.BufferAttribute(outPos, 3));
  if (geo.index) og.setIndex(Array.from(geo.index.array));
  og.userData = { shared: true };
  byT.set(tKey, og);
  return og;
}

// Halka kesitlerden yumuşak organik gövde/uzuv/kafa geometrisi
export function loftRings(rings, segs = 14, opts = {}) {
  const capBottom = opts.capBottom !== false;
  const capTop = opts.capTop !== false;
  const frontCenterUv = opts.frontCenterUv !== false;
  const pos = [];
  const uv = [];
  const idx = [];
  const stride = segs + 1;
  const R = rings.length;
  for (let r = 0; r < R; r++) {
    const rg = rings[r];
    const v = r / (R - 1);
    const cx = rg.x ?? 0;
    const cy = rg.y;
    const cz = rg.z ?? 0;
    const rx = rg.rx;
    const rzF = rg.rzF ?? rg.rz ?? rx;
    const rzB = rg.rzB ?? rg.rz ?? rx;
    const exp = 1 - (rg.sq ?? 0) * 0.45;
    for (let c = 0; c <= segs; c++) {
      const u = c / segs;
      const th = frontCenterUv ? (u - 0.5) * Math.PI * 2 : u * Math.PI * 2;
      const st = Math.sin(th);
      const ct = Math.cos(th);
      let lx = (st < 0 ? -1 : 1) * Math.pow(Math.abs(st), exp) * rx;
      let lz = (ct < 0 ? -1 : 1) * Math.pow(Math.abs(ct), exp) * (ct >= 0 ? rzF : rzB);
      const ly = cy + lz * (rg.tiltX ?? 0);
      if (rg.pec && ct > 0) lz += rg.pec * Math.pow(Math.sin(Math.min(1, Math.abs(st)) * Math.PI), 1.35) * ct;
      if (rg.groove && ct < 0) lz += rg.groove * Math.exp(-Math.pow(st / 0.28, 2)) * -ct;
      if (rg.jaw && ct > 0) {
        lz += rg.jaw * Math.pow(ct, 2.0) * 0.014;
        lx *= 1 - rg.jaw * Math.pow(ct, 2.2) * 0.22;
      }
      if (rg.nose && ct > 0.86) lz += rg.nose * Math.pow((ct - 0.86) / 0.14, 1.4);
      pos.push(cx + lx, ly, cz + lz);
      uv.push(u, v);
    }
  }
  for (let r = 0; r < R - 1; r++) {
    for (let c = 0; c < segs; c++) {
      const a = r * stride + c;
      const b = a + 1;
      const d = (r + 1) * stride + c;
      const e = d + 1;
      idx.push(a, b, e, a, e, d);
    }
  }
  const baseVertCount = pos.length / 3;
  if (capBottom && rings[0].rx > 1e-4) {
    const ci = pos.length / 3;
    const rg = rings[0];
    pos.push(rg.x ?? 0, rg.y, rg.z ?? 0);
    uv.push(0.5, 0);
    for (let c = 0; c < segs; c++) idx.push(ci, c + 1, c);
  }
  if (capTop && rings[R - 1].rx > 1e-4) {
    const ci = pos.length / 3;
    const rg = rings[R - 1];
    pos.push(rg.x ?? 0, rg.y, rg.z ?? 0);
    uv.push(0.5, 1);
    const base = (R - 1) * stride;
    for (let c = 0; c < segs; c++) idx.push(ci, base + c, base + c + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const na = g.attributes.normal.array;
  for (let r = 0; r < R; r++) {
    const i0 = r * stride * 3;
    const i1 = (r * stride + segs) * 3;
    if (i1 / 3 < baseVertCount) {
      const nx = na[i0] + na[i1];
      const ny = na[i0 + 1] + na[i1 + 1];
      const nz = na[i0 + 2] + na[i1 + 2];
      const l = Math.hypot(nx, ny, nz) || 1;
      na[i0] = na[i1] = nx / l;
      na[i0 + 1] = na[i1 + 1] = ny / l;
      na[i0 + 2] = na[i1 + 2] = nz / l;
    }
  }
  return g;
}

// Parametrik eğimli zırh plakası / maske / palto eteği kabuğu
export function curvedShellGeo(cols, rows, evalFn, thickness = 0, centerRef = null) {
  const stride = cols + 1;
  const grid = [];
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) grid.push(evalFn(c / cols, r / rows));
  }
  const nrms = new Array(grid.length);
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const pL = grid[r * stride + Math.max(0, c - 1)];
      const pR = grid[r * stride + Math.min(cols, c + 1)];
      const pD = grid[Math.max(0, r - 1) * stride + c];
      const pU = grid[Math.min(rows, r + 1) * stride + c];
      const dux = pR[0] - pL[0], duy = pR[1] - pL[1], duz = pR[2] - pL[2];
      const dvx = pU[0] - pD[0], dvy = pU[1] - pD[1], dvz = pU[2] - pD[2];
      const nx = duy * dvz - duz * dvy;
      const ny = duz * dvx - dux * dvz;
      const nz = dux * dvy - duy * dvx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nrms[r * stride + c] = [nx / l, ny / l, nz / l];
    }
  }
  let flip = false;
  if (centerRef) {
    let acc = 0;
    for (let i = 0; i < grid.length; i++) {
      acc += (grid[i][0] - centerRef[0]) * nrms[i][0] +
        (grid[i][1] - centerRef[1]) * nrms[i][1] +
        (grid[i][2] - centerRef[2]) * nrms[i][2];
    }
    if (acc < 0) {
      flip = true;
      for (let i = 0; i < nrms.length; i++) nrms[i] = [-nrms[i][0], -nrms[i][1], -nrms[i][2]];
    }
  }
  const pos = [], nrm = [], uv = [], idx = [];
  const N = grid.length;
  for (let i = 0; i < N; i++) {
    const c = i % stride;
    const r = Math.floor(i / stride);
    pos.push(...grid[i]);
    nrm.push(...nrms[i]);
    uv.push(c / cols, r / rows);
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * stride + c, b = a + 1, d = (r + 1) * stride + c, e = d + 1;
      if (!flip) idx.push(a, b, e, a, e, d);
      else idx.push(a, e, b, a, d, e);
    }
  }
  if (thickness > 0) {
    for (let i = 0; i < N; i++) {
      const c = i % stride;
      const r = Math.floor(i / stride);
      pos.push(grid[i][0] - nrms[i][0] * thickness, grid[i][1] - nrms[i][1] * thickness, grid[i][2] - nrms[i][2] * thickness);
      nrm.push(-nrms[i][0], -nrms[i][1], -nrms[i][2]);
      uv.push(c / cols, r / rows);
    }
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const a = N + r * stride + c, b = a + 1, d = N + (r + 1) * stride + c, e = d + 1;
        if (!flip) idx.push(a, e, b, a, d, e);
        else idx.push(a, b, e, a, e, d);
      }
    }
    const stitch = (i0, i1) => {
      const u0 = flip ? i1 : i0;
      const u1 = flip ? i0 : i1;
      const s = pos.length / 3;
      const a = [pos[u0 * 3], pos[u0 * 3 + 1], pos[u0 * 3 + 2]];
      const b = [pos[u1 * 3], pos[u1 * 3 + 1], pos[u1 * 3 + 2]];
      const c = [pos[(N + u1) * 3], pos[(N + u1) * 3 + 1], pos[(N + u1) * 3 + 2]];
      const d = [pos[(N + u0) * 3], pos[(N + u0) * 3 + 1], pos[(N + u0) * 3 + 2]];
      const ex = b[0] - a[0], ey = b[1] - a[1], ez = b[2] - a[2];
      const fx = c[0] - a[0], fy = c[1] - a[1], fz = c[2] - a[2];
      let nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l; ny /= l; nz /= l;
      pos.push(...a, ...b, ...c, ...d);
      nrm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz, nx, ny, nz);
      uv.push(0, 0, 1, 0, 1, 1, 0, 1);
      idx.push(s, s + 1, s + 2, s, s + 2, s + 3);
    };
    for (let c = 0; c < cols; c++) stitch(c + 1, c);
    for (let c = 0; c < cols; c++) stitch(rows * stride + c, rows * stride + c + 1);
    for (let r = 0; r < rows; r++) stitch(r * stride, (r + 1) * stride);
    for (let r = 0; r < rows; r++) stitch((r + 1) * stride + cols, r * stride + cols);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

function catmullRom(pts, t) {
  const n = pts.length - 1;
  const f = Math.max(0, Math.min(n - 1e-6, t * n));
  const i = Math.floor(f);
  const u = f - i;
  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[Math.min(n, i + 1)];
  const p3 = pts[Math.min(n, i + 2)];
  const u2 = u * u;
  const u3 = u2 * u;
  return [0, 1, 2].map(
    (k) => 0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u2 + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u3)
  );
}

// Catmull-Rom eğrisi boyunca şerit saç tutamı (UV v = 1-t: melek halkası üst-ortada!)
export function hairStrandGeo(ctrlPts, wRoot, wPeak, ridge, segs = 6, center = [0, 0.02, -0.01]) {
  const pos = [], uv = [], idx = [];
  for (let s = 0; s <= segs; s++) {
    const t = s / segs;
    const p = catmullRom(ctrlPts, t);
    const pN = catmullRom(ctrlPts, Math.min(1, t + 0.03));
    const pP = catmullRom(ctrlPts, Math.max(0, t - 0.03));
    let tx = pN[0] - pP[0], ty = pN[1] - pP[1], tz = pN[2] - pP[2];
    const tl = Math.hypot(tx, ty, tz) || 1;
    tx /= tl; ty /= tl; tz /= tl;
    let ox = p[0] - center[0], oy = p[1] - center[1], oz = p[2] - center[2];
    const ol = Math.hypot(ox, oy, oz) || 1;
    ox /= ol; oy /= ol; oz /= ol;
    const dot = ox * tx + oy * ty + oz * tz;
    ox -= tx * dot; oy -= ty * dot; oz -= tz * dot;
    let o2 = Math.hypot(ox, oy, oz);
    if (o2 < 1e-4) { ox = 0; oy = 0; oz = 1; o2 = 1; }
    ox /= o2; oy /= o2; oz /= o2;
    const sx = oy * tz - oz * ty, sy = oz * tx - ox * tz, sz = ox * ty - oy * tx;
    const w = t < 0.25 ? wRoot + (wPeak - wRoot) * (t / 0.25) : wPeak * Math.pow(1 - (t - 0.25) / 0.75, 0.78);
    const rd = ridge * (1 - t * 0.88);
    const rb = ridge * 0.42 * (1 - t * 0.88);
    const hw = w * 0.5;
    pos.push(
      p[0] + ox * rd, p[1] + oy * rd, p[2] + oz * rd,
      p[0] + sx * hw, p[1] + sy * hw, p[2] + sz * hw,
      p[0] - ox * rb, p[1] - oy * rb, p[2] - oz * rb,
      p[0] - sx * hw, p[1] - sy * hw, p[2] - sz * hw
    );
    const vt = 1 - t;
    uv.push(0.5, vt, 1, vt, 0.5, vt, 0, vt);
  }
  for (let s = 0; s < segs; s++) {
    const a = s * 4, b = (s + 1) * 4;
    for (let k = 0; k < 4; k++) {
      const k1 = (k + 1) % 4;
      idx.push(a + k, b + k, b + k1, a + k, b + k1, a + k1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function addSmoothMesh(parent, geo, mat, opts = {}) {
  const m = new THREE.Mesh(geo, mat);
  if (opts.pos) m.position.set(opts.pos[0], opts.pos[1], opts.pos[2]);
  if (opts.rot) m.rotation.set(opts.rot[0], opts.rot[1], opts.rot[2]);
  if (opts.scale !== undefined) {
    if (Array.isArray(opts.scale)) m.scale.set(opts.scale[0], opts.scale[1], opts.scale[2]);
    else m.scale.setScalar(opts.scale);
  }
  const outline = opts.outline === undefined ? 0.0046 : opts.outline;
  if (outline > 0) {
    const ol = new THREE.Mesh(normalOutlineGeo(geo, outline), opts.outlineMat || getOutlineMats().dark);
    ol.userData.isOutline = true;
    m.add(ol);
  }
  parent.add(m);
  return m;
}

export function edgesGeo(geo, threshold = 24) {
  if (!geo) return null;
  let byT = edgesCache.get(geo);
  if (!byT) {
    byT = new Map();
    edgesCache.set(geo, byT);
  }
  let eg = byT.get(threshold);
  if (!eg) {
    eg = new THREE.EdgesGeometry(geo, threshold);
    eg.userData = eg.userData || {};
    eg.userData.shared = true;
    byT.set(threshold, eg);
  }
  return eg;
}

export function disposeSubtree(root) {
  if (!root) return;
  const disposedMats = new Set();
  const walk = (node) => {
    if (node.geometry && !node.geometry.userData?.shared) {
      node.geometry.dispose();
    }
    const disposeMat = (m) => {
      if (m && !m.userData?.shared && !disposedMats.has(m)) {
        disposedMats.add(m);
        if (m.map && !m.map.userData?.shared && typeof m.map.dispose === 'function') m.map.dispose();
        if (m.emissiveMap && !m.emissiveMap.userData?.shared && typeof m.emissiveMap.dispose === 'function') m.emissiveMap.dispose();
        m.dispose();
      }
    };
    if (node.material) {
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) disposeMat(m);
    }
    if (node.userData?.ownedMaterials) {
      for (const m of node.userData.ownedMaterials) disposeMat(m);
    }
    if (node.userData?.sockets) {
      for (const sNode of Object.values(node.userData.sockets)) {
        if (sNode && !sNode.parent) walk(sNode);
      }
    }
    if (node.children) {
      for (let i = 0; i < node.children.length; i++) walk(node.children[i]);
    }
  };
  walk(root);
}
