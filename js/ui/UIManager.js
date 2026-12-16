import * as THREE from '../three.js';
import { RC_TYPES, KAGUNE_TIERS, MAIN_QUESTS, OVERPASS, LANDMARKS, FAST_TRAVEL_IDS, PERKS, getThreatRank } from '../config.js';
import { BaseModal } from './BaseModal.js';

const CACHED_IDS = [
  'world-overlay', 'fx-damage', 'fx-mode', 'fx-slowmo', 'fx-hitmarker',
  'loading-screen', 'loading-fill', 'loading-text',
  'menu-screen', 'hud-screen', 'dialogue-screen', 'base-screen', 'quests-screen',
  'settings-screen', 'dead-screen', 'map-screen', 'perks-screen', 'photo-bar', 'layout-edit-bar',
  'continue-ghoul-btn', 'continue-ccg-btn',
  'hud-faction-badge', 'hud-level', 'hud-threat', 'hud-weapon-pill',
  'lbl-res', 'bar-res', 'val-res', 'row-sub', 'bar-sub', 'val-sub',
  'row-sanity', 'bar-sanity', 'val-sanity', 'row-res-gauge', 'bar-res-gauge', 'val-res-gauge', 'bar-hp', 'val-hp', 'bar-xp',
  'hud-currency', 'hud-weather', 'raid-banner', 'sector-banner', 'tower-hud',
  'act-attack', 'act-attack-lbl', 'act-attack-sub', 'act-dash', 'act-skill',
  'act-heal-sub', 'act-mode-lbl', 'act-ult-lbl', 'act-ult',
  'act-gadget', 'act-scan', 'act-parry', 'act-ally',
  'cd-dash', 'cd-skill', 'cd-ult', 'cd-gadget', 'cd-parry', 'cd-scan', 'cd-ally',
  'combo-hud', 'combo-num', 'combo-lbl', 'combo-fill',
  'quest-text', 'quest-dist', 'btn-interact', 'interact-label', 'btn-lock', 'btn-perks', 'perks-badge',
  'boss-hud', 'boss-rank', 'boss-name', 'boss-phase', 'boss-rc', 'boss-hp', 'boss-poise', 'boss-finisher-hint',
  'area-banner', 'toast-container',
  'quests-content', 'perks-content', 'perks-points', 'dlg-speaker', 'dlg-role', 'dlg-portrait', 'dlg-text', 'dlg-choices', 'dlg-step', 'dlg-next-btn',
  'dead-text', 'fullmap-canvas', 'fast-travel-list',
  'set-graphics', 'set-sens', 'set-sens-val', 'set-vol', 'set-vol-val',
  'set-music', 'set-btn-size', 'set-aim', 'set-haptics', 'save-json-input',
];

export class UIManager {
  constructor(hooks) {
    this.hooks = hooks;
    this.selectedRc = 'rinkaku';
    this.enemyTags = new Map();
    this.lockEl = null;
    this.dialogueState = null;
    this.lastArea = '';
    this.areaTimer = 0;
    this.lastCombo = 0;
    this._comboPopT = null;
    this._dmgT = null;
    this._hitT = null;
    this._lastCurrencyHtml = '';
    this._lastCdText = Object.create(null);
    this.projVec = new THREE.Vector3();

    this.els = Object.create(null);
    for (let i = 0; i < CACHED_IDS.length; i++) {
      const id = CACHED_IDS[i];
      this.els[id] = document.getElementById(id);
    }

    this.overlay = this.els['world-overlay'];
    this.fxDamage = this.els['fx-damage'];
    this.fxMode = this.els['fx-mode'];
    this.fxSlowMo = this.els['fx-slowmo'];
    this.fxHitmarker = this.els['fx-hitmarker'];

    this.baseModal = new BaseModal({
      onClose: () => this.hooks.onResume(),
      onSave: () => this.hooks.onSave(),
      onToast: (m) => this.toast(m),
      onPreviewSync: (opts) => this.hooks.onPreviewSync?.(opts),
      onEnterTower: () => this.hooks.onEnterTower?.(),
      onCheckAchievements: () => this.hooks.onCheckAchievements?.(),
      audio: this.hooks.audio,
    });

    this._bindMenu();
    this._bindModals();
  }

  _bindMenu() {
    const rcBtns = Array.from(document.querySelectorAll('#rc-picker .rc-btn'));
    rcBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        rcBtns.forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        this.selectedRc = btn.dataset.rc;
        this.hooks.audio.playClick();
      });
    });

    document.getElementById('start-ghoul-btn')?.addEventListener('click', () => {
      this.hooks.audio.unlock();
      this.hooks.onStart('ghoul', this.selectedRc);
    });
    this.els['continue-ghoul-btn']?.addEventListener('click', () => {
      this.hooks.audio.unlock();
      this.hooks.onContinue('ghoul');
    });
    document.getElementById('start-ccg-btn')?.addEventListener('click', () => {
      this.hooks.audio.unlock();
      this.hooks.onStart('ccg', null);
    });
    this.els['continue-ccg-btn']?.addEventListener('click', () => {
      this.hooks.audio.unlock();
      this.hooks.onContinue('ccg');
    });

    const toggleFs = () => {
      const doc = document.documentElement;
      if (!document.fullscreenElement) {
        (doc.requestFullscreen || doc.webkitRequestFullscreen)?.call(doc)?.catch?.(() => {});
      } else {
        (document.exitFullscreen || document.webkitExitFullscreen)?.call(document)?.catch?.(() => {});
      }
    };
    document.getElementById('menu-fs-btn')?.addEventListener('click', toggleFs);
    document.getElementById('btn-fullscreen')?.addEventListener('click', toggleFs);
  }

  _bindModals() {
    this.els['btn-lock']?.addEventListener('click', () => this.hooks.onToggleLock());
    document.getElementById('btn-map')?.addEventListener('click', () => this.hooks.onOpenMap?.());
    document.getElementById('minimap-wrap')?.addEventListener('click', () => this.hooks.onOpenMap?.());
    document.getElementById('map-close-btn')?.addEventListener('click', () => this.closeMapModal());

    document.getElementById('btn-settings')?.addEventListener('click', () => this.openSettings());
    document.getElementById('settings-close-btn')?.addEventListener('click', () => this.closeSettings());
    document.getElementById('btn-resume')?.addEventListener('click', () => this.closeSettings());
    document.getElementById('btn-to-menu')?.addEventListener('click', () => this.hooks.onToMenu());
    document.getElementById('btn-reset-save')?.addEventListener('click', () => this.hooks.onResetSave());
    document.getElementById('btn-respawn')?.addEventListener('click', () => this.hooks.onRespawn());

    document.getElementById('btn-edit-layout')?.addEventListener('click', () => {
      this.els['settings-screen']?.classList.remove('active');
      this.hooks.onEnterLayoutEdit?.();
    });
    document.getElementById('btn-reset-layout')?.addEventListener('click', () => this.hooks.onResetLayout?.());
    document.getElementById('layout-reset-btn')?.addEventListener('click', () => this.hooks.onResetLayout?.());
    document.getElementById('layout-done-btn')?.addEventListener('click', () => this.hooks.onExitLayoutEdit?.());

    document.getElementById('btn-photo-mode')?.addEventListener('click', () => {
      this.els['settings-screen']?.classList.remove('active');
      this.hooks.onEnterPhotoMode?.();
    });
    document.getElementById('photo-exit-btn')?.addEventListener('click', () => this.hooks.onExitPhotoMode?.());
    document.getElementById('photo-zoom-in')?.addEventListener('click', () => this.hooks.onPhotoZoom?.(-160));
    document.getElementById('photo-zoom-out')?.addEventListener('click', () => this.hooks.onPhotoZoom?.(160));

    document.getElementById('btn-export-save')?.addEventListener('click', () => {
      const json = this.hooks.onExportSave?.();
      if (this.els['save-json-input'] && json) {
        this.els['save-json-input'].value = json;
        this.toast('Kayıt dışa aktarıldı.');
      }
    });
    document.getElementById('btn-import-save')?.addEventListener('click', () => {
      const raw = this.els['save-json-input']?.value || '';
      const res = this.hooks.onImportSave?.(raw);
      if (res?.ok) this.toast('Kayıt içe aktarıldı! Menüye dönülüyor...');
      else this.toast(res?.error || 'Kayıt içe aktarılamadı.');
    });

    this.els['btn-perks']?.addEventListener('click', () => this.hooks.onOpenPerks?.());
    document.getElementById('perks-close-btn')?.addEventListener('click', () => this.closePerksModal());

    document.getElementById('btn-quests')?.addEventListener('click', () => this.hooks.onOpenQuests());
    document.getElementById('quests-close-btn')?.addEventListener('click', () => {
      this.els['quests-screen']?.classList.remove('active');
      this.hooks.onResume();
    });

    this.els['dlg-next-btn']?.addEventListener('click', () => this._advanceDialogue());

    const pushSettings = () => {
      const s = {
        graphics: this.els['set-graphics']?.value || 'medium',
        sensitivity: Number(this.els['set-sens']?.value || 1),
        volume: Number(this.els['set-vol']?.value || 0.7),
        music: !!this.els['set-music']?.checked,
        btnSize: this.els['set-btn-size']?.value || 'md',
        softAim: !!this.els['set-aim']?.checked,
        haptics: !!this.els['set-haptics']?.checked,
      };
      if (this.els['set-sens-val']) this.els['set-sens-val'].textContent = s.sensitivity.toFixed(1);
      if (this.els['set-vol-val']) this.els['set-vol-val'].textContent = `${Math.round(s.volume * 100)}%`;
      this.hooks.onSettingsChange(s);
    };
    ['set-graphics', 'set-sens', 'set-vol', 'set-music', 'set-btn-size', 'set-aim', 'set-haptics'].forEach((id) => {
      this.els[id]?.addEventListener('input', pushSettings);
      this.els[id]?.addEventListener('change', pushSettings);
    });
  }

  applySettingsToUI(s) {
    document.body.classList.remove('btn-sm', 'btn-md', 'btn-lg');
    document.body.classList.add(`btn-${s.btnSize || 'md'}`);
    if (this.els['set-graphics']) this.els['set-graphics'].value = s.graphics;
    if (this.els['set-sens']) this.els['set-sens'].value = s.sensitivity;
    if (this.els['set-sens-val']) this.els['set-sens-val'].textContent = Number(s.sensitivity).toFixed(1);
    if (this.els['set-vol']) this.els['set-vol'].value = s.volume;
    if (this.els['set-vol-val']) this.els['set-vol-val'].textContent = `${Math.round(s.volume * 100)}%`;
    if (this.els['set-music']) this.els['set-music'].checked = s.music !== false;
    if (this.els['set-btn-size']) this.els['set-btn-size'].value = s.btnSize;
    if (this.els['set-aim']) this.els['set-aim'].checked = !!s.softAim;
    if (this.els['set-haptics']) this.els['set-haptics'].checked = s.haptics !== false;
  }

  setLoading(pct, text) {
    if (this.els['loading-fill']) this.els['loading-fill'].style.width = `${pct}%`;
    if (this.els['loading-text']) this.els['loading-text'].textContent = text;
  }

  hideLoading() {
    this.els['loading-screen']?.classList.remove('active');
  }

  showMenu(ghoulSlot, ccgSlot) {
    this.hideAllScreens();
    this.els['menu-screen']?.classList.add('active');
    this.setSlowMo(false);
    this.clearEnemyTags();
    const cg = this.els['continue-ghoul-btn'];
    const cc = this.els['continue-ccg-btn'];
    if (cg) {
      cg.classList.toggle('hidden', !ghoulSlot);
      if (ghoulSlot) cg.textContent = `Devam Et (Sv. ${ghoulSlot.player.level})`;
    }
    if (cc) {
      cc.classList.toggle('hidden', !ccgSlot);
      if (ccgSlot) cc.textContent = `Devam Et (Sv. ${ccgSlot.player.level})`;
    }
  }

  showHud(faction) {
    this.hideAllScreens();
    document.body.classList.toggle('faction-ghoul', faction === 'ghoul');
    document.body.classList.toggle('faction-ccg', faction === 'ccg');
    document.body.classList.remove('photo-mode');
    this.els['hud-screen']?.classList.add('active');
    const badge = this.els['hud-faction-badge'];
    if (badge) {
      badge.textContent = faction === 'ghoul' ? 'GHOUL' : 'CCG';
      badge.className = `badge ${faction === 'ghoul' ? 'crimson' : 'cyan'}`;
    }
    if (this.els['lbl-res']) this.els['lbl-res'].textContent = faction === 'ghoul' ? 'RC' : 'DAYAN.';
    if (this.els['bar-res']) this.els['bar-res'].className = `bar-fill ${faction === 'ghoul' ? 'rc' : 'stamina'}`;
    this.els['row-sub']?.classList.toggle('hidden', faction !== 'ghoul');
    if (this.els['act-ult-lbl']) this.els['act-ult-lbl'].textContent = faction === 'ghoul' ? 'KAKUJA' : 'ARATA';
    this.els['act-gadget']?.classList.toggle('hidden', faction !== 'ccg');
    this.els['act-scan']?.classList.toggle('hidden', faction !== 'ccg');
    this.els['combo-hud']?.classList.add('hidden');
    this.els['raid-banner']?.classList.add('hidden');
    this.els['sector-banner']?.classList.add('hidden');
    this.els['tower-hud']?.classList.add('hidden');
    this.lastCombo = 0;
  }

  hideAllScreens() {
    const ids = ['menu-screen', 'hud-screen', 'dialogue-screen', 'base-screen', 'quests-screen', 'perks-screen', 'settings-screen', 'dead-screen', 'map-screen'];
    for (let i = 0; i < ids.length; i++) {
      this.els[ids[i]]?.classList.remove('active');
    }
    this.els['photo-bar']?.classList.add('hidden');
    this.els['layout-edit-bar']?.classList.add('hidden');
  }

  setPhotoModeUI(active) {
    document.body.classList.toggle('photo-mode', !!active);
    this.els['photo-bar']?.classList.toggle('hidden', !active);
  }

  setLayoutEditUI(active) {
    this.els['layout-edit-bar']?.classList.toggle('hidden', !active);
  }

  openSettings() {
    this.els['settings-screen']?.classList.add('active');
    this.hooks.onPause?.();
  }

  closeSettings() {
    this.els['settings-screen']?.classList.remove('active');
    this.hooks.onResume();
  }

  openMapModal(minimap, player, enemies, questTarget, onFastTravel, activeSectorId = null) {
    const screen = this.els['map-screen'];
    if (!screen) return;
    minimap?.renderFullMap(this.els['fullmap-canvas'], player, enemies, questTarget, activeSectorId);
    const listEl = this.els['fast-travel-list'];
    if (listEl) {
      listEl.innerHTML = FAST_TRAVEL_IDS.map((id) => {
        const lm = LANDMARKS[id];
        if (!lm) return '';
        return `<button class="btn ghost full" data-ft="${id}">${lm.name}</button>`;
      }).join('');
      listEl.querySelectorAll('[data-ft]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.closeMapModal(false);
          onFastTravel?.(btn.dataset.ft);
        });
      });
    }
    screen.classList.add('active');
    this.hooks.onPause?.();
  }

  closeMapModal(resume = true) {
    this.els['map-screen']?.classList.remove('active');
    if (resume) this.hooks.onResume?.();
  }

  openQuestsModal(faction, questSys) {
    const list = MAIN_QUESTS[faction] || [];
    const html = list.map((q, i) => {
      const done = questSys.completedAll || i < questSys.mainIndex;
      const cur = !questSys.completedAll && i === questSys.mainIndex;
      const actTag = i === 0 ? '<div class="section-divider">1. Perde • 20. Bölge</div>' : i === 5 ? '<div class="section-divider">2. Perde • Yeraltı Metrosu</div>' : '';
      return `${actTag}
        <div class="item-card ${cur ? 'equipped' : ''}" style="margin-bottom:7px;opacity:${done ? 0.55 : 1}">
          <h4>${i + 1}. ${q.title} <span class="badge ${done ? 'emerald' : cur ? 'amber' : 'crimson'}">${done ? 'BİTTİ' : cur ? 'AKTİF' : 'KİLİTLİ'}</span></h4>
          <p>${q.desc}</p>
        </div>
      `;
    }).join('');
    if (this.els['quests-content']) this.els['quests-content'].innerHTML = html;
    this.els['quests-screen']?.classList.add('active');
    this.hooks.onPause?.();
  }

  openPerksModal(player, onPick) {
    const screen = this.els['perks-screen'];
    const content = this.els['perks-content'];
    if (!screen || !content || !player) return;
    const pts = player.skillPoints || 0;
    if (this.els['perks-points']) this.els['perks-points'].textContent = `Kalan Puan: ${pts} • Her çift seviyede +1 (maks. 6)`;
    const ownedSet = new Set(player.perks || []);
    const isGhoul = player.faction === 'ghoul';
    content.innerHTML = `<div class="item-grid">${PERKS.map((pk) => {
      const owned = ownedSet.has(pk.id);
      const can = !owned && pts > 0;
      return `
        <div class="item-card ${owned ? 'equipped' : ''}">
          <h4>${pk.name} <span class="badge ${owned ? 'emerald' : isGhoul ? 'crimson' : 'cyan'}">${owned ? 'AÇIK' : pk.tag}</span></h4>
          <p>${pk.desc}</p>
          <button class="btn ${owned ? 'ghost' : can ? (isGhoul ? 'crimson' : 'cyan') : 'ghost'} full" data-perk="${pk.id}" ${owned || !can ? 'disabled' : ''}>
            ${owned ? 'Etkin' : can ? 'Seç (1 Puan)' : 'Puan Gerekli'}
          </button>
        </div>
      `;
    }).join('')}</div>`;
    content.querySelectorAll('[data-perk]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const ok = onPick?.(btn.dataset.perk);
        if (ok) this.openPerksModal(player, onPick);
      });
    });
    screen.classList.add('active');
    this.hooks.onPause?.();
  }

  closePerksModal(resume = true) {
    this.els['perks-screen']?.classList.remove('active');
    if (resume) this.hooks.onResume?.();
  }

  showDialogue(dlg) {
    this.dialogueState = { dlg, idx: 0, chosen: false };
    if (this.els['dlg-speaker']) this.els['dlg-speaker'].textContent = dlg.speaker;
    if (this.els['dlg-role']) this.els['dlg-role'].textContent = dlg.role;
    if (this.els['dlg-portrait']) this.els['dlg-portrait'].textContent = dlg.initial || dlg.speaker[0];
    this._renderDialogueLine();
    this.els['dialogue-screen']?.classList.add('active');
  }

  _renderDialogueLine() {
    const st = this.dialogueState;
    const { dlg, idx, chosen } = st;
    const isLast = idx === dlg.lines.length - 1;
    const choices = Array.isArray(dlg.choices) ? dlg.choices : [];
    const showChoices = isLast && choices.length > 0 && !chosen;
    if (this.els['dlg-text']) this.els['dlg-text'].textContent = dlg.lines[idx];
    if (this.els['dlg-step']) this.els['dlg-step'].textContent = `${idx + 1} / ${dlg.lines.length}`;
    const cEl = this.els['dlg-choices'];
    const nextBtn = this.els['dlg-next-btn'];
    if (cEl) {
      if (showChoices) {
        cEl.innerHTML = choices.map((c, i) => `<button class="btn ghost full dlg-choice-btn" data-choice="${i}">${c.label}</button>`).join('');
        cEl.classList.remove('hidden');
        cEl.querySelectorAll('[data-choice]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const pick = choices[Number(btn.dataset.choice)];
            if (!pick || !this.dialogueState) return;
            this.dialogueState.chosen = true;
            this.hooks.audio?.playClick();
            cEl.innerHTML = '';
            cEl.classList.add('hidden');
            if (this.els['dlg-text']) this.els['dlg-text'].textContent = pick.reply || dlg.lines[idx];
            if (nextBtn) {
              nextBtn.classList.remove('hidden');
              nextBtn.textContent = 'Tamam';
            }
            this.hooks.onDialogueChoice?.(pick);
          });
        });
        nextBtn?.classList.add('hidden');
      } else {
        cEl.innerHTML = '';
        cEl.classList.add('hidden');
        nextBtn?.classList.remove('hidden');
        if (nextBtn) nextBtn.textContent = isLast ? (chosen ? 'Tamam' : 'Kabul Et') : 'Devam Et';
      }
    } else if (nextBtn) {
      nextBtn.textContent = isLast ? 'Kabul Et' : 'Devam Et';
    }
  }

  _advanceDialogue() {
    if (!this.dialogueState) return;
    const { dlg, idx, chosen } = this.dialogueState;
    if (idx === dlg.lines.length - 1 && Array.isArray(dlg.choices) && dlg.choices.length > 0 && !chosen) return;
    this.hooks.audio.playClick();
    this.dialogueState.idx += 1;
    if (this.dialogueState.idx >= this.dialogueState.dlg.lines.length) {
      this.dialogueState = null;
      this.els['dialogue-screen']?.classList.remove('active');
      this.hooks.onDialogueEnd();
    } else {
      this._renderDialogueLine();
    }
  }

  showDead(faction) {
    this.setSlowMo(false);
    if (this.els['dead-text']) {
      this.els['dead-text'].textContent = faction === 'ghoul'
        ? "Ağır yaralandın, ancak karanlıktan faydalanıp Anteiku'ya çekildin."
        : "Ağır yaralandın; destek ekibi seni CCG 20. Bölge Şubesi'ne tahliye etti.";
    }
    this.els['dead-screen']?.classList.add('active');
  }

  flashDamage() {
    if (!this.fxDamage) return;
    this.fxDamage.style.opacity = '1';
    clearTimeout(this._dmgT);
    this._dmgT = setTimeout(() => { this.fxDamage.style.opacity = '0'; }, 140);
  }

  flashHitMarker(crit = false) {
    if (!this.fxHitmarker) return;
    this.fxHitmarker.classList.toggle('crit', !!crit);
    this.fxHitmarker.classList.add('show');
    clearTimeout(this._hitT);
    this._hitT = setTimeout(() => { this.fxHitmarker.classList.remove('show'); }, 110);
  }

  setSlowMo(active) {
    if (this.fxSlowMo) this.fxSlowMo.classList.toggle('active', !!active);
  }

  toast(msg) {
    const c = this.els['toast-container'];
    if (!c) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    c.appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  toastAchievement(name, rewardText) {
    const c = this.els['toast-container'];
    if (!c) return;
    const el = document.createElement('div');
    el.className = 'toast achievement';
    el.textContent = `BAŞARIM: ${name} (+${rewardText})`;
    c.appendChild(el);
    setTimeout(() => el.remove(), 3400);
  }

  spawnDamageNumber(worldPos, text, cls, camera) {
    if (!this.overlay) return;
    this.projVec.set(worldPos.x + (Math.random() - 0.5) * 0.6, (worldPos.y || 0) + 2.0, worldPos.z);
    this.projVec.project(camera);
    if (this.projVec.z > 1) return;
    const x = (this.projVec.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-this.projVec.y * 0.5 + 0.5) * window.innerHeight;
    const el = document.createElement('div');
    el.className = `dmg-num ${cls}`;
    el.textContent = text;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    this.overlay.appendChild(el);
    setTimeout(() => el.remove(), 760);
  }

  updateHud(player, questInfo, interactLabel, lockTarget, nearestBoss, combat, slowMoActive, dt, extra = {}) {
    const e = this.els;
    const isGhoul = player.faction === 'ghoul';
    if (e['hud-level']) e['hud-level'].textContent = `SV. ${player.level}`;
    if (e['hud-threat']) {
      const tr = getThreatRank(player.threatScore || 0);
      e['hud-threat'].textContent = tr.rank;
    }

    if (isGhoul) {
      const t = KAGUNE_TIERS[player.kaguneTier - 1] || KAGUNE_TIERS[0];
      const rcGoal = player.getNextRcGoal();
      const chi = player.getActiveChimeraRc?.();
      if (e['hud-weapon-pill']) e['hud-weapon-pill'].textContent = `${RC_TYPES[player.rcType].name}${chi ? '/' + RC_TYPES[chi].name[0] : ''} • ${t.numeral}`;
      if (e['bar-res']) e['bar-res'].style.width = `${Math.min(100, (player.rcCells / rcGoal) * 100)}%`;
      if (e['val-res']) e['val-res'].textContent = `${Math.round(player.rcCells)}/${rcGoal}`;
      if (e['bar-sub']) e['bar-sub'].style.width = `${Math.max(0, player.hunger)}%`;
      if (e['val-sub']) e['val-sub'].textContent = `%${Math.round(player.hunger)}`;
      e['row-sanity']?.classList.toggle('hidden', !player.ultActive && player.sanity >= 99);
      if (e['bar-sanity']) e['bar-sanity'].style.width = `${Math.max(0, player.sanity)}%`;
      if (e['val-sanity']) e['val-sanity'].textContent = `%${Math.round(player.sanity)}`;
      const cHtml = `<span class="currency-chip">RC: ${Math.round(player.rcCells)}</span>`;
      if (cHtml !== this._lastCurrencyHtml && e['hud-currency']) {
        e['hud-currency'].innerHTML = cHtml;
        this._lastCurrencyHtml = cHtml;
      }
      if (e['act-heal-sub']) e['act-heal-sub'].textContent = '25 RC';
      if (e['act-mode-lbl']) e['act-mode-lbl'].textContent = player.weaponDeployed ? 'KAPAT' : 'AÇ';
    } else {
      const q = player.getQuinque();
      const mode = player.getQuinqueMode();
      if (e['hud-weapon-pill']) e['hud-weapon-pill'].textContent = q.dual ? `${q.name} (${mode.name})` : q.name;
      if (e['bar-res']) e['bar-res'].style.width = `${(player.stamina / player.maxStamina) * 100}%`;
      if (e['val-res']) e['val-res'].textContent = `${Math.round(player.stamina)}`;
      e['row-sanity']?.classList.add('hidden');
      const k = player.kakuhou;
      const totalK = (k.ukaku || 0) + (k.koukaku || 0) + (k.rinkaku || 0) + (k.bikaku || 0);
      const cHtml = `<span class="currency-chip">Bütçe: ${Math.round(player.budget)}</span><span class="currency-chip">Kakuhou: ${totalK}</span>`;
      if (cHtml !== this._lastCurrencyHtml && e['hud-currency']) {
        e['hud-currency'].innerHTML = cHtml;
        this._lastCurrencyHtml = cHtml;
      }
      if (e['act-heal-sub']) e['act-heal-sub'].textContent = `${player.medkits}/${player.maxMedkits}`;
      if (e['act-mode-lbl']) e['act-mode-lbl'].textContent = !player.weaponDeployed ? 'AÇ' : q.dual ? 'MOD' : 'KAPAT';
    }

    if (e['bar-hp']) e['bar-hp'].style.width = `${(player.hp / player.maxHp) * 100}%`;
    if (e['val-hp']) e['val-hp'].textContent = `${Math.ceil(player.hp)}/${player.maxHp}`;
    if (e['bar-xp']) e['bar-xp'].style.width = `${Math.min(100, (player.xp / player.xpNeeded) * 100)}%`;

    const resVal = Math.max(0, Math.min(100, player.resonance || 0));
    const isOd = (player.overdriveTimer || 0) > 0;
    const odReady = !isOd && resVal >= 100;
    if (e['bar-res-gauge']) {
      e['bar-res-gauge'].style.width = `${isOd ? 100 : resVal}%`;
      e['bar-res-gauge'].classList.toggle('overdrive', isOd);
      e['bar-res-gauge'].classList.toggle('overdrive-ready', odReady);
    }
    if (e['val-res-gauge']) e['val-res-gauge'].textContent = isOd ? `${player.overdriveTimer.toFixed(1)}s` : `%${Math.round(resVal)}`;
    if (e['row-res-gauge']) {
      e['row-res-gauge'].classList.toggle('overdrive', isOd);
      e['row-res-gauge'].classList.toggle('overdrive-ready', odReady);
    }

    const sp = player.skillPoints || 0;
    e['btn-perks']?.classList.toggle('has-points', sp > 0);
    if (e['perks-badge']) {
      e['perks-badge'].classList.toggle('hidden', sp <= 0);
      if (sp > 0) e['perks-badge'].textContent = String(sp);
    }

    this._setCd('cd-dash', player.dashCooldown);
    this._setCd('cd-skill', player.skillCooldown);
    this._setCd('cd-ult', player.ultCooldown);
    this._setCd('cd-parry', player.parryCooldown);
    this._setCd('cd-ally', player.companionCooldown);
    if (!isGhoul) {
      this._setCd('cd-gadget', player.gadgetCooldown);
      this._setCd('cd-scan', player.scanCooldown);
    }

    const ultBtn = e['act-ult'];
    if (ultBtn) {
      const ready = isGhoul ? player.rcCells >= 40 && player.sanity >= 25 : player.stamina >= 25 && player.hp > player.maxHp * 0.2;
      ultBtn.classList.toggle('active-mode', player.ultActive);
      ultBtn.classList.toggle('ready', !player.ultActive && ((ready && player.ultCooldown <= 0) || resVal >= 100));
      ultBtn.classList.toggle('overdrive-ready', !player.ultActive && resVal >= 100);
    }
    if (e['act-skill']) e['act-skill'].classList.toggle('overdrive-ready', resVal >= 100 && player.skillCooldown <= 0);
    if (e['act-parry']) {
      e['act-parry'].classList.toggle('active-mode', player.parryTimer > 0);
      e['act-parry'].classList.toggle('pulse-parry', !!extra.nearbyParry);
    }
    if (e['act-dash']) e['act-dash'].classList.toggle('pulse-dodge', !!extra.nearbyDodge);
    if (e['act-attack']) e['act-attack'].classList.toggle('finisher-ready', !!extra.nearbyFinisher);
    if (e['act-attack-lbl']) e['act-attack-lbl'].textContent = extra.nearbyFinisher ? 'BİTİR!' : 'SALDIR';
    if (e['act-attack-sub']) e['act-attack-sub'].textContent = extra.nearbyFinisher ? 'AÇIK' : (!isGhoul && player.equippedQuinque === 'kajiri' ? 'BASILI: YAYLIM' : 'BASILI: AĞIR');
    if (e['act-scan'] && !isGhoul) e['act-scan'].classList.toggle('active-mode', player.scanTimer > 0);

    if (this.fxMode) {
      this.fxMode.style.opacity = player.ultActive ? '0.62' : '0';
      this.fxMode.classList.toggle('pulse', player.ultActive && (player.sanity <= 0 || player.hp < player.maxHp * 0.3));
    }
    this.setSlowMo(slowMoActive);

    // Hava durumu / Kanlı Ay göstergesi
    const wEl = e['hud-weather'];
    if (wEl) {
      const wInfo = extra.weatherInfo;
      if (extra.zone && extra.zone !== 'surface') {
        wEl.textContent = extra.zone === 'metro' ? 'Yeraltı Metrosu' : 'Kızıl Kule Arenası';
        wEl.classList.remove('blood');
      } else if (wInfo) {
        wEl.textContent = wInfo.label;
        wEl.classList.toggle('blood', wInfo.id === 'blood_moon');
      }
    }

    // Baskın afişi
    const rEl = e['raid-banner'];
    if (rEl) {
      const raid = extra.raid;
      if (raid && raid.active) {
        rEl.classList.remove('hidden');
        rEl.textContent = `BASKIN: ${raid.name} — Kalan ${raid.remaining}/${raid.total}`;
      } else {
        rEl.classList.add('hidden');
      }
    }

    // Aktif kontrol bölgesi afişi
    const sEl = e['sector-banner'];
    if (sEl) {
      const sec = extra.activeSector;
      if (sec && (!extra.zone || extra.zone === 'surface')) {
        sEl.classList.remove('hidden');
        sEl.textContent = `BÖLGE: ${sec.name} — Kalan ${sec.remaining}/${sec.total}`;
      } else {
        sEl.classList.add('hidden');
      }
    }

    // Kızıl Kule dalga göstergesi
    const tEl = e['tower-hud'];
    if (tEl) {
      if (extra.zone === 'tower') {
        tEl.classList.remove('hidden');
        tEl.textContent = `KIZIL KULE • DALGA ${extra.towerWave || 1}`;
      } else {
        tEl.classList.add('hidden');
      }
    }

    // Canlı kombo sayacı
    const comboEl = e['combo-hud'];
    if (comboEl && combat) {
      if (combat.comboCount >= 2 && combat.comboTimer > 0) {
        comboEl.classList.remove('hidden');
        if (e['combo-num']) e['combo-num'].textContent = `${combat.comboCount}x`;
        if (e['combo-lbl']) e['combo-lbl'].textContent = combat.comboCount >= 25 ? 'KOMBO +%20' : combat.comboCount >= 10 ? 'KOMBO +%10' : 'KOMBO';
        if (e['combo-fill']) e['combo-fill'].style.width = `${Math.min(100, (combat.comboTimer / combat.comboMaxTimer) * 100)}%`;
        if (combat.comboCount > this.lastCombo) {
          comboEl.classList.add('pop');
          clearTimeout(this._comboPopT);
          this._comboPopT = setTimeout(() => comboEl.classList.remove('pop'), 90);
        }
        this.lastCombo = combat.comboCount;
      } else {
        comboEl.classList.add('hidden');
        this.lastCombo = 0;
      }
    }

    if (e['quest-text']) e['quest-text'].textContent = questInfo.text;
    const distEl = e['quest-dist'];
    if (distEl) {
      if (questInfo.target) {
        const d = Math.round(Math.hypot(questInfo.target.x - player.position.x, questInfo.target.z - player.position.z));
        distEl.textContent = `${d} m`;
      } else {
        distEl.textContent = '';
      }
    }

    const ib = e['btn-interact'];
    if (ib) {
      if (interactLabel) {
        if (e['interact-label']) e['interact-label'].textContent = interactLabel;
        ib.classList.remove('hidden');
      } else {
        ib.classList.add('hidden');
      }
    }

    e['btn-lock']?.classList.toggle('active', !!lockTarget);

    // Boss can & duruş barı
    const bh = e['boss-hud'];
    if (bh) {
      if (nearestBoss && !nearestBoss.dead) {
        bh.classList.remove('hidden');
        const rankEl = e['boss-rank'];
        if (rankEl) {
          rankEl.textContent = nearestBoss.rank;
          rankEl.className = `badge ${nearestBoss.rank === 'SSS' ? 'purple' : 'crimson'}`;
        }
        if (e['boss-name']) e['boss-name'].textContent = nearestBoss.name;
        e['boss-phase']?.classList.toggle('hidden', nearestBoss.phase < 2);
        if (e['boss-rc']) e['boss-rc'].textContent = RC_TYPES[nearestBoss.rc]?.name || '';
        if (e['boss-hp']) e['boss-hp'].style.width = `${(nearestBoss.hp / nearestBoss.maxHp) * 100}%`;
        if (e['boss-poise']) {
          const pct = nearestBoss.brokenTimer > 0 ? 0 : (nearestBoss.poise / Math.max(1, nearestBoss.maxPoise)) * 100;
          e['boss-poise'].style.width = `${pct}%`;
        }
        e['boss-finisher-hint']?.classList.toggle('hidden', !(nearestBoss.brokenTimer > 0));
      } else {
        bh.classList.add('hidden');
      }
    }

    const area = this._getAreaName(player.position.x, player.position.z, player.position.y, extra.zone || player.zone);
    const ab = e['area-banner'];
    if (area !== this.lastArea) {
      this.lastArea = area;
      this.areaTimer = 2.6;
      if (ab) {
        ab.textContent = area;
        ab.classList.add('show');
      }
    } else if (this.areaTimer > 0) {
      this.areaTimer -= dt;
      if (this.areaTimer <= 0 && ab) ab.classList.remove('show');
    }
  }

  _getAreaName(x, z, y = 0, zone = 'surface') {
    if (zone === 'metro') return '20. Bölge Metro İstasyonu';
    if (zone === 'tower') return 'Kızıl Kule Arenası';
    if (Math.hypot(x + 42, z - 34) < 16) return 'Anteiku • Güvenli Bölge';
    if (Math.hypot(x - 46, z + 36) < 18) return 'CCG 20. Bölge Şubesi';
    if (Math.hypot(x + 21, z + 33) < 8) return 'Metro İstasyonu Girişi';
    if (y > 1.2 && Math.abs(x) <= OVERPASS.deckHalfX + OVERPASS.rampLen && z >= OVERPASS.zMin - 1 && z <= OVERPASS.zMax + 1) {
      return 'Güney Üst Geçidi';
    }
    if (Math.abs(x) < 25 && Math.abs(z) < 25) return 'Merkez Yağmur Meydanı';
    if (x > 22 && z > 22) return 'Doğu Depo Meydanı';
    if (x < -22 && z < -22) return 'Eski Ara Sokaklar';
    return '20. Bölge • Ana Cadde';
  }

  _setCd(id, val) {
    const el = this.els[id];
    if (!el) return;
    if (val > 0.05) {
      const txt = val.toFixed(1);
      if (this._lastCdText[id] !== txt) {
        el.textContent = txt;
        this._lastCdText[id] = txt;
      }
      el.classList.add('show');
    } else if (this._lastCdText[id] !== '') {
      this._lastCdText[id] = '';
      el.classList.remove('show');
    }
  }

  updateEnemyTags(enemies, player, camera, lockTarget) {
    if (!this.overlay) return;
    const seen = new Set();
    const w = window.innerWidth;
    const h = window.innerHeight;
    const scanning = player.scanTimer > 0;

    for (let i = 0; i < enemies.length; i++) {
      const e = enemies[i];
      if (e.dead || e.isBoss) continue;
      const dist = e.position.distanceTo(player.position);
      const isScanned = scanning && e.faction === 'ghoul';
      if (dist > (isScanned ? 42 : 24)) continue;
      this.projVec.set(e.position.x, e.position.y + 2.35 * e.scale, e.position.z);
      this.projVec.project(camera);
      if (this.projVec.z > 1) continue;
      const sx = (this.projVec.x * 0.5 + 0.5) * w;
      const sy = (-this.projVec.y * 0.5 + 0.5) * h;
      if (sx < -40 || sx > w + 40 || sy < -40 || sy > h + 40) continue;

      seen.add(e.id);
      let tag = this.enemyTags.get(e.id);
      if (!tag) {
        const el = document.createElement('div');
        el.className = 'enemy-tag';
        const lbl = document.createElement('span');
        lbl.className = 'enemy-tag-lbl';
        const bar = document.createElement('div');
        bar.className = 'enemy-tag-bar';
        const fill = document.createElement('div');
        fill.className = 'enemy-tag-fill';
        bar.appendChild(fill);
        const pBar = document.createElement('div');
        pBar.className = 'enemy-tag-poise';
        const pFill = document.createElement('div');
        pFill.className = 'enemy-tag-poise-fill';
        pBar.appendChild(pFill);
        el.appendChild(lbl);
        el.appendChild(bar);
        el.appendChild(pBar);
        this.overlay.appendChild(el);
        tag = { el, lbl, fill, pBar, pFill };
        this.enemyTags.set(e.id, tag);
      }
      const friendly = player.faction === 'ccg' && e.faction === 'ccg';
      const archTag = e.archetype === 'shield' ? ' • Kalkan' : e.archetype === 'leaper' ? ' • Sıçrayıcı' : '';
      const isBroken = !friendly && e.brokenTimer > 0;
      const isTele = !friendly && e.state === 'telegraph' && !e.isRanged;
      const isUnblock = isTele && !!e.isUnblockableAttack?.();
      tag.el.style.left = `${sx}px`;
      tag.el.style.top = `${sy}px`;
      tag.el.classList.toggle('locked', lockTarget === e);
      tag.el.classList.toggle('scanned', isScanned);
      tag.el.classList.toggle('broken', isBroken);
      tag.el.classList.toggle('tele-parry', isTele && !isUnblock);
      tag.el.classList.toggle('tele-dodge', isUnblock);
      tag.lbl.textContent = friendly ? 'Müttefik' : `[${e.rank}] ${(RC_TYPES[e.rc] || RC_TYPES.bikaku).name}${archTag}${isBroken ? ' • BİTİR!' : ''}`;
      tag.fill.style.width = `${(e.hp / e.maxHp) * 100}%`;
      tag.fill.style.background = friendly ? '#2ee59d' : isScanned ? '#00f5d4' : '#ff385c';
      if (tag.pBar && tag.pFill) {
        const showPoise = !friendly && !!e.hasPoise && e.maxPoise > 0;
        tag.pBar.classList.toggle('hidden', !showPoise);
        if (showPoise) {
          tag.pFill.style.width = `${isBroken ? 0 : (e.poise / e.maxPoise) * 100}%`;
        }
      }
    }

    for (const [id, tag] of this.enemyTags.entries()) {
      if (!seen.has(id)) {
        tag.el.remove();
        this.enemyTags.delete(id);
      }
    }

    let showReticle = false;
    if (lockTarget && !lockTarget.dead) {
      this.projVec.set(lockTarget.position.x, lockTarget.position.y + 1.25 * (lockTarget.scale || 1), lockTarget.position.z);
      this.projVec.project(camera);
      if (this.projVec.z <= 1) {
        const rx = (this.projVec.x * 0.5 + 0.5) * w;
        const ry = (-this.projVec.y * 0.5 + 0.5) * h;
        if (rx >= -30 && rx <= w + 30 && ry >= -30 && ry <= h + 30) {
          if (!this.lockEl) {
            this.lockEl = document.createElement('div');
            this.lockEl.className = 'lock-reticle';
            this.overlay.appendChild(this.lockEl);
          }
          this.lockEl.style.left = `${rx}px`;
          this.lockEl.style.top = `${ry}px`;
          this.lockEl.style.display = 'block';
          showReticle = true;
        }
      }
    }
    if (!showReticle && this.lockEl) {
      this.lockEl.style.display = 'none';
    }
  }

  clearEnemyTags() {
    for (const tag of this.enemyTags.values()) tag.el.remove();
    this.enemyTags.clear();
    if (this.lockEl) {
      this.lockEl.remove();
      this.lockEl = null;
    }
  }
}
