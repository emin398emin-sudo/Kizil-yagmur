import * as THREE from '../three.js';

const cache = new Map();
const matCache = new Map();

function cached(key, factory) {
  let g = cache.get(key);
  if (!g) {
    g = factory();
    g.userData = g.userData || {};
    g.userData.shared = true;
    cache.set(key, g);
  }
  return g;
}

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

export function boxGeo(w, h, d) {
  return cached(`b_${w}_${h}_${d}`, () => new THREE.BoxGeometry(w, h, d));
}

// Üst ve alt genişliği farklı anime low-poly gövde/zırh kutusu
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
    if (node.children) {
      for (let i = 0; i < node.children.length; i++) walk(node.children[i]);
    }
  };
  walk(root);
}
