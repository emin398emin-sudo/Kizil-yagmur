import * as THREE from './three.js';
import {
  LANDMARKS,
  RC_LIST,
  BOSS_DEFS,
  GRAPHICS_PRESETS,
  METRO_ZONE,
  TOWER_ZONE,
  ACHIEVEMENTS,
  SECTORS,
} from './config.js';
import { CollisionWorld } from './world/Collision.js';
import { buildWorld } from './world/WorldBuilder.js';
import { buildMetroZone, buildTowerZone } from './world/MetroBuilder.js';
import { WeatherSystem } from './world/Weather.js';
import { Player } from './entities/Player.js';
import { Enemy } from './entities/Enemy.js';
import { Companion } from './entities/Companion.js';
import { CameraController } from './systems/CameraController.js';
import { InputManager } from './systems/InputManager.js';
import { CombatSystem } from './systems/CombatSystem.js';
import { QuestSystem } from './systems/QuestSystem.js';
import { AudioSystem } from './systems/AudioSystem.js';
import { SaveSystem } from './systems/SaveSystem.js';
import { Minimap } from './ui/Minimap.js';
import { Preview3D } from './ui/Preview3D.js';
import { UIManager } from './ui/UIManager.js';

const PATROL_SPOTS = [
  [0, -32], [0, 32], [-34, 0], [34, 0],
  [18, -16], [-18, 16], [18, 16], [-18, -16],
  [54, 42], [44, 58], [-54, -48], [-46, -68],
  [0, -76], [0, 76], [64, 0], [-64, 0],
  [-20, 44], [26, -24],
];

const METRO_SPOTS = [
  [-8, -8], [-2, 8], [6, -7], [10, 7], [22, -6], [22, 6],
];

const TOWER_SPOTS = [
  [-12, -10], [12, -10], [-14, 2], [14, 2], [0, -14], [-8, -14], [8, -14],
];

class Game {
  constructor() {
    this.state = 'loading';
    this.zone = 'surface';
    this.save = new SaveSystem();
    this.settings = this.save.getSettings();
    this.audio = new AudioSystem(this.settings.volume, this.settings.music !== false);

    this.player = null;
    this.companion = null;
    this.quests = null;
    this.enemies = [];
    this.elapsed = 0;
    this.lastFrame = performance.now();
    this.autoSaveTimer = 25;
    this.spawnTimer = 6;
    this.hitstopTimer = 0;
    this.slowMoTimer = 0;
    this.towerNextWaveTimer = 0;
    this.lastScanActive = false;

    this._registerServiceWorker();
    this._init();
  }

  _registerServiceWorker() {
    try {
      if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      }
    } catch {
      // Sessizce gecç
    }
  }

  _haptic(ms = 20) {
    if (this.settings.haptics === false) return;
    try {
      navigator.vibrate?.(ms);
    } catch { /* ignore */ }
  }

  _init() {
    const canvas = document.getElementById('game-canvas');
    this.ui = new UIManager({
      onStart: (faction, rc) => this.startGame(faction, rc, false),
      onContinue: (faction) => this.startGame(faction, null, true),
      onSettingsChange: (s) => this.applySettings(s),
      onPause: () => this.setState('paused'),
      onResume: () => { if (this.player && !this.player.dead) this.setState('playing'); },
      onToMenu: () => this.returnToMenu(),
      onResetSave: () => this.resetCurrentSave(),
      onRespawn: () => this.respawnPlayer(),
      onToggleLock: () => this.toggleLockOn(),
      onOpenQuests: () => { if (this.player) this.ui.openQuestsModal(this.player.faction, this.quests); },
      onOpenPerks: () => {
        if (!this.player) return;
        this.ui.openPerksModal(this.player, (id) => {
          const ok = this.player.applyPerk(id);
          if (ok) {
            this.audio.playQuest();
            this.ui.toast('Yeni yetenek açıldı!');
            this.saveProgress();
          }
          return ok;
        });
      },
      onOpenMap: () => this.openMap(),
      onDialogueChoice: (choice) => this._applyDialogueChoice(choice),
      onDialogueEnd: () => { if (this.player && !this.player.dead) this.setState('playing'); },
      onSave: () => this.saveProgress(),
      onPreviewSync: (opts) => this.preview3d?.syncFromPlayer(this.player, opts),
      onEnterTower: () => this.enterTower(),
      onCheckAchievements: () => this.checkAchievements(),
      onEnterLayoutEdit: () => this.enterLayoutEdit(),
      onExitLayoutEdit: () => this.exitLayoutEdit(),
      onResetLayout: () => this.resetTouchLayout(),
      onEnterPhotoMode: () => this.enterPhotoMode(),
      onExitPhotoMode: () => this.exitPhotoMode(),
      onPhotoZoom: (delta) => this.cameraCtrl.adjustPhotoZoom(delta),
      onExportSave: () => { this.saveProgress(); return this.save.exportSave(); },
      onImportSave: (raw) => {
        const res = this.save.importSave(raw);
        if (res.ok) {
          this.settings = this.save.getSettings();
          this.applySettings(this.settings);
          setTimeout(() => this.returnToMenu(false), 350);
        }
        return res;
      },
      audio: this.audio,
    });
    this.ui.setLoading(28, 'WebGL motoru hazırlanıyor...');

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: this.settings.graphics !== 'low', powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.28;
    const maxAniso = Math.min(4, this.renderer.capabilities?.getMaxAnisotropy?.() || 1);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x22304c);
    this.scene.fog = new THREE.FogExp2(0x253452, 0.0082);

    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / Math.max(1, window.innerHeight), 0.15, 520);
    this.cameraCtrl = new CameraController(this.camera);

    this.hemiLight = new THREE.HemisphereLight(0x8fb4f0, 0x3b344c, 1.55);
    this.scene.add(this.hemiLight);

    this.warmFill = new THREE.DirectionalLight(0xffbe88, 0.55);
    this.warmFill.position.set(26, 22, 30);
    this.scene.add(this.warmFill);

    this.moonLight = new THREE.DirectionalLight(0xd8e8ff, 1.75);
    this.moonLight.position.set(-28, 48, -32);
    this.moonLight.castShadow = true;
    this.moonLight.shadow.camera.near = 4;
    this.moonLight.shadow.camera.far = 130;
    const d = 38;
    this.moonLight.shadow.camera.left = -d;
    this.moonLight.shadow.camera.right = d;
    this.moonLight.shadow.camera.top = d;
    this.moonLight.shadow.camera.bottom = -d;
    this.moonLight.shadow.bias = -0.0008;
    this.scene.add(this.moonLight);
    this.scene.add(this.moonLight.target);

    this.ui.setLoading(58, '20. Bölge, metro istasyonu ve Kızıl Kule inşa ediliyor...');

    this.surfaceGroup = new THREE.Group();
    this.metroGroup = new THREE.Group();
    this.towerGroup = new THREE.Group();
    this.metroGroup.visible = false;
    this.towerGroup.visible = false;
    this.scene.add(this.surfaceGroup);
    this.scene.add(this.metroGroup);
    this.scene.add(this.towerGroup);

    this.surfaceCollision = new CollisionWorld({ boundX: 112, boundZ: 112, hasOverpass: true });
    this.metroCollision = new CollisionWorld({ boundX: METRO_ZONE.boundX, boundZ: METRO_ZONE.boundZ, hasOverpass: false });
    this.towerCollision = new CollisionWorld({ boundX: TOWER_ZONE.boundX, boundZ: TOWER_ZONE.boundZ, hasOverpass: false });
    this.collision = this.surfaceCollision;

    this.world = buildWorld(this.surfaceGroup, this.surfaceCollision, maxAniso);
    this.metroWorld = buildMetroZone(this.metroGroup, this.metroCollision, maxAniso);
    this.towerWorld = buildTowerZone(this.towerGroup, this.towerCollision);

    const initPreset = GRAPHICS_PRESETS[this.settings.graphics] || GRAPHICS_PRESETS.medium;
    this.weather = new WeatherSystem(this.scene, () => this.audio.playThunder(), initPreset.rainCount, initPreset.ripples);
    this.minimap = new Minimap(document.getElementById('minimap-canvas'), this.world.buildings);
    this.preview3d = new Preview3D(document.getElementById('preview-canvas'));

    this.combat = new CombatSystem(
      this.scene,
      () => this.player,
      () => this.enemies,
      this.ui,
      this.audio,
      this.cameraCtrl,
      (enemy) => this._onEnemyKilled(enemy),
      this.collision,
      {
        onHitstop: (sec) => this.triggerHitstop(sec),
        onPhase2: (boss) => this._onBossPhase2(boss),
        onHaptic: (ms) => this._haptic(ms),
        onAchievement: (id) => this.unlockAchievement(id),
        isBloodMoon: () => this.zone === 'surface' && this.weather.isBloodMoon(),
        getWorld: () => (this.zone === 'surface' ? this.world : null),
      }
    );

    this.input = new InputManager({
      onAction: (act) => this._handleAction(act),
      onLook: (dx, dy) => this.cameraCtrl.rotate(dx, dy),
      onUnlockAudio: () => this.audio.unlock(),
      onZoom: (delta) => this.cameraCtrl.adjustPhotoZoom(delta),
    });
    this.input.applyTouchLayout(this.settings.touchLayout || {});

    this.ui.setLoading(90, 'Ayarlar uygulanıyor...');
    this.ui.applySettingsToUI(this.settings);
    this.applySettings(this.settings);

    window.addEventListener('resize', () => this._onResize());
    window.addEventListener('orientationchange', () => setTimeout(() => this._onResize(), 150));
    this._onResize();

    this.ui.setLoading(100, 'Hazır!');
    setTimeout(() => {
      this.ui.hideLoading();
      this.returnToMenu(false);
    }, 220);

    requestAnimationFrame((t) => this._loop(t));
  }

  triggerHitstop(sec) {
    this.hitstopTimer = Math.max(this.hitstopTimer, sec);
  }

  _onBossPhase2(boss) {
    this.audio.playBossHorn();
    this.cameraCtrl.addShake(0.55);
    this.triggerHitstop(0.08);
    this._haptic(50);
    this.ui.toast(`${boss.name} — FAZ II!`);
  }

  _onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const preset = GRAPHICS_PRESETS[this.settings.graphics] || GRAPHICS_PRESETS.medium;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, preset.dpr));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  applySettings(s) {
    this.settings = { ...this.settings, ...s };
    this.save.saveSettings(this.settings);
    this.ui.applySettingsToUI(this.settings);

    const preset = GRAPHICS_PRESETS[this.settings.graphics] || GRAPHICS_PRESETS.medium;
    this.renderer.shadowMap.enabled = preset.shadows;
    this.moonLight.castShadow = preset.shadows;
    if (this.moonLight.shadow.mapSize.width !== preset.shadowSize) {
      this.moonLight.shadow.mapSize.set(preset.shadowSize, preset.shadowSize);
      if (this.moonLight.shadow.map) {
        this.moonLight.shadow.map.dispose();
        this.moonLight.shadow.map = null;
      }
    }
    if (this.zone === 'surface') this.scene.fog.density = preset.fogDensity;
    this.weather.setQuality(preset.rainCount, preset.ripples);
    this.cameraCtrl.setSensitivity(this.settings.sensitivity);
    this.audio.setVolume(this.settings.volume);
    this.audio.setMusicEnabled(this.settings.music !== false);
    this.combat.softAim = !!this.settings.softAim;
    if (s.touchLayout) this.input.applyTouchLayout(s.touchLayout);

    if (this.player) this.player.rig.setOutlineVisible(preset.outlines);
    if (this.companion) this.companion.rig.setOutlineVisible(preset.outlines);
    this.enemies.forEach((e) => e.rig.setOutlineVisible(preset.outlines));
    this._onResize();
  }

  setState(next) {
    this.state = next;
    this.input.enabled = next === 'playing';
    this.input.lookEnabled = next === 'playing' || next === 'photo';
    this.audio.setMuffled(next === 'paused' || next === 'base');
    if (next !== 'playing') {
      this.input.reset();
      this.slowMoTimer = 0;
      this.hitstopTimer = 0;
      this.ui.setSlowMo(false);
    }
  }

  enterLayoutEdit() {
    this.setState('paused');
    this.ui.setLayoutEditUI(true);
    this.input.setLayoutEditMode(true, (layout) => {
      this.settings.touchLayout = layout;
      this.save.saveSettings(this.settings);
    });
  }

  exitLayoutEdit() {
    this.input.setLayoutEditMode(false);
    this.ui.setLayoutEditUI(false);
    if (this.player && !this.player.dead) this.setState('playing');
  }

  resetTouchLayout() {
    this.settings.touchLayout = {};
    this.input.applyTouchLayout({});
    this.save.saveSettings(this.settings);
    this.ui.toast('Buton düzeni sıfırlandı.');
  }

  enterPhotoMode() {
    this.setState('photo');
    this.ui.setPhotoModeUI(true);
    this.ui.toast('Fotoğraf Modu: Kamerayı sürükle, yakınlaştır.');
  }

  exitPhotoMode() {
    this.ui.setPhotoModeUI(false);
    if (this.player && !this.player.dead) this.setState('playing');
  }

  openMap() {
    if (!this.player || this.state !== 'playing') return;
    if (this.zone === 'tower') {
      this.ui.toast('Kızıl Kule içinde hızlı seyahat yapılamaz.');
      return;
    }
    const qInfo = this.quests.getTrackerInfo(this.zone, this.enemies, this.player);
    this.ui.openMapModal(this.minimap, this.player, this.enemies, qInfo.target, (lmId) => this.fastTravel(lmId), this.quests?.activeSector?.id || null);
  }

  fastTravel(landmarkId) {
    const lm = LANDMARKS[landmarkId];
    if (!lm || !this.player) return;
    if (this.zone !== 'surface') {
      this.switchZone('surface', { x: lm.spawnX, y: 0, z: lm.spawnZ });
    } else {
      this.player.position.set(lm.spawnX, 0, lm.spawnZ);
      this.player.rig.root.position.copy(this.player.position);
      this.weather.recenter(this.player.position);
      this.cameraCtrl.snapTo(this.player, this.cameraCtrl.yaw);
    }
    this.minimap.render(this.player, this.enemies, this.cameraCtrl.yaw, this.quests.getTrackerInfo(this.zone, this.enemies, this.player).target, { force: true, zone: this.zone, companion: this.companion, activeSectorId: this.quests?.activeSector?.id || null });
    this.ui.toast(`Hızlı seyahat: ${lm.name}`);
    this.audio.playDash();
    this.setState('playing');
    this.saveProgress();
  }

  switchZone(zone, spawnPos = null) {
    this.zone = zone;
    this.surfaceGroup.visible = zone === 'surface';
    this.metroGroup.visible = zone === 'metro';
    this.towerGroup.visible = zone === 'tower';

    this.collision = zone === 'metro' ? this.metroCollision : zone === 'tower' ? this.towerCollision : this.surfaceCollision;
    this.combat.collision = this.collision;

    const indoors = zone !== 'surface';
    this.weather.setIndoors(indoors);
    this.audio.setIndoors(indoors);
    if (indoors && this.quests?.raid?.active) this.quests.endRaid(90);
    if (indoors && this.quests?.activeSector) this.quests.activeSector = null;

    if (zone === 'metro') {
      this.scene.background.setHex(0x162236);
      this.scene.fog.color.setHex(0x1c2b42);
      this.scene.fog.density = 0.013;
    } else if (zone === 'tower') {
      this.scene.background.setHex(0x22101e);
      this.scene.fog.color.setHex(0x2c1426);
      this.scene.fog.density = 0.012;
    } else {
      const info = this.weather.getModeInfo();
      const preset = GRAPHICS_PRESETS[this.settings.graphics] || GRAPHICS_PRESETS.medium;
      this.scene.background.setHex(info.id === 'blood_moon' ? 0x301222 : 0x22304c);
      this.scene.fog.color.setHex(info.fogColor);
      this.scene.fog.density = preset.fogDensity;
    }

    this._disposeCompanion();
    this.enemies.forEach((e) => e.dispose());
    this.enemies = [];
    this.combat.clearPickupsAndFx();
    this.cameraCtrl.lockTarget = null;
    this.ui.clearEnemyTags();
    this.ui.lastArea = '';

    if (this.player) {
      this.player.zone = zone;
      const sx = spawnPos?.x ?? (zone === 'metro' ? METRO_ZONE.spawnX : zone === 'tower' ? TOWER_ZONE.spawnX : LANDMARKS.metro.spawnX);
      const sy = spawnPos?.y ?? 0;
      const sz = spawnPos?.z ?? (zone === 'metro' ? METRO_ZONE.spawnZ : zone === 'tower' ? TOWER_ZONE.spawnZ : LANDMARKS.metro.spawnZ);
      this.player.position.set(sx, sy, sz);
      this.player.rig.root.position.copy(this.player.position);
      this.weather.recenter(this.player.position);
      this.cameraCtrl.snapTo(this.player, zone === 'metro' ? Math.PI / 2 : zone === 'tower' ? Math.PI : this.cameraCtrl.yaw);
    }

    if (zone === 'surface') {
      this._populatePatrols();
      this.quests?.ensureBossSpawned();
    } else if (zone === 'metro') {
      this._populateMetro();
      this.quests?.onEnterMetro();
      this.quests?.ensureBossSpawned();
    } else if (zone === 'tower') {
      this.quests.towerWave = 0;
      this.towerNextWaveTimer = 0.6;
      this.ui.toast('Kızıl Kule başlıyor! Hazır ol!');
    }
  }

  enterTower() {
    this.switchZone('tower', { x: TOWER_ZONE.spawnX, y: 0, z: TOWER_ZONE.spawnZ });
    this.setState('playing');
  }

  _spawnTowerWave() {
    if (!this.player || !this.quests) return;
    this.quests.towerWave += 1;
    const w = this.quests.towerWave;
    if (w > (this.player.stats.towerBestWave || 0)) {
      this.player.stats.towerBestWave = w;
    }
    if (w >= 5) this.unlockAchievement('tower_5');

    const preset = GRAPHICS_PRESETS[this.settings.graphics] || GRAPHICS_PRESETS.medium;
    const count = Math.min(TOWER_SPOTS.length, 3 + Math.floor(w * 0.7));
    for (let i = 0; i < count; i++) {
      const [x, z] = TOWER_SPOTS[i];
      const isGhoul = this.player.faction === 'ccg' ? true : (i % 2 === 0);
      const scale = 1 + Math.min(0.35, w * 0.04);
      const e = new Enemy(this.scene, {
        faction: isGhoul ? 'ghoul' : 'ccg',
        rc: RC_LIST[(w + i) % RC_LIST.length],
        archetype: i % 3 === 1 ? (isGhoul ? 'leaper' : 'shield') : 'normal',
        name: isGhoul ? `Kule Ghoulu (D${w})` : `Kule Muhafızı (D${w})`,
        rank: w >= 6 ? 'SS' : w >= 3 ? 'S' : 'A',
        hp: Math.round(135 + w * 65),
        dmg: Math.round(14 + w * 4.2),
        speed: 4.8 + Math.min(1.8, w * 0.14),
        scale,
        x,
        z,
        zone: 'tower',
        isTower: true,
      });
      e.rig.setOutlineVisible(preset.outlines);
      this.enemies.push(e);
    }

    if (w % 3 === 0) {
      const mini = new Enemy(this.scene, {
        faction: this.player.faction === 'ccg' ? 'ghoul' : 'ccg',
        rc: RC_LIST[w % RC_LIST.length],
        isBoss: true,
        bossId: `tower_boss_${w}`,
        name: `Kule Bekçisi • D${w}`,
        rank: w >= 6 ? 'SSS' : 'SS',
        hp: Math.round(900 + w * 320),
        dmg: Math.round(24 + w * 5),
        speed: 5.8,
        scale: 1.32,
        poise: 130 + w * 15,
        x: 0,
        z: -12,
        zone: 'tower',
        isTower: true,
        kakuja: this.player.faction === 'ccg',
        arata: this.player.faction === 'ghoul',
        armorTier: w >= 6 ? 2 : 1,
      });
      mini.rig.setOutlineVisible(preset.outlines);
      this.enemies.push(mini);
      this.audio.playBossHorn();
    }
    this.ui.toast(`Kızıl Kule — Dalga ${w}!`);
  }

  _populateMetro() {
    const preset = GRAPHICS_PRESETS[this.settings.graphics] || GRAPHICS_PRESETS.medium;
    for (let i = 0; i < METRO_SPOTS.length; i++) {
      const [x, z] = METRO_SPOTS[i];
      if (this.collision.isPointBlocked(x, z, 1.0, 0)) continue;
      const isGhoul = i % 3 !== 2;
      const e = new Enemy(this.scene, {
        faction: isGhoul ? 'ghoul' : 'ccg',
        rc: RC_LIST[i % RC_LIST.length],
        archetype: i % 3 === 1 ? 'leaper' : !isGhoul ? 'shield' : 'normal',
        name: isGhoul ? 'Aogiri Muhafızı' : 'CCG Baskın Timi',
        rank: 'S',
        hp: 260,
        dmg: 22,
        speed: isGhoul ? 5.3 : 4.5,
        scale: 1.08,
        x,
        z,
        zone: 'metro',
      });
      e.rig.setOutlineVisible(preset.outlines);
      this.enemies.push(e);
    }
  }

  _startRaid() {
    if (!this.player || !this.quests || this.zone !== 'surface') return;
    const isGhoul = this.player.faction === 'ghoul';
    const name = isGhoul ? 'CCG Özel Baskını' : 'Aogiri Sokak Saldırısı';
    const count = 4;
    this.quests.startRaid(name, count);
    const preset = GRAPHICS_PRESETS[this.settings.graphics] || GRAPHICS_PRESETS.medium;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const rx = Math.max(-95, Math.min(95, this.player.position.x + Math.cos(ang) * 20));
      const rz = Math.max(-95, Math.min(95, this.player.position.z + Math.sin(ang) * 20));
      const e = new Enemy(this.scene, {
        faction: isGhoul ? 'ccg' : 'ghoul',
        rc: RC_LIST[i % RC_LIST.length],
        archetype: i === 0 ? (isGhoul ? 'shield' : 'leaper') : 'normal',
        name: isGhoul ? 'Baskın Dedektifi' : 'Aogiri Baskıncısı',
        rank: 'A',
        hp: 195 + this.player.level * 16,
        dmg: 16 + this.player.level * 1.6,
        speed: 5.0,
        scale: 1.08,
        x: rx,
        z: rz,
        zone: 'surface',
        isRaid: true,
      });
      e.rig.setOutlineVisible(preset.outlines);
      this.enemies.push(e);
    }
    this.audio.playSiren();
    this.ui.toast(`ALARM: ${name} başladı!`);
  }

  unlockAchievement(id) {
    if (!this.player) return false;
    if (this.player.achievements.includes(id)) return false;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return false;
    this.player.achievements.push(id);
    if (this.player.faction === 'ghoul') {
      this.player.rcCells += def.reward;
      this.ui.toastAchievement(def.name, `${def.reward} RC`);
    } else {
      this.player.budget += def.reward;
      this.ui.toastAchievement(def.name, `${def.reward} Bütçe`);
    }
    this.audio.playQuest();
    this._haptic(40);
    return true;
  }

  checkAchievements() {
    if (!this.player) return;
    const p = this.player;
    if (p.stats.kills >= 1) this.unlockAchievement('first_kill');
    if (p.stats.perfectDodges >= 1) this.unlockAchievement('perfect_dodge');
    if (p.stats.parries >= 5) this.unlockAchievement('parry_master');
    if (p.stats.maxCombo >= 25) this.unlockAchievement('combo_25');
    if (p.getArmorTier() >= 2) this.unlockAchievement('awakening');
    if (this.quests?.completedAll) this.unlockAchievement('act2_hero');
    if (p.stats.towerBestWave >= 5) this.unlockAchievement('tower_5');
    if (p.stats.raidsWon >= 1) this.unlockAchievement('raid_defender');
    if (p.stats.propsBroken >= 8) this.unlockAchievement('vandal');
    if ((p.capturedSectors?.length || 0) >= SECTORS.length) this.unlockAchievement('sector_master');
    if (p.faction === 'ghoul' && (p.ownedMasks.length >= 4 || p.ownedOutfits.length >= 4)) {
      this.unlockAchievement('collector');
    } else if (p.faction === 'ccg' && (p.ownedQuinques.length >= 4 || p.ownedOutfits.length >= 4)) {
      this.unlockAchievement('collector');
    }
  }

  returnToMenu(shouldSave = true) {
    if (shouldSave) this.saveProgress();
    this._clearEntities();
    this.zone = 'surface';
    this.surfaceGroup.visible = true;
    this.metroGroup.visible = false;
    this.towerGroup.visible = false;
    this.collision = this.surfaceCollision;
    this.combat.collision = this.surfaceCollision;
    this.weather.setIndoors(false);
    this.audio.setIndoors(false);
    this.audio.setMuffled(false);
    const wInfo = this.weather.getModeInfo();
    this.scene.background.setHex(wInfo.id === 'blood_moon' ? 0x301222 : 0x22304c);
    this.scene.fog.color.setHex(wInfo.fogColor);
    const preset = GRAPHICS_PRESETS[this.settings.graphics] || GRAPHICS_PRESETS.medium;
    this.scene.fog.density = preset.fogDensity;
    this.world.updateWaypoint(null, null, this.elapsed);
    this.setState('menu');
    this.ui.showMenu(this.save.getSlot('ghoul'), this.save.getSlot('ccg'));
  }

  _disposeCompanion() {
    if (this.companion) {
      this.companion.dispose();
      this.companion = null;
    }
  }

  _clearEntities() {
    this._disposeCompanion();
    if (this.player) {
      this.player.dispose();
      this.player = null;
    }
    this.enemies.forEach((e) => e.dispose());
    this.enemies = [];
    this.combat.clearPickupsAndFx();
    this.cameraCtrl.lockTarget = null;
    this.ui.clearEnemyTags();
    this.hitstopTimer = 0;
    this.slowMoTimer = 0;
  }

  startGame(faction, rcType, loadSave) {
    this._clearEntities();
    this.zone = 'surface';
    this.surfaceGroup.visible = true;
    this.metroGroup.visible = false;
    this.towerGroup.visible = false;
    this.collision = this.surfaceCollision;
    this.combat.collision = this.surfaceCollision;
    this.weather.setIndoors(false);
    this.audio.setIndoors(false);

    const slot = loadSave ? this.save.getSlot(faction) : null;
    const playerData = slot ? slot.player : { faction, rcType: rcType || 'rinkaku' };
    this.player = new Player(this.scene, playerData);
    this.player.zone = 'surface';
    const preset = GRAPHICS_PRESETS[this.settings.graphics] || GRAPHICS_PRESETS.medium;
    this.player.rig.setOutlineVisible(preset.outlines);

    this.quests = new QuestSystem(faction, slot ? slot.quest : null, {
      onSpawnBoss: (bossId) => this.spawnBoss(bossId),
      onDialogue: (dlg) => {
        if (this.ui.els['base-screen']?.classList.contains('active')) {
          this.ui.els['base-screen'].classList.remove('active');
        }
        this.setState('dialogue');
        this.ui.showDialogue(dlg);
      },
      onToast: (m) => this.ui.toast(m),
      onReward: (r) => this._grantReward(r),
      onSave: () => this.saveProgress(),
      onAchievement: (id) => this.unlockAchievement(id),
    });

    const startYaw = faction === 'ghoul' ? -1.18 : 2.1;
    this.cameraCtrl.snapTo(this.player, startYaw);
    this.player.yaw = startYaw;
    this.player.rig.root.rotation.y = startYaw;
    this.weather.recenter(this.player.position);

    this._populatePatrols();
    this.quests.ensureBossSpawned();

    this.ui.showHud(faction);
    this.setState('playing');
    this.minimap.render(this.player, this.enemies, this.cameraCtrl.yaw, this.quests.getTrackerInfo('surface', this.enemies, this.player).target, { force: true, zone: 'surface', activeSectorId: null });
    this.saveProgress();
    if (!slot) {
      this.ui.toast(faction === 'ghoul' ? "Anteiku'ya gidip Müdür Kenji ile konuş." : "CCG Şubesi'nde Başmüfettiş Kuroda ile görüş.");
    }
  }

  _grantReward(r) {
    if (!this.player) return;
    if (r.rc) this.player.rcCells += r.rc;
    if (r.budget) this.player.budget += r.budget;
    if (r.kakuhou) {
      for (const [k, v] of Object.entries(r.kakuhou)) {
        this.player.kakuhou[k] = (this.player.kakuhou[k] || 0) + v;
      }
    }
    if (r.xp) this.player.addXp(r.xp, this.ui, this.audio);
    this.audio.playQuest();
    if (r.label) this.ui.toast(r.label);
  }

  _applyDialogueChoice(choice) {
    if (!this.player || !choice) return;
    let moralityChanged = false;
    const applyOne = (eff, val) => {
      const n = Number(val || 0);
      if (!eff || !n) return;
      if (eff === 'morality') {
        this.player.morality = (this.player.morality || 0) + n;
        moralityChanged = true;
      } else if (eff === 'rc') {
        this.player.rcCells = Math.max(0, (this.player.rcCells || 0) + n);
      } else if (eff === 'budget') {
        this.player.budget = Math.max(0, (this.player.budget || 0) + n);
      } else if (eff === 'threat') {
        this.player.threatScore = Math.max(0, (this.player.threatScore || 0) + n);
      }
    };
    applyOne(choice.effect, choice.value);
    if (choice.secondEffect) applyOne(choice.secondEffect.effect, choice.secondEffect.value);
    if (moralityChanged) this.player.recalcStats(false);
    this.saveProgress();
  }

  _checkSectors() {
    if (!this.player || !this.quests || this.zone !== 'surface') return;
    const active = this.quests.activeSector;
    if (active) {
      let alive = 0;
      for (let i = 0; i < this.enemies.length; i++) {
        const e = this.enemies[i];
        if (!e.dead && e.sectorId === active.id) alive += 1;
      }
      active.remaining = alive;
      if (alive <= 0) {
        const sec = SECTORS.find((s) => s.id === active.id);
        this.quests.activeSector = null;
        if (sec) {
          if (!Array.isArray(this.player.capturedSectors)) this.player.capturedSectors = [];
          if (!this.player.capturedSectors.includes(sec.id)) this.player.capturedSectors.push(sec.id);
          const isGhoul = this.player.faction === 'ghoul';
          this._grantReward({
            rc: isGhoul ? sec.reward.rc : 0,
            budget: isGhoul ? 0 : sec.reward.budget,
            xp: sec.reward.xp,
            label: `${sec.name} Ele Geçirildi! (-%5 İndirim)`,
          });
          this.checkAchievements();
          this.saveProgress();
        }
      }
      return;
    }

    if (this.quests.raid?.active) return;
    const px = this.player.position.x;
    const pz = this.player.position.z;
    const capSet = new Set(this.player.capturedSectors || []);
    for (let i = 0; i < SECTORS.length; i++) {
      const sec = SECTORS[i];
      if (capSet.has(sec.id)) continue;
      if (Math.hypot(px - sec.x, pz - sec.z) > sec.radius) continue;

      const isGhoul = this.player.faction === 'ghoul';
      const preset = GRAPHICS_PRESETS[this.settings.graphics] || GRAPHICS_PRESETS.medium;
      const lvl = this.player.level || 1;
      this.quests.activeSector = { id: sec.id, name: sec.name, remaining: 3, total: 3 };
      for (let k = 0; k < 3; k++) {
        const ang = (k / 3) * Math.PI * 2 + 0.5;
        let gx = Math.max(-100, Math.min(100, sec.x + Math.cos(ang) * 7.2));
        let gz = Math.max(-100, Math.min(100, sec.z + Math.sin(ang) * 7.2));
        if (this.collision.isPointBlocked(gx, gz, 0.9, 0)) {
          gx = sec.x + Math.cos(ang + 1.0) * 5.0;
          gz = sec.z + Math.sin(ang + 1.0) * 5.0;
        }
        const archetype = k === 0 ? (isGhoul ? 'shield' : 'leaper') : 'normal';
        const rank = k < 2 ? 'A' : 'C';
        const e = new Enemy(this.scene, {
          faction: isGhoul ? 'ccg' : 'ghoul',
          rc: archetype === 'shield' ? 'koukaku' : archetype === 'leaper' ? 'ukaku' : RC_LIST[(i + k) % RC_LIST.length],
          archetype,
          name: isGhoul
            ? (archetype === 'shield' ? 'Bölge Kalkanlısı' : 'CCG Bölge Muhafızı')
            : (archetype === 'leaper' ? 'Bölge Sıçrayıcısı' : 'Aogiri Bölge Nöbetçisi'),
          rank,
          hp: Math.round((k === 0 ? 185 : 150) + lvl * 14),
          dmg: Math.round(14 + lvl * 1.4),
          speed: archetype === 'shield' ? 3.9 : archetype === 'leaper' ? 5.4 : 4.7,
          scale: k === 0 ? 1.1 : 1.04,
          x: gx,
          z: gz,
          zone: 'surface',
          sectorId: sec.id,
        });
        e.rig.setOutlineVisible(preset.outlines);
        this.enemies.push(e);
      }
      this.audio.playSiren();
      this.ui.toast(`BÖLGE ÇATIŞMASI: ${sec.name} — 3 muhafızı alt et!`);
      break;
    }
  }

  _populatePatrols() {
    if (this.zone !== 'surface') return;
    const preset = GRAPHICS_PRESETS[this.settings.graphics] || GRAPHICS_PRESETS.medium;
    for (let i = 0; i < PATROL_SPOTS.length; i++) {
      if (this.enemies.filter((e) => !e.isBoss && !e.isRaid).length >= 12) break;
      const [x, z] = PATROL_SPOTS[i];
      if (this.collision.isPointBlocked(x, z, 1.0, 0)) continue;
      if (this.player && Math.hypot(x - this.player.position.x, z - this.player.position.z) < 18) continue;

      const isGhoul = i % 2 === 0;
      let archetype = 'normal';
      let rank = 'C';
      let name = isGhoul ? 'Sokak Ghoulu' : 'CCG Devriyesi';
      let hp = 110;
      let dmg = 12;
      let speed = isGhoul ? 4.8 : 4.2;
      let scale = 1.0;
      let rc = RC_LIST[Math.floor(Math.random() * RC_LIST.length)];

      if (!isGhoul && i % 6 === 3) {
        archetype = 'shield';
        rank = 'A';
        name = 'Kalkanlı CCG';
        rc = 'koukaku';
        hp = 185;
        dmg = 15;
        speed = 3.7;
        scale = 1.1;
      } else if (isGhoul && i % 6 === 2) {
        archetype = 'leaper';
        rank = 'A';
        name = 'Gölge Sıçrayıcı';
        rc = 'ukaku';
        hp = 140;
        dmg = 17;
        speed = 5.4;
        scale = 1.02;
      } else if (i % 5 === 0) {
        rank = 'A';
        name = isGhoul ? 'Kızıl Maskeli' : 'CCG Kıdemli Ajan';
        hp = 170;
        dmg = 16;
        scale = 1.08;
      }

      const e = new Enemy(this.scene, {
        faction: isGhoul ? 'ghoul' : 'ccg',
        rc,
        archetype,
        name,
        rank,
        hp,
        dmg,
        speed,
        scale,
        x,
        z,
        zone: 'surface',
      });
      e.rig.setOutlineVisible(preset.outlines);
      this.enemies.push(e);
    }
  }

  spawnBoss(bossId) {
    const def = BOSS_DEFS[bossId];
    if (!def) return;
    if ((def.zone || 'surface') !== this.zone) return;
    if (this.enemies.some((e) => e.isBoss && e.bossId === bossId && !e.dead)) return;
    const preset = GRAPHICS_PRESETS[this.settings.graphics] || GRAPHICS_PRESETS.medium;
    const boss = new Enemy(this.scene, { ...def, isBoss: true, bossId });
    boss.rig.setOutlineVisible(preset.outlines);
    this.enemies.push(boss);
    this.audio.playBossHorn();
    this.ui.toast(`TEHDİT BELİRDİ: ${def.name} [${def.rank}]`);
  }

  _onEnemyKilled(enemy) {
    if (this.quests) {
      if (enemy.isRaid && this.quests.onRaidKill()) {
        this.player.stats.raidsWon = (this.player.stats.raidsWon || 0) + 1;
        this._grantReward({
          rc: this.player.faction === 'ghoul' ? 240 : 0,
          budget: this.player.faction === 'ccg' ? 260 : 0,
          xp: 220,
          label: 'Baskın Püskürtüldü!',
        });
        this.unlockAchievement('raid_defender');
      }
      if (!enemy.isTower) {
        this.quests.onEnemyKilled(enemy);
      } else {
        const alive = this.enemies.some((e) => e.isTower && !e.dead);
        if (!alive) {
          this.towerNextWaveTimer = 2.6;
          this._grantReward({
            rc: this.player.faction === 'ghoul' ? 85 + this.quests.towerWave * 25 : 0,
            budget: this.player.faction === 'ccg' ? 95 + this.quests.towerWave * 25 : 0,
            xp: 90 + this.quests.towerWave * 20,
            label: `Dalga ${this.quests.towerWave} Temizlendi!`,
          });
        }
      }
    }
    if (this.cameraCtrl.lockTarget === enemy) this.cameraCtrl.lockTarget = null;
  }

  _getInteractTarget() {
    if (!this.player) return null;
    const px = this.player.position.x;
    const pz = this.player.position.z;

    // Duruşu kırılmış herhangi bir düşman için bitirici
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.dead || e.brokenTimer <= 0) continue;
      if (this.player.faction === 'ccg' && e.faction === 'ccg') continue;
      if (Math.hypot(e.position.x - px, e.position.z - pz) <= 4.5) {
        return { kind: 'finisher', boss: e, label: 'BİTİRİCİ UYGULA!' };
      }
    }

    if (this.zone === 'surface') {
      const hub = this.player.faction === 'ghoul' ? LANDMARKS.anteiku : LANDMARKS.ccg;
      if (Math.hypot(px - hub.x, pz - hub.z) < 5.2) {
        return { kind: 'base', hub, label: hub.id === 'anteiku' ? "Anteiku'ya Gir" : "CCG Şubesi'ne Gir" };
      }
      if (Math.hypot(px - LANDMARKS.metro.x, pz - LANDMARKS.metro.z) < 4.8) {
        return { kind: 'metro_enter', label: "Metro İstasyonu'na İn" };
      }
    } else if (this.zone === 'metro') {
      if (Math.hypot(px - METRO_ZONE.exitX, pz - METRO_ZONE.exitZ) < 4.5) {
        return { kind: 'metro_exit', label: 'Yüzeye Çık' };
      }
    } else if (this.zone === 'tower') {
      if (Math.hypot(px - TOWER_ZONE.exitX, pz - TOWER_ZONE.exitZ) < 4.2) {
        return { kind: 'tower_exit', label: "Kızıl Kule'den Ayrıl" };
      }
    }
    return null;
  }

  _summonCompanion() {
    if (!this.player || this.player.dead || this.player.companionCooldown > 0) return;
    if (this.companion && !this.companion.expired) {
      this.ui.toast('Ortağın zaten sahada!');
      return;
    }
    this._disposeCompanion();
    this.player.companionCooldown = 45;
    this.companion = new Companion(this.scene, this.player, this.combat, this.audio, this.ui);
    const preset = GRAPHICS_PRESETS[this.settings.graphics] || GRAPHICS_PRESETS.medium;
    this.companion.rig.setOutlineVisible(preset.outlines);
    this._haptic(30);
  }

  _handleAction(action) {
    if (action === 'settings') {
      if (this.state === 'photo') {
        this.exitPhotoMode();
        return;
      }
      if (this.state === 'playing') this.ui.openSettings();
      else if (this.state === 'paused') {
        this.ui.els['settings-screen']?.classList.remove('active');
        this.ui.els['quests-screen']?.classList.remove('active');
        this.ui.els['map-screen']?.classList.remove('active');
        this.ui.els['perks-screen']?.classList.remove('active');
        if (this.input.layoutEditMode) this.exitLayoutEdit();
        else this.setState('playing');
      }
      return;
    }
    if (!this.player || this.state !== 'playing') return;

    if (action === 'attack') this.combat.playerAttack();
    else if (action === 'heavyAttack') this.combat.playerHeavyAttack();
    else if (action === 'skill') this.combat.playerSkill();
    else if (action === 'parry') this.player.tryParry(this.audio, this.combat);
    else if (action === 'dash') {
      const res = this.player.tryDash(this.input.getWorldMove(this.cameraCtrl.yaw), this.cameraCtrl.yaw, this.enemies, this.audio, this.combat);
      if (res === 'perfect') {
        this.slowMoTimer = 0.45;
        this.ui.setSlowMo(true);
        this.unlockAchievement('perfect_dodge');
        this._haptic(30);
      }
    } else if (action === 'gadget') this.combat.playerGadget(this.collision);
    else if (action === 'scan') this.player.tryScan(this.audio, this.ui, this.combat);
    else if (action === 'ally') this._summonCompanion();
    else if (action === 'map') this.openMap();
    else if (action === 'resetCamera') this.cameraCtrl.resetBehind(this.player.yaw);
    else if (action === 'mode') this.player.toggleMode(this.audio, this.ui);
    else if (action === 'ult') this.player.tryToggleUlt(this.audio, this.ui, this.combat);
    else if (action === 'heal') this.player.tryHeal(this.audio, this.ui, this.combat);
    else if (action === 'lock') this.toggleLockOn();
    else if (action === 'interact') {
      const t = this._getInteractTarget();
      if (!t) return;
      if (t.kind === 'finisher') {
        this.combat.tryFinisher(t.boss);
      } else if (t.kind === 'base') {
        if (this.quests.onTalkToBase(t.hub.id)) return;
        this.setState('base');
        this.ui.baseModal.open(this.player, this.quests);
      } else if (t.kind === 'metro_enter') {
        this.audio.playDash();
        this.switchZone('metro', { x: METRO_ZONE.spawnX, y: 0, z: METRO_ZONE.spawnZ });
        this.ui.toast('20. Bölge Metro İstasyonu');
      } else if (t.kind === 'metro_exit') {
        this.audio.playDash();
        this.switchZone('surface', { x: LANDMARKS.metro.spawnX, y: 0, z: LANDMARKS.metro.spawnZ });
      } else if (t.kind === 'tower_exit') {
        const hub = this.player.faction === 'ghoul' ? LANDMARKS.anteiku : LANDMARKS.ccg;
        this.switchZone('surface', { x: hub.spawnX, y: 0, z: hub.spawnZ });
        this.saveProgress();
      }
    }
  }

  toggleLockOn() {
    if (!this.player) return;
    if (this.cameraCtrl.lockTarget) {
      this.cameraCtrl.lockTarget = null;
      return;
    }
    let best = null;
    let bestD = 26;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.dead) continue;
      if (this.player.faction === 'ccg' && e.faction === 'ccg') continue;
      const d = e.position.distanceTo(this.player.position);
      if (d < bestD) { best = e; bestD = d; }
    }
    this.cameraCtrl.lockTarget = best;
    if (best) this.ui.toast(`Kilitlendi: ${best.name}`);
  }

  respawnPlayer() {
    if (!this.player) return;
    this.player.respawn();
    const hub = this.player.faction === 'ghoul' ? LANDMARKS.anteiku : LANDMARKS.ccg;
    if (this.zone !== 'surface') {
      this.switchZone('surface', { x: hub.spawnX, y: 0, z: hub.spawnZ });
    } else {
      this.weather.recenter(this.player.position);
      this.cameraCtrl.snapTo(this.player, this.cameraCtrl.yaw);
    }
    this.ui.els['dead-screen']?.classList.remove('active');
    this.setState('playing');
    this.saveProgress();
  }

  saveProgress() {
    if (!this.player || !this.quests) return;
    this.save.saveSlot(this.player.faction, this.player.serialize(), this.quests.serialize());
  }

  resetCurrentSave() {
    if (!this.player) return;
    const f = this.player.faction;
    this._clearEntities();
    this.quests = null;
    this.save.clearSlot(f);
    this.returnToMenu(false);
    this.ui.toast('Kayıt sıfırlandı.');
  }

  _loop(now) {
    requestAnimationFrame((t) => this._loop(t));
    const rawDt = Math.min(0.05, Math.max(0.0001, (now - this.lastFrame) / 1000));
    this.lastFrame = now;

    if (this.state === 'menu' || this.state === 'loading') {
      this.elapsed += rawDt;
      this.world.update(this.elapsed, rawDt, this.camera.position);
      this.cameraCtrl.updateMenu(this.elapsed);
      this.weather.update(rawDt, this.camera.position, this.hemiLight, this.surfaceCollision);
      this.audio.updateMusic(rawDt, 0);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'photo' && this.player) {
      this.cameraCtrl.updatePhoto(rawDt, this.player);
      this.audio.updateMusic(rawDt, 0);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'base' && this.player) {
      this.elapsed += rawDt;
      this.preview3d.render(this.renderer, this.elapsed);
      this.audio.updateMusic(rawDt, 0);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    if (this.state === 'playing' && this.player) {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - rawDt);
        this.cameraCtrl.updateShakeOnly(rawDt);
        this.renderer.render(this.scene, this.camera);
        return;
      }

      // Asimetrik ağır çekim: düşmanlar %25, oyuncu %85 hızında
      const slowMo = this.slowMoTimer > 0;
      if (slowMo) this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
      const enemyDt = slowMo ? rawDt * 0.25 : rawDt;
      const playerDt = slowMo ? rawDt * 0.85 : rawDt;
      this.elapsed += enemyDt;

      const lowHp = this.player.hp < this.player.maxHp * 0.22;
      this.audio.setMuffled(slowMo || lowHp);

      if (this.zone === 'surface') {
        const threat = this.player.weaponDeployed ? this.player.position : null;
        this.world.update(this.elapsed, rawDt, this.player.position, threat, () => this.audio.playTrainRumble());
      } else if (this.zone === 'metro') {
        this.metroWorld.update(this.elapsed);
      } else if (this.zone === 'tower') {
        this.towerWorld.update(this.elapsed);
        if (this.towerNextWaveTimer > 0) {
          this.towerNextWaveTimer -= rawDt;
          if (this.towerNextWaveTimer <= 0) this._spawnTowerWave();
        }
      }

      this.player.update(playerDt, this.elapsed, this.input, this.cameraCtrl, this.collision, this.audio);

      if (this.companion) {
        this.companion.update(playerDt, this.elapsed, this.player, this.enemies, this.collision, this.combat);
        if (this.companion.expired) this._disposeCompanion();
      }

      this.moonLight.position.set(this.player.position.x - 24, this.player.position.y + 46, this.player.position.z - 28);
      this.moonLight.target.position.copy(this.player.position);

      const scanActive = this.player.scanTimer > 0;
      let inCombat = false;
      let nearbyParry = false;
      let nearbyDodge = false;
      let nearbyFinisher = false;
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        const e = this.enemies[i];
        e.update(enemyDt, this.elapsed, this.player, this.enemies, this.collision, this.combat);
        if (scanActive !== this.lastScanActive || scanActive) {
          if (e.faction === 'ghoul') e.setScannerHighlight(scanActive);
        }
        if (!e.dead) {
          if (e.target === this.player) inCombat = true;
          if (!(this.player.faction === 'ccg' && e.faction === 'ccg')) {
            const ed = Math.hypot(e.position.x - this.player.position.x, e.position.z - this.player.position.z);
            if (e.brokenTimer > 0 && ed <= 4.8) nearbyFinisher = true;
            if (e.state === 'telegraph' && !e.isRanged && ed <= (e.isBoss ? 8.5 : 5.8)) {
              if (e.isUnblockableAttack?.()) nearbyDodge = true;
              else nearbyParry = true;
            }
          }
        }
        if (e.dead && e.deathTimer > 2.2) {
          e.dispose();
          this.enemies.splice(i, 1);
        }
      }
      this.lastScanActive = scanActive;

      this.combat.update(playerDt, this.elapsed, this.collision);
      this.cameraCtrl.updatePlay(rawDt, this.player, this.collision);

      this.weather.update(enemyDt, this.player.position, this.hemiLight, this.collision, (info) => {
        if (this.zone === 'surface') {
          this.world.setBloodMoon(info.id === 'blood_moon');
          this.scene.background.setHex(info.id === 'blood_moon' ? 0x301222 : 0x22304c);
          this.scene.fog.color.setHex(info.fogColor);
          if (info.id === 'blood_moon') this.ui.toast('KANLI AY DOĞDU! (+%35 Ödül)');
        }
      });

      if (this.zone === 'surface') {
        this.spawnTimer -= rawDt;
        if (this.spawnTimer <= 0) {
          this.spawnTimer = 9;
          if (this.enemies.filter((e) => !e.isBoss && !e.isRaid).length < 9) this._populatePatrols();
        }
        // Kontrol bölgeleri & CCG sivil kurtarma
        this._checkSectors();
        if (this.player.faction === 'ccg' && Array.isArray(this.world.civilians)) {
          const px = this.player.position.x;
          const pz = this.player.position.z;
          for (let i = 0; i < this.world.civilians.length; i++) {
            const c = this.world.civilians[i];
            if (!c.alive || c.fleeTimer <= 0) continue;
            if (this.elapsed - (c.rescuedAt ?? -99) < 35) continue;
            if (Math.hypot(c.x - px, c.z - pz) <= 3.5) {
              c.rescuedAt = this.elapsed;
              c.fleeTimer = 0;
              this.player.budget += 45;
              this.player.threatScore = (this.player.threatScore || 0) + 2;
              this.audio.playHeal();
              this.ui.toast('Sivil kurtarıldı! (+45 Bütçe, +2 Rütbe)');
            }
          }
        }
        // Dinamik bölge baskını
        if (this.quests && !this.quests.raid.active && this.quests.mainIndex >= 2) {
          this.quests.raid.cooldown -= rawDt;
          if (this.quests.raid.cooldown <= 0) this._startRaid();
        }
      }

      this.autoSaveTimer -= rawDt;
      if (this.autoSaveTimer <= 0) {
        this.autoSaveTimer = 25;
        this.saveProgress();
      }

      if (this.player.dead) {
        this.setState('dead');
        this.ui.showDead(this.player.faction);
      }

      const qInfo = this.quests.getTrackerInfo(this.zone, this.enemies, this.player);
      if (this.zone === 'surface') {
        this.world.updateSectors(this.player.capturedSectors, this.quests.activeSector?.id || null, this.elapsed);
        this.world.updateWaypoint(this.player.position, qInfo.target, this.elapsed, this.quests.activeSector ? 0xff2549 : 0xffd166);
      } else {
        this.world.updateWaypoint(null, null, this.elapsed);
      }
      const interact = this._getInteractTarget();
      const nearestBoss = this.enemies.find((e) => e.isBoss && !e.dead && e.position.distanceTo(this.player.position) < 42) || null;
      const musicLevel = nearestBoss ? (nearestBoss.phase >= 2 ? 3 : 2) : inCombat ? 1 : 0;
      this.audio.updateMusic(rawDt, musicLevel);

      this.ui.updateHud(
        this.player,
        qInfo,
        interact ? interact.label : null,
        this.cameraCtrl.lockTarget,
        nearestBoss,
        this.combat,
        slowMo,
        rawDt,
        {
          zone: this.zone,
          weatherInfo: this.weather.getModeInfo(),
          raid: this.quests.raid,
          activeSector: this.quests.activeSector,
          towerWave: this.quests.towerWave,
          nearbyParry,
          nearbyDodge,
          nearbyFinisher,
        }
      );
      this.ui.updateEnemyTags(this.enemies, this.player, this.camera, this.cameraCtrl.lockTarget);
      this.minimap.render(this.player, this.enemies, this.cameraCtrl.yaw, qInfo.target, {
        dt: rawDt,
        zone: this.zone,
        companion: this.companion,
        activeSectorId: this.quests.activeSector?.id || null,
      });
    } else {
      this.audio.updateMusic(rawDt, 0);
    }

    this.renderer.render(this.scene, this.camera);
  }
}

function bootGame() {
  if (window.__bootStarted) return;
  window.__bootStarted = true;
  try {
    window.__game = new Game();
  } catch (err) {
    console.error(err);
    window.__showFatalError?.((err && err.message) || String(err));
  }
}

if (document.readyState === 'loading') {
  window.addEventListener('DOMContentLoaded', bootGame, { once: true });
} else {
  bootGame();
}
