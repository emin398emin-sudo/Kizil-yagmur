import { MAIN_QUESTS, BOUNTIES, LANDMARKS, BOSS_DEFS, METRO_ZONE, TOWER_ZONE, SECTORS } from '../config.js';

export class QuestSystem {
  constructor(faction, savedQuest, hooks) {
    this.faction = faction;
    this.hooks = hooks || {}; // { onSpawnBoss, onDialogue, onToast, onReward, onSave, onAchievement }
    this.mainIndex = savedQuest?.mainIndex || 0;
    this.progress = savedQuest?.progress || 0;
    this.completedAll = !!savedQuest?.completedAll;
    this.activeBounty = savedQuest?.activeBounty || null;

    this.raid = { active: false, name: '', remaining: 0, total: 0, cooldown: 115 };
    this.activeSector = null;
    this.towerWave = 0;
  }

  getMainQuest() {
    if (this.completedAll) return null;
    const list = MAIN_QUESTS[this.faction] || [];
    return list[this.mainIndex] || null;
  }

  getActiveBountyDef() {
    if (!this.activeBounty) return null;
    return (BOUNTIES[this.faction] || []).find((b) => b.id === this.activeBounty.id) || null;
  }

  getAvailableBounties() {
    return (BOUNTIES[this.faction] || []).filter((b) => {
      if (b.secret) return this.completedAll;
      if (b.act2) return this.mainIndex >= 5 || this.completedAll;
      return true;
    });
  }

  ensureBossSpawned() {
    const mq = this.getMainQuest();
    if (mq && mq.type === 'boss') this.hooks.onSpawnBoss?.(mq.bossId);
    const b = this.getActiveBountyDef();
    if (b && b.type === 'boss') this.hooks.onSpawnBoss?.(b.bossId);
  }

  onTalkToBase(baseId) {
    const mq = this.getMainQuest();
    if (mq && mq.type === 'talk' && mq.target === baseId) {
      this._completeMain();
      return true;
    }
    return false;
  }

  onEnterMetro() {
    const mq = this.getMainQuest();
    if (mq && mq.type === 'enter_metro') {
      this._completeMain();
      return true;
    }
    return false;
  }

  startRaid(name, total) {
    this.raid.active = true;
    this.raid.name = name;
    this.raid.remaining = total;
    this.raid.total = total;
  }

  onRaidKill() {
    if (!this.raid.active) return false;
    this.raid.remaining = Math.max(0, this.raid.remaining - 1);
    if (this.raid.remaining <= 0) {
      this.raid.active = false;
      this.raid.cooldown = 135;
      return true;
    }
    return false;
  }

  endRaid(cooldown = 120) {
    this.raid.active = false;
    this.raid.remaining = 0;
    this.raid.total = 0;
    this.raid.cooldown = cooldown;
  }

  onEnemyKilled(enemy) {
    const mq = this.getMainQuest();
    if (mq) {
      if (mq.type === 'kill') {
        this.progress += 1;
        if (this.progress >= mq.count) this._completeMain();
      } else if (mq.type === 'boss' && enemy.bossId === mq.bossId) {
        this._completeMain();
      }
    }

    const b = this.getActiveBountyDef();
    if (b) {
      if (b.type === 'kill') {
        this.activeBounty.progress += 1;
        if (this.activeBounty.progress >= b.count) this._completeBounty(b);
      } else if (b.type === 'boss' && enemy.bossId === b.bossId) {
        this._completeBounty(b);
      }
    }
  }

  onEvolved(newTier) {
    const mq = this.getMainQuest();
    if (mq && mq.type === 'evolve' && newTier >= mq.targetTier) {
      this._completeMain();
    }
  }

  onCraftedQuinque() {
    const mq = this.getMainQuest();
    if (mq && mq.type === 'craft') {
      this._completeMain();
    }
  }

  acceptBounty(bountyId) {
    const def = this.getAvailableBounties().find((b) => b.id === bountyId);
    if (!def) return false;
    this.activeBounty = { id: bountyId, progress: 0 };
    if (def.type === 'boss') this.hooks.onSpawnBoss?.(def.bossId);
    this.hooks.onToast?.(`Kontrat alındı: ${def.name}`);
    this.hooks.onSave?.();
    return true;
  }

  _completeMain() {
    const mq = this.getMainQuest();
    if (!mq) return;
    this.hooks.onReward?.({
      rc: mq.rewardRc || 0,
      budget: mq.rewardBudget || 0,
      xp: mq.xp || 0,
      kakuhou: mq.bonusKakuhou || null,
      label: `Görev Tamamlandı: ${mq.title}`,
    });

    const dlg = mq.dialogue;
    this.mainIndex += 1;
    this.progress = 0;
    if (this.mainIndex >= (MAIN_QUESTS[this.faction] || []).length) {
      this.completedAll = true;
      this.hooks.onAchievement?.('act2_hero');
    }
    this.ensureBossSpawned();
    this.hooks.onSave?.();

    if (dlg) this.hooks.onDialogue?.(dlg);
  }

  _completeBounty(b) {
    this.hooks.onReward?.({
      rc: b.rewardRc || 0,
      budget: b.rewardBudget || 0,
      xp: b.xp || 0,
      label: `Kontrat Tamamlandı: ${b.name}`,
    });
    this.activeBounty = null;
    this.hooks.onSave?.();
  }

  _routeTarget(rawTarget, currentZone, baseText) {
    if (!rawTarget) return { text: baseText, target: null };
    const tZone = rawTarget.zone || 'surface';
    if (tZone === 'metro' && currentZone === 'surface') {
      return { text: `${baseText} (Metro)`, target: LANDMARKS.metro };
    }
    if (tZone === 'surface' && currentZone === 'metro') {
      return { text: `${baseText} (Yüzey)`, target: { x: METRO_ZONE.exitX, z: METRO_ZONE.exitZ } };
    }
    if (tZone !== currentZone && currentZone === 'tower') {
      return { text: baseText, target: { x: TOWER_ZONE.exitX, z: TOWER_ZONE.exitZ } };
    }
    return { text: baseText, target: rawTarget };
  }

  _nearestHostile(enemies, player, currentZone) {
    if (!enemies || !player) return null;
    let best = null;
    let bestD = Infinity;
    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead) continue;
      if (player.faction === 'ccg' && e.faction === 'ccg') continue;
      const dx = e.position.x - player.position.x;
      const dz = e.position.z - player.position.z;
      const d = dx * dx + dz * dz;
      if (d < bestD) { bestD = d; best = { x: e.position.x, z: e.position.z, zone: currentZone }; }
    }
    return best;
  }

  getTrackerInfo(currentZone = 'surface', enemies = null, player = null) {
    if (currentZone === 'tower') {
      return { text: `Kızıl Kule • Dalga ${this.towerWave}`, target: null };
    }
    if (this.activeSector && currentZone === 'surface') {
      const sec = SECTORS.find((s) => s.id === this.activeSector.id);
      return {
        text: `Bölge Ele Geçirme: ${this.activeSector.name} (${this.activeSector.remaining}/${this.activeSector.total})`,
        target: sec ? { x: sec.x, z: sec.z, zone: 'surface' } : null,
      };
    }
    const mq = this.getMainQuest();
    if (mq) {
      let text = mq.desc;
      let target = null;
      if (mq.type === 'kill') {
        text = `${mq.title}: ${this.progress}/${mq.count}`;
        target = this._nearestHostile(enemies, player, currentZone);
      } else if (mq.type === 'talk' || mq.type === 'evolve' || mq.type === 'craft') {
        target = this.faction === 'ghoul' ? LANDMARKS.anteiku : LANDMARKS.ccg;
      } else if (mq.type === 'enter_metro') {
        target = currentZone === 'surface' ? LANDMARKS.metro : null;
      } else if (mq.type === 'boss') {
        target = BOSS_DEFS[mq.bossId];
      }
      return this._routeTarget(target, currentZone, text);
    }
    const b = this.getActiveBountyDef();
    if (b) {
      const text = b.type === 'kill' ? `Kontrat: ${b.name} (${this.activeBounty.progress}/${b.count})` : `Kontrat: ${b.name}`;
      const target = b.type === 'boss' ? BOSS_DEFS[b.bossId] : b.type === 'kill' ? this._nearestHostile(enemies, player, currentZone) : null;
      return this._routeTarget(target, currentZone, text);
    }
    if (currentZone === 'surface' && player) {
      const cap = new Set(player.capturedSectors || []);
      let bestSec = null;
      let bestD = Infinity;
      for (const s of SECTORS) {
        if (cap.has(s.id)) continue;
        const d = (s.x - player.position.x) ** 2 + (s.z - player.position.z) ** 2;
        if (d < bestD) { bestD = d; bestSec = s; }
      }
      if (bestSec) {
        return { text: `Bölgeyi Ele Geçir: ${bestSec.name} (${cap.size}/${SECTORS.length})`, target: { x: bestSec.x, z: bestSec.z, zone: 'surface' } };
      }
    }
    return { text: 'Serbest Dolaşım • Tüm bölgeler senin! Kontrat al', target: null };
  }

  serialize() {
    return {
      mainIndex: this.mainIndex,
      progress: this.progress,
      completedAll: this.completedAll,
      activeBounty: this.activeBounty,
    };
  }
}
