import {
  RC_TYPES,
  RC_LIST,
  RC_SWAP_COST,
  KAGUNE_TIERS,
  OUTFITS,
  HAIR_STYLES,
  HAIR_COLORS,
  MASKS,
  QUINQUES,
  QUINQUE_MODS,
  QUINQUE_MOD_MAP,
  GHOUL_UPGRADES,
  CCG_UPGRADES,
  ACHIEVEMENTS,
  getQuinqueUpgradeCost,
  getThreatRank,
} from '../config.js';
import { getUpgradeCost, canBuyUpgrade } from '../entities/Player.js';

export class BaseModal {
  constructor(hooks) {
    this.hooks = hooks; // { onClose, onSave, onToast, onPreviewSync, onEnterTower, onCheckAchievements, audio }
    this.screen = document.getElementById('base-screen');
    this.title = document.getElementById('base-title');
    this.subtitle = document.getElementById('base-subtitle');
    this.resEl = document.getElementById('base-resources');
    this.tabsEl = document.getElementById('base-tabs');
    this.contentEl = document.getElementById('base-content');
    this.activeTab = 0;
    this.player = null;
    this.quests = null;
    this.deployWeapon = true;
    this.previewArmor = false;

    document.getElementById('base-close-btn')?.addEventListener('click', () => this.close());
    document.getElementById('prev-toggle-weapon')?.addEventListener('click', () => {
      this.deployWeapon = !this.deployWeapon;
      this.hooks.audio?.playClick();
      this._syncPreview();
    });
    document.getElementById('prev-toggle-armor')?.addEventListener('click', () => {
      this.previewArmor = !this.previewArmor;
      this.hooks.audio?.playClick();
      this._syncPreview();
    });
  }

  _syncPreview() {
    this.hooks.onPreviewSync?.({ deployWeapon: this.deployWeapon, previewArmor: this.previewArmor });
  }

  open(player, quests) {
    this.player = player;
    this.quests = quests;
    this.activeTab = 0;
    this.deployWeapon = true;
    this.previewArmor = !!player.ultActive;
    const isGhoul = player.faction === 'ghoul';
    this.title.textContent = isGhoul ? 'ANTEIKU' : 'CCG 20. BÖLGE ŞUBESİ';
    this.subtitle.textContent = isGhoul ? 'Güvenli Sığınak • Kagune, Görünüm & Kule' : 'Karargâh • Quinque, Modül & Kule';
    this.render();
    this._syncPreview();
    this.screen?.classList.add('active');
  }

  close() {
    if (!this.screen || !this.screen.classList.contains('active')) return;
    this.screen.classList.remove('active');
    this.hooks.onSave?.();
    this.hooks.onClose?.();
  }

  render() {
    const p = this.player;
    if (!p) return;
    const isGhoul = p.faction === 'ghoul';
    const tr = getThreatRank(p.threatScore || 0);

    if (isGhoul) {
      const mLabel = p.morality > 0 ? 'Koruyucu' : p.morality < 0 ? 'Vahşi' : 'Dengeli';
      this.resEl.innerHTML = `
        <span class="currency-chip">RC: ${Math.round(p.rcCells)}</span>
        <span class="currency-chip">Açlık: %${Math.round(p.hunger)}</span>
        <span class="currency-chip">Tehdit: ${tr.rank}</span>
        <span class="currency-chip">${mLabel} (${p.morality || 0})</span>
      `;
    } else {
      const kStr = RC_LIST.map((r) => `<span class="currency-chip" style="color:${RC_TYPES[r].hex}">${RC_TYPES[r].name[0]}: ${p.kakuhou[r] || 0}</span>`).join('');
      const disc = Math.round(tr.discount * 100);
      this.resEl.innerHTML = `<span class="currency-chip">Bütçe: ${Math.round(p.budget)}</span><span class="currency-chip">Rütbe: ${tr.rank}${disc > 0 ? ` (-%${disc})` : ''}</span>${kStr}`;
    }

    const tabs = isGhoul
      ? ['Dinlen', 'Kagune & Chimera', 'Görünüm', 'Güçlendirme', 'Kontratlar & Kule', 'Başarımlar']
      : ['Revir', 'Quinque Üret', 'Cephanelik & Mod', 'Görünüm', 'Arata & Eğitim', 'Kontratlar & Kule', 'Başarımlar'];

    this.tabsEl.innerHTML = tabs
      .map((t, i) => `<button class="tab-btn ${i === this.activeTab ? 'active' : ''}" data-tab="${i}">${t}</button>`)
      .join('');
    this.tabsEl.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeTab = Number(btn.dataset.tab);
        this.hooks.audio?.playClick();
        this.render();
      });
    });

    if (isGhoul) this._renderGhoulTab(p);
    else this._renderCcgTab(p);
  }

  _renderGhoulTab(p) {
    if (this.activeTab === 0) {
      const free = p.hp < p.maxHp * 0.35;
      const cost = free ? 0 : 15;
      this.contentEl.innerHTML = `
        <div class="item-grid">
          <div class="item-card">
            <h4>Anteiku Özel Kahvesi <span class="badge amber">DİNLENME</span></h4>
            <p>Müdür Kenji'nin özel harmanı. Canını, Açlığını ve Kakuja Kontrolünü tamamen yeniler.</p>
            <div class="item-cost">${free ? 'Ücretsiz (Ağır yaralı desteği)' : `${cost} RC Hücresi`}</div>
            <button class="btn crimson full" id="act-coffee">Kahve İç ve Yenilen</button>
          </div>
          <div class="item-card">
            <h4>RC Profili: ${RC_TYPES[p.rcType].name}</h4>
            <p>${RC_TYPES[p.rcType].desc}</p>
            <p>Özel Beceri: <strong>${RC_TYPES[p.rcType].skillName}</strong></p>
            ${p.getActiveChimeraRc() ? `<p class="small">Chimera: <strong>${RC_TYPES[p.getActiveChimeraRc()].name}</strong> (${RC_TYPES[p.getActiveChimeraRc()].chimeraDesc})</p>` : ''}
            <p class="small">Zırh Seviyesi: <strong>${p.getArmorTier() >= 2 ? 'Tam Kakuja' : 'Yarım Kakuja'}</strong></p>
            <p class="small">Üstünlük: Ukaku &gt; Bikaku &gt; Rinkaku &gt; Koukaku</p>
          </div>
        </div>
      `;
      document.getElementById('act-coffee')?.addEventListener('click', () => {
        if (!free && p.rcCells < cost) return this.hooks.onToast('Yetersiz RC Hücresi.');
        if (!free) p.rcCells -= cost;
        p.hp = p.maxHp;
        p.hunger = 100;
        p.sanity = 100;
        this.hooks.audio?.playHeal();
        this.hooks.onToast('Tamamen yenilendin!');
        this.hooks.onSave?.();
        this.render();
      });
    } else if (this.activeTab === 1) {
      const rc = RC_TYPES[p.rcType];
      const tierHtml = KAGUNE_TIERS.map((t) => {
        const owned = p.kaguneTier >= t.tier;
        const isNext = p.kaguneTier === t.tier - 1;
        return `
          <div class="item-card ${p.kaguneTier === t.tier ? 'equipped' : ''}">
            <h4>${rc.name} — Evre ${t.numeral} <span class="badge ${owned ? 'emerald' : 'crimson'}">${owned ? 'AÇIK' : t.name}</span></h4>
            <p>${t.desc}</p>
            <div class="item-cost">${owned ? 'Tamamlandı' : `${t.cost} RC Hücresi`}</div>
            ${isNext ? `<button class="btn crimson full" data-evolve="${t.tier}">Evre ${t.numeral}'ye Evrimleş</button>` : ''}
          </div>
        `;
      }).join('');

      const chiUnlocked = (p.upgrades.chimera || 0) >= 1;
      const chiHtml = chiUnlocked
        ? RC_LIST.filter((r) => r !== p.rcType).map((r) => {
          const def = RC_TYPES[r];
          const isAct = p.chimeraRc === r;
          return `
            <div class="item-card ${isAct ? 'equipped' : ''}">
              <h4>${def.name} <span class="badge ${isAct ? 'emerald' : 'purple'}">${isAct ? 'CHIMERA' : 'İKİNCİL'}</span></h4>
              <p>${def.chimeraDesc}</p>
              <button class="btn ${isAct ? 'ghost' : 'crimson'} full" data-chimera="${r}" ${isAct ? 'disabled' : ''}>
                ${isAct ? 'Aktif' : 'Chimera Olarak Seç'}
              </button>
            </div>
          `;
        }).join('')
        : `<p class="muted small">İkincil Chimera RC yuvası, <strong>Güçlendirme</strong> sekmesinden "Chimera Rezonansı" 1/3 açıldığında etkinleşir.</p>`;

      const swapHtml = RC_LIST.map((r) => {
        const def = RC_TYPES[r];
        const isCur = p.rcType === r;
        return `
          <div class="item-card ${isCur ? 'equipped' : ''}">
            <h4>${def.name} <span class="badge ${isCur ? 'emerald' : 'crimson'}">${isCur ? 'AKTİF' : def.form}</span></h4>
            <p>${def.desc}</p>
            <p class="small">Beceri: <strong>${def.skillName}</strong></p>
            <div class="item-cost">${isCur ? 'Mevcut RC tipin' : `${RC_SWAP_COST} RC (Evre korunur)`}</div>
            <button class="btn ${isCur ? 'ghost' : 'crimson'} full" data-swaprc="${r}" ${isCur ? 'disabled' : ''}>
              ${isCur ? 'Seçili' : 'RC Tipini Değiştir'}
            </button>
          </div>
        `;
      }).join('');

      this.contentEl.innerHTML = `
        <div class="item-grid">${tierHtml}</div>
        <div class="section-divider">Chimera İkincil RC</div>
        ${chiUnlocked ? `<div class="item-grid">${chiHtml}</div>` : chiHtml}
        <div class="section-divider">RC Tipi Değiştir (${RC_SWAP_COST} RC • Evren Korunur)</div>
        <div class="item-grid">${swapHtml}</div>
      `;

      this.contentEl.querySelectorAll('[data-evolve]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const tier = Number(btn.dataset.evolve);
          const def = KAGUNE_TIERS[tier - 1];
          if (p.rcCells < def.cost) return this.hooks.onToast('Yetersiz RC Hücresi.');
          p.rcCells -= def.cost;
          p.kaguneTier = tier;
          p.refreshVisuals();
          this.hooks.audio?.playTransform();
          this.hooks.onToast(`Kagune Evre ${def.numeral} uyandı!`);
          this.quests.onEvolved(tier);
          this.hooks.onSave?.();
          this._syncPreview();
          this.render();
        });
      });

      this.contentEl.querySelectorAll('[data-chimera]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const next = btn.dataset.chimera;
          if (!RC_TYPES[next] || next === p.rcType) return;
          p.chimeraRc = next;
          p.recalcStats(false);
          p.refreshVisuals();
          this.hooks.audio?.playTransform();
          this.hooks.onToast(`Chimera RC: ${RC_TYPES[next].name}`);
          this.hooks.onSave?.();
          this._syncPreview();
          this.render();
        });
      });

      this.contentEl.querySelectorAll('[data-swaprc]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nextRc = btn.dataset.swaprc;
          if (!RC_TYPES[nextRc] || p.rcType === nextRc) return;
          if (p.rcCells < RC_SWAP_COST) return this.hooks.onToast('Yetersiz RC Hücresi.');
          p.rcCells -= RC_SWAP_COST;
          p.rcType = nextRc;
          if (p.chimeraRc === nextRc) p.chimeraRc = null;
          p.recalcStats(false);
          p.refreshVisuals();
          this.hooks.audio?.playTransform();
          this.hooks.onToast(`RC tipin ${RC_TYPES[nextRc].name} olarak değişti!`);
          this.hooks.onSave?.();
          this._syncPreview();
          this.render();
        });
      });
    } else if (this.activeTab === 2) {
      this._renderAppearance(p, true);
    } else if (this.activeTab === 3) {
      this._renderUpgrades(p, GHOUL_UPGRADES, 'RC');
    } else if (this.activeTab === 4) {
      this._renderBounties(p);
    } else {
      this._renderAchievements(p);
    }
  }

  _renderCcgTab(p) {
    if (this.activeTab === 0) {
      this.contentEl.innerHTML = `
        <div class="item-grid">
          <div class="item-card">
            <h4>CCG Saha Reviri <span class="badge cyan">ÜCRETSİZ</span></h4>
            <p>Canını, dayanıklılığını ve tüm ilk yardım kitlerini (${p.medkits}/${p.maxMedkits}) eksiksiz yeniler.</p>
            <div class="item-cost">Ücretsiz</div>
            <button class="btn cyan full" id="act-refill">İyileş ve Kitleri Doldur</button>
          </div>
          <div class="item-card">
            <h4>Kakuhou Envanteri</h4>
            <p>Yenilen Ghoul'lardan düşen Kakuhou'ları Quinque üretiminde kullan.</p>
            ${RC_LIST.map((r) => `<div class="small" style="color:${RC_TYPES[r].hex}">${RC_TYPES[r].name}: <strong>${p.kakuhou[r] || 0}</strong></div>`).join('')}
            <p class="small" style="margin-top:6px">Zırh: <strong>${p.getArmorTier() >= 2 ? 'Arata II Prototipi' : 'Arata Proto'}</strong></p>
          </div>
        </div>
      `;
      document.getElementById('act-refill')?.addEventListener('click', () => {
        p.hp = p.maxHp;
        p.stamina = p.maxStamina;
        p.medkits = p.maxMedkits;
        this.hooks.audio?.playHeal();
        this.hooks.onToast('Can ve ilk yardım kitleri yenilendi.');
        this.hooks.onSave?.();
        this.render();
      });
    } else if (this.activeTab === 1) {
      this.contentEl.innerHTML = `<div class="item-grid">${QUINQUES.map((q) => {
        const owned = p.ownedQuinques.includes(q.id);
        const budCost = p.applyDiscount(q.cost.budget);
        const kCosts = Object.entries(q.cost.kakuhou).map(([r, c]) => `${c} ${RC_TYPES[r].name}`).join(', ');
        const costText = q.cost.budget === 0 ? 'Başlangıç Silahı' : `${budCost} Bütçe${kCosts ? ' + ' + kCosts : ''}`;
        return `
          <div class="item-card ${owned ? 'equipped' : ''}">
            <h4>${q.name} <span class="badge ${q.dual ? 'amber' : 'cyan'}">${q.dual ? 'ÇİFT MOD' : RC_TYPES[q.rc].name}</span></h4>
            <p>${q.desc}</p>
            <p>Temel Hasar: <strong>${q.baseDmg}</strong> • Tip: ${RC_TYPES[q.rc].name}</p>
            <div class="item-cost">${owned ? 'Üretildi' : costText}</div>
            <button class="btn ${owned ? 'ghost' : 'cyan'} full" data-craft="${q.id}" ${owned ? 'disabled' : ''}>
              ${owned ? 'Cephanelikte' : 'Quinque Üret'}
            </button>
          </div>
        `;
      }).join('')}</div>`;
      this.contentEl.querySelectorAll('[data-craft]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const q = QUINQUES.find((x) => x.id === btn.dataset.craft);
          if (!q || p.ownedQuinques.includes(q.id)) return;
          const budCost = p.applyDiscount(q.cost.budget);
          if (p.budget < budCost) return this.hooks.onToast('Yetersiz bütçe.');
          for (const [r, c] of Object.entries(q.cost.kakuhou)) {
            if ((p.kakuhou[r] || 0) < c) return this.hooks.onToast(`Yetersiz ${RC_TYPES[r].name} Kakuhou.`);
          }
          p.budget -= budCost;
          for (const [r, c] of Object.entries(q.cost.kakuhou)) p.kakuhou[r] -= c;
          p.ownedQuinques.push(q.id);
          p.quinqueLevels[q.id] = 1;
          p.equippedQuinque = q.id;
          p.weaponMode = 0;
          p.refreshVisuals();
          this.hooks.audio?.playQuest();
          this.hooks.onToast(`${q.name} üretildi ve kuşanıldı!`);
          this.quests.onCraftedQuinque();
          this.hooks.onCheckAchievements?.();
          this.hooks.onSave?.();
          this._syncPreview();
          this.render();
        });
      });
    } else if (this.activeTab === 2) {
      const armoryHtml = p.ownedQuinques.map((id) => {
        const q = QUINQUES.find((x) => x.id === id);
        if (!q) return '';
        const lvl = p.quinqueLevels[id] || 1;
        const eq = p.equippedQuinque === id;
        const rawCost = getQuinqueUpgradeCost(lvl);
        const upgCost = rawCost !== null ? p.applyDiscount(rawCost) : null;
        const eqMod = QUINQUE_MOD_MAP[p.quinqueMods[id] || 'none'] || QUINQUE_MODS[0];
        return `
          <div class="item-card ${eq ? 'equipped' : ''}">
            <h4>${q.name} (Sv. ${lvl}) ${eq ? '<span class="badge emerald">KUŞANILI</span>' : ''}</h4>
            <p>Modlar: ${q.modes.map((m) => m.name).join(' / ')} • Modül: <strong style="color:${eqMod.hex}">${eqMod.name}</strong></p>
            <div class="item-cost">${upgCost !== null ? `Yükseltme: ${upgCost} Bütçe` : 'Maksimum Seviye'}</div>
            <div class="item-actions">
              <button class="btn ghost full" data-eq="${id}" ${eq ? 'disabled' : ''}>${eq ? 'Kuşanılı' : 'Kuşan'}</button>
              ${upgCost !== null ? `<button class="btn cyan full" data-upgq="${id}">Yükselt</button>` : ''}
            </div>
          </div>
        `;
      }).join('');

      const activeMod = p.getEquippedMod();
      const modHtml = QUINQUE_MODS.map((m) => {
        const owned = p.ownedMods.includes(m.id);
        const isAct = activeMod === m.id;
        const cost = p.applyDiscount(m.cost);
        return `
          <div class="item-card ${isAct ? 'equipped' : ''}">
            <h4><span style="color:${m.hex}">●</span> ${m.name} ${isAct ? '<span class="badge emerald">TAKILI</span>' : ''}</h4>
            <p>${m.desc}</p>
            <div class="item-cost">${owned ? 'Sahipsin' : `${cost} Bütçe`}</div>
            <button class="btn ${owned ? 'ghost' : 'cyan'} full" data-mod="${m.id}" ${isAct ? 'disabled' : ''}>
              ${isAct ? 'Takılı' : owned ? 'Silaha Tak' : 'Al ve Tak'}
            </button>
          </div>
        `;
      }).join('');

      this.contentEl.innerHTML = `
        <div class="item-grid">${armoryHtml}</div>
        <div class="section-divider">Quinque Modül Çipleri (${p.getQuinque().name} için)</div>
        <div class="item-grid">${modHtml}</div>
      `;

      this.contentEl.querySelectorAll('[data-eq]').forEach((btn) => {
        btn.addEventListener('click', () => {
          p.equippedQuinque = btn.dataset.eq;
          p.weaponMode = 0;
          p.refreshVisuals();
          this.hooks.audio?.playDeploy('ccg');
          this.hooks.onSave?.();
          this._syncPreview();
          this.render();
        });
      });
      this.contentEl.querySelectorAll('[data-upgq]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.upgq;
          const lvl = p.quinqueLevels[id] || 1;
          const rawCost = getQuinqueUpgradeCost(lvl);
          if (rawCost === null) return;
          const cost = p.applyDiscount(rawCost);
          if (p.budget < cost) return this.hooks.onToast('Yetersiz bütçe.');
          p.budget -= cost;
          p.quinqueLevels[id] = lvl + 1;
          p.refreshVisuals();
          this.hooks.audio?.playHeal();
          this.hooks.onToast(`Quinque Sv. ${lvl + 1} oldu!`);
          this.hooks.onSave?.();
          this._syncPreview();
          this.render();
        });
      });
      this.contentEl.querySelectorAll('[data-mod]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const m = QUINQUE_MOD_MAP[btn.dataset.mod];
          if (!m) return;
          if (!p.ownedMods.includes(m.id)) {
            const cost = p.applyDiscount(m.cost);
            if (p.budget < cost) return this.hooks.onToast('Yetersiz bütçe.');
            p.budget -= cost;
            p.ownedMods.push(m.id);
          }
          p.quinqueMods[p.equippedQuinque] = m.id;
          p.refreshVisuals();
          this.hooks.audio?.playClick();
          this.hooks.onToast(`${m.name} modülü takıldı.`);
          this.hooks.onSave?.();
          this._syncPreview();
          this.render();
        });
      });
    } else if (this.activeTab === 3) {
      this._renderAppearance(p, false);
    } else if (this.activeTab === 4) {
      this._renderUpgrades(p, CCG_UPGRADES, 'Bütçe');
    } else if (this.activeTab === 5) {
      this._renderBounties(p);
    } else {
      this._renderAchievements(p);
    }
  }

  _renderAppearance(p, withMasks) {
    const isGhoul = p.faction === 'ghoul';
    const unit = isGhoul ? 'RC' : 'Bütçe';
    const outfitList = OUTFITS[p.faction] || [];
    const outfitHtml = outfitList.map((o) => {
      const owned = p.ownedOutfits.includes(o.id);
      const eq = p.outfitId === o.id;
      const cost = isGhoul ? o.cost : p.applyDiscount(o.cost);
      return `
        <div class="item-card ${eq ? 'equipped' : ''}">
          <h4>${o.name} ${eq ? '<span class="badge emerald">GİYİLİ</span>' : ''}</h4>
          <p>${o.desc}</p>
          <div class="item-cost">${owned ? 'Sahipsin' : `${cost} ${unit}`}</div>
          <button class="btn ${owned ? 'ghost' : (isGhoul ? 'crimson' : 'cyan')} full" data-outfit="${o.id}" ${eq ? 'disabled' : ''}>
            ${eq ? 'Giyili' : owned ? 'Giy' : 'Al ve Giy'}
          </button>
        </div>
      `;
    }).join('');

    const hairStyleHtml = HAIR_STYLES.map((hs) => {
      const eq = p.hairStyle === hs.id;
      return `<button class="btn ${eq ? 'primary' : 'ghost'} small-pill" data-hstyle="${hs.id}">${hs.name}</button>`;
    }).join('');

    const hairColorHtml = HAIR_COLORS.map((hc) => {
      const eq = p.hairColor === hc.val;
      return `<button class="swatch-btn ${eq ? 'active' : ''}" data-hcol="${hc.val}" title="${hc.name}" style="background:${hc.hex}"></button>`;
    }).join('');

    let maskHtml = '';
    if (withMasks) {
      maskHtml = `
        <div class="section-divider">Maskeler</div>
        <div class="item-grid">${MASKS.map((m) => {
          const owned = p.ownedMasks.includes(m.id);
          const eq = p.maskId === m.id;
          return `
            <div class="item-card ${eq ? 'equipped' : ''}">
              <h4>${m.name} ${eq ? '<span class="badge emerald">TAKILI</span>' : ''}</h4>
              <p>${m.desc}</p>
              <div class="item-cost">${owned ? 'Sahipsin' : `${m.cost} RC Hücresi`}</div>
              <button class="btn ${owned ? 'ghost' : 'crimson'} full" data-mask="${m.id}" ${eq ? 'disabled' : ''}>
                ${eq ? 'Takılı' : owned ? 'Tak' : 'Satın Al ve Tak'}
              </button>
            </div>
          `;
        }).join('')}</div>
      `;
    }

    this.contentEl.innerHTML = `
      <div class="section-divider">Kıyafetler</div>
      <div class="item-grid">${outfitHtml}</div>
      <div class="section-divider">Saç Modeli ve Rengi (Ücretsiz)</div>
      <div class="hair-row">${hairStyleHtml}</div>
      <div class="swatch-row">${hairColorHtml}</div>
      ${maskHtml}
    `;

    this.contentEl.querySelectorAll('[data-outfit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const o = outfitList.find((x) => x.id === btn.dataset.outfit);
        if (!o) return;
        if (!p.ownedOutfits.includes(o.id)) {
          const cost = isGhoul ? o.cost : p.applyDiscount(o.cost);
          const bal = isGhoul ? p.rcCells : p.budget;
          if (bal < cost) return this.hooks.onToast(`Yetersiz ${unit}.`);
          if (isGhoul) p.rcCells -= cost; else p.budget -= cost;
          p.ownedOutfits.push(o.id);
        }
        p.outfitId = o.id;
        p.refreshVisuals();
        this.hooks.audio?.playClick();
        this.hooks.onToast(`${o.name} giyildi.`);
        this.hooks.onCheckAchievements?.();
        this.hooks.onSave?.();
        this._syncPreview();
        this.render();
      });
    });

    this.contentEl.querySelectorAll('[data-hstyle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        p.hairStyle = btn.dataset.hstyle;
        p.refreshVisuals();
        this.hooks.audio?.playClick();
        this.hooks.onSave?.();
        this._syncPreview();
        this.render();
      });
    });

    this.contentEl.querySelectorAll('[data-hcol]').forEach((btn) => {
      btn.addEventListener('click', () => {
        p.hairColor = Number(btn.dataset.hcol);
        p.refreshVisuals();
        this.hooks.audio?.playClick();
        this.hooks.onSave?.();
        this._syncPreview();
        this.render();
      });
    });

    this.contentEl.querySelectorAll('[data-mask]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const m = MASKS.find((x) => x.id === btn.dataset.mask);
        if (!m) return;
        if (!p.ownedMasks.includes(m.id)) {
          if (p.rcCells < m.cost) return this.hooks.onToast('Yetersiz RC Hücresi.');
          p.rcCells -= m.cost;
          p.ownedMasks.push(m.id);
        }
        p.maskId = m.id;
        p.recalcStats(false);
        p.refreshVisuals();
        this.hooks.audio?.playClick();
        this.hooks.onToast(`${m.name} takıldı.`);
        this.hooks.onCheckAchievements?.();
        this.hooks.onSave?.();
        this._syncPreview();
        this.render();
      });
    });
  }

  _renderUpgrades(p, list, unit) {
    const isGhoul = p.faction === 'ghoul';
    this.contentEl.innerHTML = `<div class="item-grid">${list.map((u) => {
      const cur = p.upgrades[u.id] || 0;
      const rawCost = getUpgradeCost(p.faction, u.id, cur);
      const cost = rawCost !== null ? (isGhoul ? rawCost : p.applyDiscount(rawCost)) : null;
      const check = canBuyUpgrade(p, u);
      const locked = cost !== null && !check.ok;
      return `
        <div class="item-card ${cur >= u.max ? 'equipped' : ''}">
          <h4>${u.name} <span class="badge ${isGhoul ? 'crimson' : 'cyan'}">${cur}/${u.max}</span></h4>
          <p>${u.desc}</p>
          <div class="item-cost">${cost !== null ? (locked ? check.reason : `${cost} ${unit}`) : 'Maksimum'}</div>
          <button class="btn primary full" data-upg="${u.id}" ${cost === null || locked ? 'disabled' : ''}>
            ${cost === null ? 'Tamamlandı' : locked ? 'Kilitli' : 'Geliştir'}
          </button>
        </div>
      `;
    }).join('')}</div>`;
    this.contentEl.querySelectorAll('[data-upg]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.upg;
        const def = list.find((u) => u.id === id);
        if (!def) return;
        const check = canBuyUpgrade(p, def);
        if (!check.ok) return this.hooks.onToast(check.reason);
        const cur = p.upgrades[id] || 0;
        const rawCost = getUpgradeCost(p.faction, id, cur);
        if (rawCost === null) return;
        const cost = isGhoul ? rawCost : p.applyDiscount(rawCost);
        const bal = isGhoul ? p.rcCells : p.budget;
        if (bal < cost) return this.hooks.onToast(`Yetersiz ${unit}.`);
        if (isGhoul) p.rcCells -= cost;
        else p.budget -= cost;
        p.upgrades[id] = cur + 1;
        p.recalcStats(false);
        p.refreshVisuals();
        if (id === 'kakujaForm' || id === 'arataMk2') {
          this.previewArmor = true;
          this.hooks.audio?.playTransform();
          this.hooks.onCheckAchievements?.();
        } else {
          this.hooks.audio?.playHeal();
        }
        this.hooks.onToast('Geliştirme tamamlandı!');
        this.hooks.onSave?.();
        this._syncPreview();
        this.render();
      });
    });
  }

  _renderBounties(p) {
    const unlocked = this.quests.mainIndex >= 1 || this.quests.completedAll;
    const towerCard = `
      <div class="item-card equipped" style="margin-bottom:10px">
        <h4>Kızıl Kule: Sonsuz Dalga Arenası <span class="badge purple">REKOR: ${p.stats?.towerBestWave || 0}</span></h4>
        <p>Sekizgen neon arenada artan zorlukta düşman dalgalarına dayan. Her 3. dalgada mini-boss çıkar!</p>
        <button class="btn crimson full" id="btn-enter-tower">Kızıl Kule'ye Gir</button>
      </div>
    `;

    if (!unlocked) {
      this.contentEl.innerHTML = `${towerCard}<p class="muted">Av kontratları ilk görevden sonra açılır.</p>`;
    } else {
      const list = this.quests.getAvailableBounties();
      const activeId = this.quests.activeBounty?.id;
      this.contentEl.innerHTML = `${towerCard}<div class="item-grid">${list.map((b) => {
        const isAct = activeId === b.id;
        const rew = p.faction === 'ghoul' ? `${b.rewardRc} RC` : `${b.rewardBudget} Bütçe`;
        const tag = b.secret ? '<span class="badge purple">GİZLİ • SSS</span>' : b.act2 ? '<span class="badge amber">2. PERDE</span>' : '';
        return `
          <div class="item-card ${isAct ? 'equipped' : ''}">
            <h4>${b.name} ${tag} ${isAct ? '<span class="badge amber">AKTİF</span>' : ''}</h4>
            <p>${b.desc}</p>
            <div class="item-cost">Ödül: ${rew} • ${b.xp} XP</div>
            <button class="btn primary full" data-bounty="${b.id}" ${isAct ? 'disabled' : ''}>
              ${isAct ? 'Devam Ediyor' : 'Kontratı Kabul Et'}
            </button>
          </div>
        `;
      }).join('')}</div>`;
      this.contentEl.querySelectorAll('[data-bounty]').forEach((btn) => {
        btn.addEventListener('click', () => {
          if (this.quests.acceptBounty(btn.dataset.bounty)) {
            this.hooks.audio?.playClick();
            this.hooks.onSave?.();
            this.render();
          }
        });
      });
    }

    document.getElementById('btn-enter-tower')?.addEventListener('click', () => {
      this.hooks.audio?.playBossHorn();
      this.screen?.classList.remove('active');
      this.hooks.onEnterTower?.();
    });
  }

  _renderAchievements(p) {
    const unit = p.faction === 'ghoul' ? 'RC' : 'Bütçe';
    const done = new Set(p.achievements || []);
    this.contentEl.innerHTML = `<div class="item-grid">${ACHIEVEMENTS.map((a) => {
      const has = done.has(a.id);
      return `
        <div class="item-card ${has ? 'equipped' : ''}" style="opacity:${has ? 1 : 0.72}">
          <h4>${a.name} <span class="badge ${has ? 'emerald' : 'crimson'}">${has ? 'AÇIK' : `+${a.reward} ${unit}`}</span></h4>
          <p>${a.desc}</p>
        </div>
      `;
    }).join('')}</div>`;
  }
}
