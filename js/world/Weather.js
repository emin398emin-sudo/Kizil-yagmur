import * as THREE from '../three.js';

const RIPPLE_COUNT = 16;

export const WEATHER_MODES = {
  drizzle: { id: 'drizzle', label: 'Hafif Yağmur', rainOpacity: 0.24, speedMult: 0.78, color: 0x8eb8e8, windX: -1.8, fogColor: 0x0b101d },
  storm: { id: 'storm', label: 'Sağanak', rainOpacity: 0.42, speedMult: 1.18, color: 0x9bc4f2, windX: -4.2, fogColor: 0x0a0f1c },
  blood_moon: { id: 'blood_moon', label: 'Kanlı Ay (+%35)', rainOpacity: 0.48, speedMult: 1.24, color: 0xff5a7a, windX: -4.6, fogColor: 0x220814 },
};

export class WeatherSystem {
  constructor(scene, onThunder, initialCount = 850, initialRipples = true) {
    this.scene = scene;
    this.onThunder = onThunder;
    this.count = -1;
    this.rainLines = null;
    this.positions = null;
    this.speeds = null;
    this.area = 52;
    this.height = 28;

    this.rippleMesh = null;
    this.rippleData = [];
    this.ripplesEnabled = initialRipples;
    this._dummy = new THREE.Object3D();

    this.indoors = false;
    this.mode = 'storm';
    this.modeTimer = 95 + Math.random() * 45;
    this.lightningTimer = 14 + Math.random() * 14;
    this.lightningFlash = 0;
    this.thunderDelay = -1;

    this.setQuality(initialCount, initialRipples);
  }

  isBloodMoon() {
    return this.mode === 'blood_moon' && !this.indoors;
  }

  getModeInfo() {
    return WEATHER_MODES[this.mode] || WEATHER_MODES.storm;
  }

  setMode(modeId) {
    if (!WEATHER_MODES[modeId]) return;
    this.mode = modeId;
    const info = WEATHER_MODES[modeId];
    if (this.rainLines) {
      this.rainLines.material.color.setHex(info.color);
      this.rainLines.material.opacity = info.rainOpacity;
    }
    if (this.rippleMesh) {
      this.rippleMesh.material.color.setHex(modeId === 'blood_moon' ? 0xff6b88 : 0x99ccff);
    }
  }

  setIndoors(indoors) {
    this.indoors = !!indoors;
    if (this.rainLines) this.rainLines.visible = !this.indoors;
    if (this.rippleMesh) this.rippleMesh.visible = !this.indoors && this.ripplesEnabled;
  }

  setQuality(count, ripples) {
    const needRainRebuild = count !== this.count || !this.rainLines;
    this.ripplesEnabled = !!ripples;

    if (needRainRebuild) {
      if (this.rainLines) {
        this.scene.remove(this.rainLines);
        this.rainLines.geometry.dispose();
        this.rainLines.material.dispose();
      }
      this.count = count;
      const geo = new THREE.BufferGeometry();
      this.positions = new Float32Array(count * 6);
      this.speeds = new Float32Array(count);

      for (let i = 0; i < count; i++) {
        const x = (Math.random() - 0.5) * this.area;
        const y = Math.random() * this.height;
        const z = (Math.random() - 0.5) * this.area;
        this.speeds[i] = 22 + Math.random() * 14;
        this._setDrop(i, x, y, z);
      }

      geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
      const info = this.getModeInfo();
      const mat = new THREE.LineBasicMaterial({
        color: info.color,
        transparent: true,
        opacity: info.rainOpacity,
        depthWrite: false,
      });
      this.rainLines = new THREE.LineSegments(geo, mat);
      this.rainLines.frustumCulled = false;
      this.rainLines.visible = !this.indoors;
      this.scene.add(this.rainLines);
    }

    // Tek InstancedMesh ile 16 su damlası halkası (-15 draw call!)
    if (this.ripplesEnabled && !this.rippleMesh) {
      const rGeo = new THREE.RingGeometry(0.08, 0.14, 12);
      rGeo.rotateX(-Math.PI / 2);
      const rMat = new THREE.MeshBasicMaterial({
        color: this.mode === 'blood_moon' ? 0xff6b88 : 0x99ccff,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
      });
      this.rippleMesh = new THREE.InstancedMesh(rGeo, rMat, RIPPLE_COUNT);
      this.rippleMesh.frustumCulled = false;
      this.rippleData = [];
      for (let i = 0; i < RIPPLE_COUNT; i++) {
        this.rippleData.push({ x: 0, y: -10, z: 0, age: Math.random(), life: 0.45 + Math.random() * 0.35, active: false });
        this._dummy.scale.set(0, 0, 0);
        this._dummy.updateMatrix();
        this.rippleMesh.setMatrixAt(i, this._dummy.matrix);
      }
      this.rippleMesh.instanceMatrix.needsUpdate = true;
      this.scene.add(this.rippleMesh);
    }
    if (this.rippleMesh) this.rippleMesh.visible = !this.indoors && this.ripplesEnabled;
  }

  recenter(centerPos) {
    if (!this.positions || !centerPos) return;
    const half = this.area * 0.5;
    for (let i = 0; i < this.count; i++) {
      const x = centerPos.x + (Math.random() - 0.5) * this.area;
      const y = Math.random() * this.height;
      const z = centerPos.z + (Math.random() - 0.5) * this.area;
      this._setDrop(i, x, y, z);
    }
    if (this.rainLines) this.rainLines.geometry.attributes.position.needsUpdate = true;
    for (let i = 0; i < this.rippleData.length; i++) {
      this.rippleData[i].age = this.rippleData[i].life;
      this.rippleData[i].active = false;
      this.rippleData[i].x = centerPos.x + (Math.random() - 0.5) * half;
      this.rippleData[i].z = centerPos.z + (Math.random() - 0.5) * half;
    }
  }

  _setDrop(i, x, y, z) {
    const idx = i * 6;
    this.positions[idx] = x;
    this.positions[idx + 1] = y;
    this.positions[idx + 2] = z;
    this.positions[idx + 3] = x + 0.11;
    this.positions[idx + 4] = y + 0.72;
    this.positions[idx + 5] = z + 0.05;
  }

  update(dt, centerPos, ambientLight, collision = null, onModeChange = null) {
    if (this.indoors) {
      if (ambientLight && ambientLight.intensity !== 0.82) ambientLight.intensity = 0.82;
      return;
    }

    // Dinamik hava döngüsü
    this.modeTimer -= dt;
    if (this.modeTimer <= 0) {
      const r = Math.random();
      const next = this.mode === 'blood_moon'
        ? 'storm'
        : r < 0.22 ? 'blood_moon' : r < 0.58 ? 'storm' : 'drizzle';
      this.modeTimer = next === 'blood_moon' ? 65 : 85 + Math.random() * 50;
      if (next !== this.mode) {
        this.setMode(next);
        if (onModeChange) onModeChange(next);
      }
    }

    const info = this.getModeInfo();
    const area = this.area;
    const half = area * 0.5;
    const cx = centerPos.x;
    const cz = centerPos.z;
    const minX = cx - half;
    const minZ = cz - half;
    const wx = info.windX * dt;
    const wz = -1.4 * dt;

    for (let i = 0; i < this.count; i++) {
      const idx = i * 6;
      let x = this.positions[idx] + wx;
      let y = this.positions[idx + 1] - this.speeds[i] * info.speedMult * dt;
      let z = this.positions[idx + 2] + wz;
      if (y < 0) y = ((y % this.height) + this.height) % this.height;
      // Gerçek modulo sarmalama (ışınlanma sonrası tüm damlalar anında çevrede!)
      x = (((x - minX) % area) + area) % area + minX;
      z = (((z - minZ) % area) + area) % area + minZ;
      this._setDrop(i, x, y, z);
    }
    this.rainLines.geometry.attributes.position.needsUpdate = true;

    if (this.ripplesEnabled && this.rippleMesh) {
      const py = centerPos.y || 0;
      for (let i = 0; i < RIPPLE_COUNT; i++) {
        const r = this.rippleData[i];
        r.age += dt;
        if (r.age >= r.life) {
          r.age = 0;
          const rx = cx + (Math.random() - 0.5) * 26;
          const rz = cz + (Math.random() - 0.5) * 26;
          const blocked = collision ? collision.isPointBlocked(rx, rz, 0.2, py + 1.5) : false;
          if (!blocked) {
            r.x = rx;
            r.z = rz;
            r.y = (collision ? collision.getGroundHeight(rx, rz, py) : 0) + 0.04;
            r.active = true;
          } else {
            r.active = false;
          }
        }
        if (r.active) {
          const t = r.age / r.life;
          const s = Math.sin(t * Math.PI) * 3.1;
          this._dummy.position.set(r.x, r.y, r.z);
          this._dummy.scale.set(s, 1, s);
        } else {
          this._dummy.position.set(0, -10, 0);
          this._dummy.scale.set(0, 0, 0);
        }
        this._dummy.updateMatrix();
        this.rippleMesh.setMatrixAt(i, this._dummy.matrix);
      }
      this.rippleMesh.instanceMatrix.needsUpdate = true;
    }

    // Şimşek ve gecikmeli gök gürültüsü
    if (this.mode !== 'drizzle') {
      this.lightningTimer -= dt;
      if (this.lightningTimer <= 0) {
        this.lightningFlash = 0.3;
        this.thunderDelay = 0.85 + Math.random() * 1.1;
        this.lightningTimer = (this.mode === 'blood_moon' ? 11 : 17) + Math.random() * 18;
      }
    }
    if (this.thunderDelay >= 0) {
      this.thunderDelay -= dt;
      if (this.thunderDelay < 0 && this.onThunder) this.onThunder();
    }
    const baseInt = this.mode === 'blood_moon' ? 0.92 : 1.0;
    if (this.lightningFlash > 0) {
      this.lightningFlash = Math.max(0, this.lightningFlash - dt);
      if (ambientLight) ambientLight.intensity = baseInt + Math.abs(Math.sin(this.lightningFlash * 36)) * 1.15;
    } else if (ambientLight && ambientLight.intensity !== baseInt) {
      ambientLight.intensity = baseInt;
    }
  }
}
