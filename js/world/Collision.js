import { WORLD, OVERPASS } from '../config.js';

export class CollisionWorld {
  constructor(opts = {}) {
    this.boundX = opts.boundX ?? WORLD.bound;
    this.boundZ = opts.boundZ ?? WORLD.bound;
    this.hasOverpass = opts.hasOverpass !== undefined ? opts.hasOverpass : true;
    this.boxes = []; // { minX, maxX, minZ, maxZ, minY, height, blocksCamera, tag }
  }

  clear() {
    this.boxes.length = 0;
  }

  addBox(cx, cz, width, depth, height = 10, blocksCamera = true, minY = 0, tag = null) {
    const hw = width * 0.5;
    const hd = depth * 0.5;
    this.boxes.push({
      minX: cx - hw,
      maxX: cx + hw,
      minZ: cz - hd,
      maxZ: cz + hd,
      minY,
      height,
      blocksCamera,
      tag,
    });
  }

  addCircleAsBox(cx, cz, radius, height = 4, blocksCamera = false, tag = null) {
    this.addBox(cx, cz, radius * 2, radius * 2, height, blocksCamera, 0, tag);
  }

  removeByTag(tag) {
    if (!tag) return;
    for (let i = this.boxes.length - 1; i >= 0; i--) {
      if (this.boxes[i].tag === tag) this.boxes.splice(i, 1);
    }
  }

  // Güney Üst Geçidi rampaları ve köprü tabliyesi için zemin yüksekliği
  getGroundHeight(x, z, currentY = 0) {
    if (!this.hasOverpass) return 0;
    if (z >= OVERPASS.zMin + 0.25 && z <= OVERPASS.zMax - 0.25) {
      const wStart = -OVERPASS.deckHalfX - OVERPASS.rampLen; // -36
      const eEnd = OVERPASS.deckHalfX + OVERPASS.rampLen;    // +36
      // Batı rampası
      if (x >= wStart && x < -OVERPASS.deckHalfX) {
        const rampY = ((x - wStart) / OVERPASS.rampLen) * OVERPASS.height;
        if (currentY >= rampY - 1.35 || rampY < 1.1) return rampY;
      }
      // Doğu rampası
      if (x > OVERPASS.deckHalfX && x <= eEnd) {
        const rampY = ((eEnd - x) / OVERPASS.rampLen) * OVERPASS.height;
        if (currentY >= rampY - 1.35 || rampY < 1.1) return rampY;
      }
      // Köprü orta tabliyesi (yalnızca üstten girildiyse tutun, alttan yürümeye izin ver)
      if (x >= -OVERPASS.deckHalfX && x <= OVERPASS.deckHalfX) {
        if (currentY >= OVERPASS.height * 0.52) return OVERPASS.height;
      }
    }
    return 0;
  }

  resolveCircle(pos, radius) {
    const bx = this.boundX - radius;
    const bz = this.boundZ - radius;
    if (pos.x < -bx) pos.x = -bx;
    if (pos.x > bx) pos.x = bx;
    if (pos.z < -bz) pos.z = -bz;
    if (pos.z > bz) pos.z = bz;

    const py = pos.y || 0;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < this.boxes.length; i++) {
        const box = this.boxes[i];
        if (py + 1.6 < box.minY || py > box.height) continue;

        const closestX = Math.max(box.minX, Math.min(pos.x, box.maxX));
        const closestZ = Math.max(box.minZ, Math.min(pos.z, box.maxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          if (distSq > 0.00001) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            pos.x += (dx / dist) * push;
            pos.z += (dz / dist) * push;
          } else {
            const dl = Math.abs(pos.x - box.minX);
            const dr = Math.abs(box.maxX - pos.x);
            const dt = Math.abs(pos.z - box.minZ);
            const db = Math.abs(box.maxZ - pos.z);
            const m = Math.min(dl, dr, dt, db);
            if (m === dl) pos.x = box.minX - radius;
            else if (m === dr) pos.x = box.maxX + radius;
            else if (m === dt) pos.z = box.minZ - radius;
            else pos.z = box.maxZ + radius;
          }
        }
      }
    }
  }

  raycastCamera(fromX, fromY, fromZ, toX, toY, toZ) {
    const dx = toX - fromX;
    const dy = toY - fromY;
    const dz = toZ - fromZ;
    let bestT = 1.0;

    for (let i = 0; i < this.boxes.length; i++) {
      const box = this.boxes[i];
      if (!box.blocksCamera) continue;

      let tmin = 0.0;
      let tmax = bestT;

      if (Math.abs(dx) < 1e-6) {
        if (fromX < box.minX || fromX > box.maxX) continue;
      } else {
        const inv = 1 / dx;
        let t1 = (box.minX - fromX) * inv;
        let t2 = (box.maxX - fromX) * inv;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      if (Math.abs(dz) < 1e-6) {
        if (fromZ < box.minZ || fromZ > box.maxZ) continue;
      } else {
        const inv = 1 / dz;
        let t1 = (box.minZ - fromZ) * inv;
        let t2 = (box.maxZ - fromZ) * inv;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      if (Math.abs(dy) < 1e-6) {
        if (fromY < box.minY || fromY > box.height) continue;
      } else {
        const inv = 1 / dy;
        let t1 = (box.minY - fromY) * inv;
        let t2 = (box.height - fromY) * inv;
        if (t1 > t2) [t1, t2] = [t2, t1];
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }

      if (tmin > 0 && tmin < bestT) bestT = tmin;
    }

    return bestT;
  }

  isPointBlocked(x, z, padding = 1.0, y = 0) {
    if (Math.abs(x) > this.boundX - padding || Math.abs(z) > this.boundZ - padding) return true;
    for (let i = 0; i < this.boxes.length; i++) {
      const b = this.boxes[i];
      if (y + 1.4 < b.minY || y > b.height) continue;
      if (x >= b.minX - padding && x <= b.maxX + padding && z >= b.minZ - padding && z <= b.maxZ + padding) {
        return true;
      }
    }
    return false;
  }
}
