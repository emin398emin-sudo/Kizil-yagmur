import { LANDMARKS, WORLD, OVERPASS, METRO_ZONE, TOWER_ZONE, SECTORS } from '../config.js';

const BAKE_SIZE = 480;

export class Minimap {
  constructor(canvas, buildings) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.buildings = buildings || [];
    this.range = 82;
    this.timer = 1;
    this.bakedCanvas = null;
    this._bakeSurface();
  }

  _bakeSurface() {
    if (typeof document === 'undefined') return;
    try {
      const c = document.createElement('canvas');
      c.width = BAKE_SIZE;
      c.height = BAKE_SIZE;
      const ctx = c.getContext?.('2d');
      if (!ctx) return;

      const s = BAKE_SIZE / WORLD.size;
      const toX = (wx) => (wx + WORLD.half) * s;
      const toY = (wz) => (wz + WORLD.half) * s;

      ctx.fillStyle = '#111a2e';
      ctx.fillRect(0, 0, BAKE_SIZE, BAKE_SIZE);

      // Ana caddeler
      ctx.fillStyle = '#24314a';
      const rw = WORLD.roadWidth * s;
      ctx.fillRect(toX(0) - rw * 0.5, 0, rw, BAKE_SIZE);
      ctx.fillRect(0, toY(0) - rw * 0.5, BAKE_SIZE, rw);

      // Merkez meydan
      const ps = WORLD.plazaHalf * 2 * s;
      ctx.fillStyle = '#2f3f5e';
      ctx.fillRect(toX(0) - ps * 0.5, toY(0) - ps * 0.5, ps, ps);

      // Binalar
      for (let i = 0; i < this.buildings.length; i++) {
        const b = this.buildings[i];
        const bx = toX(b.x);
        const by = toY(b.z);
        const bw = b.w * s;
        const bd = b.d * s;
        ctx.fillStyle = b.color || '#3c4d6e';
        ctx.fillRect(bx - bw * 0.5, by - bd * 0.5, bw, bd);
      }

      // Güney Üst Geçidi
      const opLeft = toX(-(OVERPASS.deckHalfX + OVERPASS.rampLen));
      const opTop = toY(OVERPASS.zMin);
      const opTotalW = (OVERPASS.deckHalfX + OVERPASS.rampLen) * 2 * s;
      const opH = (OVERPASS.zMax - OVERPASS.zMin) * s;
      ctx.fillStyle = '#33415c';
      ctx.fillRect(opLeft, opTop, opTotalW, opH);
      ctx.fillStyle = '#4f6285';
      ctx.fillRect(toX(-OVERPASS.deckHalfX), opTop, OVERPASS.deckHalfX * 2 * s, opH);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.lineWidth = 1;
      ctx.strokeRect(opLeft, opTop, opTotalW, opH);

      // Üst viyadük hattı (z = 66)
      ctx.fillStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.fillRect(0, toY(64.5), BAKE_SIZE, 3 * s);

      this.bakedCanvas = c;
    } catch {
      this.bakedCanvas = null;
    }
  }

  render(player, enemies, cameraYaw, questTarget, opts = {}) {
    const ctx = this.ctx;
    if (!ctx || !player) return;

    const dt = opts.dt;
    const force = !!opts.force;
    if (!force && typeof dt === 'number') {
      this.timer += dt;
      if (this.timer < 0.055) return; // ~18 Hz throttle
      this.timer = 0;
    } else {
      this.timer = 0;
    }

    const zone = opts.zone || player.zone || 'surface';
    const companion = opts.companion || null;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const activeRange = zone === 'surface' ? this.range : 38;
    const scale = (w * 0.48) / activeRange;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = zone === 'metro' ? '#121c30' : zone === 'tower' ? '#210e1d' : '#111a2e';
    ctx.fillRect(0, 0, w, h);

    const toMap = (wx, wz) => ({
      x: cx + (wx - player.position.x) * scale,
      y: cy + (wz - player.position.z) * scale,
    });

    if (zone === 'surface') {
      if (this.bakedCanvas && typeof ctx.drawImage === 'function') {
        const s = BAKE_SIZE / WORLD.size;
        const srcSize = activeRange * 2 * s;
        const sx = (player.position.x - activeRange + WORLD.half) * s;
        const sy = (player.position.z - activeRange + WORLD.half) * s;
        try {
          ctx.drawImage(this.bakedCanvas, sx, sy, srcSize, srcSize, 0, 0, w, h);
        } catch { /* mock fallback */ }
      }
      const capSet = new Set(player.capturedSectors || []);
      const activeSectorId = opts.activeSectorId || null;
      for (let i = 0; i < SECTORS.length; i++) {
        const sec = SECTORS[i];
        const sp = toMap(sec.x, sec.z);
        const sr = sec.radius * scale;
        const isCap = capSet.has(sec.id);
        const isAct = activeSectorId === sec.id;
        ctx.fillStyle = isCap ? 'rgba(46, 229, 157, 0.14)' : isAct ? 'rgba(255, 37, 73, 0.22)' : 'rgba(255, 174, 52, 0.12)';
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isCap ? '#2ee59d' : isAct ? '#ff2549' : '#ffae34';
        ctx.lineWidth = isAct ? 2.0 : 1.3;
        ctx.stroke();
      }
      this._dot(ctx, toMap(LANDMARKS.anteiku.x, LANDMARKS.anteiku.z), 4.2, '#ffae34');
      this._dot(ctx, toMap(LANDMARKS.ccg.x, LANDMARKS.ccg.z), 4.2, '#2fd6ff');
      this._dot(ctx, toMap(LANDMARKS.metro.x, LANDMARKS.metro.z), 4.0, '#a855f7');
    } else if (zone === 'metro') {
      const tl = toMap(-METRO_ZONE.boundX, -METRO_ZONE.boundZ);
      ctx.fillStyle = '#182235';
      ctx.fillRect(tl.x, tl.y, METRO_ZONE.boundX * 2 * scale, METRO_ZONE.boundZ * 2 * scale);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(tl.x, tl.y, METRO_ZONE.boundX * 2 * scale, METRO_ZONE.boundZ * 2 * scale);
      this._dot(ctx, toMap(METRO_ZONE.exitX, METRO_ZONE.exitZ), 4.6, '#34f5a7');
    } else if (zone === 'tower') {
      const o = toMap(0, 0);
      const r = TOWER_ZONE.boundX * scale;
      ctx.fillStyle = '#250e1c';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const px = o.x + Math.cos(a) * r;
        const py = o.y + Math.sin(a) * r;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ff2549';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      this._dot(ctx, toMap(TOWER_ZONE.exitX, TOWER_ZONE.exitZ), 4.4, '#34f5a7');
    }

    // Müttefik
    if (companion && !companion.expired) {
      const cp = toMap(companion.position.x, companion.position.z);
      this._dot(ctx, this._clamp(cp.x, cp.y, cx, cy, cx - 5), 3.4, '#00f5d4');
    }

    // Düşmanlar
    const scanning = player.scanTimer > 0;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      const p = toMap(e.position.x, e.position.z);
      const d = Math.hypot(p.x - cx, p.y - cy);
      const isScanned = scanning && e.faction === 'ghoul';
      if (d > cx - 3 && !e.isBoss && !isScanned) continue;
      if (e.isBoss) {
        const clamped = this._clamp(p.x, p.y, cx, cy, cx - 8);
        const isSss = e.rank === 'SSS';
        this._dot(ctx, clamped, isSss ? 5.6 : 5.2, isSss ? '#a855f7' : '#ff1e56');
        ctx.strokeStyle = isSss ? '#f3e8ff' : '#ffffff';
        ctx.lineWidth = isSss ? 1.8 : 1.4;
        ctx.beginPath();
        ctx.arc(clamped.x, clamped.y, isSss ? 7.0 : 6.2, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const pos = isScanned ? this._clamp(p.x, p.y, cx, cy, cx - 6) : p;
        const friendly = player.faction === 'ccg' && e.faction === 'ccg';
        this._dot(ctx, pos, 2.7, friendly ? '#5eead4' : e.archetype === 'shield' ? '#38bdf8' : e.archetype === 'leaper' ? '#fb7185' : '#ff4d6d');
        if (isScanned) {
          ctx.strokeStyle = '#00f5d4';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(pos.x, pos.y, 4.8, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    }

    // Aktif görev hedefi
    if (questTarget) {
      const p = toMap(questTarget.x, questTarget.z);
      const cl = this._clamp(p.x, p.y, cx, cy, cx - 9);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.arc(cl.x, cl.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#1f1604';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    // Kamera görüş konisi
    const camAngle = Math.atan2(Math.cos(cameraYaw), Math.sin(cameraYaw));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, 24, camAngle - 0.5, camAngle + 0.5);
    ctx.closePath();
    ctx.fill();

    // Oyuncu yön oku
    const pAngle = Math.atan2(Math.cos(player.yaw), Math.sin(player.yaw));
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(pAngle);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(6.5, 0);
    ctx.lineTo(-4.5, -4);
    ctx.lineTo(-2.2, 0);
    ctx.lineTo(-4.5, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  renderFullMap(canvas, player, enemies, questTarget, activeSectorId = null) {
    if (!canvas) return;
    const ctx = canvas.getContext?.('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#111a2e';
    ctx.fillRect(0, 0, w, h);

    if (this.bakedCanvas && typeof ctx.drawImage === 'function') {
      try { ctx.drawImage(this.bakedCanvas, 0, 0, w, h); } catch { /* ignore */ }
    }

    const toX = (wx) => ((wx + WORLD.half) / WORLD.size) * w;
    const toY = (wz) => ((wz + WORLD.half) / WORLD.size) * h;

    const capSet = new Set(player?.capturedSectors || []);
    for (let i = 0; i < SECTORS.length; i++) {
      const sec = SECTORS[i];
      const sx = toX(sec.x);
      const sy = toY(sec.z);
      const sr = (sec.radius / WORLD.size) * w;
      const isCap = capSet.has(sec.id);
      const isAct = activeSectorId === sec.id;
      ctx.fillStyle = isCap ? 'rgba(46, 229, 157, 0.16)' : isAct ? 'rgba(255, 37, 73, 0.24)' : 'rgba(255, 174, 52, 0.14)';
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = isCap ? '#2ee59d' : isAct ? '#ff2549' : '#ffae34';
      ctx.lineWidth = isAct ? 2.2 : 1.5;
      ctx.stroke();
    }

    const marks = [
      { lm: LANDMARKS.anteiku, col: '#ffae34', lbl: 'Anteiku' },
      { lm: LANDMARKS.ccg, col: '#2fd6ff', lbl: 'CCG' },
      { lm: LANDMARKS.metro, col: '#a855f7', lbl: 'Metro' },
      { lm: LANDMARKS.plaza, col: '#e2e8f0', lbl: 'Meydan' },
      { lm: LANDMARKS.depot, col: '#fb7185', lbl: 'Depo' },
      { lm: LANDMARKS.overpass, col: '#94a3b8', lbl: 'Üst Geçit' },
    ];
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      const px = toX(m.lm.x);
      const py = toY(m.lm.z);
      this._dot(ctx, { x: px, y: py }, 5, m.col);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText?.(m.lbl, px, py - 8);
    }

    if (enemies) {
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.dead || e.zone !== 'surface') continue;
        this._dot(ctx, { x: toX(e.position.x), y: toY(e.position.z) }, e.isBoss ? 6 : 2.8, e.isBoss ? '#ff1e56' : '#fb7185');
      }
    }

    if (questTarget && (!questTarget.zone || questTarget.zone === 'surface')) {
      const qx = toX(questTarget.x);
      const qy = toY(questTarget.z);
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(qx, qy, 8, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (player && player.zone === 'surface') {
      this._dot(ctx, { x: toX(player.position.x), y: toY(player.position.z) }, 5.5, '#ffffff');
    }
  }

  _dot(ctx, p, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  _clamp(x, y, cx, cy, maxR) {
    const dx = x - cx;
    const dy = y - cy;
    const d = Math.hypot(dx, dy);
    if (d <= maxR) return { x, y };
    return { x: cx + (dx / d) * maxR, y: cy + (dy / d) * maxR };
  }
}
