import * as THREE from '../three.js';
import { RC_TYPES, getRcMultiplier, BOSS_DEFS } from '../config.js';
import { getGlowTexture } from '../world/Textures.js';

const POOL_SIZES = {
  slash: 24,
  ring: 20,
  spark: 96,
  projectile: 64,
  decal: 24,
  gasCloud: 4,
  pickup: 24,
  bolt: 18,
  afterimage: 12,
  shockPad: 2,
};

const _UP = new THREE.Vector3(0, 1, 0);
const _BOLT_VERTS = 8;

export class CombatSystem {
  constructor(scene, getPlayer, getEnemies, ui, audio, cameraCtrl, onEnemyKilled, collision = null, hooks = {}) {
    this.scene = scene;
    this.getPlayer = getPlayer;
    this.getEnemies = getEnemies;
    this.ui = ui;
    this.audio = audio;
    this.cameraCtrl = cameraCtrl;
    this.onEnemyKilled = onEnemyKilled;
    this.collision = collision;
    this.hooks = hooks || {};
    this.onHitstop = hooks.onHitstop || null;
    this.onPhase2 = hooks.onPhase2 || null;

    this.projectiles = [];
    this.effects = [];
    this.pickups = [];
    this.gasClouds = [];
    this.shockPads = [];
    this.queuedBursts = [];
    this.barrage = null;
    this.softAim = true;

    this.comboCount = 0;
    this.comboTimer = 0;
    this.comboMaxTimer = 4.0;

    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);

    this.slashGeo = new THREE.RingGeometry(0.48, 1, 14, 1, -Math.PI * 0.45, Math.PI * 0.9);
    this.slashGeo.rotateX(-Math.PI / 2);
    this.ringGeo = new THREE.RingGeometry(0.35, 0.65, 22);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.sparkGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
    this.projGeo = new THREE.ConeGeometry(0.14, 0.72, 5);
    this.projGeo.rotateX(Math.PI / 2);
    this.decalGeo = new THREE.CircleGeometry(0.55, 12);
    this.decalGeo.rotateX(-Math.PI / 2);
    this.gasGeo = new THREE.CylinderGeometry(5.2, 5.2, 2.2, 20, 1, true);
    this.afterTorsoGeo = new THREE.CylinderGeometry(0.16, 0.24, 1.18, 6);
    this.afterHeadGeo = new THREE.SphereGeometry(0.16, 6, 5);
    this.padRingGeo = new THREE.RingGeometry(0.85, 1.15, 22);
    this.padRingGeo.rotateX(-Math.PI / 2);
    this.padDiskGeo = new THREE.CircleGeometry(0.72, 16);
    this.padDiskGeo.rotateX(-Math.PI / 2);
    this.padBeamGeo = new THREE.CylinderGeometry(0.14, 0.24, 1.65, 10, 1, true);
    this.padFieldGeo = new THREE.CylinderGeometry(5.0, 5.0, 1.85, 24, 1, true);
    this._boltGeos = [];
    this.glowTex = getGlowTexture();

    this._pools = {
      slash: [],
      ring: [],
      spark: [],
      projectile: [],
      decal: [],
      gasCloud: [],
      pickup: [],
      bolt: [],
      afterimage: [],
      shockPad: [],
    };
    this._poolMats = [];
    this._initPools();
  }

  _trackMat(mat) {
    this._poolMats.push(mat);
    return mat;
  }

  _initPools() {
    for (let i = 0; i < POOL_SIZES.slash; i++) {
      const m = new THREE.Mesh(this.slashGeo, this._trackMat(new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      })));
      m.visible = false;
      this.fxGroup.add(m);
      this._pools.slash.push({ mesh: m, active: false, kind: 'slash', age: 0, life: 0.2, baseScale: 1, radius: 1, startOpacity: 0.8 });
    }
    for (let i = 0; i < POOL_SIZES.ring; i++) {
      const m = new THREE.Mesh(this.ringGeo, this._trackMat(new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      })));
      m.visible = false;
      this.fxGroup.add(m);
      this._pools.ring.push({ mesh: m, active: false, kind: 'ring', age: 0, life: 0.36, maxScale: 1 });
    }
    for (let i = 0; i < POOL_SIZES.spark; i++) {
      const m = new THREE.Mesh(this.sparkGeo, this._trackMat(new THREE.MeshBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 1,
      })));
      m.visible = false;
      this.fxGroup.add(m);
      this._pools.spark.push({ mesh: m, active: false, kind: 'spark', age: 0, life: 0.38, vel: new THREE.Vector3() });
    }
    for (let i = 0; i < POOL_SIZES.projectile; i++) {
      const m = new THREE.Mesh(this.projGeo, this._trackMat(new THREE.MeshBasicMaterial({ color: 0xffffff })));
      m.visible = false;
      this.fxGroup.add(m);
      this._pools.projectile.push({
        mesh: m, active: false, owner: null, dir: new THREE.Vector3(), dmg: 0, color: 0xffffff,
        speed: 24, life: 0, ignoreIds: null, volleyHits: null, isSkill: false,
        triggersShockPad: false, knockback: 0,
      });
    }
    for (let i = 0; i < POOL_SIZES.decal; i++) {
      const m = new THREE.Mesh(this.decalGeo, this._trackMat(new THREE.MeshBasicMaterial({
        color: 0x990f28, transparent: true, opacity: 0.45, depthWrite: false,
      })));
      m.visible = false;
      this.fxGroup.add(m);
      this._pools.decal.push({ mesh: m, active: false, kind: 'decal', age: 0, life: 6.0 });
    }
    for (let i = 0; i < POOL_SIZES.gasCloud; i++) {
      const m = new THREE.Mesh(this.gasGeo, this._trackMat(new THREE.MeshBasicMaterial({
        color: 0x2ee59d, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      })));
      m.visible = false;
      this.fxGroup.add(m);
      this._pools.gasCloud.push({
        mesh: m, active: false, pos: new THREE.Vector3(), radius: 5.2, life: 0, maxLife: 4.5, tickTimer: 0, tickDmg: 0,
      });
    }
    for (let i = 0; i < POOL_SIZES.pickup; i++) {
      const m = new THREE.Sprite(this._trackMat(new THREE.SpriteMaterial({
        map: this.glowTex, color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending,
      })));
      m.visible = false;
      m.scale.set(1.25, 1.25, 1);
      this.fxGroup.add(m);
      this._pools.pickup.push({
        mesh: m, active: false, kind: 'rc', amount: 0, rcType: null, baseY: 0, age: 0,
      });
    }
    for (let i = 0; i < POOL_SIZES.bolt; i++) {
      const geo = new THREE.BufferGeometry();
      const posArr = new Float32Array(_BOLT_VERTS * 3);
      const posAttr = new THREE.BufferAttribute(posArr, 3);
      geo.setAttribute('position', posAttr);
      this._boltGeos.push(geo);
      const mat = this._trackMat(new THREE.LineBasicMaterial({
        color: 0xffffff, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      const line = new THREE.Line(geo, mat);
      line.visible = false;
      line.frustumCulled = false;
      this.fxGroup.add(line);
      this._pools.bolt.push({ mesh: line, mat, posAttr, active: false, kind: 'bolt', age: 0, life: 0.16 });
    }
    for (let i = 0; i < POOL_SIZES.afterimage; i++) {
      const mat = this._trackMat(new THREE.MeshBasicMaterial({
        color: 0x38e8ff, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      const grp = new THREE.Group();
      const tMesh = new THREE.Mesh(this.afterTorsoGeo, mat);
      tMesh.position.y = 0.92;
      const hMesh = new THREE.Mesh(this.afterHeadGeo, mat);
      hMesh.position.y = 1.68;
      grp.add(tMesh, hMesh);
      grp.visible = false;
      this.fxGroup.add(grp);
      this._pools.afterimage.push({ mesh: grp, mat, active: false, kind: 'afterimage', age: 0, life: 0.24, startOpacity: 0.4, baseScale: 1 });
    }
    for (let i = 0; i < POOL_SIZES.shockPad; i++) {
      const grp = new THREE.Group();
      const ringMat = this._trackMat(new THREE.MeshBasicMaterial({
        color: 0x38e8ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      const diskMat = this._trackMat(new THREE.MeshBasicMaterial({
        color: 0xffe066, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      const beamMat = this._trackMat(new THREE.MeshBasicMaterial({
        color: 0x38e8ff, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      const fieldMat = this._trackMat(new THREE.MeshBasicMaterial({
        color: 0x38e8ff, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      const outer = new THREE.Mesh(this.padRingGeo, ringMat);
      outer.position.y = 0.08;
      const disk = new THREE.Mesh(this.padDiskGeo, diskMat);
      disk.position.y = 0.06;
      const beacon = new THREE.Mesh(this.padBeamGeo, beamMat);
      beacon.position.y = 0.88;
      const field = new THREE.Mesh(this.padFieldGeo, fieldMat);
      field.position.y = 0.92;
      field.visible = false;
      grp.add(outer, disk, beacon, field);
      grp.visible = false;
      this.fxGroup.add(grp);
      this._pools.shockPad.push({
        mesh: grp, outer, disk, beacon, field, ringMat, diskMat, beamMat, fieldMat,
        active: false, armedActive: false, pos: new THREE.Vector3(),
        radius: 5.0, triggerRadius: 3.25, life: 0, maxLife: 14.0, age: 0,
        tickTimer: 0, arcTimer: 0, tickDmg: 16, color: 0x38e8ff,
      });
    }
  }

  _pickBasicAnim(player) {
    const s = player.comboStep || 1;
    if (player.faction === 'ghoul') {
      const rc = player.getActiveRcType();
      if (rc === 'rinkaku') return `kagune_rinkaku_${s}`;
      if (rc === 'ukaku') return `kagune_ukaku_${s}`;
      if (rc === 'koukaku') return `lance_${s}`;
      return s === 3 ? 'spin_360' : `sword_${s}`;
    }
    const modeId = player.getQuinqueMode().id;
    if (modeId === 'scythe' || modeId === 'greatsword') return s === 3 ? 'spin_360' : `sword_${s}`;
    if (modeId === 'lance' || modeId === 'shield') return `lance_${s}`;
    if (modeId === 'twin') return `twin_${s}`;
    if (modeId === 'whip') return `whip_${s}`;
    return `sword_${s}`;
  }

  _fireKajiriCluster(player, origin, baseDir, dmgPerShard, color, opts = {}) {
    const spread = opts.spread ?? 0.06;
    const speed = opts.speed ?? 34;
    const volleyHits = opts.volleyHits || new Map();
    const offsets = [-spread, 0, spread];
    for (let i = 0; i < offsets.length; i++) {
      const dir = baseDir.clone().applyAxisAngle(_UP, offsets[i]);
      const o = {
        x: origin.x + dir.x * (i === 1 ? 0.25 : 0),
        y: origin.y + (i === 1 ? 0.06 : -0.02),
        z: origin.z + dir.z * (i === 1 ? 0.25 : 0),
      };
      this.spawnProjectile(player, o, dir, dmgPerShard, color, speed, {
        volleyHits,
        isSkill: !!opts.isSkill,
        triggersShockPad: true,
        knockback: opts.knockback || 0,
        scale: opts.scale ?? 0.72,
        lengthScale: 1.5,
        life: 0.95,
      });
    }
  }

  _activateShockPad(pad, player) {
    if (!pad || pad.armedActive) return;
    pad.armedActive = true;
    pad.life = 3.8;
    pad.maxLife = 3.8;
    pad.tickTimer = 0;
    pad.arcTimer = 0;
    pad.field.visible = true;
    pad.ringMat.color.setHex(0xffe066);
    pad.fieldMat.color.setHex(pad.color);
    pad.fieldMat.opacity = 0.36;
    this.spawnRing(pad.pos, pad.color, pad.radius);
    this.spawnRing(pad.pos, 0xffe066, pad.radius * 0.72);
    this.spawnSparks({ x: pad.pos.x, y: pad.pos.y + 0.6, z: pad.pos.z }, 0xffe066, 14);
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + Math.random() * 0.4;
      this.spawnLightningBolt(
        { x: pad.pos.x, y: pad.pos.y + 0.5, z: pad.pos.z },
        { x: pad.pos.x + Math.cos(a) * pad.radius * 0.9, y: pad.pos.y + 1.4, z: pad.pos.z + Math.sin(a) * pad.radius * 0.9 },
        k % 2 === 0 ? pad.color : 0xffe066,
        { jitter: 0.55, life: 0.22 }
      );
    }
    this.audio?.playThunder?.();
    this.cameraCtrl?.addShake(0.18);
    this.cameraCtrl?.addFovPunch?.(2.6);
    if (player) this.ui?.toast('Şok Pedi patladı!');
  }

  _acquire(poolName, activeList) {
    const pool = this._pools[poolName];
    for (let i = 0; i < pool.length; i++) {
      if (!pool[i].active) {
        pool[i].active = true;
        pool[i].mesh.visible = true;
        activeList.push(pool[i]);
        return pool[i];
      }
    }
    // En eski öğeyi geri dönüştür
    let oldest = pool[0];
    let bestScore = -Infinity;
    for (let i = 0; i < pool.length; i++) {
      const item = pool[i];
      const score = item.age !== undefined ? item.age : -(item.life || 0);
      if (score > bestScore) {
        bestScore = score;
        oldest = item;
      }
    }
    oldest.active = true;
    oldest.mesh.visible = true;
    return oldest;
  }

  _registerComboHit(player) {
    this.comboCount += 1;
    this.comboTimer = this.comboMaxTimer;
    if (player && this.comboCount > (player.stats.maxCombo || 0)) {
      player.stats.maxCombo = this.comboCount;
    }
    if (this.comboCount >= 25) this.hooks.onAchievement?.('combo_25');
  }

  _getComboMultiplier() {
    if (this.comboCount >= 25) return 1.2;
    if (this.comboCount >= 10) return 1.1;
    return 1.0;
  }

  _findAimTarget(player, maxRange = 16) {
    if (this.cameraCtrl.lockTarget && !this.cameraCtrl.lockTarget.dead) {
      return this.cameraCtrl.lockTarget;
    }
    if (!this.softAim) return null;
    const enemies = this.getEnemies();
    const camFwdX = Math.sin(this.cameraCtrl.yaw);
    const camFwdZ = Math.cos(this.cameraCtrl.yaw);
    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      if (player.faction === 'ccg' && e.faction === 'ccg') continue;
      const dx = e.position.x - player.position.x;
      const dz = e.position.z - player.position.z;
      const d = Math.hypot(dx, dz);
      if (d > maxRange || d < 0.01) continue;
      const dot = (dx / d) * camFwdX + (dz / d) * camFwdZ;
      if (dot < 0.25 && d > 5.5) continue;
      const score = d - dot * 4.5;
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  _applyPlayerHit(player, enemy, baseDmg, attackerRc, opts = {}) {
    const { isSkill = false, isHeavy = false, isDashStrike = false, allowStagger = false, knockDir = null, knockback = 0, sparkPos = null, sparkColor = null } = opts;

    const chimeraBonus = player.faction === 'ghoul' ? (player.upgrades.chimera || 0) * 0.1 : 0;
    const { mult, label } = getRcMultiplier(attackerRc, enemy.rc, chimeraBonus);
    const comboMult = this._getComboMultiplier();

    let isCrit = false;
    let critMult = 1.0;
    if (player.counterCritTimer > 0) {
      player.counterCritTimer = 0;
      isCrit = true;
      critMult = 1.75;
    } else {
      let critChance = 0;
      if (player.faction === 'ccg' && player.getEquippedMod() === 'crit') critChance += 0.18;
      if (player.faction === 'ghoul' && player.getActiveChimeraRc?.() === 'bikaku') critChance += 0.08;
      if (player.hasPerk?.('avci')) critChance += 0.12;
      if (critChance > 0 && Math.random() < critChance) {
        isCrit = true;
        critMult = 1.55;
      }
    }

    const blocked = enemy.isBlockingFrom(player.position) && !(isSkill || isCrit || isHeavy || isDashStrike || player.comboStep === 3);
    const blockMult = blocked ? 0.25 : 1.0;

    const finalDmg = Math.max(3, Math.round(baseDmg * mult * comboMult * critMult * blockMult));
    const stagger = !blocked && (allowStagger || isCrit || isSkill || isDashStrike || player.comboStep === 3);
    enemy.takeDamage(finalDmg, true, stagger, this, this.onPhase2);

    // Quinque modül çip efektleri
    if (!blocked && !enemy.dead && player.faction === 'ccg') {
      const mod = player.getEquippedMod();
      if (mod === 'crc') enemy.applyCrcBurn(Math.round(8 + player.level * 2), 3.0);
      else if (mod === 'bleed') enemy.applyBleed(Math.round(10 + player.level * 2.2), 3.0);
    }

    // Rezonans kazanımı
    if (!blocked) {
      if (label === 'ÜSTÜN!') player.addResonance?.(8);
      if (isHeavy) player.addResonance?.(12);
    }

    // Duruş (poise) hasarı — Boss, kalkanlı ve A/S elitler
    if ((!blocked || isHeavy) && enemy.hasPoise && !enemy.dead) {
      const basePoise = opts.poiseBonus ? opts.poiseBonus : (isSkill ? 32 : isCrit ? 26 : (isHeavy || player.comboStep === 3) ? 28 : isDashStrike ? 18 : 12);
      const poiseAmt = Math.round(basePoise * (player.hasPerk?.('kirici') ? 1.4 : 1.0));
      if (enemy.takePoiseDamage(poiseAmt)) {
        player.addResonance?.(20);
        this.audio?.playGuardBreak?.();
        this.spawnRing(enemy.position, 0xffd166, 5.5);
        this.spawnFloatingText(enemy.position, 'DURUŞ KIRILDI!', 'crit');
        this.ui?.toast(enemy.isBoss ? 'Boss duruşu kırıldı! Yaklaş ve BİTİRİCİ vur!' : `${enemy.name} duruşu kırıldı! BİTİRİCİ vur!`);
        this.hooks.onHaptic?.(45);
      }
    }

    if (knockDir && knockback > 0 && !enemy.dead) {
      enemy.position.addScaledVector(knockDir, knockback * (enemy.isBoss ? 0.22 : blocked ? 0.18 : 0.45));
      if (this.collision) {
        this.collision.resolveCircle(enemy.position, enemy.radius);
        enemy.position.y = this.collision.getGroundHeight(enemy.position.x, enemy.position.z, enemy.position.y);
      }
      enemy.rig.root.position.copy(enemy.position);
    }

    const sPos = sparkPos || { x: enemy.position.x, y: enemy.position.y + 1.3, z: enemy.position.z };
    const customE = player.getCustomEnergyHex?.();
    const sCol = blocked ? 0x94d2ff : isCrit ? 0xffe066 : isDashStrike ? 0xffae34 : (sparkColor ?? customE ?? (player.faction === 'ghoul' ? 0xff2549 : 0x2fd6ff));
    this.spawnSparks(sPos, sCol, isCrit ? 12 : label === 'ÜSTÜN!' ? 10 : 6);
    if (!blocked) {
      this.spawnDecal(enemy.position, enemy.faction === 'ghoul' ? 0x990f28 : 0x1d4e68, isCrit ? 1.5 : 1.0);
      this.ui?.flashHitMarker?.(isCrit);
    }

    let text = `${finalDmg}`;
    let cls = '';
    if (blocked) {
      text = `${finalDmg} BLOK!`;
      cls = 'block';
      this.audio?.playBlock();
    } else if (isCrit) {
      text = `${finalDmg} KRİTİK!`;
      cls = 'crit';
    } else if (isDashStrike) {
      text = `${finalDmg} ATILIM!`;
      cls = 'adv';
    } else if (label === 'ÜSTÜN!') {
      text = `${finalDmg} ÜSTÜN!`;
      cls = 'adv';
    } else if (label === 'DİRENÇLİ') {
      text = `${finalDmg} DİRENÇLİ`;
      cls = 'res';
    }
    this.spawnFloatingText(enemy.position, text, cls);

    this._registerComboHit(player);

    if (enemy.dead) {
      this._handleEnemyDeath(enemy);
      if (this.onHitstop) this.onHitstop(0.06);
      this.hooks.onHaptic?.(28);
    } else if (isCrit && this.onHitstop) {
      this.onHitstop(0.055);
      this.hooks.onHaptic?.(22);
    } else if ((isHeavy || isSkill || player.comboStep === 3) && !blocked && this.onHitstop) {
      this.onHitstop(0.038);
      this.hooks.onHaptic?.(15);
    }

    return { finalDmg, blocked, isCrit };
  }

  applyCompanionHit(companion, enemy, dmg) {
    if (!enemy || enemy.dead) return;
    enemy.takeDamage(dmg, true, false, this, this.onPhase2);
    this.spawnSparks({ x: enemy.position.x, y: enemy.position.y + 1.2, z: enemy.position.z }, companion.faction === 'ghoul' ? 0xff4d8d : 0x2fd6ff, 5);
    this.spawnFloatingText(enemy.position, `${dmg}`, 'adv');
    this.audio?.playHit(false);
    if (enemy.dead) this._handleEnemyDeath(enemy);
  }

  tryFinisher(boss) {
    const player = this.getPlayer();
    if (!player || player.dead || !boss || boss.dead || boss.brokenTimer <= 0) return false;
    const dmg = boss.isBoss ? Math.max(420, Math.round(boss.maxHp * 0.18)) : Math.max(240, Math.round(boss.maxHp * 0.65));
    player.invulnTimer = 0.9;
    player.finisherTimer = 0.7;
    player.attackCooldown = 0.7;
    player.yaw = Math.atan2(boss.position.x - player.position.x, boss.position.z - player.position.z);
    boss.brokenTimer = 0;
    boss.poise = boss.maxPoise;
    boss.takeDamage(dmg, true, false, this, this.onPhase2);

    const healPct = player.hasPerk?.('sifon') ? 0.28 : 0.18;
    const healAmt = Math.round(player.maxHp * healPct);
    player.hp = Math.min(player.maxHp, player.hp + healAmt);
    if (player.faction === 'ghoul') player.rcCells += 25;
    else player.stamina = Math.min(player.maxStamina, player.stamina + 25);
    player.addResonance?.(35);
    this.spawnFloatingText(player.position, `+${healAmt}`, 'heal');

    player.playAnim?.('finisher', 0.68);
    const finCol = player.getCustomEnergyHex?.() ?? 0xffd166;
    this.spawnSlashArc(boss.position, player.yaw, 0xffd166, 4.4, true, { roll: 0.58, pitch: 0.12, life: 0.30, yOffset: 1.4 });
    this.spawnSlashArc(boss.position, player.yaw, 0xff1e42, 4.2, true, { roll: -0.58, pitch: -0.08, life: 0.30, yOffset: 1.4 });
    this.spawnAfterimage(player, finCol, { opacity: 0.62, life: 0.32, lean: 0.28 });
    this.spawnAfterimage({ position: { x: (player.position.x + boss.position.x) * 0.5, y: player.position.y, z: (player.position.z + boss.position.z) * 0.5 }, yaw: player.yaw, rig: player.rig }, 0xffd166, { opacity: 0.5, life: 0.26, lean: 0.42 });
    if (player.faction === 'ccg' && (player.equippedQuinque === 'narukami' || player.equippedQuinque === 'kajiri')) {
      this.spawnLightningBolt(
        { x: boss.position.x, y: boss.position.y + 5.8, z: boss.position.z },
        { x: boss.position.x, y: boss.position.y + 0.5, z: boss.position.z },
        finCol,
        { jitter: 0.65, life: 0.28 }
      );
    }
    this.spawnRing(boss.position, 0xffd166, 7.2);
    this.spawnRing(boss.position, 0xff1e42, 5.4);
    this.spawnSparks({ x: boss.position.x, y: boss.position.y + 1.5, z: boss.position.z }, 0xffd166, 18);
    this.spawnDecal(boss.position, 0xb3002d, 2.2);
    this.spawnFloatingText(boss.position, `${dmg} BİTİRİCİ!`, 'crit');
    this.cameraCtrl?.triggerFinisher?.(boss, 0.65);
    this.cameraCtrl?.addFovPunch?.(-6.5);
    this.cameraCtrl?.addShake(0.5);
    this.audio?.playFinisher?.();
    this.onHitstop?.(0.09);
    this.hooks.onHaptic?.(60);
    this.hooks.onAchievement?.('guard_breaker');
    this.ui?.flashHitMarker?.(true);
    this._registerComboHit(player);

    if (boss.dead) this._handleEnemyDeath(boss);
    return true;
  }

  _checkPropsAndCivilians(player, fwdX, fwdZ, range, minDot) {
    const world = this.hooks.getWorld?.();
    if (!world) return;

    if (world.breakables) {
      for (let i = 0; i < world.breakables.length; i++) {
        const bp = world.breakables[i];
        if (bp.broken) continue;
        const dx = bp.position.x - player.position.x;
        const dz = bp.position.z - player.position.z;
        const d = Math.hypot(dx, dz);
        if (d > range + 0.75) continue;
        if (d > 1.2 && minDot > -0.99 && (dx / d) * fwdX + (dz / d) * fwdZ < minDot) continue;
        if (world.breakProp(bp)) {
          this.spawnSparks({ x: bp.position.x, y: 0.6, z: bp.position.z }, 0xffae34, 8);
          this.audio?.playCrateBreak?.();
          player.stats.propsBroken = (player.stats.propsBroken || 0) + 1;
          if (player.stats.propsBroken >= 8) this.hooks.onAchievement?.('vandal');
          const dropHeal = i % 3 === 0;
          if (dropHeal) {
            this.spawnPickup(bp.position, 'heal', 32, null, 0x34f5a7);
          } else if (player.faction === 'ghoul') {
            this.spawnPickup(bp.position, 'rc', 22, null, 0xff1e42);
          } else {
            this.spawnPickup(bp.position, 'budget', 22, null, 0xffd166);
          }
        }
      }
    }

    if (player.faction === 'ghoul' && world.civilians) {
      for (let i = 0; i < world.civilians.length; i++) {
        const c = world.civilians[i];
        if (!c.alive) continue;
        const dx = c.x - player.position.x;
        const dz = c.z - player.position.z;
        const d = Math.hypot(dx, dz);
        if (d > range + 0.5) continue;
        if (d > 1.2 && minDot > -0.99 && (dx / d) * fwdX + (dz / d) * fwdZ < minDot) continue;
        c.alive = false;
        c.respawnTimer = 30;
        player.rcCells += 35;
        player.hunger = Math.min(100, player.hunger + 28);
        player.threatScore = (player.threatScore || 0) + 4;
        player.morality = (player.morality || 0) - 1;
        this.spawnSparks({ x: c.x, y: 1.0, z: c.z }, 0xff1e42, 10);
        this.spawnDecal({ x: c.x, y: 0, z: c.z }, 0x8f001f, 1.3);
        this.audio?.playHit(false);
        this.ui?.toast('Acil beslenme! +35 RC, +28 Açlık (Tehdit +4)');
        this.hooks.onHaptic?.(25);
        break;
      }
    }
  }

  playerAttack() {
    const player = this.getPlayer();
    if (!player || player.dead || player.attackCooldown > 0) return;

    // Yakında duruşu kırılmış boss varsa Bitirici uygula
    const enemies = this.getEnemies();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.dead && e.brokenTimer > 0 && e.position.distanceTo(player.position) <= 4.5) {
        if (this.tryFinisher(e)) return;
      }
    }

    player.combatSafeDisableTimer = 4.0;

    if (!player.weaponDeployed) {
      player.weaponDeployed = true;
      player.rig.setWeaponDeployed(true);
      this.audio?.playDeploy(player.faction);
    }

    const rc = player.getActiveRcType();
    const color = player.getCustomEnergyHex?.() ?? (player.faction === 'ghoul' ? (RC_TYPES[rc] || RC_TYPES.rinkaku).color : player.getQuinque().color);
    const cd = player.getAttackCooldown();

    player.comboStep = (player.comboStep % 3) + 1;
    player.comboResetTimer = 0.95;
    player.attackCooldown = cd;
    player.attackAnimTimer = 0.32;

    const target = this._findAimTarget(player, player.isRangedBasic() || (player.faction === 'ghoul' && rc === 'ukaku') ? 22 : 12);
    if (target) {
      player.yaw = Math.atan2(target.position.x - player.position.x, target.position.z - player.position.z);
    }

    const fwd = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    const isDashStrike = player.dashStrikeWindow > 0;
    if (isDashStrike) player.dashStrikeWindow = 0;
    const baseDmg = player.getAttackDamage(false);
    const dmg = isDashStrike ? Math.round(baseDmg * 1.35) : baseDmg;

    if (player.isRangedBasic()) {
      const qId = player.getQuinque().id;
      const muzzle = { x: player.position.x + fwd.x * 0.65, y: player.position.y + 1.35, z: player.position.z + fwd.z * 0.65 };
      if (qId === 'kajiri') {
        player.attackAnimTimer = 0.34;
        player.playAnim?.('kajiri_shot', 0.34);
        this.audio?.playShoot();
        const volleyHits = new Map();
        const shardDmg = Math.max(4, Math.round(dmg * 0.42));
        for (const cYaw of [-0.22, 0, 0.22]) {
          const cDir = fwd.clone().applyAxisAngle(_UP, cYaw);
          this._fireKajiriCluster(player, muzzle, cDir, shardDmg, color, { volleyHits, spread: 0.048, speed: 34, scale: 0.68 });
        }
        this.spawnSparks(muzzle, color, 5);
        this.cameraCtrl?.addFovPunch?.(1.6);
        return;
      }
      if (qId === 'narukami') {
        player.attackAnimTimer = 0.36;
        player.playAnim?.('narukami_bolt', 0.36);
        this.audio?.playShoot();
        this.spawnProjectile(player, muzzle, fwd, dmg, color, 34, { scale: 1.05, lengthScale: 1.65 });
        const endPos = target
          ? { x: target.position.x, y: target.position.y + 1.25, z: target.position.z }
          : { x: muzzle.x + fwd.x * 14, y: muzzle.y, z: muzzle.z + fwd.z * 14 };
        this.spawnLightningBolt(muzzle, endPos, color, { jitter: 0.52, life: 0.16 });
        this.spawnSparks(muzzle, color, 4);
        this.cameraCtrl?.addFovPunch?.(2.2);
        return;
      }
      player.attackAnimTimer = 0.32;
      player.playAnim?.('ranged_shot', 0.32);
      this.audio?.playShoot();
      this.spawnProjectile(player, muzzle, fwd, dmg, color, 28);
      this.cameraCtrl?.addFovPunch?.(1.2);
      return;
    }

    const clipName = this._pickBasicAnim(player);
    const clipDur = player.comboStep === 3 ? 0.42 : (clipName.startsWith('twin_') ? 0.28 : 0.34);
    player.attackAnimTimer = clipDur;
    player.playAnim?.(clipName, clipDur);

    this.audio?.playSlash(player.comboStep);
    const arcCol = isDashStrike ? 0xffae34 : color;
    const arcRad = player.getAttackRange() * 0.74;
    if (player.comboStep === 3 || isDashStrike) {
      this.spawnSlashArc(player.position, player.yaw, arcCol, arcRad, true, { roll: 0.48, pitch: 0.08 });
      this.spawnSlashArc(player.position, player.yaw, 0xffffff, arcRad * 0.94, true, { roll: -0.48, pitch: -0.06, opacity: 0.65, life: 0.22 });
      if (isDashStrike) this.spawnAfterimage(player, arcCol, { opacity: 0.44, life: 0.22, lean: 0.35 });
      this.cameraCtrl?.addFovPunch?.(isDashStrike ? 3.4 : 2.2);
    } else {
      const roll = player.comboStep === 1 ? 0.40 : -0.42;
      this.spawnSlashArc(player.position, player.yaw, arcCol, arcRad, false, { roll, pitch: 0.06 });
    }

    player.position.addScaledVector(fwd, isDashStrike ? 0.75 : player.comboStep === 3 ? 0.55 : 0.28);
    if (this.collision) {
      this.collision.resolveCircle(player.position, player.radius);
      player.position.y = this.collision.getGroundHeight(player.position.x, player.position.z, player.position.y);
    }
    player.rig.root.position.copy(player.position);

    const range = player.getAttackRange() + (isDashStrike ? 0.55 : 0);
    const cone = player.comboStep === 3 || rc === 'bikaku' ? -0.35 : 0.1;
    const hitIds = this._hitEnemiesInArc(player, fwd, range, cone, dmg, rc, player.comboStep === 3 || isDashStrike ? 4.2 : 1.6, {
      isHeavy: player.comboStep === 3,
      isDashStrike,
      allowStagger: player.comboStep === 3 || isDashStrike,
    });
    this._checkPropsAndCivilians(player, fwd.x, fwd.z, range, cone);

    if (player.faction === 'ghoul' && rc === 'ukaku') {
      this.spawnProjectile(player, { x: player.position.x, y: player.position.y + 1.4, z: player.position.z }, fwd, Math.round(dmg * 0.65), color, 26, {
        ignoreIds: hitIds,
      });
    }
  }

  playerHeavyAttack() {
    const player = this.getPlayer();
    if (!player || player.dead || player.attackCooldown > 0.1) return;

    const enemies = this.getEnemies();
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (!e.dead && e.brokenTimer > 0 && e.position.distanceTo(player.position) <= 4.8) {
        if (this.tryFinisher(e)) return;
      }
    }

    player.combatSafeDisableTimer = 4.0;
    if (!player.weaponDeployed) {
      player.weaponDeployed = true;
      player.rig.setWeaponDeployed(true);
      this.audio?.playDeploy(player.faction);
    }

    const rc = player.getActiveRcType();
    const color = player.getCustomEnergyHex?.() ?? 0xffb703;
    player.comboStep = 3;
    player.comboResetTimer = 0.95;
    player.attackCooldown = player.getAttackCooldown() * 1.45;
    player.attackAnimTimer = 0.42;

    const isKajiri = player.faction === 'ccg' && player.getQuinque().id === 'kajiri';
    const target = this._findAimTarget(player, isKajiri ? 24 : 14);
    if (target) {
      player.yaw = Math.atan2(target.position.x - player.position.x, target.position.z - player.position.z);
    }
    const fwd = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    const heavyMult = player.hasPerk?.('kirici') ? 2.22 : 1.85;
    const dmg = Math.round(player.getAttackDamage(false) * heavyMult);

    if (isKajiri) {
      const kCol = player.getCustomEnergyHex?.() ?? player.getQuinque().color;
      player.bracedTimer = 0.95;
      player.attackCooldown = 1.05;
      player.attackAnimTimer = 0.95;
      player.playAnim?.('kajiri_barrage', 0.95);
      this.barrage = {
        timer: 0.95,
        tickTimer: 0,
        interval: 0.11,
        dmg: Math.max(4, Math.round(dmg * 0.22)),
        color: kCol,
      };
      this.spawnRing(player.position, kCol, 2.2);
      this.cameraCtrl?.addFovPunch?.(3.2);
      this.hooks.onHaptic?.(22);
      return;
    }

    const modeId = player.faction === 'ccg' ? player.getQuinqueMode().id : null;
    const heavyClip = (modeId === 'scythe' || modeId === 'twin' || (player.faction === 'ghoul' && rc === 'bikaku'))
      ? 'spin_360'
      : modeId === 'lance' ? 'lance_skill' : 'heavy_slam';
    player.attackAnimTimer = 0.48;
    player.playAnim?.(heavyClip, 0.48);

    this.spawnAfterimage(player, color, { opacity: 0.48, life: 0.26, lean: 0.32 });
    player.position.addScaledVector(fwd, 1.35);
    if (this.collision) {
      this.collision.resolveCircle(player.position, player.radius);
      player.position.y = this.collision.getGroundHeight(player.position.x, player.position.z, player.position.y);
    }
    player.rig.root.position.copy(player.position);

    this.audio?.playSlash(3);
    const hRad = (Math.min(7.2, player.getAttackRange()) + 1.0) * 0.85;
    this.spawnSlashArc(player.position, player.yaw, 0xffd166, hRad, true, { roll: 0.52, pitch: 0.10, life: 0.25 });
    this.spawnSlashArc(player.position, player.yaw, color, hRad * 0.92, true, { roll: -0.52, pitch: -0.06, life: 0.25, opacity: 0.78 });
    this.spawnRing(player.position, color, 3.6);
    this.cameraCtrl?.addFovPunch?.(5.2);
    const range = Math.min(8.0, player.getAttackRange() + 1.1);
    this._hitEnemiesInArc(player, fwd, range, -0.25, dmg, rc, 6.2, {
      isHeavy: true,
      poiseBonus: 48,
      allowStagger: true,
      sparkColor: 0xffd166,
    });
    this._checkPropsAndCivilians(player, fwd.x, fwd.z, range, -0.25);
    this.cameraCtrl?.addShake(0.28);
    this.hooks.onHaptic?.(28);
  }

  playerSkill() {
    const player = this.getPlayer();
    if (!player || player.dead || player.skillCooldown > 0) return;
    const isOverdrive = (player.resonance || 0) >= 100;
    if (!isOverdrive && player.faction === 'ccg' && player.stamina < 22) {
      this.ui?.toast('Yetersiz dayanıklılık.');
      return;
    }
    if (!isOverdrive && player.faction === 'ccg') player.stamina -= 22;
    if (isOverdrive) {
      player.consumeOverdrive?.(this, this.ui, this.audio);
    }

    player.combatSafeDisableTimer = 4.0;

    if (!player.weaponDeployed) {
      player.weaponDeployed = true;
      player.rig.setWeaponDeployed(true);
    }

    const rc = player.getActiveRcType();
    const color = player.getCustomEnergyHex?.() ?? (player.faction === 'ghoul' ? (RC_TYPES[rc] || RC_TYPES.rinkaku).color : player.getQuinque().color);
    player.skillCooldown = player.getSkillCooldownMax();
    player.attackAnimTimer = 0.4;

    const target = this._findAimTarget(player, 24);
    if (target) {
      player.yaw = Math.atan2(target.position.x - player.position.x, target.position.z - player.position.z);
    }
    const fwd = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    const dmg = Math.round(player.getAttackDamage(true) * (isOverdrive ? 1.45 : 1.0));

    const qId = player.faction === 'ccg' ? player.getQuinque().id : null;
    if (qId === 'kajiri') {
      const mode = player.getQuinqueMode();
      if (mode.id === 'shock') {
        player.attackAnimTimer = 0.44;
        player.playAnim?.('kajiri_pad', 0.44);
        let px = player.position.x;
        let py = player.position.y;
        let pz = player.position.z;
        for (let step = 1; step <= 8; step++) {
          const nx = player.position.x + fwd.x * step;
          const nz = player.position.z + fwd.z * step;
          if (this.collision && this.collision.isPointBlocked(nx, nz, 0.65, player.position.y)) break;
          px = nx;
          pz = nz;
        }
        if (this.collision) py = this.collision.getGroundHeight(px, pz, player.position.y);
        const pad = this._acquire('shockPad', this.shockPads);
        pad.pos.set(px, py, pz);
        pad.mesh.position.set(px, py, pz);
        pad.armedActive = false;
        pad.radius = 5.0;
        pad.triggerRadius = 5.0 * 0.65;
        pad.life = 14.0;
        pad.maxLife = 14.0;
        pad.age = 0;
        pad.tickTimer = 0;
        pad.arcTimer = 0;
        pad.tickDmg = Math.max(8, Math.round(dmg * 0.34));
        pad.color = color;
        pad.field.visible = false;
        pad.ringMat.color.setHex(color);
        pad.diskMat.color.setHex(0xffe066);
        pad.beamMat.color.setHex(color);
        pad.beamMat.opacity = 0.32;
        this.spawnRing(pad.pos, color, 2.2);
        this.spawnSparks({ x: px, y: py + 0.4, z: pz }, 0xffe066, 8);
        this.audio?.playDeploy?.('ccg');
        this.cameraCtrl?.addFovPunch?.(2.4);
        this.ui?.toast('Şok Pedi yerleştirildi! Kajiri ile vurarak patlat.');
      } else {
        player.attackAnimTimer = 0.52;
        player.playAnim?.('kajiri_recoil', 0.52);
        this.audio?.playShoot();
        const muzzle = { x: player.position.x + fwd.x * 0.65, y: player.position.y + 1.35, z: player.position.z + fwd.z * 0.65 };
        const burstDmg = Math.max(6, Math.round(dmg * 0.38));
        // 3 ardışık düz hat parça kümesi (1 anlık + 2 kısa gecikmeli)
        this._fireKajiriCluster(player, muzzle, fwd, burstDmg, color, { isSkill: true, knockback: 4.6, spread: 0.052, speed: 36, scale: 0.78 });
        this.queuedBursts.push({ delay: 0.09, origin: { ...muzzle }, dir: fwd.clone(), dmg: burstDmg, color, knockback: 4.6 });
        this.queuedBursts.push({ delay: 0.18, origin: { ...muzzle }, dir: fwd.clone(), dmg: burstDmg, color, knockback: 4.6 });
        this.spawnRing(muzzle, color, 2.8);
        this.spawnSparks(muzzle, color, 10);
        // Oyuncuyu çarpışma çözümlü olarak geriye it (~4.8 birim)
        for (let step = 0; step < 6; step++) {
          if (step === 0 || step === 3) {
            this.spawnAfterimage(player, color, { opacity: step === 0 ? 0.52 : 0.34, life: 0.26, lean: -0.26 });
          }
          const nx = player.position.x - fwd.x * 0.8;
          const nz = player.position.z - fwd.z * 0.8;
          if (this.collision && this.collision.isPointBlocked(nx, nz, player.radius, player.position.y)) break;
          player.position.x = nx;
          player.position.z = nz;
          if (this.collision) {
            this.collision.resolveCircle(player.position, player.radius);
            player.position.y = this.collision.getGroundHeight(player.position.x, player.position.z, player.position.y);
          }
        }
        player.rig.root.position.copy(player.position);
        this.cameraCtrl?.addFovPunch?.(6.5);
      }
      this.cameraCtrl?.addShake(0.28);
      return;
    }

    this.spawnAfterimage(player, color, { opacity: 0.46, life: 0.28, lean: 0.24 });

    if (rc === 'ukaku') {
      const isNarukami = qId === 'narukami';
      const skClip = isNarukami ? 'narukami_bolt' : (player.faction === 'ghoul' ? 'kagune_ukaku_skill' : 'ranged_shot');
      const skDur = isNarukami ? 0.46 : 0.50;
      player.attackAnimTimer = skDur;
      player.playAnim?.(skClip, skDur);
      this.audio?.playShoot();
      if (isNarukami) this.audio?.playThunder?.();
      const count = player.faction === 'ghoul' ? 3 + player.kaguneTier : 5;
      const volleyHits = new Map();
      const muzzle = { x: player.position.x + fwd.x * 0.5, y: player.position.y + 1.4, z: player.position.z + fwd.z * 0.5 };
      for (let i = 0; i < count; i++) {
        const spread = count > 1 ? ((i / (count - 1)) - 0.5) * 0.48 : 0;
        const dir = fwd.clone().applyAxisAngle(_UP, spread);
        this.spawnProjectile(player, muzzle, dir, Math.round(dmg * 0.52), color, 29, {
          volleyHits,
          isSkill: true,
        });
      }
      if (isNarukami) {
        const boltAngles = [-0.26, 0, 0.26];
        for (let b = 0; b < boltAngles.length; b++) {
          const bd = fwd.clone().applyAxisAngle(_UP, boltAngles[b]);
          const endP = (b === 1 && target)
            ? { x: target.position.x, y: target.position.y + 1.25, z: target.position.z }
            : { x: muzzle.x + bd.x * 16, y: muzzle.y, z: muzzle.z + bd.z * 16 };
          this.spawnLightningBolt(muzzle, endP, b === 1 ? 0xffffff : color, { jitter: 0.62, life: 0.24 });
        }
      }
      this.spawnRing(player.position, color, isNarukami ? 3.4 : 2.4);
      this.cameraCtrl?.addFovPunch?.(isNarukami ? 6.0 : 4.8);
    } else if (rc === 'koukaku') {
      const mId = player.faction === 'ccg' ? player.getQuinqueMode().id : null;
      player.attackAnimTimer = 0.52;
      player.playAnim?.(mId === 'lance' ? 'lance_skill' : 'kagune_koukaku_skill', 0.52);
      player.shieldBuffTimer = 3.5;
      this.audio?.playTransform();
      this.spawnRing(player.position, color, 5.4);
      this.spawnSlashArc(player.position, player.yaw, color, 4.8, true, { roll: 0.35, life: 0.26 });
      this.spawnSlashArc(player.position, player.yaw, 0xffffff, 4.4, true, { roll: -0.35, life: 0.24, opacity: 0.6 });
      this._hitEnemiesInArc(player, fwd, 6.2, -1, dmg, rc, 6.0, { isSkill: true, isHeavy: true });
      this._checkPropsAndCivilians(player, fwd.x, fwd.z, 6.2, -1);
      this.cameraCtrl?.addFovPunch?.(5.4);
      this.ui?.toast('Kalkan aktif! (3.5 sn)');
    } else if (rc === 'bikaku') {
      player.attackAnimTimer = 0.52;
      player.playAnim?.(player.faction === 'ghoul' ? 'kagune_bikaku_skill' : 'spin_360', 0.52);
      this.audio?.playSlash(3);
      this.spawnRing(player.position, color, 6.4);
      this.spawnSlashArc(player.position, player.yaw, color, 5.2, true, { roll: 0.14, life: 0.26 });
      this.spawnSlashArc(player.position, player.yaw, color, 5.0, true, { roll: -0.14, yawOffset: Math.PI, life: 0.26 });
      this._hitEnemiesInArc(player, fwd, 6.8, -1, dmg, rc, 6.5, { isSkill: true, isHeavy: true });
      this._checkPropsAndCivilians(player, fwd.x, fwd.z, 6.8, -1);
      this.cameraCtrl?.addFovPunch?.(5.8);
    } else {
      const mId = player.faction === 'ccg' ? player.getQuinqueMode().id : null;
      const skDur = player.faction === 'ghoul' ? 0.54 : 0.44;
      player.attackAnimTimer = skDur;
      player.playAnim?.(mId === 'whip' ? 'whip_3' : 'kagune_rinkaku_skill', skDur);
      this.audio?.playHit(true);
      const sx = player.position.x + fwd.x * 2.4;
      const sz = player.position.z + fwd.z * 2.4;
      const sy = this.collision ? this.collision.getGroundHeight(sx, sz, player.position.y) : player.position.y;
      this.spawnRing({ x: sx, y: sy, z: sz }, color, 5.8);
      this.spawnSlashArc(player.position, player.yaw, color, 5.4, true, { roll: 0.54, life: 0.26 });
      this.spawnSlashArc(player.position, player.yaw, 0xffffff, 5.0, true, { roll: -0.54, life: 0.24, opacity: 0.65 });
      this._hitEnemiesInArc(player, fwd, 7.2, 0.0, Math.round(dmg * 1.15), rc, 5.2, { isSkill: true, isHeavy: true });
      this._checkPropsAndCivilians(player, fwd.x, fwd.z, 7.2, 0.0);
      this.cameraCtrl?.addFovPunch?.(5.5);
    }
    this.cameraCtrl?.addShake(0.28);
  }

  playerGadget(collision) {
    const player = this.getPlayer();
    const col = collision || this.collision;
    if (!player || player.dead || player.faction !== 'ccg' || player.gadgetCooldown > 0) return false;

    player.gadgetCooldown = 14.0;
    player.combatSafeDisableTimer = 4.0;

    const target = this._findAimTarget(player, 14);
    if (target) {
      player.yaw = Math.atan2(target.position.x - player.position.x, target.position.z - player.position.z);
    }
    const fwdX = Math.sin(player.yaw);
    const fwdZ = Math.cos(player.yaw);
    let gx = player.position.x;
    let gy = player.position.y;
    let gz = player.position.z;
    for (let step = 1; step <= 5; step++) {
      const nx = player.position.x + fwdX * step;
      const nz = player.position.z + fwdZ * step;
      if (col && col.isPointBlocked(nx, nz, 0.7, player.position.y)) break;
      gx = nx;
      gz = nz;
    }
    if (col) gy = col.getGroundHeight(gx, gz, player.position.y);

    const g = this._acquire('gasCloud', this.gasClouds);
    g.pos.set(gx, gy, gz);
    g.mesh.position.set(gx, gy + 1.1, gz);
    g.mesh.material.opacity = 0.34;
    g.radius = 5.2;
    g.life = 4.5;
    g.maxLife = 4.5;
    g.tickTimer = 0;
    g.tickDmg = Math.round(14 + player.level * 3.5);

    this.spawnRing(g.pos, 0x2ee59d, 5.2);
    this.audio?.playGas();
    this.ui?.toast('CRc Gaz Bombası atıldı!');
    return true;
  }

  _hitEnemiesInArc(player, fwd, range, minDot, baseDmg, attackerRc, knockback, opts = {}) {
    const enemies = this.getEnemies();
    const hitIds = new Set();
    let hitAny = false;
    let anyUnblocked = false;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      if (player.faction === 'ccg' && e.faction === 'ccg') continue;
      const dx = e.position.x - player.position.x;
      const dy = Math.abs(e.position.y - player.position.y);
      const dz = e.position.z - player.position.z;
      const d = Math.hypot(dx, dz);
      if (d > range + e.radius || dy > 2.8) continue;
      const dir = d > 0.01 ? new THREE.Vector3(dx / d, 0, dz / d) : fwd.clone();
      if (minDot > -0.99 && dir.dot(fwd) < minDot && d > 1.8) continue;

      const res = this._applyPlayerHit(player, e, baseDmg, attackerRc, {
        ...opts,
        knockDir: dir,
        knockback,
      });
      hitIds.add(e.id);
      hitAny = true;
      if (!res.blocked) anyUnblocked = true;
    }
    if (hitAny && anyUnblocked) {
      this.audio?.playHit(baseDmg > 45 || opts.isHeavy);
      this.cameraCtrl?.addShake(opts.isHeavy ? 0.2 : 0.12);
    }
    return hitIds;
  }

  _triggerParry(player, enemy) {
    player.parryTimer = 0;
    player.counterCritTimer = 3.0;
    player.stats.parries = (player.stats.parries || 0) + 1;
    if (player.stats.parries >= 5) this.hooks.onAchievement?.('parry_master');

    player.addResonance?.(30);
    if (enemy && !enemy.dead) {
      if (enemy.hasPoise) {
        const pDmg = Math.round(55 * (player.hasPerk?.('kirici') ? 1.4 : 1.0));
        if (enemy.takePoiseDamage(pDmg)) {
          player.addResonance?.(20);
          this.audio?.playGuardBreak?.();
          this.spawnRing(enemy.position, 0xffd166, 6.0);
          this.spawnFloatingText(enemy.position, 'DURUŞ KIRILDI!', 'crit');
          this.ui?.toast(enemy.isBoss ? 'Boss duruşu kırıldı! Yaklaş ve BİTİRİCİ vur!' : `${enemy.name} duruşu kırıldı! BİTİRİCİ vur!`);
        } else {
          enemy.staggerTimer = Math.max(enemy.staggerTimer, 0.85);
        }
      } else {
        enemy.staggerTimer = Math.max(enemy.staggerTimer, 0.75);
        enemy.telegraphRing.visible = false;
        enemy.chargeLine.visible = false;
        if (enemy.state === 'telegraph') enemy.state = 'chase';
      }
    }

    this.spawnRing(player.position, 0xffd166, 4.4);
    this.spawnSparks({ x: player.position.x, y: player.position.y + 1.3, z: player.position.z }, 0xffd166, 12);
    this.spawnFloatingText(player.position, 'SAVUŞTURMA!', 'crit');
    this.audio?.playParry?.();
    this.onHitstop?.(0.065);
    this.hooks.onHaptic?.(35);
    this.cameraCtrl?.addShake(0.22);
  }

  resolveEnemyMelee(enemy, radius, dmg, isAoe, isUnblockable = false) {
    const player = this.getPlayer();
    const fwdX = Math.sin(enemy.yaw);
    const fwdZ = Math.cos(enemy.yaw);

    const hostileToPlayer = player && !player.dead && (player.faction === 'ghoul' || enemy.faction !== player.faction);
    if (hostileToPlayer) {
      const dx = player.position.x - enemy.position.x;
      const dy = Math.abs(player.position.y - enemy.position.y);
      const dz = player.position.z - enemy.position.z;
      const d = Math.hypot(dx, dz);
      if (d <= radius + player.radius && dy <= 2.8 && (isAoe || d < 1.8 || (dx / d) * fwdX + (dz / d) * fwdZ > 0.05)) {
        if (player.parryTimer > 0 && !(isUnblockable || isAoe)) {
          this._triggerParry(player, enemy);
        } else {
          if (player.parryTimer > 0 && (isUnblockable || isAoe)) {
            player.parryTimer = 0;
            this.spawnFloatingText(player.position, 'KAÇIN!', 'player-hit');
          }
          player.takeDamage(dmg, enemy.rc, this, this.ui, this.audio, this.cameraCtrl);
        }
      }
    }

    const enemies = this.getEnemies();
    for (let i = 0; i < enemies.length; i++) {
      const other = enemies[i];
      if (other === enemy || other.dead || other.faction === enemy.faction) continue;
      if (other.position.distanceTo(enemy.position) <= radius + other.radius) {
        other.takeDamage(Math.round(dmg * 0.75), false, false, this, this.onPhase2);
        if (other.dead) this._handleEnemyDeath(other);
      }
    }
  }

  _handleEnemyDeath(enemy) {
    if (enemy._deathHandled) return;
    enemy._deathHandled = true;
    const player = this.getPlayer();
    this.spawnSparks({ x: enemy.position.x, y: enemy.position.y + 1.2, z: enemy.position.z }, 0xff2549, enemy.isBoss ? 24 : 12);
    this.spawnDecal(enemy.position, enemy.faction === 'ghoul' ? 0x8f001f : 0x1d4e68, enemy.isBoss ? 2.4 : 1.4);

    if (enemy.hitByPlayer && player) {
      const bm = this.hooks.isBloodMoon?.() ? 1.35 : 1.0;
      const chiRc = player.faction === 'ghoul' && player.getActiveChimeraRc?.() === 'ukaku' ? 1.05 : 1.0;

      player.stats.kills = (player.stats.kills || 0) + 1;
      if (enemy.isBoss) {
        player.stats.bosses = (player.stats.bosses || 0) + 1;
        player.threatScore = (player.threatScore || 0) + 5;
        if (enemy.bossId === 'golge') this.hooks.onAchievement?.('shadow_hunter');
      } else {
        player.threatScore = (player.threatScore || 0) + (enemy.rank === 'A' ? 2 : 1);
      }
      if (player.faction === 'ghoul' && enemy.faction === 'ghoul') {
        player.morality = (player.morality || 0) + 1;
      }
      this.hooks.onAchievement?.('first_kill');

      if (player.hasPerk?.('sifon') && !player.dead) {
        player.hp = Math.min(player.maxHp, player.hp + 10);
      }
      if (player.faction === 'ghoul') {
        const feralMult = player.getMoralityState?.().id === 'feral' ? 1.15 : 1.0;
        const baseRc = enemy.isBoss ? (BOSS_DEFS[enemy.bossId]?.rewardRc || 240) : (enemy.rank === 'A' ? 58 : 38);
        const rcVal = Math.round(baseRc * bm * chiRc * feralMult);
        this.spawnPickup(enemy.position, 'rc', rcVal, null, 0xff1e42);
      } else if (enemy.faction === 'ghoul') {
        const baseBud = enemy.isBoss ? (BOSS_DEFS[enemy.bossId]?.rewardBudget || 240) : (enemy.rank === 'A' ? 52 : 34);
        const bud = Math.round(baseBud * bm);
        this.spawnPickup(enemy.position, 'budget', bud, null, 0xffd166);
        this.spawnPickup({ x: enemy.position.x + 0.8, y: enemy.position.y, z: enemy.position.z + 0.5 }, 'kakuhou', enemy.isBoss ? 2 : 1, enemy.rc, (RC_TYPES[enemy.rc] || RC_TYPES.bikaku).color);
      }
      const xp = Math.round((enemy.isBoss ? (BOSS_DEFS[enemy.bossId]?.xp || 240) : (enemy.rank === 'A' ? 54 : 36)) * bm);
      player.addXp(xp, this.ui, this.audio);
      if (this.onEnemyKilled) this.onEnemyKilled(enemy);
    }
  }

  spawnProjectile(owner, pos, dir, dmg, color, speed = 24, opts = {}) {
    const p = this._acquire('projectile', this.projectiles);
    p.owner = owner;
    p.mesh.material.color.setHex(color);
    p.mesh.position.set(pos.x, pos.y, pos.z);
    p.dir.set(dir.x, dir.y || 0, dir.z).normalize();
    p.mesh.rotation.y = Math.atan2(p.dir.x, p.dir.z);
    p.dmg = dmg;
    p.color = color;
    p.speed = speed;
    p.life = opts.life ?? 1.25;
    p.ignoreIds = opts.ignoreIds || null;
    p.volleyHits = opts.volleyHits || null;
    p.isSkill = !!opts.isSkill;
    p.triggersShockPad = !!opts.triggersShockPad;
    p.knockback = opts.knockback || 0;
    const sc = opts.scale ?? 1;
    p.mesh.scale.set(sc, sc, sc * (opts.lengthScale ?? 1));
  }

  spawnSlashArc(pos, yaw, color, radius, heavy, opts = {}) {
    const e = this._acquire('slash', this.effects);
    e.mesh.material.color.setHex(color);
    e.startOpacity = opts.opacity ?? (heavy ? 0.92 : 0.74);
    e.mesh.material.opacity = e.startOpacity;
    e.mesh.position.set(pos.x, (pos.y || 0) + (opts.yOffset ?? 1.18), pos.z);
    e.mesh.rotation.order = 'YXZ';
    e.mesh.rotation.set(opts.pitch ?? 0, yaw - Math.PI / 2 + (opts.yawOffset ?? 0), opts.roll ?? 0);
    e.age = 0;
    e.life = opts.life ?? (heavy ? 0.24 : 0.19);
    e.radius = radius || 1;
    e.baseScale = (heavy ? 1.22 : 1.0) * e.radius;
    e.mesh.scale.set(e.baseScale, 1, e.baseScale);
  }

  spawnLightningBolt(start, end, color = 0xff1e42, opts = {}) {
    const e = this._acquire('bolt', this.effects);
    const jitter = opts.jitter ?? 0.45;
    const arch = opts.arch ?? 0.18;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const dz = end.z - start.z;
    let px = -dz;
    let pz = dx;
    const plen = Math.hypot(px, pz);
    if (plen > 0.001) { px /= plen; pz /= plen; }
    else { px = 1; pz = 0; }
    const arr = e.posAttr.array;
    for (let i = 0; i < _BOLT_VERTS; i++) {
      const t = i / (_BOLT_VERTS - 1);
      const mid = (i === 0 || i === _BOLT_VERTS - 1) ? 0 : 1;
      const off = mid * (Math.random() - 0.5) * 2 * jitter;
      const offY = mid * ((Math.random() - 0.5) * jitter + Math.sin(t * Math.PI) * arch);
      arr[i * 3] = start.x + dx * t + px * off;
      arr[i * 3 + 1] = start.y + dy * t + offY;
      arr[i * 3 + 2] = start.z + dz * t + pz * off;
    }
    e.posAttr.needsUpdate = true;
    e.mesh.geometry.computeBoundingSphere?.();
    e.mat.color.setHex(color);
    e.mat.opacity = 1;
    e.age = 0;
    e.life = opts.life ?? 0.18;
  }

  spawnAfterimage(entity, color = 0x38e8ff, opts = {}) {
    if (!entity || !entity.position) return;
    const e = this._acquire('afterimage', this.effects);
    e.mat.color.setHex(color);
    e.startOpacity = opts.opacity ?? 0.42;
    e.mat.opacity = e.startOpacity;
    e.baseScale = entity.rig?.scale || 1;
    e.mesh.position.set(entity.position.x, entity.position.y || 0, entity.position.z);
    e.mesh.rotation.order = 'YXZ';
    e.mesh.rotation.set(opts.lean ?? 0.22, entity.yaw || 0, 0);
    e.mesh.scale.setScalar(e.baseScale);
    e.age = 0;
    e.life = opts.life ?? 0.24;
  }

  spawnRing(pos, color, maxScale) {
    const e = this._acquire('ring', this.effects);
    e.mesh.material.color.setHex(color);
    e.mesh.material.opacity = 0.85;
    e.mesh.position.set(pos.x, (pos.y || 0) + 0.14, pos.z);
    e.mesh.scale.set(0.4, 1, 0.4);
    e.age = 0;
    e.life = 0.36;
    e.maxScale = maxScale;
  }

  spawnSparks(pos, color, count = 8) {
    const n = Math.min(count, POOL_SIZES.spark);
    for (let i = 0; i < n; i++) {
      const e = this._acquire('spark', this.effects);
      e.mesh.material.color.setHex(color);
      e.mesh.material.opacity = 1;
      e.mesh.position.set(pos.x, pos.y, pos.z);
      e.vel.set((Math.random() - 0.5) * 9, 2 + Math.random() * 5, (Math.random() - 0.5) * 9);
      e.age = 0;
      e.life = 0.38;
    }
  }

  spawnDecal(pos, color, scale = 1.0) {
    const e = this._acquire('decal', this.effects);
    e.mesh.material.color.setHex(color);
    e.mesh.material.opacity = 0.42;
    e.mesh.position.set(pos.x, (pos.y || 0) + 0.05, pos.z);
    e.mesh.scale.set(scale, 1, scale);
    e.age = 0;
    e.life = 6.0;
  }

  spawnPickup(pos, kind, amount, rcType, color) {
    const pk = this._acquire('pickup', this.pickups);
    const baseY = pos.y || 0;
    pk.mesh.material.color.setHex(color);
    pk.mesh.position.set(pos.x, baseY + 0.85, pos.z);
    pk.mesh.scale.set(1.25, 1.25, 1);
    pk.kind = kind;
    pk.amount = amount;
    pk.rcType = rcType;
    pk.baseY = baseY;
    pk.age = 0;
  }

  spawnFloatingText(worldPos, text, cls = '') {
    this.ui?.spawnDamageNumber(worldPos, text, cls, this.cameraCtrl.camera);
  }

  clearPickupsAndFx() {
    for (const key of Object.keys(this._pools)) {
      const pool = this._pools[key];
      for (let i = 0; i < pool.length; i++) {
        pool[i].active = false;
        if (pool[i].armedActive !== undefined) pool[i].armedActive = false;
        pool[i].mesh.visible = false;
      }
    }
    this.projectiles.length = 0;
    this.effects.length = 0;
    this.pickups.length = 0;
    this.gasClouds.length = 0;
    this.shockPads.length = 0;
    this.queuedBursts.length = 0;
    this.barrage = null;
    this.comboCount = 0;
    this.comboTimer = 0;
  }

  update(dt, time, collision) {
    const col = collision || this.collision;
    const player = this.getPlayer();
    const enemies = this.getEnemies();
    const world = this.hooks.getWorld?.();

    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) {
        this.comboTimer = 0;
        this.comboCount = 0;
      }
    }

    // Kajiri ardışık geri sekme kümeleri
    if (this.queuedBursts.length > 0) {
      if (!player || player.dead) {
        this.queuedBursts.length = 0;
      } else {
        for (let i = this.queuedBursts.length - 1; i >= 0; i--) {
          const qb = this.queuedBursts[i];
          qb.delay -= dt;
          if (qb.delay <= 0) {
            this._fireKajiriCluster(player, qb.origin, qb.dir, qb.dmg, qb.color, {
              isSkill: true, knockback: qb.knockback, spread: 0.052, speed: 36, scale: 0.78,
            });
            this.audio?.playShoot();
            this.queuedBursts.splice(i, 1);
          }
        }
      }
    }

    // Kajiri sabit hızlı yaylım (Ağır Darbe)
    if (this.barrage) {
      if (!player || player.dead || player.dashTimer > 0 || player.faction !== 'ccg' || player.equippedQuinque !== 'kajiri') {
        this.barrage = null;
        if (player) player.bracedTimer = 0;
      } else {
        this.barrage.timer -= dt;
        this.barrage.tickTimer -= dt;
        const lockT = this._findAimTarget(player, 24);
        if (lockT) {
          const desired = Math.atan2(lockT.position.x - player.position.x, lockT.position.z - player.position.z);
          let diff = ((desired - player.yaw + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
          player.yaw += diff * Math.min(1, dt * 10);
        }
        if (this.barrage.tickTimer <= 0 && this.barrage.timer > 0) {
          this.barrage.tickTimer += this.barrage.interval;
          const bFwd = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
          const muzzle = { x: player.position.x + bFwd.x * 0.65, y: player.position.y + 1.35, z: player.position.z + bFwd.z * 0.65 };
          this._fireKajiriCluster(player, muzzle, bFwd, this.barrage.dmg, this.barrage.color, {
            spread: 0.058, speed: 36, scale: 0.66,
          });
          this.spawnSparks(muzzle, this.barrage.color, 3);
          this.audio?.playShoot();
          this.cameraCtrl?.addShake(0.035);
        }
        if (this.barrage.timer <= 0) this.barrage = null;
      }
    }

    // Mermiler
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      if (!p.active) { this.projectiles.splice(i, 1); continue; }
      p.life -= dt;
      p.mesh.position.addScaledVector(p.dir, p.speed * dt);
      let remove = p.life <= 0 || (col && col.isPointBlocked(p.mesh.position.x, p.mesh.position.z, 0.25, p.mesh.position.y - 1.2));

      if (!remove && p.owner && p.owner.isPlayer) {
        const atkRc = p.owner.getActiveRcType();
        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j];
          if (e.dead || (player && player.faction === 'ccg' && e.faction === 'ccg')) continue;
          if (p.ignoreIds && p.ignoreIds.has(e.id)) continue;
          const dx = e.position.x - p.mesh.position.x;
          const dz = e.position.z - p.mesh.position.z;
          const dy = Math.abs((e.position.y + 1.2) - p.mesh.position.y);
          if (dx * dx + dz * dz < (e.radius + 0.5) ** 2 && dy < 2.2) {
            let volleyMult = 1.0;
            if (p.volleyHits) {
              const prev = p.volleyHits.get(e.id) || 0;
              volleyMult = prev === 0 ? 1.0 : prev === 1 ? 0.45 : 0.2;
              p.volleyHits.set(e.id, prev + 1);
            }
            const res = this._applyPlayerHit(p.owner, e, p.dmg * volleyMult, atkRc, {
              isSkill: p.isSkill,
              knockDir: p.knockback > 0 ? p.dir : null,
              knockback: p.knockback || 0,
              sparkPos: { x: p.mesh.position.x, y: p.mesh.position.y, z: p.mesh.position.z },
              sparkColor: p.color,
            });
            if (!res.blocked) this.audio?.playHit(false);
            remove = true;
            break;
          }
        }
        // Kajiri parçası pasif Şok Pedi'ni tetikler
        if (p.triggersShockPad && this.shockPads.length > 0) {
          for (let s = 0; s < this.shockPads.length; s++) {
            const pad = this.shockPads[s];
            if (!pad.active || pad.armedActive) continue;
            const pdx = pad.pos.x - p.mesh.position.x;
            const pdz = pad.pos.z - p.mesh.position.z;
            if (pdx * pdx + pdz * pdz <= pad.triggerRadius * pad.triggerRadius && Math.abs(pad.pos.y - p.mesh.position.y) < 3.0) {
              this._activateShockPad(pad, player);
            }
          }
        }
        // Kırılabilir kasalara mermi isabeti
        if (!remove && world?.breakables && player) {
          for (let j = 0; j < world.breakables.length; j++) {
            const bp = world.breakables[j];
            if (bp.broken) continue;
            const dx = bp.position.x - p.mesh.position.x;
            const dz = bp.position.z - p.mesh.position.z;
            if (dx * dx + dz * dz < 0.85 && Math.abs(p.mesh.position.y - 0.6) < 1.5) {
              if (world.breakProp(bp)) {
                this.spawnSparks({ x: bp.position.x, y: 0.6, z: bp.position.z }, 0xffae34, 6);
                this.audio?.playCrateBreak?.();
                player.stats.propsBroken = (player.stats.propsBroken || 0) + 1;
                if (player.stats.propsBroken >= 8) this.hooks.onAchievement?.('vandal');
                this.spawnPickup(bp.position, player.faction === 'ghoul' ? 'rc' : 'budget', 20, null, player.faction === 'ghoul' ? 0xff1e42 : 0xffd166);
              }
              remove = true;
              break;
            }
          }
        }
      } else if (!remove && player && !player.dead) {
        const dx = player.position.x - p.mesh.position.x;
        const dz = player.position.z - p.mesh.position.z;
        const dy = Math.abs((player.position.y + 1.2) - p.mesh.position.y);
        if (dx * dx + dz * dz < (player.radius + 0.4) ** 2 && dy < 2.0) {
          if (player.parryTimer > 0) {
            this._triggerParry(player, p.owner);
          } else {
            player.takeDamage(p.dmg, p.owner?.rc, this, this.ui, this.audio, this.cameraCtrl);
          }
          remove = true;
        }
      }

      if (remove) {
        p.active = false;
        p.mesh.visible = false;
        p.owner = null;
        p.ignoreIds = null;
        p.volleyHits = null;
        p.triggersShockPad = false;
        p.knockback = 0;
        p.mesh.scale.set(1, 1, 1);
        this.projectiles.splice(i, 1);
      }
    }

    // Kajiri Şok Pedleri (pasifken temas hasarı yok; Kajiri parçasıyla tetiklenir)
    for (let i = this.shockPads.length - 1; i >= 0; i--) {
      const pad = this.shockPads[i];
      if (!pad.active) { this.shockPads.splice(i, 1); continue; }
      pad.age += dt;
      pad.life -= dt;
      if (!pad.armedActive) {
        pad.outer.rotation.y += dt * 1.4;
        pad.beacon.position.y = 0.88 + Math.sin(time * 5.2 + i) * 0.14;
        pad.diskMat.opacity = 0.32 + Math.sin(time * 6.5 + i) * 0.14;
        pad.beamMat.opacity = Math.min(0.36, (pad.life / pad.maxLife) * 0.55);
      } else {
        pad.outer.rotation.y += dt * 5.2;
        pad.field.rotation.y -= dt * 2.8;
        const fade = Math.max(0, pad.life / pad.maxLife);
        pad.fieldMat.opacity = (0.24 + Math.sin(time * 22) * 0.09) * Math.min(1, fade * 2.5);
        pad.beamMat.opacity = 0.45 * fade;
        pad.arcTimer -= dt;
        if (pad.arcTimer <= 0 && pad.life > 0) {
          pad.arcTimer = 0.18;
          const a = Math.random() * Math.PI * 2;
          const r = 1.6 + Math.random() * (pad.radius - 1.8);
          this.spawnLightningBolt(
            { x: pad.pos.x, y: pad.pos.y + 0.45, z: pad.pos.z },
            { x: pad.pos.x + Math.cos(a) * r, y: pad.pos.y + 1.0 + Math.random() * 0.9, z: pad.pos.z + Math.sin(a) * r },
            Math.random() < 0.5 ? pad.color : 0xffe066,
            { jitter: 0.48, life: 0.16 }
          );
        }
        pad.tickTimer -= dt;
        if (pad.tickTimer <= 0 && pad.life > 0) {
          pad.tickTimer = 0.42;
          for (let j = 0; j < enemies.length; j++) {
            const e = enemies[j];
            if (e.dead || (player && player.faction === 'ccg' && e.faction === 'ccg')) continue;
            const dx = e.position.x - pad.pos.x;
            const dz = e.position.z - pad.pos.z;
            const dy = Math.abs(e.position.y - pad.pos.y);
            if (dx * dx + dz * dz <= (pad.radius + e.radius) ** 2 && dy < 3.0) {
              e.slowTimer = Math.max(e.slowTimer || 0, 0.55);
              const dmg = e.isBoss ? Math.round(pad.tickDmg * 0.85) : pad.tickDmg;
              e.takeDamage(dmg, true, false, this, this.onPhase2);
              this.spawnFloatingText(e.position, `${dmg}`, 'adv');
              this.spawnSparks({ x: e.position.x, y: e.position.y + 1.1, z: e.position.z }, pad.color, 4);
              this.spawnLightningBolt(
                { x: pad.pos.x, y: pad.pos.y + 0.5, z: pad.pos.z },
                { x: e.position.x, y: e.position.y + 1.2, z: e.position.z },
                0xffe066,
                { jitter: 0.38, life: 0.14 }
              );
              if (e.dead) this._handleEnemyDeath(e);
            }
          }
        }
      }
      if (pad.life <= 0) {
        pad.active = false;
        pad.armedActive = false;
        pad.mesh.visible = false;
        this.shockPads.splice(i, 1);
      }
    }

    // CRc Gaz Bulutları
    for (let i = this.gasClouds.length - 1; i >= 0; i--) {
      const g = this.gasClouds[i];
      if (!g.active) { this.gasClouds.splice(i, 1); continue; }
      g.life -= dt;
      g.tickTimer -= dt;
      g.mesh.rotation.y += dt * 0.9;
      g.mesh.material.opacity = Math.min(0.36, (g.life / g.maxLife) * 0.55);

      if (g.tickTimer <= 0 && g.life > 0) {
        g.tickTimer = 0.5;
        for (let j = 0; j < enemies.length; j++) {
          const e = enemies[j];
          if (e.dead || e.faction !== 'ghoul') continue;
          const dx = e.position.x - g.pos.x;
          const dz = e.position.z - g.pos.z;
          const dy = Math.abs(e.position.y - g.pos.y);
          if (dx * dx + dz * dz <= (g.radius + e.radius) ** 2 && dy < 3.0) {
            e.slowTimer = Math.max(e.slowTimer, 0.8);
            const dmg = e.isBoss ? Math.round(g.tickDmg * 0.85) : g.tickDmg;
            e.takeDamage(dmg, true, false, this, this.onPhase2);
            this.spawnFloatingText(e.position, `${dmg}`, 'gas');
            if (e.dead) this._handleEnemyDeath(e);
          }
        }
      }

      if (g.life <= 0) {
        g.active = false;
        g.mesh.visible = false;
        this.gasClouds.splice(i, 1);
      }
    }

    // Görsel efektler
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      if (!e.active) { this.effects.splice(i, 1); continue; }
      e.age += dt;
      const t = e.age / e.life;
      if (t >= 1) {
        e.active = false;
        e.mesh.visible = false;
        this.effects.splice(i, 1);
        continue;
      }
      if (e.kind === 'slash') {
        const s = e.baseScale * (0.85 + t * 0.45);
        e.mesh.scale.set(s, 1, s);
        e.mesh.material.opacity = (1 - t) * (e.startOpacity || 0.85);
      } else if (e.kind === 'ring') {
        const s = 0.4 + t * e.maxScale;
        e.mesh.scale.set(s, 1, s);
        e.mesh.material.opacity = (1 - t) * 0.85;
      } else if (e.kind === 'spark') {
        e.vel.y -= 16 * dt;
        e.mesh.position.addScaledVector(e.vel, dt);
        e.mesh.material.opacity = 1 - t;
      } else if (e.kind === 'decal') {
        e.mesh.material.opacity = (1 - t) * 0.42;
      } else if (e.kind === 'bolt') {
        e.mat.opacity = 1 - t;
        e.mesh.visible = t < 0.72 || (Math.floor(e.age * 48) % 2 === 0);
      } else if (e.kind === 'afterimage') {
        e.mat.opacity = e.startOpacity * (1 - t);
        e.mesh.scale.setScalar(e.baseScale * (1 + t * 0.08));
      }
    }

    // Düşen RC / Kakuhou / Bütçe / Can küreleri
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      if (!pk.active) { this.pickups.splice(i, 1); continue; }
      pk.age += dt;
      pk.mesh.position.y = pk.baseY + 0.85 + Math.sin(time * 5 + i) * 0.2;
      let collected = false;
      if (player && !player.dead) {
        const dx = player.position.x - pk.mesh.position.x;
        const dz = player.position.z - pk.mesh.position.z;
        const dy = Math.abs(player.position.y - pk.baseY);
        const d = Math.hypot(dx, dz);
        if (d < 7.5 && dy < 3.2) {
          pk.mesh.position.x += (dx / Math.max(0.1, d)) * 12 * dt;
          pk.mesh.position.z += (dz / Math.max(0.1, d)) * 12 * dt;
        }
        if (d < 1.35 && dy < 2.2) {
          if (pk.kind === 'rc') {
            player.rcCells += pk.amount;
            player.hunger = Math.min(100, player.hunger + 18);
            this.ui?.toast(`+${pk.amount} RC Hücresi`);
          } else if (pk.kind === 'budget') {
            player.budget += pk.amount;
            this.ui?.toast(`+${pk.amount} Bütçe`);
          } else if (pk.kind === 'kakuhou') {
            player.kakuhou[pk.rcType] = (player.kakuhou[pk.rcType] || 0) + pk.amount;
            this.ui?.toast(`+${pk.amount} ${(RC_TYPES[pk.rcType] || RC_TYPES.bikaku).name} Kakuhou`);
          } else if (pk.kind === 'heal') {
            player.hp = Math.min(player.maxHp, player.hp + pk.amount);
            this.ui?.toast(`+${pk.amount} Can`);
          }
          this.audio?.playPickup();
          collected = true;
        }
      }
      if (collected || pk.age > 35) {
        pk.active = false;
        pk.mesh.visible = false;
        this.pickups.splice(i, 1);
      }
    }
  }

  dispose() {
    this.clearPickupsAndFx();
    this.scene.remove(this.fxGroup);
    this.slashGeo.dispose();
    this.ringGeo.dispose();
    this.sparkGeo.dispose();
    this.projGeo.dispose();
    this.decalGeo.dispose();
    this.gasGeo.dispose();
    this.afterTorsoGeo.dispose();
    this.afterHeadGeo.dispose();
    this.padRingGeo.dispose();
    this.padDiskGeo.dispose();
    this.padBeamGeo.dispose();
    this.padFieldGeo.dispose();
    for (let i = 0; i < this._boltGeos.length; i++) this._boltGeos[i].dispose();
    this._boltGeos.length = 0;
    for (let i = 0; i < this._poolMats.length; i++) {
      this._poolMats[i].dispose();
    }
    this._poolMats.length = 0;
  }
}
