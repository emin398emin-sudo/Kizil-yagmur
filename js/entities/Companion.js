import * as THREE from '../three.js';
import { CharacterRig } from './CharacterMesh.js';

export class Companion {
  constructor(scene, player, combat = null, audio = null, ui = null) {
    this.scene = scene;
    this.faction = player.faction;
    this.name = this.faction === 'ghoul' ? 'Barista Hana' : 'Kıdemli Ortak';
    this.radius = 0.52;
    this.life = 28;
    this.maxLife = 28;
    this.expired = false;
    this.attackCooldown = 0;
    this.attackAnimTimer = 0;
    this.speedRatio = 0;

    const sideX = -Math.cos(player.yaw) * 2.2;
    const sideZ = Math.sin(player.yaw) * 2.2;
    this.position = new THREE.Vector3(player.position.x + sideX, player.position.y || 0, player.position.z + sideZ);
    this.yaw = player.yaw;

    if (this.faction === 'ghoul') {
      this.rig = new CharacterRig({
        faction: 'ghoul',
        outfitId: 'anteiku_waiter',
        hairStyle: 'bob',
        hairColor: 0x3b241d,
        scale: 0.96,
      });
      this.rig.setKagune('rinkaku', 2, true);
      this.rig.setMask('rabbit');
    } else {
      this.rig = new CharacterRig({
        faction: 'ccg',
        outfitId: 'tac_vest',
        hairStyle: 'slick',
        hairColor: 0x262c38,
        scale: 1.0,
      });
      this.rig.setQuinque('demir_dis', 0, 3, true);
    }

    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.yaw;
    this.scene.add(this.rig.root);

    // Çağrıldığında oyuncuyu %25 iyileştir
    if (player && !player.dead && player.hp < player.maxHp) {
      const healAmt = Math.max(25, Math.round(player.maxHp * 0.25));
      player.hp = Math.min(player.maxHp, player.hp + healAmt);
      combat?.spawnFloatingText(player.position, `+${healAmt}`, 'heal');
    }
    combat?.spawnRing(this.position, this.faction === 'ghoul' ? 0xff4d8d : 0x2fd6ff, 3.6);
    audio?.playHeal();
    ui?.toast(`${this.name} yardıma geldi! (28 sn)`);
  }

  update(dt, time, player, enemies, collision, combat) {
    if (this.expired) return;
    this.life -= dt;
    if (this.life <= 0 || !player || player.dead) {
      this.expired = true;
      return;
    }

    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);

    let target = null;
    let bestD = 16;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      if (this.faction === 'ccg' && e.faction === 'ccg') continue;
      const d = e.position.distanceTo(this.position);
      if (d < bestD) {
        bestD = d;
        target = e;
      }
    }

    this.speedRatio = 0;
    const speed = 7.1;

    if (target) {
      const dx = target.position.x - this.position.x;
      const dz = target.position.z - this.position.z;
      const d = Math.hypot(dx, dz);
      this.yaw = Math.atan2(dx, dz);
      if (d <= 2.9 + target.radius) {
        if (this.attackCooldown <= 0) {
          this.attackCooldown = 0.85;
          this.attackAnimTimer = 0.32;
          const dmg = Math.round(22 + player.level * 4.5);
          combat?.spawnSlashArc(this.position, this.yaw, this.faction === 'ghoul' ? 0xff4d8d : 0x2fd6ff, 2.6, false);
          combat?.applyCompanionHit(this, target, dmg);
        }
      } else if (d > 0.01) {
        this.position.x += (dx / d) * speed * dt;
        this.position.z += (dz / d) * speed * dt;
        this.speedRatio = 1.0;
      }
    } else {
      const followX = player.position.x - Math.sin(player.yaw) * 2.2 - Math.cos(player.yaw) * 1.6;
      const followZ = player.position.z - Math.cos(player.yaw) * 2.2 + Math.sin(player.yaw) * 1.6;
      const dx = followX - this.position.x;
      const dz = followZ - this.position.z;
      const d = Math.hypot(dx, dz);
      if (d > 1.2) {
        const mult = d > 10 ? 1.45 : 0.92;
        this.position.x += (dx / d) * speed * mult * dt;
        this.position.z += (dz / d) * speed * mult * dt;
        this.yaw = Math.atan2(dx, dz);
        this.speedRatio = Math.min(1, mult);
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

  dispose() {
    this.expired = true;
    this.scene.remove(this.rig.root);
    this.rig.dispose();
  }
}
