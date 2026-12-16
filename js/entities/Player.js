import * as THREE from '../three.js';
import {
  LANDMARKS,
  RC_TYPES,
  KAGUNE_TIERS,
  MASKS,
  QUINQUE_MAP,
  GHOUL_UPGRADES,
  CCG_UPGRADES,
  getRcMultiplier,
  getThreatRank,
} from '../config.js';
import { CharacterRig } from './CharacterMesh.js';

export class Player {
  constructor(scene, saveData) {
    this.scene = scene;
    this.faction = saveData.faction;
    this.isPlayer = true;
    this.radius = 0.58;
    this.zone = 'surface';

    this.level = saveData.level || 1;
    this.xp = saveData.xp || 0;
    this.rcType = saveData.rcType || 'rinkaku';
    this.chimeraRc = saveData.chimeraRc || null;
    this.kaguneTier = saveData.kaguneTier || 1;
    this.maskId = saveData.maskId || 'band';
    this.ownedMasks = Array.isArray(saveData.ownedMasks) ? [...saveData.ownedMasks] : ['band'];
    this.rcCells = saveData.rcCells ?? 120;
    this.hunger = saveData.hunger ?? 100;

    const defaultOutfit = this.faction === 'ghoul' ? 'night_suit' : 'std_trench';
    this.outfitId = saveData.outfitId || defaultOutfit;
    this.ownedOutfits = Array.isArray(saveData.ownedOutfits) && saveData.ownedOutfits.length
      ? [...saveData.ownedOutfits]
      : [this.outfitId];
    if (!this.ownedOutfits.includes(defaultOutfit)) this.ownedOutfits.push(defaultOutfit);
    this.hairStyle = saveData.hairStyle || (this.faction === 'ghoul' ? 'spiky' : 'swept');
    this.hairColor = typeof saveData.hairColor === 'number'
      ? saveData.hairColor
      : (this.faction === 'ghoul' ? 0xeef3fa : 0x191d28);

    this.budget = saveData.budget ?? 80;
    this.kakuhou = { ukaku: 0, koukaku: 0, rinkaku: 0, bikaku: 0, ...(saveData.kakuhou || {}) };
    this.ownedQuinques = Array.isArray(saveData.ownedQuinques) ? [...saveData.ownedQuinques] : ['demir_dis'];
    this.quinqueLevels = { demir_dis: 1, ...(saveData.quinqueLevels || {}) };
    this.quinqueMods = { ...(saveData.quinqueMods || {}) };
    this.ownedMods = Array.isArray(saveData.ownedMods) ? [...saveData.ownedMods] : ['none'];
    if (!this.ownedMods.includes('none')) this.ownedMods.unshift('none');
    this.equippedQuinque = saveData.equippedQuinque || 'demir_dis';
    this.weaponMode = 0;

    this.armorPrimary = typeof saveData.armorPrimary === 'number' ? saveData.armorPrimary : null;
    this.armorEnergy = typeof saveData.armorEnergy === 'number' ? saveData.armorEnergy : null;
    this.skillPoints = typeof saveData.skillPoints === 'number' ? saveData.skillPoints : 0;
    this.perks = Array.isArray(saveData.perks) ? [...saveData.perks] : [];
    this.capturedSectors = Array.isArray(saveData.capturedSectors) ? [...saveData.capturedSectors] : [];
    this.resonance = 0;
    this.overdriveTimer = 0;

    this.threatScore = typeof saveData.threatScore === 'number' ? saveData.threatScore : 0;
    this.morality = typeof saveData.morality === 'number' ? saveData.morality : 0;
    this.achievements = Array.isArray(saveData.achievements) ? [...saveData.achievements] : [];
    this.stats = {
      kills: 0,
      bosses: 0,
      parries: 0,
      perfectDodges: 0,
      maxCombo: 0,
      towerBestWave: 0,
      raidsWon: 0,
      propsBroken: 0,
      ...(saveData.stats || {}),
    };

    this.upgrades = {
      rcVitality: 0,
      rcRegen: 0,
      kakujaCtrl: 0,
      kakujaForm: 0,
      chimera: 0,
      ccgArmor: 0,
      ccgMedkit: 0,
      arataTune: 0,
      arataMk2: 0,
      ...(saveData.upgrades || {}),
    };

    this.recalcStats(true);
    if (typeof saveData.hp === 'number' && saveData.hp > 0) {
      this.hp = Math.min(this.maxHp, saveData.hp);
    }
    this.stamina = this.maxStamina;
    this.medkits = saveData.medkits ?? this.maxMedkits;
    this.sanity = 100;
    this.shieldBuffTimer = 0;

    this.weaponDeployed = false;
    this.ultActive = false;
    this.dead = false;

    this.position = new THREE.Vector3();
    this.yaw = 0;
    this.speedRatio = 0;
    this.attackCooldown = 0;
    this.attackAnimTimer = 0;
    this.comboStep = 0;
    this.comboResetTimer = 0;
    this.skillCooldown = 0;
    this.dashCooldown = 0;
    this.dashTimer = 0;
    this.dashDir = new THREE.Vector3(0, 0, 1);
    this.dashStrikeWindow = 0;
    this.perfectDodgeCd = 0;
    this.invulnTimer = 0;
    this.parryTimer = 0;
    this.parryCooldown = 0;
    this.ultCooldown = 0;
    this.gadgetCooldown = 0;
    this.scanTimer = 0;
    this.scanCooldown = 0;
    this.companionCooldown = 0;
    this.finisherTimer = 0;
    this.bracedTimer = 0;
    this.counterCritTimer = 0;
    this.combatSafeDisableTimer = 0;
    this.heartbeatTimer = 0;

    this.rig = new CharacterRig({
      faction: this.faction,
      outfitId: this.outfitId,
      hairStyle: this.hairStyle,
      hairColor: this.hairColor,
      armorPrimary: this.armorPrimary,
      armorEnergy: this.armorEnergy,
      oneEyed: this.faction === 'ghoul',
    });
    this.refreshVisuals();
    this.scene.add(this.rig.root);

    this.auraLight = new THREE.PointLight(this.faction === 'ghoul' ? 0xff2549 : 0x2fd6ff, 0, 11, 2.0);
    this.auraLight.position.set(0, 1.35, -0.65);
    this.rig.root.add(this.auraLight);

    const hub = this.faction === 'ghoul' ? LANDMARKS.anteiku : LANDMARKS.ccg;
    this.position.set(saveData.x ?? hub.spawnX, saveData.y ?? 0, saveData.z ?? hub.spawnZ);
    this.rig.root.position.copy(this.position);
  }

  get xpNeeded() {
    return 95 + (this.level - 1) * 70;
  }

  getActiveRcType() {
    return this.faction === 'ghoul' ? this.rcType : this.getQuinque().rc;
  }

  getActiveChimeraRc() {
    if (this.faction !== 'ghoul' || (this.upgrades.chimera || 0) < 1) return null;
    if (!this.chimeraRc || this.chimeraRc === this.rcType || !RC_TYPES[this.chimeraRc]) return null;
    return this.chimeraRc;
  }

  getArmorTier() {
    return (this.faction === 'ghoul' ? this.upgrades.kakujaForm : this.upgrades.arataMk2) >= 1 ? 2 : 1;
  }

  getEquippedMod() {
    if (this.faction !== 'ccg') return 'none';
    return this.quinqueMods[this.equippedQuinque] || 'none';
  }

  hasPerk(id) {
    return this.perks.includes(id);
  }

  applyPerk(id) {
    if (this.skillPoints <= 0 || this.perks.includes(id)) return false;
    this.skillPoints -= 1;
    this.perks.push(id);
    this.recalcStats(false);
    return true;
  }

  getMoralityState() {
    if (this.faction !== 'ghoul') return { id: 'neutral', label: 'Dengeli' };
    if ((this.morality || 0) >= 3) return { id: 'protector', label: 'Koruyucu' };
    if ((this.morality || 0) <= -3) return { id: 'feral', label: 'Vahşi' };
    return { id: 'neutral', label: 'Dengeli' };
  }

  addResonance(amount) {
    if (this.dead || amount <= 0) return;
    const mult = this.hasPerk('rezonans') ? 1.35 : 1.0;
    this.resonance = Math.min(100, this.resonance + amount * mult);
  }

  consumeOverdrive(combat, ui, audio) {
    if (this.resonance < 100) return false;
    this.resonance = 0;
    this.overdriveTimer = this.hasPerk('rezonans') ? 8.0 : 6.0;
    const col = this.getCustomEnergyHex() ?? (this.faction === 'ghoul' ? 0xff1e42 : 0x38e8ff);
    combat?.spawnRing(this.position, col, 6.8);
    combat?.spawnFloatingText(this.position, 'AŞIRI REZONANS!', 'crit');
    ui?.toast(`AŞIRI REZONANS AKTİF! (+%35 Hasar, ${this.overdriveTimer} sn)`);
    audio?.playTransform?.();
    return true;
  }

  getCustomEnergyHex() {
    return typeof this.armorEnergy === 'number' ? this.armorEnergy : null;
  }

  getDiscount() {
    const sectorDisc = (this.capturedSectors?.length || 0) * 0.05;
    let base = 0;
    if (this.faction === 'ccg') base = getThreatRank(this.threatScore || 0).discount;
    else if (this.getMoralityState().id === 'protector') base = 0.15;
    return Math.min(0.35, base + sectorDisc);
  }

  applyDiscount(cost) {
    if (cost <= 0) return 0;
    return Math.max(1, Math.round(cost * (1 - this.getDiscount())));
  }

  getQuinque() {
    return QUINQUE_MAP[this.equippedQuinque] || QUINQUE_MAP.demir_dis;
  }

  getQuinqueMode() {
    const q = this.getQuinque();
    return q.modes[this.weaponMode % q.modes.length];
  }

  getNextRcGoal() {
    if (this.kaguneTier === 1) return KAGUNE_TIERS[1].cost;
    if (this.kaguneTier === 2) return KAGUNE_TIERS[2].cost;
    return 500;
  }

  recalcStats(refillHp = false) {
    const prevMax = this.maxHp || 120;
    if (this.faction === 'ghoul') {
      const rc = RC_TYPES[this.rcType] || RC_TYPES.rinkaku;
      const mask = MASKS.find((m) => m.id === this.maskId) || MASKS[0];
      const chi = this.getActiveChimeraRc();
      let hp = Math.round((130 + (this.level - 1) * 20) * rc.hpMult) + mask.bonusHp + this.upgrades.rcVitality * 28;
      let spd = 7.45 * rc.speedMult * (1 + (mask.speedBonus || 0));
      if (chi === 'koukaku') hp += 30;
      if (chi === 'bikaku') { hp = Math.round(hp * 1.06); spd *= 1.06; }
      if (chi === 'ukaku') spd *= 1.08;
      if (this.getMoralityState().id === 'protector') hp = Math.round(hp * 1.10);
      this.maxHp = hp;
      this.maxStamina = 100;
      this.baseSpeed = spd;
      this.maxMedkits = 0;
    } else {
      this.maxHp = 145 + (this.level - 1) * 20 + this.upgrades.ccgArmor * 28;
      this.maxStamina = 115 + (this.level - 1) * 6;
      this.baseSpeed = 7.3;
      this.maxMedkits = 3 + this.upgrades.ccgMedkit;
    }
    if (refillHp) {
      this.hp = this.maxHp;
    } else {
      this.hp = Math.min(this.maxHp, this.hp + Math.max(0, this.maxHp - prevMax));
    }
  }

  refreshVisuals() {
    this.rig.setAppearance({
      outfitId: this.outfitId,
      hairStyle: this.hairStyle,
      hairColor: this.hairColor,
      armorPrimary: this.armorPrimary,
      armorEnergy: this.armorEnergy,
    });
    if (this.faction === 'ghoul') {
      this.rig.setKagune(this.rcType, this.kaguneTier, this.weaponDeployed, this.getActiveChimeraRc());
      this.rig.setMask(this.maskId);
    } else {
      const lvl = this.quinqueLevels[this.equippedQuinque] || 1;
      this.rig.setQuinque(this.equippedQuinque, this.weaponMode, lvl, this.weaponDeployed, this.getEquippedMod());
    }
    this.rig.setArmorActive(this.ultActive, this.getArmorTier());
  }

  getAttackDamage(isSkill = false) {
    const lvlMult = 1 + (this.level - 1) * 0.09;
    const comboMult = this.comboStep === 3 ? 1.38 : this.comboStep === 2 ? 1.14 : 1.0;
    let dmg = 24;
    if (this.faction === 'ghoul') {
      const rc = RC_TYPES[this.rcType] || RC_TYPES.rinkaku;
      const tier = KAGUNE_TIERS[this.kaguneTier - 1] || KAGUNE_TIERS[0];
      const chi = this.getActiveChimeraRc();
      const chiMult = chi === 'rinkaku' ? 1.10 : chi === 'bikaku' ? 1.06 : 1.0;
      dmg = 25 * rc.dmgMult * tier.dmgMult * lvlMult * (1 + this.upgrades.chimera * 0.06) * chiMult;
      if (this.ultActive) {
        dmg *= 1.55 + this.upgrades.kakujaCtrl * 0.09 + (this.getArmorTier() >= 2 ? 0.30 : 0);
      }
    } else {
      const q = this.getQuinque();
      const mode = this.getQuinqueMode();
      const qLvl = this.quinqueLevels[q.id] || 1;
      dmg = q.baseDmg * mode.dmgMult * (1 + (qLvl - 1) * 0.16) * lvlMult;
      if (this.ultActive) {
        dmg *= 1.45 + this.upgrades.arataTune * 0.08 + (this.getArmorTier() >= 2 ? 0.28 : 0);
      }
    }
    if (this.faction === 'ghoul') {
      if (this.getMoralityState().id === 'feral') dmg *= 1.12;
      if (this.hunger < 30) dmg *= 1.10;
    }
    if (this.hasPerk('avci')) dmg *= 1.10;
    if (this.overdriveTimer > 0) dmg *= 1.35;
    return Math.round(dmg * (isSkill ? 1.75 : comboMult));
  }

  getAttackCooldown() {
    const base = this.faction === 'ghoul'
      ? (RC_TYPES[this.rcType] || RC_TYPES.rinkaku).comboSpeed
      : this.getQuinqueMode().speed;
    return this.getEquippedMod() === 'haste' ? base * 0.86 : base;
  }

  getAttackRange() {
    if (this.faction === 'ghoul') {
      const rc = RC_TYPES[this.rcType] || RC_TYPES.rinkaku;
      const tier = KAGUNE_TIERS[this.kaguneTier - 1] || KAGUNE_TIERS[0];
      return rc.range + tier.rangeBonus;
    }
    return this.getQuinqueMode().range;
  }

  isRangedBasic() {
    return this.faction === 'ccg' && this.getQuinqueMode().ranged;
  }

  getDefenseReduction() {
    let red = 0;
    if (this.faction === 'ghoul') {
      const chi = this.getActiveChimeraRc();
      red += ((RC_TYPES[this.rcType] || RC_TYPES.rinkaku).defMult - 1) * 0.55;
      if (chi === 'koukaku') red += 0.10;
      if (chi === 'bikaku') red += 0.06;
      if (this.ultActive) red += this.getArmorTier() >= 2 ? 0.42 : 0.35;
    } else {
      red += this.getQuinqueMode().defBonus;
      if (this.ultActive) red += this.getArmorTier() >= 2 ? 0.52 : 0.45;
    }
    if (this.shieldBuffTimer > 0) red += 0.38;
    if (this.hasPerk('zirhci')) red += 0.12;
    return Math.max(-0.15, Math.min(0.78, red));
  }

  getSkillCooldownMax() {
    const base = this.faction === 'ghoul' ? (RC_TYPES[this.rcType] || RC_TYPES.rinkaku).skillCd : this.getQuinque().skillCd;
    return this.getEquippedMod() === 'haste' ? base * 0.86 : base;
  }

  toggleMode(audio, ui) {
    if (this.dead) return false;
    if (!this.weaponDeployed) {
      this.weaponDeployed = true;
      this.rig.setWeaponDeployed(true);
      audio?.playDeploy(this.faction);
      return true;
    }
    if (this.faction === 'ccg' && this.getQuinque().dual) {
      this.weaponMode = (this.weaponMode + 1) % this.getQuinque().modes.length;
      this.refreshVisuals();
      audio?.playDeploy('ccg');
      ui?.toast(`${this.getQuinque().name}: ${this.getQuinqueMode().name} modu`);
      return true;
    }
    this.weaponDeployed = false;
    this.rig.setWeaponDeployed(false);
    audio?.playClick();
    return true;
  }

  tryParry(audio, combat) {
    if (this.dead || this.parryCooldown > 0 || this.parryTimer > 0) return false;
    if (!this.weaponDeployed) {
      this.weaponDeployed = true;
      this.rig.setWeaponDeployed(true);
    }
    const ref = this.hasPerk('refleks');
    this.parryTimer = ref ? 0.36 : 0.28;
    this.parryCooldown = ref ? 0.90 : 1.1;
    audio?.playClick();
    combat?.spawnRing(this.position, 0xffd166, 2.2);
    return true;
  }

  tryScan(audio, ui, combat) {
    if (this.dead || this.faction !== 'ccg' || this.scanCooldown > 0) return false;
    this.scanTimer = 6.0;
    this.scanCooldown = 16.0;
    audio?.playScan?.();
    combat?.spawnRing(this.position, 0x00f5d4, 16.0);
    ui?.toast('RC Tarayıcı aktif! (6 sn)');
    return true;
  }

  tryToggleUlt(audio, ui, combat) {
    if (this.dead) return false;
    const tier = this.getArmorTier();
    if (this.ultActive) {
      this.ultActive = false;
      this.ultCooldown = 7;
      this.rig.setArmorActive(false, tier);
      ui?.toast(this.faction === 'ghoul' ? 'Kakuja kapatıldı.' : 'Arata Zırhı kapatıldı.');
      return true;
    }
    if (this.ultCooldown > 0 && this.resonance < 100) return false;
    const isOverdrive = this.resonance >= 100;
    if (isOverdrive) {
      this.ultCooldown = 0;
      this.consumeOverdrive(combat, ui, audio);
      if (this.faction === 'ghoul') this.sanity = Math.max(this.sanity, 45);
    } else if (this.faction === 'ghoul') {
      if (this.rcCells < 40 || this.sanity < 25) {
        ui?.toast('Kakuja için en az 40 RC ve %25 Kontrol gerek.');
        return false;
      }
      this.rcCells -= 20;
    } else {
      if (this.stamina < 25 || this.hp <= this.maxHp * 0.2) {
        ui?.toast('Arata için yeterli can ve dayanıklılık yok.');
        return false;
      }
    }
    this.ultActive = true;
    this.weaponDeployed = true;
    this.rig.setWeaponDeployed(true);
    this.rig.setArmorActive(true, tier);
    audio?.playTransform();
    const ringCol = this.faction === 'ghoul' ? (tier >= 2 ? 0xff0044 : 0xff1e42) : (tier >= 2 ? 0x00f5d4 : 0x2fd6ff);
    combat?.spawnRing(this.position, ringCol, tier >= 2 ? 6.2 : 4.8);
    if (this.faction === 'ghoul') {
      ui?.toast(tier >= 2 ? 'TAM KAKUJA UYANDI!' : 'KAKUJA SERBEST!');
    } else {
      ui?.toast(tier >= 2 ? 'ARATA II AKTİF!' : 'ARATA ZIRHI AKTİF!');
    }
    return true;
  }

  tryHeal(audio, ui, combat) {
    if (this.dead || this.hp >= this.maxHp) return false;
    if (this.faction === 'ghoul') {
      if (this.rcCells < 25) {
        ui?.toast('Yetersiz RC (25 RC gerekli).');
        return false;
      }
      this.rcCells -= 25;
      const chi = this.getActiveChimeraRc();
      const baseAmt = 44 + this.upgrades.rcRegen * 14 + (this.rcType === 'rinkaku' ? 8 : 0) + (chi === 'rinkaku' ? 10 : 0);
      const amt = Math.round(baseAmt * (chi === 'ukaku' ? 1.05 : 1.0));
      this.hp = Math.min(this.maxHp, this.hp + amt);
      combat?.spawnFloatingText(this.position, `+${amt}`, 'heal');
      combat?.spawnRing(this.position, 0xff3b6b, 2.2);
      audio?.playHeal();
      return true;
    }
    if (this.medkits <= 0) {
      ui?.toast("İlk yardım kalmadı! CCG Şubesi'nde yenile.");
      return false;
    }
    this.medkits -= 1;
    const amt = Math.max(55, Math.round(this.maxHp * 0.36));
    this.hp = Math.min(this.maxHp, this.hp + amt);
    combat?.spawnFloatingText(this.position, `+${amt}`, 'heal');
    combat?.spawnRing(this.position, 0x34f5a7, 2.2);
    audio?.playHeal();
    return true;
  }

  tryDash(moveVec, camYaw, enemies, audio, combat) {
    if (this.dead || this.dashCooldown > 0) return false;
    if (this.faction === 'ccg' && this.stamina < 18) return false;
    if (this.faction === 'ccg') this.stamina -= 18;

    if (moveVec && moveVec.lengthSq() > 0.04) {
      this.dashDir.copy(moveVec).normalize();
    } else {
      this.dashDir.set(Math.sin(camYaw), 0, Math.cos(camYaw));
    }
    this.yaw = Math.atan2(this.dashDir.x, this.dashDir.z);
    this.dashTimer = 0.22;
    if (this.bracedTimer > 0) this.rig.stopAnim?.();
    this.bracedTimer = 0;
    this.dashStrikeWindow = 0.32;
    const ref = this.hasPerk('refleks');
    this.invulnTimer = ref ? 0.44 : 0.36;
    this.dashCooldown = ref ? 0.82 : 1.0;

    let perfect = false;
    const dodgeWin = ref ? 0.36 : 0.28;
    if (this.perfectDodgeCd <= 0 && enemies) {
      for (let i = 0; i < enemies.length; i++) {
        const e = enemies[i];
        if (e.dead || e.state !== 'telegraph' || e.stateTimer > dodgeWin) continue;
        if (this.faction === 'ccg' && e.faction === 'ccg') continue;
        if (e.position.distanceTo(this.position) <= e.attackRange + (e.isBoss ? 5.5 : 3.2)) {
          perfect = true;
          break;
        }
      }
    }

    if (perfect) {
      this.perfectDodgeCd = 2.6;
      this.invulnTimer = 0.65;
      this.dashCooldown = 0.6;
      this.counterCritTimer = 2.8;
      this.stats.perfectDodges = (this.stats.perfectDodges || 0) + 1;
      if (this.faction === 'ghoul') this.rcCells += 30;
      else this.stamina = Math.min(this.maxStamina, this.stamina + 45);
      this.addResonance(25);
      audio?.playPerfectDodge();
      combat?.spawnRing(this.position, 0x2fd6ff, 4.2);
      combat?.spawnAfterimage?.(this, 0x2fd6ff, { opacity: 0.56, life: 0.26, lean: 0.34 });
      combat?.spawnFloatingText(this.position, 'MÜKEMMEL KAÇIŞ!', 'crit');
      return 'perfect';
    }

    audio?.playDash();
    const dashCol = this.getCustomEnergyHex?.() ?? (this.faction === 'ghoul' ? 0xff2549 : 0x2fd6ff);
    combat?.spawnRing(this.position, this.faction === 'ghoul' ? 0xff2549 : 0x2fd6ff, 1.8);
    combat?.spawnAfterimage?.(this, dashCol, { opacity: 0.34, life: 0.22, lean: 0.32 });
    return 'normal';
  }

  playAnim(name, duration) {
    return this.rig?.playAnim?.(name, duration) || false;
  }

  addXp(amount, ui, audio) {
    this.xp += amount;
    let leveled = false;
    let gainedPerk = false;
    while (this.xp >= this.xpNeeded) {
      this.xp -= this.xpNeeded;
      this.level += 1;
      if (this.level % 2 === 0 && this.perks.length + this.skillPoints < 6) {
        this.skillPoints += 1;
        gainedPerk = true;
      }
      this.recalcStats(false);
      this.hp = this.maxHp;
      leveled = true;
    }
    if (leveled) {
      audio?.playQuest();
      ui?.toast(gainedPerk ? `SEVİYE ${this.level}! +1 Yetenek Puanı kazandın (Üstteki ★ simgesi)` : `SEVİYE ATLADIN! (Sv. ${this.level})`);
    }
  }

  takeDamage(rawAmount, attackerRc, combat, ui, audio, camera) {
    if (this.dead || this.invulnTimer > 0) return 0;
    const { mult, label } = attackerRc
      ? getRcMultiplier(attackerRc, this.getActiveRcType(), 0, this.getActiveChimeraRc())
      : { mult: 1, label: '' };
    const red = this.getDefenseReduction();
    const dmg = Math.max(2, Math.round(rawAmount * mult * (1 - red)));
    this.hp = Math.max(0, this.hp - dmg);
    this.rig.flashHit(0xff2549);
    combat?.spawnFloatingText(this.position, label === 'ÜSTÜN!' ? `-${dmg}!` : `-${dmg}`, 'player-hit');
    ui?.flashDamage();
    camera?.addShake(0.32);
    audio?.playHit(false);
    if (this.hp <= 0) this.die();
    return dmg;
  }

  die() {
    this.dead = true;
    this.ultActive = false;
    this.parryTimer = 0;
    this.bracedTimer = 0;
    this.rig.stopAnim?.();
    this.rig.setArmorActive(false, this.getArmorTier());
  }

  respawn() {
    const hub = this.faction === 'ghoul' ? LANDMARKS.anteiku : LANDMARKS.ccg;
    this.dead = false;
    this.zone = 'surface';
    this.hp = this.maxHp;
    this.sanity = 100;
    this.stamina = this.maxStamina;
    this.hunger = Math.max(this.hunger, 70);
    this.medkits = this.maxMedkits;
    this.ultActive = false;
    this.parryTimer = 0;
    this.bracedTimer = 0;
    this.rig.stopAnim?.();
    this.parryCooldown = 0;
    this.perfectDodgeCd = 0;
    this.combatSafeDisableTimer = 0;
    this.rig.setArmorActive(false, this.getArmorTier());
    this.rig.body.rotation.x = 0;
    this.rig.body.position.y = 0;
    this.position.set(hub.spawnX, 0, hub.spawnZ);
    this.rig.root.position.copy(this.position);
  }

  update(dt, time, input, camera, collision, audio) {
    this.attackCooldown = Math.max(0, this.attackCooldown - dt);
    this.attackAnimTimer = Math.max(0, this.attackAnimTimer - dt);
    this.skillCooldown = Math.max(0, this.skillCooldown - dt);
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.perfectDodgeCd = Math.max(0, this.perfectDodgeCd - dt);
    this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    this.parryTimer = Math.max(0, this.parryTimer - dt);
    this.parryCooldown = Math.max(0, this.parryCooldown - dt);
    this.ultCooldown = Math.max(0, this.ultCooldown - dt);
    this.gadgetCooldown = Math.max(0, this.gadgetCooldown - dt);
    this.scanTimer = Math.max(0, this.scanTimer - dt);
    this.scanCooldown = Math.max(0, this.scanCooldown - dt);
    this.companionCooldown = Math.max(0, this.companionCooldown - dt);
    this.finisherTimer = Math.max(0, this.finisherTimer - dt);
    this.bracedTimer = Math.max(0, this.bracedTimer - dt);
    this.shieldBuffTimer = Math.max(0, this.shieldBuffTimer - dt);
    this.counterCritTimer = Math.max(0, this.counterCritTimer - dt);
    this.combatSafeDisableTimer = Math.max(0, this.combatSafeDisableTimer - dt);
    this.overdriveTimer = Math.max(0, this.overdriveTimer - dt);

    if (this.dashTimer <= 0) {
      this.dashStrikeWindow = Math.max(0, this.dashStrikeWindow - dt);
    }

    if (this.comboResetTimer > 0) {
      this.comboResetTimer -= dt;
      if (this.comboResetTimer <= 0) this.comboStep = 0;
    }

    if (!this.dead) {
      if (this.faction === 'ghoul') {
        const drain = this.weaponDeployed ? 0.36 : 0.16;
        this.hunger = Math.max(0, this.hunger - drain * dt);
        if (this.ultActive) {
          const ctrlDrain = 9.0 * (1 - this.upgrades.kakujaCtrl * 0.16) * (this.hasPerk('zirhci') ? 0.75 : 1.0);
          if (this.sanity > 0) {
            this.sanity = Math.max(0, this.sanity - ctrlDrain * dt);
          } else {
            this.hp = Math.max(0, this.hp - 5.2 * dt);
            camera?.addShake(0.06);
            if (this.hp <= 0) this.die();
          }
        } else {
          this.sanity = Math.min(100, this.sanity + 7.5 * dt);
        }
      } else {
        const regen = this.ultActive ? 36 : 22;
        this.stamina = Math.min(this.maxStamina, this.stamina + regen * dt);
        if (this.ultActive) {
          const hpDrain = 4.0 * (1 - this.upgrades.arataTune * 0.16) * (this.hasPerk('zirhci') ? 0.75 : 1.0);
          this.hp = Math.max(0, this.hp - hpDrain * dt);
          if (this.hp <= 0) this.die();
        }
      }

      if (this.hp < this.maxHp * 0.25 && this.ultActive) {
        this.heartbeatTimer -= dt;
        if (this.heartbeatTimer <= 0) {
          this.heartbeatTimer = 0.72;
          audio?.playHeartbeat();
        }
      }

      const moveWorld = input ? input.getWorldMove(camera.yaw) : new THREE.Vector3();
      if (this.finisherTimer > 0) {
        this.speedRatio = 0;
      } else if (this.bracedTimer > 0 && this.dashTimer <= 0) {
        this.speedRatio = 0;
        if (moveWorld.lengthSq() > 0.002) {
          const targetYaw = Math.atan2(moveWorld.x, moveWorld.z);
          this.yaw = _lerpAngle(this.yaw, targetYaw, Math.min(1, dt * 10));
        }
      } else if (this.dashTimer > 0) {
        this.dashTimer -= dt;
        this.dashStrikeWindow = 0.32;
        this.position.addScaledVector(this.dashDir, 21.5 * dt);
        this.speedRatio = 1.25;
      } else if (moveWorld.lengthSq() > 0.002) {
        let spd = this.baseSpeed;
        if (this.ultActive) spd *= this.faction === 'ghoul' ? 1.25 : 1.38;
        if (this.faction === 'ghoul' && this.hunger < 30) spd *= 0.88;
        if (this.attackAnimTimer > 0.1 || this.parryTimer > 0) spd *= 0.55;
        const mag = Math.min(1, moveWorld.length());
        this.position.addScaledVector(moveWorld.normalize(), spd * mag * dt);
        const targetYaw = Math.atan2(moveWorld.x, moveWorld.z);
        this.yaw = _lerpAngle(this.yaw, targetYaw, Math.min(1, dt * 13));
        this.speedRatio = mag;
      } else {
        this.speedRatio = 0;
      }

      if (collision) {
        collision.resolveCircle(this.position, this.radius);
        const gy = collision.getGroundHeight(this.position.x, this.position.z, this.position.y);
        if (gy >= this.position.y) {
          this.position.y += (gy - this.position.y) * Math.min(1, dt * 22);
        } else {
          this.position.y = Math.max(gy, this.position.y - 18 * dt);
        }
      }

      this.rig.root.position.copy(this.position);
      this.rig.root.rotation.y = this.yaw;
    }

    const tier = this.getArmorTier();
    const targetIntensity = this.ultActive
      ? (tier >= 2 ? 7.5 : 5.2) + Math.sin(time * 8) * 1.1
      : this.parryTimer > 0
        ? 6.5
        : this.weaponDeployed ? 2.4 : 0;
    this.auraLight.intensity += (targetIntensity - this.auraLight.intensity) * Math.min(1, dt * 8);
    if (this.parryTimer > 0) {
      this.auraLight.color.setHex(0xffd166);
    } else if (this.ultActive) {
      this.auraLight.color.setHex(this.getCustomEnergyHex() ?? (this.faction === 'ghoul' ? 0xff1a40 : (tier >= 2 ? 0x38e8ff : 0xd92b4b)));
    } else {
      this.auraLight.color.setHex(this.getCustomEnergyHex() ?? (this.faction === 'ghoul' ? (RC_TYPES[this.rcType] || RC_TYPES.rinkaku).color : this.getQuinque().color));
    }

    this.rig.update(dt, time, {
      speedRatio: this.speedRatio,
      attackTimer: this.finisherTimer > 0 ? 0.35 : this.attackAnimTimer,
      comboStep: this.finisherTimer > 0 ? 3 : this.comboStep,
      isDashing: this.dashTimer > 0,
      isDead: this.dead,
      isParrying: this.parryTimer > 0,
      allowLegacyAttack: false,
      spinBoost: this.bracedTimer > 0 ? 1.85 : 0,
    });
  }

  dispose() {
    this.scene.remove(this.rig.root);
    this.rig.dispose();
  }

  serialize() {
    return {
      faction: this.faction,
      level: this.level,
      xp: this.xp,
      hp: Math.round(this.hp),
      rcType: this.rcType,
      chimeraRc: this.chimeraRc,
      kaguneTier: this.kaguneTier,
      maskId: this.maskId,
      ownedMasks: this.ownedMasks,
      outfitId: this.outfitId,
      ownedOutfits: this.ownedOutfits,
      hairStyle: this.hairStyle,
      hairColor: this.hairColor,
      armorPrimary: this.armorPrimary,
      armorEnergy: this.armorEnergy,
      skillPoints: this.skillPoints,
      perks: this.perks,
      capturedSectors: this.capturedSectors,
      rcCells: Math.round(this.rcCells),
      hunger: Math.round(this.hunger),
      budget: Math.round(this.budget),
      kakuhou: this.kakuhou,
      ownedQuinques: this.ownedQuinques,
      quinqueLevels: this.quinqueLevels,
      quinqueMods: this.quinqueMods,
      ownedMods: this.ownedMods,
      equippedQuinque: this.equippedQuinque,
      medkits: this.medkits,
      threatScore: this.threatScore,
      morality: this.morality,
      achievements: this.achievements,
      stats: this.stats,
      upgrades: this.upgrades,
      x: Number(this.position.x.toFixed(1)),
      y: Number(this.position.y.toFixed(2)),
      z: Number(this.position.z.toFixed(1)),
    };
  }
}

export function getUpgradeCost(faction, id, currentLevel) {
  const list = faction === 'ghoul' ? GHOUL_UPGRADES : CCG_UPGRADES;
  const def = list.find((u) => u.id === id);
  if (!def || currentLevel >= def.max) return null;
  return def.baseCost + currentLevel * def.step;
}

export function canBuyUpgrade(player, def) {
  if (!player || !def) return { ok: false, reason: 'Geçersiz.' };
  const cur = player.upgrades[def.id] || 0;
  if (cur >= def.max) return { ok: false, reason: 'Maksimum seviye.' };
  if (def.req && (player.upgrades[def.req.id] || 0) < def.req.min) {
    const list = player.faction === 'ghoul' ? GHOUL_UPGRADES : CCG_UPGRADES;
    const reqDef = list.find((u) => u.id === def.req.id);
    return { ok: false, reason: `Gerekli: ${reqDef ? reqDef.name : def.req.id} ${def.req.min}/${reqDef ? reqDef.max : def.req.min}` };
  }
  return { ok: true, reason: '' };
}

function _lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}
