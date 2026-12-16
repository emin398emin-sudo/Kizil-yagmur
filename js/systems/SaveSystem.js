import { DEFAULT_SETTINGS, MAIN_QUESTS } from '../config.js';

const SAVE_KEY = 'tg_20bolge_save_v1';

function migrateSlot(faction, slot) {
  if (!slot || !slot.player || typeof slot.player !== 'object') return null;
  const p = { ...slot.player, faction };
  // v1/v2 -> v3 güvenli varsayılanlar
  if (!p.outfitId) p.outfitId = faction === 'ghoul' ? 'night_suit' : 'std_trench';
  if (!Array.isArray(p.ownedOutfits)) p.ownedOutfits = [p.outfitId];
  if (!p.hairStyle) p.hairStyle = faction === 'ghoul' ? 'spiky' : 'swept';
  if (typeof p.hairColor !== 'number') p.hairColor = faction === 'ghoul' ? 0xeef3fa : 0x191d28;
  if (!p.quinqueMods || typeof p.quinqueMods !== 'object') p.quinqueMods = {};
  if (!Array.isArray(p.ownedMods)) p.ownedMods = ['none'];
  if (!Array.isArray(p.achievements)) p.achievements = [];
  if (typeof p.threatScore !== 'number') p.threatScore = 0;
  if (typeof p.morality !== 'number') p.morality = 0;
  if (typeof p.armorPrimary !== 'number') p.armorPrimary = null;
  if (typeof p.armorEnergy !== 'number') p.armorEnergy = null;
  if (typeof p.skillPoints !== 'number') p.skillPoints = 0;
  if (!Array.isArray(p.perks)) p.perks = [];
  if (!Array.isArray(p.capturedSectors)) p.capturedSectors = [];
  p.stats = {
    kills: 0,
    bosses: 0,
    parries: 0,
    perfectDodges: 0,
    maxCombo: 0,
    towerBestWave: 0,
    raidsWon: 0,
    propsBroken: 0,
    ...(p.stats || {}),
  };

  const q = slot.quest ? { ...slot.quest } : { mainIndex: 0, progress: 0, completedAll: false, activeBounty: null };
  const totalMain = (MAIN_QUESTS[faction] || []).length;
  // v2.0 (5 görev) tamamlanmış kayıtlar 2. Perde Bölüm 6'dan devam etsin
  if (q.completedAll && (q.mainIndex || 0) < totalMain) {
    q.completedAll = false;
  }

  return {
    version: 3.3,
    player: p,
    quest: q,
    updatedAt: slot.updatedAt || Date.now(),
  };
}

export class SaveSystem {
  constructor() {
    this.data = this._loadRaw();
  }

  _loadRaw() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          settings: {
            ...DEFAULT_SETTINGS,
            ...(parsed.settings || {}),
            touchLayout: { ...(parsed.settings?.touchLayout || {}) },
          },
          ghoul: migrateSlot('ghoul', parsed.ghoul),
          ccg: migrateSlot('ccg', parsed.ccg),
        };
      }
    } catch {
      // Depolama kapalıysa varsayılan kullan
    }
    return { settings: { ...DEFAULT_SETTINGS, touchLayout: {} }, ghoul: null, ccg: null };
  }

  _persist() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
    } catch {
      // Sessizce geç
    }
  }

  getSettings() {
    return { ...this.data.settings, touchLayout: { ...(this.data.settings.touchLayout || {}) } };
  }

  saveSettings(settings) {
    this.data.settings = {
      ...DEFAULT_SETTINGS,
      ...settings,
      touchLayout: { ...(settings?.touchLayout || {}) },
    };
    this._persist();
  }

  getSlot(faction) {
    return this.data[faction] || null;
  }

  saveSlot(faction, playerData, questData) {
    this.data[faction] = {
      version: 3.3,
      player: playerData,
      quest: questData,
      updatedAt: Date.now(),
    };
    this._persist();
  }

  clearSlot(faction) {
    this.data[faction] = null;
    this._persist();
  }

  exportSave() {
    return JSON.stringify({
      app: 'tg_20bolge',
      version: 3.3,
      exportedAt: Date.now(),
      data: this.data,
    });
  }

  importSave(jsonStr) {
    try {
      const parsed = JSON.parse(String(jsonStr || '').trim());
      if (!parsed || typeof parsed !== 'object') return { ok: false, error: 'Geçersiz JSON.' };
      const src = parsed.app === 'tg_20bolge' && parsed.data ? parsed.data : parsed;
      if (!src || (src.ghoul === undefined && src.ccg === undefined && src.settings === undefined)) {
        return { ok: false, error: 'Kayıt yapısı tanınmadı.' };
      }
      this.data = {
        settings: {
          ...DEFAULT_SETTINGS,
          ...(src.settings && typeof src.settings === 'object' ? src.settings : {}),
          touchLayout: { ...(src.settings?.touchLayout || {}) },
        },
        ghoul: migrateSlot('ghoul', src.ghoul),
        ccg: migrateSlot('ccg', src.ccg),
      };
      this._persist();
      return { ok: true };
    } catch {
      return { ok: false, error: 'Kayıt metni okunamadı.' };
    }
  }
}
