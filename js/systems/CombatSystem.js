import * as THREE from '../three.js';
import { RC_TYPES, getRcMultiplier, BOSS_DEFS } from '../config.js';
import { getGlowTexture } from '../world/Textures.js';

const POOL_SIZES = {
  slash: 16,
  ring: 20,
  spark: 96,
  projectile: 32,
  decal: 24,
  gasCloud: 4,
  pickup: 24,
};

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
    this.glowTex = getGlowTexture();

    this._pools = {
      slash: [],
      ring: [],
      spark: [],
      projectile: [],
      decal: [],
      gasCloud: [],
      pickup: [],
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
      this._pools.slash.push({ mesh: m, active: false, kind: 'slash', age: 0, life: 0.2, baseScale: 1, radius: 1 });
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

    this.spawnRing(boss.position, 0xffd166, 7.2);
    this.spawnRing(boss.position, 0xff1e42, 5.4);
    this.spawnSparks({ x: boss.position.x, y: boss.position.y + 1.5, z: boss.position.z }, 0xffd166, 18);
    this.spawnDecal(boss.position, 0xb3002d, 2.2);
    this.spawnFloatingText(boss.position, `${dmg} BİTİRİCİ!`, 'crit');
    this.cameraCtrl?.triggerFinisher?.(boss, 0.65);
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
      this.audio?.playShoot();
      this.spawnProjectile(player, { x: player.position.x, y: player.position.y + 1.35, z: player.position.z }, fwd, dmg, color, 28);
      return;
    }

    this.audio?.playSlash(player.comboStep);
    this.spawnSlashArc(player.position, player.yaw, isDashStrike ? 0xffae34 : color, player.getAttackRange() * 0.72, player.comboStep === 3 || isDashStrike);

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

    const target = this._findAimTarget(player, 14);
    if (target) {
      player.yaw = Math.atan2(target.position.x - player.position.x, target.position.z - player.position.z);
    }
    const fwd = new THREE.Vector3(Math.sin(player.yaw), 0, Math.cos(player.yaw));
    const heavyMult = player.hasPerk?.('kirici') ? 2.22 : 1.85;
    const dmg = Math.round(player.getAttackDamage(false) * heavyMult);

    player.position.addScaledVector(fwd, 1.35);
    if (this.collision) {
      this.collision.resolveCircle(player.position, player.radius);
      player.position.y = this.collision.getGroundHeight(player.position.x, player.position.z, player.position.y);
    }
    player.rig.root.position.copy(player.position);

    this.audio?.playSlash(3);
    this.spawnSlashArc(player.position, player.yaw, 0xffd166, (player.getAttackRange() + 1.0) * 0.85, true);
    this.spawnRing(player.position, color, 3.6);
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

    if (rc === 'ukaku') {
      this.audio?.playShoot();
      const count = player.faction === 'ghoul' ? 3 + player.kaguneTier : 5;
      const volleyHits = new Map();
      const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i < count; i++) {
        const spread = count > 1 ? ((i / (count - 1)) - 0.5) * 0.48 : 0;
        const dir = fwd.clone().applyAxisAngle(up, spread);
        this.spawnProjectile(player, { x: player.position.x, y: player.position.y + 1.4, z: player.position.z }, dir, Math.round(dmg * 0.52), color, 29, {
          volleyHits,
          isSkill: true,
        });
      }
      this.spawnRing(player.position, color, 2.4);
    } else if (rc === 'koukaku') {
      player.shieldBuffTimer = 3.5;
      this.audio?.playTransform();
      this.spawnRing(player.position, color, 5.4);
      this._hitEnemiesInArc(player, fwd, 6.2, -1, dmg, rc, 6.0, { isSkill: true, isHeavy: true });
      this._checkPropsAndCivilians(player, fwd.x, fwd.z, 6.2, -1);
      this.ui?.toast('Kalkan aktif! (3.5 sn)');
    } else if (rc === 'bikaku') {
      this.audio?.playSlash(3);
      this.spawnRing(player.position, color, 6.4);
      this._hitEnemiesInArc(player, fwd, 6.8, -1, dmg, rc, 6.5, { isSkill: true, isHeavy: true });
      this._checkPropsAndCivilians(player, fwd.x, fwd.z, 6.8, -1);
    } else {
      this.audio?.playHit(true);
      const sx = player.position.x + fwd.x * 2.4;
      const sz = player.position.z + fwd.z * 2.4;
      const sy = this.collision ? this.collision.getGroundHeight(sx, sz, player.position.y) : player.position.y;
      this.spawnRing({ x: sx, y: sy, z: sz }, color, 5.8);
      this._hitEnemiesInArc(player, fwd, 7.2, 0.0, Math.round(dmg * 1.15), rc, 5.2, { isSkill: true, isHeavy: true });
      this._checkPropsAndCivilians(player, fwd.x, fwd.z, 7.2, 0.0);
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
    p.life = 1.25;
    p.ignoreIds = opts.ignoreIds || null;
    p.volleyHits = opts.volleyHits || null;
    p.isSkill = !!opts.isSkill;
  }

  spawnSlashArc(pos, yaw, color, radius, heavy) {
    const e = this._acquire('slash', this.effects);
    e.mesh.material.color.setHex(color);
    e.mesh.material.opacity = heavy ? 0.92 : 0.72;
    e.mesh.position.set(pos.x, (pos.y || 0) + 1.15, pos.z);
    e.mesh.rotation.y = yaw - Math.PI / 2;
    e.age = 0;
    e.life = 0.2;
    e.radius = radius || 1;
    e.baseScale = (heavy ? 1.22 : 1.0) * e.radius;
    e.mesh.scale.set(e.baseScale, 1, e.baseScale);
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
        pool[i].mesh.visible = false;
      }
    }
    this.projectiles.length = 0;
    this.effects.length = 0;
    this.pickups.length = 0;
    this.gasClouds.length = 0;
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
              sparkPos: { x: p.mesh.position.x, y: p.mesh.position.y, z: p.mesh.position.z },
              sparkColor: p.color,
            });
            if (!res.blocked) this.audio?.playHit(false);
            remove = true;
            break;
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
        this.projectiles.splice(i, 1);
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
        e.mesh.material.opacity = (1 - t) * 0.85;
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
    for (let i = 0; i < this._poolMats.length; i++) {
      this._poolMats[i].dispose();
    }
    this._poolMats.length = 0;
  }
}
