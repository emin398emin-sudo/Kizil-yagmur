import * as THREE from '../three.js';
import { LANDMARKS, RC_TYPES, WORLD } from '../config.js';
import { CharacterRig } from './CharacterMesh.js';
import { ringGeo, boxGeo } from './GeometryCache.js';

let nextEnemyId = 1;
const STEER_ANGLES = [0, 0.7, -0.7, 1.31, -1.31, 1.92, -1.92];

export class Enemy {
  constructor(scene, opts) {
    this.id = nextEnemyId++;
    this.scene = scene;
    this.isPlayer = false;
    this.faction = opts.faction;
    this.rc = opts.rc || 'bikaku';
    this.archetype = opts.archetype || 'normal';
    this.isBoss = !!opts.isBoss;
    this.bossId = opts.bossId || null;
    this.isRaid = !!opts.isRaid;
    this.isTower = !!opts.isTower;
    this.sectorId = opts.sectorId || null;
    this.zone = opts.zone || 'surface';
    this.name = opts.name || (this.faction === 'ghoul' ? 'Sokak Ghoulu' : 'CCG Devriyesi');
    this.rank = opts.rank || 'C';
    this.scale = opts.scale || 1;
    this.radius = 0.56 * this.scale;
    this.armorTier = opts.armorTier || 1;

    this.maxHp = opts.hp || 115;
    this.hp = this.maxHp;
    this.dmg = opts.dmg || 13;
    this.speed = opts.speed || 4.4;
    this.isRanged = this.rc === 'ukaku' && !this.isBoss && this.archetype === 'normal';
    this.attackRange = (this.isRanged ? 11.5 : this.archetype === 'leaper' ? 7.2 : 3.3) * (this.isBoss ? 1.25 : 1);

    this.hasPoise = this.isBoss || this.rank === 'A' || this.rank === 'S' || this.archetype === 'shield';
    this.maxPoise = opts.poise || (this.isBoss ? 140 : this.archetype === 'shield' ? 75 : this.hasPoise ? 90 : 0);
    this.poise = this.maxPoise;
    this.brokenTimer = 0;

    this.phase = 1;
    this.pattern = 0;
    this.bossCounter = 0;

    this.home = new THREE.Vector3(opts.x, 0, opts.z);
    this.position = new THREE.Vector3(opts.x, 0, opts.z);
    this.yaw = Math.random() * Math.PI * 2;
    this.steerSide = this.id % 2 === 0 ? 1 : -1;
    this.flankAngle = opts.flankAngle ?? ((this.id % 5) - 2) * 0.35;

    this.state = 'patrol';
    this.stateTimer = 0;
    this.patrolTarget = this.home.clone();
    this.target = null;
    this.attackAnimTimer = 0;
    this.staggerTimer = 0;
    this.slowTimer = 0;
    this.bleedTimer = 0;
    this.bleedDmg = 0;
    this.crcBurnTimer = 0;
    this.crcBurnDmg = 0;
    this.dotTick = 0.5;
    this.chargeTimer = 0;
    this.chargeDir = new THREE.Vector3(0, 0, 1);
    this.chargeHitDone = false;
    this.speedRatio = 0;
    this.dead = false;
    this.deathTimer = 0;
    this.hitByPlayer = false;

    const rigOpts = {
      faction: this.faction,
      scale: this.scale,
      archetype: this.archetype,
      oneEyed: this.isBoss && this.rank === 'SSS',
    };
    if (opts.outfitId) {
      rigOpts.outfitId = opts.outfitId;
    } else {
      rigOpts.outfitId = this.faction === 'ghoul'
        ? (this.archetype === 'leaper' ? 'night_suit' : 'ward_drifter')
        : (this.archetype === 'shield' ? 'tac_vest' : 'std_trench');
      rigOpts.coatColor = this.faction === 'ghoul'
        ? (this.isBoss ? 0x220810 : this.archetype === 'leaper' ? 0x381024 : 0x251a22)
        : (this.isBoss ? 0x1c2d42 : this.archetype === 'shield' ? 0x2a4563 : 0xb8c5d6);
    }
    if (opts.hairStyle) rigOpts.hairStyle = opts.hairStyle;
    rigOpts.hairColor = typeof opts.hairColor === 'number'
      ? opts.hairColor
      : (this.faction === 'ghoul' ? 0x1a141c : 0x262c38);

    this.outfitId = rigOpts.outfitId;
    this.weaponId = null;
    this.maskId = null;

    this.rig = new CharacterRig(rigOpts);
    if (this.faction === 'ghoul') {
      this.maskId = opts.maskId || (this.isBoss ? (this.rank === 'SSS' ? 'oni' : 'crow') : 'band');
      this.rig.setKagune(this.rc, this.isBoss ? 3 : 1, true);
      this.rig.setMask(this.maskId);
    } else {
      const qId = opts.weaponId || (
        this.archetype === 'shield'
          ? 'kale_mizragi'
          : this.rc === 'koukaku' ? 'kale_mizragi' : this.rc === 'rinkaku' ? 'kizil_kirbac' : 'demir_dis'
      );
      const qMode = opts.weaponMode ?? (this.archetype === 'shield' ? 1 : 0);
      this.weaponId = qId;
      this.rig.setQuinque(qId, qMode, this.isBoss ? 4 : 1, true);
    }
    if (opts.kakuja || opts.arata) this.rig.setArmorActive(true, this.armorTier);
    this.rig.root.position.copy(this.position);
    this.scene.add(this.rig.root);

    this.telegraphRing = new THREE.Mesh(
      ringGeo(0.4, 2.2, 20),
      new THREE.MeshBasicMaterial({ color: 0xff2549, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
    );
    this.telegraphRing.position.y = 0.08;
    this.telegraphRing.visible = false;
    this.rig.root.add(this.telegraphRing);

    this.chargeLine = new THREE.Mesh(
      boxGeo(1.1, 0.06, 9.5),
      new THREE.MeshBasicMaterial({ color: 0xffae34, transparent: true, opacity: 0.55, depthWrite: false })
    );
    this.chargeLine.position.set(0, 0.09, 4.9);
    this.chargeLine.visible = false;
    this.rig.root.add(this.chargeLine);
  }

  setScannerHighlight(active) {
    this.rig.setScannerHighlight(active);
  }

  applyBleed(dmg, duration = 3.0) {
    this.bleedDmg = Math.max(this.bleedDmg, dmg);
    this.bleedTimer = Math.max(this.bleedTimer, duration);
  }

  applyCrcBurn(dmg, duration = 3.0) {
    this.crcBurnDmg = Math.max(this.crcBurnDmg, dmg);
    this.crcBurnTimer = Math.max(this.crcBurnTimer, duration);
  }

  isBlockingFrom(attackerPos) {
    if (this.archetype !== 'shield' || this.staggerTimer > 0 || this.brokenTimer > 0 || this.state === 'recover') return false;
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const toAtk = new THREE.Vector3().subVectors(attackerPos, this.position).normalize();
    return fwd.dot(toAtk) > 0.35;
  }

  isUnblockableAttack() {
    return this.pattern === 1 || this.pattern === 2;
  }

  takePoiseDamage(amt) {
    if (!this.hasPoise || this.dead || this.brokenTimer > 0 || amt <= 0) return false;
    this.poise = Math.max(0, this.poise - amt);
    if (this.poise <= 0) {
      this.brokenTimer = 3.2;
      this.telegraphRing.visible = false;
      this.chargeLine.visible = false;
      this.chargeTimer = 0;
      this.state = 'chase';
      return true;
    }
    return false;
  }

  takeDamage(amount, fromPlayer, stagger = false, combat = null, onPhase2 = null) {
    if (this.dead) return;
    this.hp = Math.max(0, this.hp - amount);
    if (fromPlayer) this.hitByPlayer = true;
    this.rig.flashHit(0xffffff);

    if (stagger && !this.isBoss && this.archetype !== 'shield' && this.state !== 'recover') {
      this.staggerTimer = 0.24;
      this.telegraphRing.visible = false;
      this.chargeLine.visible = false;
      if (this.state === 'telegraph') this.state = 'chase';
    }

    if (this.isBoss && this.phase === 1 && this.hp > 0 && this.hp <= this.maxHp * 0.5) {
      this.phase = 2;
      this.speed *= 1.18;
      this.dmg = Math.round(this.dmg * 1.24);
      this.rig.setArmorActive(true, this.armorTier);
      if (combat) combat.spawnRing(this.position, 0xff1e42, 8.5);
      if (onPhase2) onPhase2(this);
    }

    if (this.hp <= 0) {
      this.dead = true;
      this.telegraphRing.visible = false;
      this.chargeLine.visible = false;
      this.brokenTimer = 0;
    }
  }

  isPlayerProtected(player) {
    if (!player || player.combatSafeDisableTimer > 0) return false;
    if (this.zone !== 'surface' || player.zone !== 'surface') return false;
    const hub = player.faction === 'ghoul' ? LANDMARKS.anteiku : LANDMARKS.ccg;
    const dx = player.position.x - hub.x;
    const dz = player.position.z - hub.z;
    return dx * dx + dz * dz < WORLD.safeRadius * WORLD.safeRadius;
  }

  findTarget(player, enemies) {
    const aggroRange = this.isTower ? 46 : this.isBoss ? 30 : this.isRaid ? 36 : 20;
    let best = null;
    let bestDist = aggroRange;

    const hostileToPlayer = player && (player.faction === 'ghoul' || this.faction !== player.faction);
    if (hostileToPlayer && !player.dead && !this.isPlayerProtected(player)) {
      const d = this.position.distanceTo(player.position);
      if (d < bestDist) { best = player; bestDist = d; }
    }

    if (!this.isBoss && !this.isTower) {
      for (let i = 0; i < enemies.length; i++) {
        const other = enemies[i];
        if (other === this || other.dead || other.isBoss || other.faction === this.faction) continue;
        const d = this.position.distanceTo(other.position);
        if (d < bestDist * 0.9) { best = other; bestDist = d; }
      }
    }
    return best;
  }

  _steerTowards(dirX, dirZ, moveSpeed, dt, collision) {
    const baseAngle = Math.atan2(dirX, dirZ);
    const pad = this.radius + 0.25;
    let chosenAngle = baseAngle;
    let found = false;

    const probe = (ang) => {
      const sx = Math.sin(ang);
      const sz = Math.cos(ang);
      return !collision.isPointBlocked(this.position.x + sx * 1.15, this.position.z + sz * 1.15, pad, this.position.y)
        && !collision.isPointBlocked(this.position.x + sx * 2.0, this.position.z + sz * 2.0, pad, this.position.y);
    };

    if (!collision || probe(baseAngle)) {
      chosenAngle = baseAngle;
      found = true;
    } else {
      const order = this.steerSide > 0
        ? [0.7, 1.31, 1.92, -0.7, -1.31, -1.92]
        : [-0.7, -1.31, -1.92, 0.7, 1.31, 1.92];
      for (let i = 0; i < order.length; i++) {
        const off = order[i];
        if (probe(baseAngle + off)) {
          chosenAngle = baseAngle + off;
          this.steerSide = off >= 0 ? 1 : -1;
          found = true;
          break;
        }
      }
    }

    if (!found) {
      chosenAngle = baseAngle + this.steerSide * STEER_ANGLES[5];
    }

    const mx = Math.sin(chosenAngle);
    const mz = Math.cos(chosenAngle);
    this.position.x += mx * moveSpeed * dt;
    this.position.z += mz * moveSpeed * dt;
    this.yaw = chosenAngle;
  }

  update(dt, time, player, enemies, collision, combat) {
    this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    this.staggerTimer = Math.max(0, this.staggerTimer - dt);
    this.slowTimer = Math.max(0, this.slowTimer - dt);

    if (this.dead) {
      this.deathTimer += dt;
      this.rig.update(dt, time, { speedRatio: 0, attackTimer: 0, comboStep: 0, isDashing: false, isDead: true });
      return;
    }

    // DoT hasarları (Kanama / CRc Yanığı)
    if (this.bleedTimer > 0 || this.crcBurnTimer > 0) {
      this.dotTick -= dt;
      this.bleedTimer = Math.max(0, this.bleedTimer - dt);
      this.crcBurnTimer = Math.max(0, this.crcBurnTimer - dt);
      if (this.dotTick <= 0) {
        this.dotTick = 0.5;
        if (this.bleedTimer > 0) {
          this.takeDamage(this.bleedDmg, true, false, combat, combat?.onPhase2 || null);
          combat?.spawnFloatingText(this.position, `${this.bleedDmg}`, 'res');
        }
        if (!this.dead && this.crcBurnTimer > 0) {
          this.takeDamage(this.crcBurnDmg, true, false, combat, combat?.onPhase2 || null);
          combat?.spawnFloatingText(this.position, `${this.crcBurnDmg}`, 'gas');
        }
        if (this.dead) {
          combat?._handleEnemyDeath(this);
          return;
        }
      }
      if (this.bleedTimer <= 0) this.bleedDmg = 0;
      if (this.crcBurnTimer <= 0) this.crcBurnDmg = 0;
    }

    // Duruş kırılmış boss
    if (this.brokenTimer > 0) {
      this.brokenTimer -= dt;
      if (this.brokenTimer <= 0) {
        this.brokenTimer = 0;
        this.poise = this.maxPoise;
      }
      this.rig.update(dt, time, { speedRatio: 0, attackTimer: 0, comboStep: 0, isDashing: false, isDead: false, broken: true });
      return;
    }

    if (this.staggerTimer > 0) {
      this.rig.update(dt, time, { speedRatio: 0, attackTimer: 0, comboStep: 0, isDashing: false, isDead: false, staggered: true });
      return;
    }

    const slowMult = this.slowTimer > 0 ? 0.56 : 1.0;

    if (this.chargeTimer > 0) {
      this.chargeTimer -= dt;
      const spd = this.isBoss ? 22 : 16;
      this.position.addScaledVector(this.chargeDir, spd * slowMult * dt);
      if (collision) {
        collision.resolveCircle(this.position, this.radius);
        this.position.y = collision.getGroundHeight(this.position.x, this.position.z, this.position.y);
      }
      this.rig.root.position.copy(this.position);
      if (!this.chargeHitDone && this.target && !this.target.dead && this.position.distanceTo(this.target.position) <= this.radius + 1.5) {
        this.chargeHitDone = true;
        combat?.resolveEnemyMelee(this, this.isBoss ? 3.4 : 2.5, Math.round(this.dmg * 1.3), true, true);
      }
      this.rig.update(dt, time, { speedRatio: 1.4, attackTimer: 0.2, comboStep: 1, isDashing: true, isDead: false });
      return;
    }

    const distHome = this.position.distanceTo(this.home);
    if (this.target && (this.target.dead || (this.target.isPlayer && this.isPlayerProtected(this.target)))) {
      this.target = null;
      this.state = 'patrol';
      this.telegraphRing.visible = false;
      this.chargeLine.visible = false;
    }

    if (this.state === 'patrol' || this.state === 'return') {
      const found = this.findTarget(player, enemies);
      if (found) { this.target = found; this.state = 'chase'; }
    }

    this.speedRatio = 0;

    if (this.state === 'patrol') {
      this.stateTimer -= dt;
      const toPx = this.patrolTarget.x - this.position.x;
      const toPz = this.patrolTarget.z - this.position.z;
      const dp = Math.hypot(toPx, toPz);
      if (dp < 1.2 || this.stateTimer <= 0) {
        const ang = Math.random() * Math.PI * 2;
        const rad = this.isBoss ? 5 : 10;
        const nx = this.home.x + Math.cos(ang) * rad;
        const nz = this.home.z + Math.sin(ang) * rad;
        if (!collision || !collision.isPointBlocked(nx, nz, 1.2, this.position.y)) {
          this.patrolTarget.set(nx, 0, nz);
        }
        this.stateTimer = 3.5 + Math.random() * 3;
      } else {
        this._steerTowards(toPx / dp, toPz / dp, this.speed * 0.45 * slowMult, dt, collision);
        this.speedRatio = 0.45;
      }
    } else if (this.state === 'chase' && this.target) {
      const toTx = this.target.position.x - this.position.x;
      const toTz = this.target.position.z - this.position.z;
      const d = Math.hypot(toTx, toTz);
      const nextCount = this.bossCounter + 1;
      const canLongBoss = this.isBoss && this.phase === 2 && d < 12.5 && nextCount % 4 !== 0 && nextCount % 3 === 2;
      if (!this.isTower && distHome > (this.isBoss ? 52 : 34) && d > 16) {
        this.target = null;
        this.state = 'return';
      } else if (d <= this.attackRange || canLongBoss) {
        this.yaw = Math.atan2(toTx, toTz);
        this.state = 'telegraph';
        this.bossCounter += 1;
        this.pattern = 0;
        if (this.isBoss) {
          if (this.phase === 2 && this.bossCounter % 4 === 0) this.pattern = 3;
          else if (this.phase === 2 && this.bossCounter % 3 === 2) this.pattern = 2;
          else if (this.bossCounter % 3 === 0) this.pattern = 1;
          const phaseSpd = this.phase === 2 ? 0.85 : 1.0;
          this.stateTimer = (this.pattern === 1 ? 0.78 : this.pattern === 2 ? 0.72 : 0.56) * phaseSpd;
        } else if (this.archetype === 'leaper') {
          this.pattern = 2;
          this.stateTimer = 0.66;
        } else {
          this.stateTimer = this.archetype === 'shield' ? 0.74 : 0.6;
        }

        if (this.pattern === 2) {
          this.chargeLine.material.color.setHex(0xff3b30);
          this.chargeLine.visible = true;
          this.telegraphRing.visible = false;
        } else {
          this.chargeLine.visible = false;
          this.telegraphRing.material.color.setHex(this.isUnblockableAttack() ? 0xff1e42 : 0xffd166);
          this.telegraphRing.visible = !this.isRanged;
          this.telegraphRing.scale.setScalar(this.pattern === 1 || this.pattern === 3 ? 2.1 : this.isBoss ? 1.45 : 0.95);
        }
      } else if (d > 0.001) {
        let ang = Math.atan2(toTx, toTz);
        if (!this.isBoss && d > this.attackRange + 1.5 && d < 9) {
          ang += this.flankAngle;
        }
        this._steerTowards(Math.sin(ang), Math.cos(ang), this.speed * slowMult, dt, collision);
        this.speedRatio = 1.0 * slowMult;
      }
    } else if (this.state === 'telegraph') {
      this.stateTimer -= dt;
      if (this.target && this.stateTimer > 0.18) {
        this.yaw = Math.atan2(this.target.position.x - this.position.x, this.target.position.z - this.position.z);
      }
      const pulse = 0.75 + Math.sin(time * 28) * 0.25;
      this.telegraphRing.material.opacity = 0.35 + pulse * 0.45;
      this.chargeLine.material.opacity = 0.3 + pulse * 0.45;
      if (this.stateTimer <= 0) {
        this.telegraphRing.visible = false;
        this.chargeLine.visible = false;
        this._executeAttack(combat);
        this.state = 'recover';
        this.stateTimer = this.isBoss ? (this.phase === 2 ? 0.56 : 0.72) : 0.98;
      }
    } else if (this.state === 'recover') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) this.state = this.target ? 'chase' : 'patrol';
    } else if (this.state === 'return') {
      const toHx = this.home.x - this.position.x;
      const toHz = this.home.z - this.position.z;
      const dh = Math.hypot(toHx, toHz);
      if (dh < 2) this.state = 'patrol';
      else {
        this._steerTowards(toHx / dh, toHz / dh, this.speed * 0.75, dt, collision);
        this.speedRatio = 0.75;
      }
    }

    if (collision) {
      collision.resolveCircle(this.position, this.radius);
      this.position.y = collision.getGroundHeight(this.position.x, this.position.z, this.position.y);
    }
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.yaw;

    this.rig.update(dt, time, {
      speedRatio: this.speedRatio,
      attackTimer: this.attackAnimTimer,
      comboStep: 1,
      isDashing: false,
      isDead: false,
    });
  }

  _executeAttack(combat) {
    this.attackAnimTimer = 0.34;
    const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    if (!combat) return;

    if (this.isRanged) {
      combat.spawnProjectile(this, this.position.clone().add(new THREE.Vector3(0, 1.35, 0)), fwd, this.dmg * 0.85, (RC_TYPES[this.rc] || RC_TYPES.ukaku).color, 18);
      return;
    }

    if (this.pattern === 2) {
      this.chargeDir.copy(fwd);
      this.chargeTimer = this.isBoss ? 0.42 : 0.34;
      this.chargeHitDone = false;
      combat.spawnRing(this.position, 0xffae34, 2.5);
      return;
    }

    if (this.pattern === 3) {
      const count = this.rank === 'SSS' ? 12 : 8;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2;
        const dir = new THREE.Vector3(Math.sin(ang), 0, Math.cos(ang));
        combat.spawnProjectile(this, this.position.clone().add(new THREE.Vector3(0, 1.4, 0)), dir, Math.round(this.dmg * 0.78), 0xff2549, 17);
      }
      combat.spawnRing(this.position, 0xff1e42, 6.5);
      return;
    }

    const isHeavy = this.pattern === 1;
    const hitRadius = isHeavy ? 6.0 : this.attackRange + 0.9;
    const dmg = isHeavy ? Math.round(this.dmg * 1.48) : this.dmg;
    combat.spawnRing(this.position, this.faction === 'ghoul' ? 0xff2549 : 0x2fd6ff, hitRadius * 0.72);
    combat.resolveEnemyMelee(this, hitRadius, dmg, isHeavy, isHeavy);
  }

  dispose() {
    this.scene.remove(this.rig.root);
    this.rig.dispose();
  }
}
