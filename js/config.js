export const WORLD = {
  size: 240,
  half: 120,
  bound: 112,
  roadWidth: 16,
  plazaHalf: 24,
  safeRadius: 12,
};

export const OVERPASS = {
  zMin: 54,
  zMax: 62,
  zCenter: 58,
  deckHalfX: 22,
  rampLen: 14, // West: -36..-22, East: 22..36
  height: 4.2,
};

export const METRO_ZONE = {
  boundX: 31,
  boundZ: 17,
  spawnX: -24,
  spawnZ: 0,
  exitX: -26,
  exitZ: 0,
};

export const TOWER_ZONE = {
  boundX: 23,
  boundZ: 23,
  spawnX: 0,
  spawnZ: 15,
  exitX: 0,
  exitZ: 19,
};

export const LANDMARKS = {
  anteiku: { id: 'anteiku', name: 'Anteiku', x: -42, z: 34, spawnX: -32, spawnZ: 30, faction: 'ghoul' },
  ccg: { id: 'ccg', name: 'CCG 20. Bölge Şubesi', x: 46, z: -36, spawnX: 36, spawnZ: -30, faction: 'ccg' },
  metro: { id: 'metro', name: '20. Bölge Metro Girişi', x: -21, z: -33, spawnX: -21, spawnZ: -28 },
  plaza: { id: 'plaza', name: 'Merkez Yağmur Meydanı', x: 0, z: 0, spawnX: 0, spawnZ: 12 },
  depot: { id: 'depot', name: 'Doğu Depo Meydanı', x: 52, z: 50, spawnX: 48, spawnZ: 44 },
  alleys: { id: 'alleys', name: 'Eski Ara Sokaklar', x: -56, z: -56, spawnX: -50, spawnZ: -48 },
  overpass: { id: 'overpass', name: 'Güney Üst Geçidi', x: 0, z: 58, spawnX: -39, spawnZ: 58 },
  northRoad: { id: 'northRoad', name: 'Kuzey Bulvarı', x: 0, z: -48, spawnX: 0, spawnZ: -38 },
};

export const FAST_TRAVEL_IDS = ['anteiku', 'ccg', 'plaza', 'metro', 'depot', 'overpass'];

export const RC_LIST = ['ukaku', 'koukaku', 'rinkaku', 'bikaku'];
export const RC_SWAP_COST = 140;

export const RC_TYPES = {
  ukaku: {
    id: 'ukaku', name: 'Ukaku', form: 'Kanat',
    color: 0xff2b7a, emissive: 0xd90b5b, hex: '#ff2b7a',
    desc: 'Hızlı hareket ve menzilli kızıl kristal atışı.',
    skillName: 'Kristal Yağmuru',
    chimeraDesc: '+%8 hareket hızı ve +%5 RC yenileme.',
    speedMult: 1.14, hpMult: 0.92, dmgMult: 0.94, defMult: 0.92,
    range: 4.0, skillCd: 5.0, comboSpeed: 0.29,
  },
  koukaku: {
    id: 'koukaku', name: 'Koukaku', form: 'Zırh / Mızrak',
    color: 0xc21e3a, emissive: 0x8f0d24, hex: '#d93855',
    desc: 'Yüksek savunma, ağır delici darbeler ve geçici kalkan.',
    skillName: 'Kızıl Siper',
    chimeraDesc: '+%10 hasar azaltma ve +30 maksimum can.',
    speedMult: 0.92, hpMult: 1.24, dmgMult: 1.14, defMult: 1.28,
    range: 4.5, skillCd: 6.2, comboSpeed: 0.42,
  },
  rinkaku: {
    id: 'rinkaku', name: 'Rinkaku', form: 'Dokunaç',
    color: 0xff1e38, emissive: 0xff0022, hex: '#ff1e38',
    desc: 'Yıkıcı saldırı gücü ve hızlı RC yenilenmesi.',
    skillName: 'Dörtlü İnfaz',
    chimeraDesc: '+%10 temel saldırı hasarı ve +10 iyileşme.',
    speedMult: 1.0, hpMult: 0.98, dmgMult: 1.22, defMult: 0.9,
    range: 4.8, skillCd: 5.6, comboSpeed: 0.34,
  },
  bikaku: {
    id: 'bikaku', name: 'Bikaku', form: 'Kuyruk',
    color: 0xff5a26, emissive: 0xd9350b, hex: '#ff5a26',
    desc: 'Dengeli hız, dayanıklılık ve 360° geniş süpürme.',
    skillName: 'Kuyruk Kasırgası',
    chimeraDesc: '+%8 kritik şansı ve +%6 genel denge.',
    speedMult: 1.04, hpMult: 1.06, dmgMult: 1.06, defMult: 1.06,
    range: 5.0, skillCd: 5.1, comboSpeed: 0.35,
  },
};

const RC_BEATS = { ukaku: 'bikaku', bikaku: 'rinkaku', rinkaku: 'koukaku', koukaku: 'ukaku' };

export function getRcMultiplier(attackerRc, defenderRc, chimeraBonus = 0, defenderChimeraRc = null) {
  if (!attackerRc || !defenderRc) return { mult: 1, label: '' };
  let mult = 1;
  let label = '';
  if (RC_BEATS[attackerRc] === defenderRc) {
    mult = 1.25 + chimeraBonus;
    label = 'ÜSTÜN!';
  } else if (RC_BEATS[defenderRc] === attackerRc) {
    mult = Math.min(1, 0.8 + chimeraBonus * 0.4);
    label = 'DİRENÇLİ';
  }
  if (defenderChimeraRc && RC_BEATS[defenderChimeraRc] === attackerRc) {
    mult *= 0.88;
  }
  return { mult, label };
}

export const KAGUNE_TIERS = [
  { tier: 1, numeral: 'I', name: 'Temel Form', cost: 0, dmgMult: 1.0, rangeBonus: 0, desc: 'Doğal başlangıç Kagune formu.' },
  { tier: 2, numeral: 'II', name: 'Gelişmiş Form', cost: 160, dmgMult: 1.32, rangeBonus: 0.65, desc: 'Ek parçalar, +%32 hasar ve daha geniş menzil.' },
  { tier: 3, numeral: 'III', name: 'Uyanmış Form', cost: 420, dmgMult: 1.72, rangeBonus: 1.25, desc: 'Parlak kızıl aura, +%72 hasar ve maksimum boyut.' },
];

export const OUTFITS = {
  ghoul: [
    { id: 'night_suit', name: 'Gece Takımı', cost: 0, coat: 0x14151e, pants: 0x0d0e14, accent: 0x7c1028, trim: 0x3b4254, desc: 'Siyah dar kesim dövüş tulumu ve koyu kızıl yakalık.' },
    { id: 'anteiku_waiter', name: 'Anteiku Yeleği', cost: 110, coat: 0x1d1c22, pants: 0x121218, accent: 0xf0ece6, trim: 0xffae34, desc: 'Klasik beyaz gömlek, koyu yelek ve bel önlüğü.' },
    { id: 'ward_drifter', name: 'Bölge Gezgini', cost: 210, coat: 0x1b202e, pants: 0x111520, accent: 0xff2549, trim: 0x64748b, desc: 'Yüksek yakalı yırtmaçlı gece trençkotu ve şerit detayları.' },
    { id: 'aogiri_cloak', name: 'Aogiri Pelerini', cost: 340, coat: 0x2a0b15, pants: 0x12070c, accent: 0xd90429, trim: 0xffb703, desc: 'Kızıl astarlı, altın kenarlı yüksek yaka elit pelerin.' },
  ],
  ccg: [
    { id: 'std_trench', name: 'Standart Trençkot', cost: 0, coat: 0xdce4ee, pants: 0x1c2331, accent: 0x1f3652, trim: 0x2fd6ff, desc: 'İkonik beyaz-gümüş CCG dedektif trençkotu ve kravat.' },
    { id: 'tac_vest', name: 'Taktik Yelek', cost: 110, coat: 0x253345, pants: 0x141b26, accent: 0x38bdf8, trim: 0x94a3b8, desc: 'Baskın timi zırhlı yeleği, omuz telsizi ve koyu pantolon.' },
    { id: 'special_coat', name: 'Özel Sınıf Palto', cost: 220, coat: 0xf1f5f9, pants: 0x182030, accent: 0x0f2544, trim: 0xffb703, desc: 'Altın apoletli ve neon camgöbeği dikişli uzun komutan paltosu.' },
    { id: 'night_ops', name: 'Gece Operasyonu', cost: 340, coat: 0x131926, pants: 0x0b0f18, accent: 0x00f5d4, trim: 0x38bdf8, desc: 'Siyah gizli görev kaplamalı zırhlı CCG ceketi.' },
  ],
};

export const HAIR_STYLES = [
  { id: 'spiky', name: 'Dikenli Katman' },
  { id: 'swept', name: 'Yan Taralı' },
  { id: 'bob', name: 'Küt & Kahkül' },
  { id: 'slick', name: 'Geriye Yatık' },
];

export const HAIR_COLORS = [
  { id: 'white', name: 'Kar Beyazı', hex: '#eef3fa', val: 0xeef3fa },
  { id: 'black', name: 'Gece Siyahı', hex: '#191d28', val: 0x191d28 },
  { id: 'crimson', name: 'Kızıl', hex: '#9e1938', val: 0x9e1938 },
  { id: 'indigo', name: 'Gece Mavisi', hex: '#28365c', val: 0x28365c },
  { id: 'silver', name: 'Gümüş Gri', hex: '#9aa8bd', val: 0x9aa8bd },
  { id: 'violet', name: 'Mor', hex: '#5f2d7a', val: 0x5f2d7a },
];

export const ARMOR_COLOR_PRESETS = [
  { id: 'porcelain', name: 'Porselen', hex: '#f2f5fa', val: 0xf2f5fa },
  { id: 'obsidian', name: 'Obsidyen', hex: '#1c202e', val: 0x1c202e },
  { id: 'glacier', name: 'Buzul', hex: '#c4d8f2', val: 0xc4d8f2 },
  { id: 'blood_chitin', name: 'Kan Kitini', hex: '#3b1120', val: 0x3b1120 },
  { id: 'gold_dawn', name: 'Altın Şafak', hex: '#d8c088', val: 0xd8c088 },
  { id: 'night_violet', name: 'Gece Moru', hex: '#2b1c3d', val: 0x2b1c3d },
];

export const ENERGY_COLOR_PRESETS = [
  { id: 'crimson', name: 'Kızıl', hex: '#ff1e42', val: 0xff1e42 },
  { id: 'cyan', name: 'Siyan', hex: '#38e8ff', val: 0x38e8ff },
  { id: 'amber', name: 'Kehribar', hex: '#ffb703', val: 0xffb703 },
  { id: 'purple', name: 'Mor', hex: '#a855f7', val: 0xa855f7 },
  { id: 'emerald', name: 'Zümrüt', hex: '#2ee59d', val: 0x2ee59d },
  { id: 'plasma_pink', name: 'Plazma Pembe', hex: '#ff4d9e', val: 0xff4d9e },
];

export const COLOR_COMBOS = [
  { id: 'arata_classic', name: 'Arata Klasik', primary: 0xf2f5fa, energy: 0xff1e42 },
  { id: 'dark_knight', name: 'Karanlık Şövalye', primary: 0x1c202e, energy: 0xa855f7 },
  { id: 'gold_special', name: 'Altın Özel Sınıf', primary: 0xd8c088, energy: 0xffb703 },
  { id: 'frost_aegis', name: 'Buzul Aegis', primary: 0xc4d8f2, energy: 0x38e8ff },
  { id: 'kakuja_flame', name: 'Kakuja Alev', primary: 0x3b1120, energy: 0xff1e42 },
];

export const MASKS = [
  { id: 'band', name: 'Dikişsiz Siyah', cost: 0, bonusHp: 0, speedBonus: 0, color: 0x161820, accent: 0x4b5568, desc: 'Standart göz bandı ve koyu yüz maskesi.' },
  { id: 'zipper', name: 'Dişli Fermuar', cost: 90, bonusHp: 25, speedBonus: 0, color: 0x101116, accent: 0xe2e8f0, desc: 'Gümüş diş detaylı ikonik yarım maske (+25 Can).' },
  { id: 'rabbit', name: 'Sessiz Tavşan', cost: 135, bonusHp: 35, speedBonus: 0.04, color: 0xf4f1f8, accent: 0xff4d8d, desc: 'Çift kulaklı çevik maske (+35 Can, +%4 Hız).' },
  { id: 'crow', name: 'Beyaz Kuzgun', cost: 180, bonusHp: 50, speedBonus: 0, color: 0xeaf0f8, accent: 0xff2549, desc: 'Keskin gagalı porselen maske (+50 Can).' },
  { id: 'oni', name: 'Kızıl Oni', cost: 290, bonusHp: 80, speedBonus: 0, color: 0x240b12, accent: 0xff3b5c, desc: 'Boynuzlu karanlık maske (+80 Can).' },
  { id: 'phantom', name: 'Porselen Hayalet', cost: 160, bonusHp: 45, speedBonus: 0.03, color: 0xf4f6fb, accent: 0xff1e42, desc: 'Kızıl damarlı porselen hayalet maskesi (+45 Can, +%3 Hız).' },
  { id: 'centipede', name: 'Kırkayak Çenesi', cost: 390, bonusHp: 105, speedBonus: 0.03, color: 0x1a080e, accent: 0xff1e42, desc: 'Kırık kitin zırhlı maske (+105 Can, +%3 Hız).' },
];

export const QUINQUE_MODS = [
  { id: 'none', name: 'Modülsüz', cost: 0, color: null, hex: '#9aa7bd', desc: 'Standart RC çekirdeği.' },
  { id: 'crc', name: 'CRc Yanığı', cost: 130, color: 0x2ee59d, hex: '#2ee59d', desc: 'Vuruşlar 3 sn boyunca yeşil CRc hasarı verir.' },
  { id: 'bleed', name: 'Kanama', cost: 140, color: 0xff2549, hex: '#ff2549', desc: 'Vuruşlar 3 sn derin kızıl kanama bırakır.' },
  { id: 'crit', name: 'Kritik', cost: 170, color: 0xffd166, hex: '#ffd166', desc: '+%18 kritik vuruş şansı (1.55x hasar).' },
  { id: 'haste', name: 'Hız', cost: 160, color: 0x2fd6ff, hex: '#2fd6ff', desc: 'Saldırı bekleme süresini %14 azaltır.' },
];

export const QUINQUE_MOD_MAP = Object.fromEntries(QUINQUE_MODS.map((m) => [m.id, m]));

// 10 Quinque (6'sı çift modlu)
export const QUINQUES = [
  {
    id: 'demir_dis', name: 'Demir Diş', rc: 'bikaku', dual: false, rarity: 1,
    cost: { budget: 0, kakuhou: {} }, baseDmg: 24, skillName: 'Çelik Kesik', skillCd: 4.8, color: 0x38d9ff,
    desc: 'CCG standart üretimi, dengeli tek elli Bikaku kılıcı.',
    modes: [{ id: 'blade', name: 'Kılıç', dmgMult: 1, range: 4.2, ranged: false, defBonus: 0, speed: 0.34 }],
  },
  {
    id: 'buz_ignesi', name: 'Buz İğnesi', rc: 'ukaku', dual: true, rarity: 1,
    cost: { budget: 85, kakuhou: { ukaku: 2 } }, baseDmg: 23, skillName: 'Buzul Yaylımı', skillCd: 4.8, color: 0x74f2ff,
    desc: 'Çift modlu Ukaku: Yakında hançer, uzakta kristal tüfeği.',
    modes: [
      { id: 'dagger', name: 'Hançer', dmgMult: 0.96, range: 3.7, ranged: false, defBonus: 0, speed: 0.25 },
      { id: 'rifle', name: 'Tüfek', dmgMult: 0.9, range: 21, ranged: true, defBonus: 0, speed: 0.33 },
    ],
  },
  {
    id: 'kale_mizragi', name: 'Kale Mızrağı', rc: 'koukaku', dual: true, rarity: 1,
    cost: { budget: 120, kakuhou: { koukaku: 2 } }, baseDmg: 30, skillName: 'Siper Patlaması', skillCd: 5.8, color: 0x5c9eff,
    desc: 'Çift modlu Koukaku: Delici mızrak veya %42 hasar azaltan kalkan.',
    modes: [
      { id: 'lance', name: 'Mızrak', dmgMult: 1.2, range: 5.0, ranged: false, defBonus: 0.1, speed: 0.41 },
      { id: 'shield', name: 'Kalkan', dmgMult: 0.85, range: 3.9, ranged: false, defBonus: 0.42, speed: 0.38 },
    ],
  },
  {
    id: 'kizil_kirbac', name: 'Kızıl Kırbaç', rc: 'rinkaku', dual: false, rarity: 2,
    cost: { budget: 150, kakuhou: { rinkaku: 2 } }, baseDmg: 33, skillName: 'Parçalayan Yay', skillCd: 5.2, color: 0xff477e,
    desc: 'Esnek parçalı Rinkaku kılıcı; uzun menzil ve yüksek hasar.',
    modes: [{ id: 'whip', name: 'Kamçı', dmgMult: 1.14, range: 5.4, ranged: false, defBonus: 0, speed: 0.36 }],
  },
  {
    id: 'gumus_tirpan', name: 'Gümüş Tırpan', rc: 'bikaku', dual: true, rarity: 2,
    cost: { budget: 195, kakuhou: { bikaku: 2, rinkaku: 1 } }, baseDmg: 35, skillName: 'Ay Orağı', skillCd: 5.0, color: 0xe2e8f0,
    desc: 'Çift modlu Bikaku: Geniş tırpan veya uzun menzilli zincir kamçı.',
    modes: [
      { id: 'scythe', name: 'Tırpan', dmgMult: 1.16, range: 5.1, ranged: false, defBonus: 0.05, speed: 0.37 },
      { id: 'whip', name: 'Zincir', dmgMult: 0.96, range: 6.4, ranged: false, defBonus: 0, speed: 0.32 },
    ],
  },
  {
    id: 'firtina_yarigi', name: 'Fırtına Yarığı', rc: 'ukaku', dual: false, rarity: 2,
    cost: { budget: 250, kakuhou: { ukaku: 3, bikaku: 1 } }, baseDmg: 36, skillName: 'Yıldırım Fırtınası', skillCd: 5.0, color: 0xb185ff,
    desc: 'Yüksek hızlı asimetrik çift bıçak ve menzilli enerji salvosu.',
    modes: [{ id: 'twin', name: 'Çift Bıçak', dmgMult: 1.15, range: 4.3, ranged: false, defBonus: 0.05, speed: 0.26 }],
  },
  {
    id: 'baykus_kiyici', name: 'Baykuş Kıyıcı', rc: 'koukaku', dual: false, rarity: 3,
    cost: { budget: 350, kakuhou: { koukaku: 2, rinkaku: 2 } }, baseDmg: 46, skillName: 'Gök Gürültüsü', skillCd: 6.0, color: 0xffb703,
    desc: 'Özel sınıf ağır Quinque; zırh delen devasa şok dalgaları yaratır.',
    modes: [{ id: 'greatsword', name: 'Büyük Kılıç', dmgMult: 1.32, range: 5.6, ranged: false, defBonus: 0.16, speed: 0.45 }],
  },
  {
    id: 'aegis_isik', name: 'Aegis Işık', rc: 'koukaku', dual: true, rarity: 3,
    cost: { budget: 430, kakuhou: { koukaku: 3, ukaku: 2 } }, baseDmg: 48, skillName: 'Sütun Mızrağı', skillCd: 5.6, color: 0x00f5d4,
    desc: 'Prototip çift modlu özel Quinque: Foton kargı veya holografik kalkan.',
    modes: [
      { id: 'lance', name: 'Foton Kargı', dmgMult: 1.34, range: 5.8, ranged: false, defBonus: 0.15, speed: 0.4 },
      { id: 'shield', name: 'Enerji Kalkanı', dmgMult: 0.94, range: 4.2, ranged: false, defBonus: 0.5, speed: 0.36 },
    ],
  },
  {
    id: 'narukami', name: 'Narukami', rc: 'ukaku', dual: true, rarity: 3,
    cost: { budget: 290, kakuhou: { ukaku: 2, rinkaku: 2 } }, baseDmg: 42, skillName: 'Rezonans Yarığı', skillCd: 5.4, color: 0xff1e42,
    desc: 'Özel sınıf çift modlu Ukaku Quinque: Keskin kılıç veya yüksek voltajlı yıldırım atışı.',
    modes: [
      { id: 'sword', name: 'Kılıç', dmgMult: 1.24, range: 5.2, ranged: false, defBonus: 0.08, speed: 0.30 },
      { id: 'lightning', name: 'Yıldırım', dmgMult: 1.05, range: 22, ranged: true, defBonus: 0.02, speed: 0.34 },
    ],
  },
  {
    id: 'kajiri', name: 'Kajiri', rc: 'ukaku', dual: true, rarity: 2,
    cost: { budget: 230, kakuhou: { ukaku: 3 } }, baseDmg: 34, skillName: 'Geri Sekme / Şok Pedi', skillCd: 4.4, color: 0x38e8ff,
    desc: 'Kolu saran döner matkap biçimli Ukaku Quinque: 3 kümeli parça dalgası, geri sekmeli yaylım ve patlatılabilir Şok Pedi.',
    modes: [
      { id: 'barrage', name: 'Yaylım', dmgMult: 0.92, range: 24, ranged: true, defBonus: 0, speed: 0.34 },
      { id: 'shock', name: 'Şok Pedi', dmgMult: 0.92, range: 24, ranged: true, defBonus: 0, speed: 0.34 },
    ],
  },
];

export const QUINQUE_MAP = Object.fromEntries(QUINQUES.map((q) => [q.id, q]));

export function getQuinqueUpgradeCost(currentLvl) {
  if (currentLvl >= 5) return null;
  return 35 + currentLvl * 28; // v3.0: 63, 91, 119, 147
}

export const GHOUL_UPGRADES = [
  { id: 'rcVitality', name: 'Hücresel Dayanıklılık', max: 5, baseCost: 55, step: 45, desc: 'Maksimum canı +28 artırır.' },
  { id: 'rcRegen', name: 'Hızlı Yenilenme', max: 4, baseCost: 65, step: 50, desc: 'RC iyileşme miktarını +14 artırır.' },
  { id: 'kakujaCtrl', name: 'Kakuja Hakimiyeti', max: 4, baseCost: 85, step: 65, desc: 'Kakuja kontrol tüketimini %16 azaltır ve hasarı artırır.' },
  { id: 'kakujaForm', name: 'Tam Kakuja Uyanışı', max: 1, baseCost: 380, step: 0, req: { id: 'kakujaCtrl', min: 2 }, desc: 'Tam Kakuja zırhını açar: kırkayak halesi, 6 dokunaç, +%30 hasar.' },
  { id: 'chimera', name: 'Chimera Rezonansı', max: 3, baseCost: 110, step: 80, desc: 'İkincil RC yuvasını açar, üstünlük hasarını +%10 ve genel hasarı +%6 artırır.' },
];

export const CCG_UPGRADES = [
  { id: 'ccgArmor', name: 'Taktik Yelek', max: 5, baseCost: 50, step: 40, desc: 'Maksimum canı +28 artırır.' },
  { id: 'ccgMedkit', name: 'İlk Yardım Çantası', max: 2, baseCost: 80, step: 80, desc: 'Maksimum ilk yardım sayısını +1 artırır.' },
  { id: 'arataTune', name: 'Arata Stabilizatörü', max: 4, baseCost: 85, step: 60, desc: 'Arata can emilimini %16 azaltır ve hasarı artırır.' },
  { id: 'arataMk2', name: 'Arata II Prototipi', max: 1, baseCost: 380, step: 0, req: { id: 'arataTune', min: 2 }, desc: 'Arata II zırhını açar: boynuzlu vizör, çift neon şerit, +%28 hasar.' },
];

export const THREAT_RANKS = [
  { rank: 'C', min: 0, discount: 0 },
  { rank: 'B', min: 4, discount: 0.05 },
  { rank: 'A', min: 10, discount: 0.1 },
  { rank: 'S', min: 18, discount: 0.15 },
  { rank: 'SS', min: 28, discount: 0.2 },
  { rank: 'SSS', min: 42, discount: 0.25 },
];

export function getThreatRank(score) {
  let cur = THREAT_RANKS[0];
  for (const t of THREAT_RANKS) {
    if (score >= t.min) cur = t;
  }
  return cur;
}

export const SECTORS = [
  { id: 'plaza', name: 'Merkez Yağmur Meydanı', x: 0, z: 0, radius: 14, reward: { rc: 160, budget: 180, xp: 140 }, bonusDesc: 'Tüm mağaza/geliştirmelerde +%5 indirim' },
  { id: 'depot', name: 'Doğu Depo Meydanı', x: 52, z: 50, radius: 14, reward: { rc: 160, budget: 180, xp: 140 }, bonusDesc: 'Tüm mağaza/geliştirmelerde +%5 indirim' },
  { id: 'alleys', name: 'Eski Ara Sokaklar', x: -56, z: -56, radius: 14, reward: { rc: 160, budget: 180, xp: 140 }, bonusDesc: 'Tüm mağaza/geliştirmelerde +%5 indirim' },
  { id: 'northRoad', name: 'Kuzey Bulvarı', x: 0, z: -48, radius: 14, reward: { rc: 160, budget: 180, xp: 140 }, bonusDesc: 'Tüm mağaza/geliştirmelerde +%5 indirim' },
];

export const PERKS = [
  { id: 'avci', name: 'Avcı İçgüdüsü', tag: 'SALDIRI', desc: '+%12 kritik vuruş şansı ve +%10 genel saldırı hasarı.' },
  { id: 'kirici', name: 'Zırh Kırıcı', tag: 'DURUŞ', desc: '+%40 duruş (poise) hasarı ve Ağır Darbe hasarı +%20.' },
  { id: 'refleks', name: 'Keskin Refleks', tag: 'SAVUNMA', desc: 'Savuşturma ve Mükemmel Kaçış penceresi +%28, bekleme -%18.' },
  { id: 'sifon', name: 'Hücresel Sifon', tag: 'CAN', desc: 'Bitirici vuruş +%28 can yeniler; her yenilen düşman +10 can verir.' },
  { id: 'rezonans', name: 'Aşırı Akım', tag: 'REZONANS', desc: '+%35 daha hızlı Rezonans dolumu ve Aşırı Rezonans +2 sn uzun sürer.' },
  { id: 'zirhci', name: 'Çelik Sinir', tag: 'DAYANIKLILIK', desc: '+%12 hasar azaltma ve Arata/Kakuja kaynak tüketimi -%25.' },
];

export const ACHIEVEMENTS = [
  { id: 'first_kill', name: 'İlk Av', desc: 'İlk düşmanını alt et.', reward: 60 },
  { id: 'perfect_dodge', name: 'Mükemmel Refleks', desc: 'İlk Mükemmel Kaçışını yap.', reward: 80 },
  { id: 'parry_master', name: 'Usta Savuşturucu', desc: 'Toplam 5 saldırıyı başarıyla savuştur.', reward: 150 },
  { id: 'guard_breaker', name: 'Duruş Kırıcı', desc: 'Bir boss üzerinde Bitirici saldırı uygula.', reward: 160 },
  { id: 'combo_25', name: 'Durdurulamaz', desc: '25x komboya ulaş.', reward: 180 },
  { id: 'awakening', name: 'Uyanış', desc: 'Tam Kakuja veya Arata II formunu aç.', reward: 220 },
  { id: 'act2_hero', name: '2. Perde Kahramanı', desc: '10 bölümlük ana hikâyeyi tamamla.', reward: 400 },
  { id: 'tower_5', name: 'Kızıl Kule: 5. Dalga', desc: 'Kızıl Kule modunda 5. dalgaya ulaş.', reward: 220 },
  { id: 'collector', name: 'Koleksiyoncu', desc: '4 maske/kıyafet veya 4 Quinque edin.', reward: 200 },
  { id: 'raid_defender', name: 'Baskın Savunucusu', desc: 'Bir dinamik bölge baskınını kazan.', reward: 200 },
  { id: 'shadow_hunter', name: 'Gölge Avcısı', desc: 'Gizli [SSS] Tek Gözlü Gölge boss\'unu yen.', reward: 450 },
  { id: 'vandal', name: 'Sokak Kırıcısı', desc: '8 kırılabilir sokak kasasını parçala.', reward: 90 },
  { id: 'sector_master', name: '20. Bölge Hâkimi', desc: 'Tüm 4 kontrol bölgesini ele geçir.', reward: 350 },
];

// Boss tanımları (Act 1 + Act 2, silah & kıyafet eşleşmeleri v3.0'da tam!)
export const BOSS_DEFS = {
  takahashi: {
    id: 'takahashi', name: 'Dedektif Takahashi', title: 'Gümüş Tırpan',
    rank: 'A', faction: 'ccg', rc: 'bikaku', zone: 'surface',
    weaponId: 'gumus_tirpan', weaponMode: 0, outfitId: 'tac_vest', hairStyle: 'slick', hairColor: 0x9aa8bd, armorTier: 1,
    hp: 1650, dmg: 25, speed: 5.5, scale: 1.24, x: 0, z: -48, poise: 120,
    rewardRc: 260, rewardBudget: 0, xp: 240,
  },
  morimoto: {
    id: 'morimoto', name: 'Özel Sınıf Morimoto', title: 'Demir Azrail',
    rank: 'SS', faction: 'ccg', rc: 'koukaku', zone: 'surface',
    weaponId: 'baykus_kiyici', weaponMode: 0, outfitId: 'special_coat', hairStyle: 'swept', hairColor: 0xdbe4f0, armorTier: 2, arata: true,
    hp: 5400, dmg: 36, speed: 6.1, scale: 1.38, x: 24, z: -18, poise: 190,
    rewardRc: 580, rewardBudget: 0, xp: 520,
  },
  sirtlan: {
    id: 'sirtlan', name: 'Kızıl Sırtlan', title: 'Depo Avcısı',
    rank: 'A', faction: 'ghoul', rc: 'bikaku', zone: 'surface',
    outfitId: 'ward_drifter', maskId: 'zipper', hairStyle: 'spiky', hairColor: 0x9e1938, armorTier: 1,
    hp: 1750, dmg: 27, speed: 6.0, scale: 1.24, x: 52, z: 50, poise: 120,
    rewardRc: 0, rewardBudget: 300, xp: 250,
  },
  kuzgun: {
    id: 'kuzgun', name: 'Siyah Kuzgun', title: 'Yarım Kakuja',
    rank: 'SS', faction: 'ghoul', rc: 'rinkaku', zone: 'surface',
    outfitId: 'aogiri_cloak', maskId: 'crow', hairStyle: 'swept', hairColor: 0x151822, armorTier: 1, kakuja: true,
    hp: 6200, dmg: 38, speed: 6.3, scale: 1.4, x: 0, z: 14, poise: 190,
    rewardRc: 0, rewardBudget: 620, xp: 540,
  },
  golge: {
    id: 'golge', name: 'Tek Gözlü Gölge', title: 'Gizli Tehdit',
    rank: 'SSS', faction: 'ghoul', rc: 'rinkaku', zone: 'surface',
    outfitId: 'aogiri_cloak', maskId: 'oni', hairStyle: 'spiky', hairColor: 0xf4f7fb, armorTier: 2, kakuja: true,
    hp: 9800, dmg: 45, speed: 6.7, scale: 1.52, x: 0, z: -14, poise: 240,
    rewardRc: 950, rewardBudget: 950, xp: 850,
  },
  // Act 2 — Yeraltı Metro / Aogiri Deposu
  ikizler: {
    id: 'ikizler', name: 'Aogiri İkizleri', title: 'İkili Bıçak',
    rank: 'S', faction: 'ghoul', rc: 'rinkaku', zone: 'metro',
    outfitId: 'night_suit', maskId: 'rabbit', hairStyle: 'bob', hairColor: 0xeef3fa, armorTier: 1,
    hp: 3800, dmg: 32, speed: 6.5, scale: 1.28, x: 14, z: -2, poise: 150,
    rewardRc: 440, rewardBudget: 480, xp: 400,
  },
  kirkayak: {
    id: 'kirkayak', name: 'Kırmızı Kırkayak', title: 'Metro Kabusu',
    rank: 'SS', faction: 'ghoul', rc: 'rinkaku', zone: 'metro',
    outfitId: 'aogiri_cloak', maskId: 'centipede', hairStyle: 'spiky', hairColor: 0xffffff, armorTier: 2, kakuja: true,
    hp: 7800, dmg: 41, speed: 6.6, scale: 1.44, x: 18, z: 0, poise: 210,
    rewardRc: 680, rewardBudget: 740, xp: 620,
  },
  baykus_proto: {
    id: 'baykus_proto', name: 'Baykuş Prototipi', title: 'Aogiri Zirvesi',
    rank: 'SSS', faction: 'ghoul', rc: 'ukaku', zone: 'metro',
    outfitId: 'aogiri_cloak', maskId: 'oni', hairStyle: 'swept', hairColor: 0x2a1428, armorTier: 2, kakuja: true,
    hp: 10500, dmg: 46, speed: 6.7, scale: 1.56, x: 20, z: 0, poise: 250,
    rewardRc: 1050, rewardBudget: 1150, xp: 920,
  },
  // Ghoul Act 2 CCG rakibi
  demir_komutan: {
    id: 'demir_komutan', name: 'Başkomutan Ren', title: 'Arata II Süvarisi',
    rank: 'SS', faction: 'ccg', rc: 'koukaku', zone: 'metro',
    weaponId: 'aegis_isik', weaponMode: 0, outfitId: 'night_ops', hairStyle: 'slick', hairColor: 0x191d28, armorTier: 2, arata: true,
    hp: 7400, dmg: 40, speed: 6.4, scale: 1.44, x: 18, z: 0, poise: 210,
    rewardRc: 700, rewardBudget: 0, xp: 640,
  },
};

export const MAIN_QUESTS = {
  ghoul: [
    {
      id: 'g1', title: 'Gölgeye Hoş Geldin', desc: "Anteiku'ya gidip Müdür Kenji ile konuş.",
      type: 'talk', target: 'anteiku', rewardRc: 60, xp: 60,
      dialogue: {
        speaker: 'Müdür Kenji', role: 'Anteiku', initial: 'K',
        lines: [
          'Bu yağmurlu gecede 20. Bölge yeniden huzursuz. CCG devriyeleri kalkanlı birliklerle ana caddeyi sıkılaştırdı.',
          'Açlığını kontrol altında tut; ihtiyaç duyduğunda Anteiku kahvesi ve sığınak seni bekler.',
          'İpucu: Altın parıltılı saldırıları SAVUŞ ile kır, kırmızı saldırılardan ATIL ile kaçın. SALDIR tuşuna basılı tutarsan kalkan kıran Ağır Darbe vurursun!',
        ],
        choices: [
          { label: 'Sivilleri koruyup Anteiku\'yu savunacağım.', effect: 'morality', value: 2, reply: 'Müdür Kenji başını salladı: "Barışı seçenler bu bölgenin umududur." (+2 Koruyucu)' },
          { label: 'Yoluma çıkan her tehdidi ezerim.', effect: 'rc', value: 50, reply: 'Müdür Kenji iç çekti: "Öfke güç verir ama bedeli ağırdır." (+50 RC, -2 Ahlak)', secondEffect: { effect: 'morality', value: -2 } },
        ],
      },
    },
    { id: 'g2', title: 'İlk Av', desc: '20. Bölge sokaklarında 3 düşmanı alt et.', type: 'kill', count: 3, rewardRc: 180, xp: 120, dialogue: null },
    {
      id: 'g3', title: 'Uyanan Güç', desc: "Anteiku'da Kagune'ni Evre II'ye geliştir.",
      type: 'evolve', targetTier: 2, rewardRc: 120, xp: 140,
      dialogue: {
        speaker: 'Müdür Kenji', role: 'Anteiku', initial: 'K',
        lines: [
          'RC akışın güçlendi. Kuzey Bulvarı\'nda "Gümüş Tırpan" lakaplı Dedektif Takahashi görüldü.',
          'Duruş çubuğunu savuşturma ve ağır darbelerle kırarsan tek hamlede Bitirici vurabilirsin.',
        ],
        choices: [
          { label: 'Kontrollü savaşacağım; dikkat çekmeyeceğim.', effect: 'morality', value: 2, reply: 'Müdür Kenji: "Disiplin seni ayakta tutacak." (+2 Koruyucu)' },
          { label: 'Takahashi\'yi doğrudan ben kışkırtacağım.', effect: 'threat', value: 3, reply: 'Müdür Kenji: "Cesursun... CCG artık adını bilecek." (+3 Tehdit, +65 RC)', secondEffect: { effect: 'rc', value: 65 } },
        ],
      },
    },
    {
      id: 'g4', title: 'Gümüş Tırpan', desc: 'Kuzey Bulvarı\'ndaki Dedektif Takahashi [A] ile yüzleş.',
      type: 'boss', bossId: 'takahashi', rewardRc: 200, xp: 220,
      dialogue: {
        speaker: 'Barista Hana', role: 'Anteiku', initial: 'H',
        lines: [
          'Takahashi geri çekildi ama şube alarma geçti! Özel Sınıf Morimoto, Arata Zırhı\'yla dışarı çıktı.',
          'Zorlanırsan ORTAK tuşuna basıp beni yardıma çağırabilirsin. Hazır olunca yüzleş!',
        ],
      },
    },
    {
      id: 'g5', title: 'Kızıl Gece', desc: 'Doğu meydanındaki Özel Sınıf Morimoto [SS] boss\'unu yen.',
      type: 'boss', bossId: 'morimoto', rewardRc: 450, xp: 450,
      dialogue: {
        speaker: 'Müdür Kenji', role: 'Anteiku', initial: 'K',
        lines: [
          'Sokaklar şimdilik sustu, ama yerin altında fırtına kopuyor... Aogiri güçleri 20. Bölge Metro İstasyonu\'nu ele geçirdi.',
          '2. Perde başlıyor! Kuzeybatıdaki Metro Girişi\'ne in ve neler döndüğünü araştır.',
        ],
      },
    },
    // Act 2 (Bölüm 6-10)
    {
      id: 'g6', title: 'Yeraltına İniş', desc: '20. Bölge Metro İstasyonu\'na giriş yap.',
      type: 'enter_metro', rewardRc: 220, xp: 240,
      dialogue: {
        speaker: 'Barista Hana', role: 'Anteiku', initial: 'H',
        lines: [
          'Buradaki RC yoğunluğu inanılmaz... Rayların ucunda Aogiri İkizleri devriye geziyor!',
          'İstasyonu güvene almadan önce onları durdurmalısın.',
        ],
      },
    },
    { id: 'g7', title: 'İkili Gölge', desc: 'Metro\'daki Aogiri İkizleri [S] boss\'unu alt et.', type: 'boss', bossId: 'ikizler', rewardRc: 420, xp: 380, dialogue: null },
    { id: 'g8', title: 'Raylarda Temizlik', desc: 'Metro veya şehirde 5 düşmanı alt et.', type: 'kill', count: 5, rewardRc: 320, xp: 300, dialogue: null },
    {
      id: 'g9', title: 'Çelik Süvari', desc: 'Metro\'ya baskın yapan Başkomutan Ren [SS] boss\'unu yen.',
      type: 'boss', bossId: 'demir_komutan', rewardRc: 650, xp: 600,
      dialogue: {
        speaker: 'Müdür Kenji', role: 'Anteiku', initial: 'K',
        lines: [
          'Ren geri çekildi, ama metro deposunun en derininde kontrolden çıkmış Baykuş Prototipi uyandı!',
          'Tam Kakuja ve Chimera rezonansını tamamla; bu 20. Bölge için son sınav.',
        ],
      },
    },
    {
      id: 'g10', title: 'Kızıl Yağmurun Sonu', desc: 'Metro\'daki Baykuş Prototipi [SSS] boss\'unu alt et.',
      type: 'boss', bossId: 'baykus_proto', rewardRc: 1000, xp: 950,
      dialogue: {
        speaker: 'Müdür Kenji', role: 'Anteiku', initial: 'K',
        lines: [
          '20. Bölge seni asla unutmayacak. Dilersen Anteiku\'dan gizli [SSS] Tek Gözlü Gölge kontratını veya Kızıl Kule\'yi deneyebilirsin!',
        ],
      },
    },
  ],
  ccg: [
    {
      id: 'c1', title: 'Görev Başında', desc: "CCG 20. Bölge Şubesi'nde Başmüfettiş Kuroda ile görüş.",
      type: 'talk', target: 'ccg', rewardBudget: 90, xp: 60,
      dialogue: {
        speaker: 'Başmüfettiş Kuroda', role: 'CCG 20. Bölge', initial: 'B',
        lines: [
          'Hoş geldin dedektif. Bu gece 20. Bölge\'de sıçrayan yüksek hızlı Ghoul\'lar dahil yoğun RC aktivitesi var.',
          'CRc gaz bombası ve duvar arkası RC Tarayıcı emrinde. Ayrıca SAVUŞ tuşuyla ağır darbeleri kırabilirsin.',
          'Üç Ghoul etkisiz hâle getir; ardından Teknisyen Sato sana yeni bir Quinque üretsin.',
        ],
        choices: [
          { label: 'Önceliğim sivillerin tahliyesi ve güvenliği.', effect: 'budget', value: 60, reply: 'Başmüfettiş Kuroda: "Örnek bir dedektif tavrı. Ek saha ödeneği onaylandı." (+60 Bütçe)' },
          { label: 'Doğrudan av bölgesine girip baskı kuracağım.', effect: 'threat', value: 3, reply: 'Başmüfettiş Kuroda: "Hızlı ve kararlı. Terfi dosyana işledim." (+3 Rütbe)' },
        ],
      },
    },
    {
      id: 'c2', title: 'Sokak Temizliği', desc: '20. Bölge\'de 3 Ghoul etkisiz hâle getir.',
      type: 'kill', count: 3, rewardBudget: 200, bonusKakuhou: { ukaku: 2, koukaku: 2 }, xp: 120, dialogue: null,
    },
    {
      id: 'c3', title: 'Yeni Teçhizat', desc: 'CCG Şubesi\'nde yeni bir Quinque üret.',
      type: 'craft', rewardBudget: 150, xp: 140,
      dialogue: {
        speaker: 'Teknisyen Sato', role: 'Quinque Laboratuvarı', initial: 'S',
        lines: [
          'Harika işçilik! Çift modlu silahla MOD tuşundan anında form değiştirebilir, Cephanelikten modül çipi takabilirsin.',
          'Doğu Depo Meydanı\'ndan acil çağrı var: A derece "Kızıl Sırtlan" devriyelerimizi kıstırmış!',
        ],
        choices: [
          { label: 'Ek mühimmat bütçesi talep ediyorum.', effect: 'budget', value: 75, reply: 'Teknisyen Sato: "Şube onayladı, iyi değerlendir!" (+75 Bütçe)' },
          { label: 'Vakit kaybetmeden hedefi tek başıma kapatırım.', effect: 'threat', value: 3, reply: 'Teknisyen Sato: "Merkez bu özgüveni seviyor. Dikkatli ol!" (+3 Rütbe)' },
        ],
      },
    },
    {
      id: 'c4', title: 'Sırtlanın İzi', desc: 'Doğu Depo Meydanı\'ndaki Kızıl Sırtlan [A] boss\'unu indir.',
      type: 'boss', bossId: 'sirtlan', rewardBudget: 260, xp: 220,
      dialogue: {
        speaker: 'Başmüfettiş Kuroda', role: 'CCG 20. Bölge', initial: 'B',
        lines: [
          'İyi iş çıkardın, ancak Merkez Yağmur Meydanı\'nda SS derece "Siyah Kuzgun" rapor edildi.',
          'Arata Zırhı ve ORTAK destek çağrısı açıldı. Bölgeyi kurtar!',
        ],
      },
    },
    {
      id: 'c5', title: 'Kuzgunun Çöküşü', desc: 'Merkez Meydan\'daki Siyah Kuzgun [SS] boss\'unu etkisiz hâle getir.',
      type: 'boss', bossId: 'kuzgun', rewardBudget: 540, xp: 450,
      dialogue: {
        speaker: 'Başmüfettiş Kuroda', role: 'CCG 20. Bölge', initial: 'B',
        lines: [
          'Tebrikler dedektif! Fakat sensörlerimiz 20. Bölge Metro İstasyonu\'nda devasa bir Aogiri sığınağı tespit etti.',
          '2. Perde başlıyor! Kuzeybatıdaki Metro Girişi\'ne in ve operasyonu başlat.',
        ],
      },
    },
    // Act 2 (Bölüm 6-10)
    {
      id: 'c6', title: 'Yeraltı Operasyonu', desc: '20. Bölge Metro İstasyonu\'na giriş yap.',
      type: 'enter_metro', rewardBudget: 260, xp: 240,
      dialogue: {
        speaker: 'Teknisyen Sato', role: 'Telsiz', initial: 'S',
        lines: [
          'İçerideki RC seviyesi kritik! Önce Aogiri İkizleri [S] hedefini etkisiz hâle getir.',
        ],
      },
    },
    { id: 'c7', title: 'İkizlerin Sonu', desc: 'Metro\'daki Aogiri İkizleri [S] boss\'unu indir.', type: 'boss', bossId: 'ikizler', rewardBudget: 480, xp: 380, dialogue: null },
    { id: 'c8', title: 'Tünel Tarama', desc: 'Metro veya şehirde 5 Ghoul etkisiz hâle getir.', type: 'kill', count: 5, rewardBudget: 360, xp: 300, dialogue: null },
    {
      id: 'c9', title: 'Kırmızı Kırkayak', desc: 'Metro\'daki Kırmızı Kırkayak [SS] boss\'unu imha et.',
      type: 'boss', bossId: 'kirkayak', rewardBudget: 740, xp: 600,
      dialogue: {
        speaker: 'Başmüfettiş Kuroda', role: 'CCG 20. Bölge', initial: 'B',
        lines: [
          'Son hedef: [SSS] Baykuş Prototipi! Arata II zırhını ve en güçlü Quinque modülünü hazırla!',
        ],
      },
    },
    {
      id: 'c10', title: 'Şafak Operasyonu', desc: 'Metro\'daki Baykuş Prototipi [SSS] boss\'unu imha et.',
      type: 'boss', bossId: 'baykus_proto', rewardBudget: 1200, xp: 950,
      dialogue: {
        speaker: 'Başmüfettiş Kuroda', role: 'CCG 20. Bölge', initial: 'B',
        lines: [
          '20. Bölge güvende! Şimdi Şube\'den [SSS] Tek Gözlü Gölge emrini alabilir veya Kızıl Kule\'de rekor kırabilirsin.',
        ],
      },
    },
  ],
};

export const BOUNTIES = {
  ghoul: [
    { id: 'bg_patrol', name: 'Gece Devriyesi', desc: '4 düşman alt et.', type: 'kill', count: 4, rewardRc: 190, xp: 150 },
    { id: 'bg_takahashi', name: 'Gümüş Tırpan Avı', desc: 'Dedektif Takahashi [A] boss\'unu yen.', type: 'boss', bossId: 'takahashi', rewardRc: 300, xp: 260 },
    { id: 'bg_morimoto', name: 'Demir Azrail Meydan Okuması', desc: 'Özel Sınıf Morimoto [SS] boss\'unu yen.', type: 'boss', bossId: 'morimoto', rewardRc: 580, xp: 480 },
    { id: 'bg_ren', name: 'Metro Süvarisi', desc: 'Başkomutan Ren [SS] boss\'unu yen.', type: 'boss', bossId: 'demir_komutan', rewardRc: 680, xp: 580, act2: true },
    { id: 'bg_golge', name: '[SSS] Tek Gözlü Gölge', desc: 'Merkez Meydan\'daki gizli SSS boss\'u alt et.', type: 'boss', bossId: 'golge', rewardRc: 950, xp: 850, secret: true },
  ],
  ccg: [
    { id: 'bc_patrol', name: 'Temizlik Operasyonu', desc: '4 Ghoul etkisiz hâle getir.', type: 'kill', count: 4, rewardBudget: 240, xp: 150 },
    { id: 'bc_sirtlan', name: 'Sırtlan Emri', desc: 'Kızıl Sırtlan [A] boss\'unu indir.', type: 'boss', bossId: 'sirtlan', rewardBudget: 350, xp: 260 },
    { id: 'bc_kuzgun', name: 'Kuzgun İmha Emri', desc: 'Siyah Kuzgun [SS] boss\'unu indir.', type: 'boss', bossId: 'kuzgun', rewardBudget: 640, xp: 480 },
    { id: 'bc_kirkayak', name: 'Kırkayak İmhası', desc: 'Kırmızı Kırkayak [SS] boss\'unu indir.', type: 'boss', bossId: 'kirkayak', rewardBudget: 760, xp: 580, act2: true },
    { id: 'bc_golge', name: '[SSS] Tek Gözlü Gölge', desc: 'Merkez Meydan\'daki gizli SSS boss\'u imha et.', type: 'boss', bossId: 'golge', rewardBudget: 1100, xp: 850, secret: true },
  ],
};

export const GRAPHICS_PRESETS = {
  low: { dpr: 1.0, shadows: false, shadowSize: 512, rainCount: 380, ripples: false, fogDensity: 0.0095, outlines: false },
  medium: { dpr: 1.35, shadows: true, shadowSize: 1024, rainCount: 850, ripples: true, fogDensity: 0.0082, outlines: true },
  high: { dpr: 1.75, shadows: true, shadowSize: 2048, rainCount: 1500, ripples: true, fogDensity: 0.0072, outlines: true },
};

export const DEFAULT_SETTINGS = {
  graphics: 'medium',
  sensitivity: 1.0,
  volume: 0.7,
  music: true,
  btnSize: 'md',
  softAim: true,
  haptics: true,
  touchLayout: {},
};
