import * as THREE from '../three.js';
import { OUTFITS, QUINQUE_MAP } from '../config.js';
import { createToonMaterial, createOutfitTexture, createFaceTexture } from '../world/Textures.js';
import { boxGeo, taperBoxGeo, cylGeo, coneGeo, circleGeo, planeGeo, sharedMat, disposeSubtree } from './GeometryCache.js';
import {
  buildKaguneMesh,
  animateKagune,
  buildBriefcaseMesh,
  buildQuinqueMesh,
  animateQuinque,
  buildMaskMesh,
  buildArmorMesh,
} from './KaguneQuinque.js';

function getOutlineMat() {
  return sharedMat('outline_black', () => new THREE.MeshBasicMaterial({ color: 0x05060a, side: THREE.BackSide }));
}

export class CharacterRig {
  constructor(opts = {}) {
    this.faction = opts.faction || 'ghoul';
    this.scale = opts.scale || 1;
    this.archetype = opts.archetype || 'normal';
    this.oneEyed = opts.oneEyed !== undefined ? opts.oneEyed : true;
    this.outfitId = opts.outfitId || (this.faction === 'ghoul' ? 'night_suit' : 'std_trench');
    this.hairStyle = opts.hairStyle || (this.faction === 'ghoul' ? 'spiky' : 'swept');
    this.hairColor = opts.hairColor ?? (this.faction === 'ghoul' ? 0xeef3fa : 0x191d28);

    this.root = new THREE.Group();
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.root.scale.setScalar(this.scale);

    this.materials = [];
    this.outlines = [];
    this.outlinesVisible = true;

    const oDef = this._resolveOutfit(this.outfitId);
    const coatHex = opts.coatColor ?? oDef.coat;
    const pantsHex = opts.pantsColor ?? oDef.pants;
    const accentHex = opts.accentColor ?? oDef.accent;
    const trimHex = oDef.trim;

    const outfitTex = createOutfitTexture(this.faction, this.outfitId, coatHex, accentHex, trimHex);
    this.coatMat = this._mat(createToonMaterial({
      color: 0xffffff,
      map: outfitTex,
      rimColor: this.faction === 'ghoul' ? 0xff2549 : 0x2fd6ff,
      rimStrength: 0.22,
    }));
    this.coatSolidMat = this._mat(createToonMaterial({ color: coatHex }));
    this.pantsMat = this._mat(createToonMaterial({ color: pantsHex }));
    this.bootMat = this._mat(createToonMaterial({ color: 0x0c0e14 }));
    this.skinMat = this._mat(createToonMaterial({ color: 0xebd0be }));
    this.hairMat = this._mat(createToonMaterial({ color: this.hairColor }));
    this.accentMat = this._mat(createToonMaterial({ color: accentHex }));
    this.trimMat = this._mat(createToonMaterial({ color: trimHex, emissive: trimHex, emissiveIntensity: 0.25 }));

    // Zemin gölgesi
    const shadow = new THREE.Mesh(
      circleGeo(0.56, 16),
      sharedMat('char_shadow', () => new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.44, depthWrite: false }))
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.04;
    this.root.add(shadow);

    // V-kesimli anime gövde
    this.torso = new THREE.Mesh(taperBoxGeo(0.58, 0.34, 0.42, 0.26, 0.7), this.coatMat);
    this.torso.position.y = 1.18;
    this.torso.castShadow = true;
    this.body.add(this.torso);
    this._addOutline(this.torso, 1.07);

    // 3 panelli hareketli palto etekleri (arka, sol, sağ)
    this.tailBack = new THREE.Group();
    this.tailBack.position.set(0, 0.86, -0.13);
    const tbMesh = new THREE.Mesh(taperBoxGeo(0.46, 0.08, 0.62, 0.06, 0.48), this.coatSolidMat);
    tbMesh.position.y = -0.24;
    this.tailBack.add(tbMesh);
    this._addOutline(tbMesh, 1.07);
    this.body.add(this.tailBack);

    this.tailLeft = new THREE.Group();
    this.tailLeft.position.set(0.2, 0.86, 0.02);
    const tlMesh = new THREE.Mesh(taperBoxGeo(0.18, 0.26, 0.22, 0.32, 0.44), this.coatSolidMat);
    tlMesh.position.y = -0.22;
    this.tailLeft.add(tlMesh);
    this._addOutline(tlMesh, 1.07);
    this.body.add(this.tailLeft);

    this.tailRight = new THREE.Group();
    this.tailRight.position.set(-0.2, 0.86, 0.02);
    const trMesh = new THREE.Mesh(taperBoxGeo(0.18, 0.26, 0.22, 0.32, 0.44), this.coatSolidMat);
    trMesh.position.y = -0.22;
    this.tailRight.add(trMesh);
    this._addOutline(trMesh, 1.07);
    this.body.add(this.tailRight);

    // Kıyafet özel silüet aksesuarları (yaka, apolet, telsiz, önlük)
    this.outfitExtras = new THREE.Group();
    this.body.add(this.outfitExtras);
    this._buildOutfitExtras();

    // Boyun
    const neck = new THREE.Mesh(cylGeo(0.085, 0.1, 0.14, 6), this.skinMat);
    neck.position.y = 1.56;
    this.body.add(neck);

    // Kafa ve anime yüz dokusu
    this.headGroup = new THREE.Group();
    this.headGroup.position.set(0, 1.76, 0);
    const head = new THREE.Mesh(taperBoxGeo(0.38, 0.38, 0.31, 0.34, 0.38), this.skinMat);
    head.castShadow = true;
    this.headGroup.add(head);
    this._addOutline(head, 1.07);

    this.faceMat = new THREE.MeshBasicMaterial({ map: createFaceTexture(this.faction, false, this.oneEyed), transparent: true });
    const facePlane = new THREE.Mesh(planeGeo(0.32, 0.32), this.faceMat);
    facePlane.position.set(0, 0, 0.186);
    this.headGroup.add(facePlane);

    // Katmanlı saç
    this.hairGroup = new THREE.Group();
    this.headGroup.add(this.hairGroup);
    this._buildHair();

    this.body.add(this.headGroup);

    // 2 segmentli mafsallı kollar (üst kol + ön kol + eldiven)
    this.rightArm = new THREE.Group();
    this.rightArm.position.set(-0.37, 1.46, 0);
    const ruMesh = new THREE.Mesh(taperBoxGeo(0.17, 0.18, 0.14, 0.15, 0.32), this.coatSolidMat);
    ruMesh.position.y = -0.16;
    ruMesh.castShadow = true;
    this.rightArm.add(ruMesh);
    this._addOutline(ruMesh, 1.09);

    this.rightForearm = new THREE.Group();
    this.rightForearm.position.set(0, -0.32, 0);
    const rfMesh = new THREE.Mesh(taperBoxGeo(0.14, 0.15, 0.12, 0.13, 0.28), this.coatSolidMat);
    rfMesh.position.y = -0.14;
    const rGlove = new THREE.Mesh(boxGeo(0.13, 0.12, 0.14), this.bootMat);
    rGlove.position.y = -0.29;
    this.rightForearm.add(rfMesh, rGlove);
    this._addOutline(rfMesh, 1.09);
    this.handSocket = new THREE.Group();
    this.handSocket.position.set(0, -0.3, 0.08);
    this.rightForearm.add(this.handSocket);
    this.rightArm.add(this.rightForearm);
    this.body.add(this.rightArm);

    this.leftArm = new THREE.Group();
    this.leftArm.position.set(0.37, 1.46, 0);
    const luMesh = new THREE.Mesh(taperBoxGeo(0.17, 0.18, 0.14, 0.15, 0.32), this.coatSolidMat);
    luMesh.position.y = -0.16;
    luMesh.castShadow = true;
    this.leftArm.add(luMesh);
    this._addOutline(luMesh, 1.09);

    this.leftForearm = new THREE.Group();
    this.leftForearm.position.set(0, -0.32, 0);
    const lfMesh = new THREE.Mesh(taperBoxGeo(0.14, 0.15, 0.12, 0.13, 0.28), this.coatSolidMat);
    lfMesh.position.y = -0.14;
    const lGlove = new THREE.Mesh(boxGeo(0.13, 0.12, 0.14), this.bootMat);
    lGlove.position.y = -0.29;
    this.leftForearm.add(lfMesh, lGlove);
    this._addOutline(lfMesh, 1.09);
    this.leftHandSocket = new THREE.Group();
    this.leftHandSocket.position.set(0, -0.3, 0.08);
    this.leftForearm.add(this.leftHandSocket);
    this.leftArm.add(this.leftForearm);
    this.body.add(this.leftArm);

    // 2 segmentli mafsallı bacaklar (uyluk + kaval + bot)
    const buildLeg = (sx) => {
      const leg = new THREE.Group();
      leg.position.set(sx * 0.14, 0.82, 0);
      const thigh = new THREE.Mesh(taperBoxGeo(0.2, 0.21, 0.16, 0.17, 0.38), this.pantsMat);
      thigh.position.y = -0.19;
      thigh.castShadow = true;
      leg.add(thigh);
      this._addOutline(thigh, 1.08);

      const shin = new THREE.Group();
      shin.position.set(0, -0.38, 0);
      const calf = new THREE.Mesh(taperBoxGeo(0.16, 0.17, 0.14, 0.15, 0.32), this.pantsMat);
      calf.position.y = -0.16;
      const boot = new THREE.Mesh(taperBoxGeo(0.16, 0.19, 0.17, 0.24, 0.14), this.bootMat);
      boot.position.set(0, -0.37, 0.03);
      shin.add(calf, boot);
      this._addOutline(calf, 1.08);
      leg.add(shin);
      this.body.add(leg);
      return { leg, shin };
    };
    const rl = buildLeg(-1);
    const ll = buildLeg(1);
    this.rightLeg = rl.leg;
    this.rightShin = rl.shin;
    this.leftLeg = ll.leg;
    this.leftShin = ll.shin;

    // Arketip aksesuarları (kalkanlı CCG vizörü, sıçrayıcı yırtık atkı)
    if (this.archetype === 'shield') {
      const visor = new THREE.Mesh(boxGeo(0.38, 0.12, 0.08), this._mat(createToonMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.7 })));
      visor.position.set(0, 0.04, 0.21);
      this.headGroup.add(visor);
    } else if (this.archetype === 'leaper') {
      const scarf = new THREE.Mesh(boxGeo(0.42, 0.12, 0.36), this.accentMat);
      scarf.position.set(0, 1.54, 0);
      const scarfTail = new THREE.Mesh(taperBoxGeo(0.16, 0.06, 0.06, 0.04, 0.56), this.accentMat);
      scarfTail.position.set(0.12, 1.32, -0.26);
      scarfTail.rotation.x = 0.45;
      this.body.add(scarf, scarfTail);
    }

    this.kaguneMesh = null;
    this.kaguneParent = this.body;
    this.quinqueMesh = null;
    this.quinqueOffhand = null;
    this.briefcase = this.faction === 'ccg' ? buildBriefcaseMesh(1) : null;
    if (this.briefcase) this.handSocket.add(this.briefcase);
    this.maskMesh = null;
    this.armorMesh = null;
    this.armorTier = 1;
    this.weaponDeployed = false;
    this.hitFlashTimer = 0;
    this.scannerHighlight = false;
    this.walkCycle = Math.random() * 6;
  }

  _resolveOutfit(id) {
    const list = OUTFITS[this.faction] || OUTFITS.ghoul;
    return list.find((o) => o.id === id) || list[0];
  }

  _mat(m) {
    m.userData = m.userData || {};
    m.userData.baseEmissive = m.emissive ? m.emissive.clone() : new THREE.Color(0x000000);
    m.userData.baseEmissiveInt = m.emissiveIntensity ?? 1;
    this.materials.push(m);
    return m;
  }

  _addOutline(mesh, scalePad = 1.07) {
    const om = new THREE.Mesh(mesh.geometry, getOutlineMat());
    om.scale.setScalar(scalePad);
    om.visible = this.outlinesVisible;
    mesh.add(om);
    this.outlines.push(om);
    return om;
  }

  _buildOutfitExtras() {
    while (this.outfitExtras.children.length > 0) {
      const ch = this.outfitExtras.children.pop();
      disposeSubtree(ch);
    }
    if (this.outfitId === 'aogiri_cloak' || this.outfitId === 'ward_drifter') {
      const collar = new THREE.Mesh(taperBoxGeo(0.5, 0.42, 0.4, 0.34, 0.22), this.coatSolidMat);
      collar.position.set(0, 1.58, -0.02);
      const collarTrim = new THREE.Mesh(boxGeo(0.51, 0.04, 0.43), this.trimMat);
      collarTrim.position.set(0, 1.68, -0.02);
      this.outfitExtras.add(collar, collarTrim);
    } else if (this.outfitId === 'anteiku_waiter') {
      const apron = new THREE.Mesh(boxGeo(0.46, 0.44, 0.08), createToonMaterial({ color: 0x2a1812 }));
      apron.position.set(0, 0.68, 0.16);
      this.outfitExtras.add(apron);
    } else if (this.outfitId === 'special_coat') {
      for (const s of [-1, 1]) {
        const ep = new THREE.Mesh(boxGeo(0.22, 0.06, 0.24), this.trimMat);
        ep.position.set(s * 0.32, 1.55, 0);
        this.outfitExtras.add(ep);
      }
    } else if (this.outfitId === 'tac_vest' || this.outfitId === 'night_ops') {
      const radio = new THREE.Mesh(boxGeo(0.1, 0.18, 0.08), this.trimMat);
      radio.position.set(-0.22, 1.48, -0.18);
      const ant = new THREE.Mesh(cylGeo(0.012, 0.012, 0.28, 4), this.bootMat);
      ant.position.set(-0.22, 1.7, -0.18);
      this.outfitExtras.add(radio, ant);
    }
    // Kemer tokası
    const belt = new THREE.Mesh(boxGeo(0.47, 0.08, 0.3), this.bootMat);
    belt.position.set(0, 0.88, 0);
    const buckle = new THREE.Mesh(boxGeo(0.12, 0.09, 0.32), this.trimMat);
    buckle.position.set(0, 0.88, 0);
    this.outfitExtras.add(belt, buckle);
  }

  _buildHair() {
    while (this.hairGroup.children.length > 0) {
      const ch = this.hairGroup.children.pop();
      disposeSubtree(ch);
    }
    // Üst kapak
    const cap = new THREE.Mesh(taperBoxGeo(0.43, 0.43, 0.41, 0.41, 0.16), this.hairMat);
    cap.position.set(0, 0.16, -0.02);
    this.hairGroup.add(cap);
    const back = new THREE.Mesh(taperBoxGeo(0.42, 0.14, 0.36, 0.16, 0.32), this.hairMat);
    back.position.set(0, 0.0, -0.17);
    this.hairGroup.add(back);

    if (this.hairStyle === 'spiky') {
      for (let i = -2; i <= 2; i++) {
        const spike = new THREE.Mesh(coneGeo(0.065, 0.22, 4), this.hairMat);
        spike.position.set(i * 0.08, 0.28, -0.02 + (i % 2) * 0.06);
        spike.rotation.z = i * -0.28;
        spike.rotation.x = -0.25;
        this.hairGroup.add(spike);
      }
      for (let i = -1; i <= 1; i++) {
        const bang = new THREE.Mesh(coneGeo(0.055, 0.18, 4), this.hairMat);
        bang.position.set(i * 0.09, 0.09, 0.19);
        bang.rotation.x = Math.PI - 0.18;
        bang.rotation.z = i * 0.15;
        this.hairGroup.add(bang);
      }
    } else if (this.hairStyle === 'swept') {
      const swoop = new THREE.Mesh(taperBoxGeo(0.38, 0.14, 0.24, 0.1, 0.2), this.hairMat);
      swoop.position.set(0.06, 0.1, 0.17);
      swoop.rotation.z = -0.35;
      this.hairGroup.add(swoop);
    } else if (this.hairStyle === 'bob') {
      for (const s of [-1, 1]) {
        const side = new THREE.Mesh(boxGeo(0.09, 0.34, 0.26), this.hairMat);
        side.position.set(s * 0.2, -0.01, 0.02);
        this.hairGroup.add(side);
      }
      const fringe = new THREE.Mesh(boxGeo(0.36, 0.1, 0.08), this.hairMat);
      fringe.position.set(0, 0.12, 0.18);
      this.hairGroup.add(fringe);
    } else {
      // slick
      const top = new THREE.Mesh(taperBoxGeo(0.36, 0.46, 0.42, 0.44, 0.12), this.hairMat);
      top.position.set(0, 0.24, -0.05);
      this.hairGroup.add(top);
    }
  }

  setAppearance({ outfitId, hairStyle, hairColor } = {}) {
    if (outfitId) {
      this.outfitId = outfitId;
      const o = this._resolveOutfit(outfitId);
      this.coatMat.map = createOutfitTexture(this.faction, o.id, o.coat, o.accent, o.trim);
      this.coatMat.needsUpdate = true;
      this.coatSolidMat.color.setHex(o.coat);
      this.pantsMat.color.setHex(o.pants);
      this.accentMat.color.setHex(o.accent);
      this.trimMat.color.setHex(o.trim);
      this.trimMat.emissive.setHex(o.trim);
      this.trimMat.userData.baseEmissive.setHex(o.trim);
      this._buildOutfitExtras();
    }
    if (hairColor !== undefined) {
      this.hairColor = hairColor;
      this.hairMat.color.setHex(hairColor);
    }
    if (hairStyle) {
      this.hairStyle = hairStyle;
      this._buildHair();
    }
  }

  setOutlineVisible(v) {
    this.outlinesVisible = !!v;
    for (let i = 0; i < this.outlines.length; i++) {
      this.outlines[i].visible = this.outlinesVisible;
    }
  }

  setKagune(rcType, tier = 1, deployed = false, chimeraRc = null) {
    if (this.kaguneMesh) {
      this.kaguneParent.remove(this.kaguneMesh);
      disposeSubtree(this.kaguneMesh);
      this.kaguneMesh = null;
    }
    if (this.faction !== 'ghoul') return;
    this.kaguneMesh = buildKaguneMesh(rcType, tier, chimeraRc);
    this.kaguneMesh.visible = deployed;
    this.kaguneParent = this.kaguneMesh.userData.attachToRightArm ? this.rightForearm : this.body;
    this.kaguneParent.add(this.kaguneMesh);
    this.weaponDeployed = deployed;
  }

  setMask(maskId) {
    if (this.maskMesh) {
      this.headGroup.remove(this.maskMesh);
      disposeSubtree(this.maskMesh);
      this.maskMesh = null;
    }
    if (this.faction !== 'ghoul') return;
    this.maskMesh = buildMaskMesh(maskId);
    this.headGroup.add(this.maskMesh);
  }

  setQuinque(quinqueId, modeIdx = 0, level = 1, deployed = false, modId = 'none') {
    if (this.quinqueMesh) {
      this.handSocket.remove(this.quinqueMesh);
      disposeSubtree(this.quinqueMesh);
      this.quinqueMesh = null;
    }
    if (this.quinqueOffhand) {
      this.leftHandSocket.remove(this.quinqueOffhand);
      disposeSubtree(this.quinqueOffhand);
      this.quinqueOffhand = null;
    }
    if (this.faction !== 'ccg') return;
    this.quinqueMesh = buildQuinqueMesh(quinqueId, modeIdx, level, modId, false);
    this.quinqueMesh.visible = deployed;
    this.handSocket.add(this.quinqueMesh);

    if (quinqueId === 'firtina_yarigi') {
      this.quinqueOffhand = buildQuinqueMesh(quinqueId, 0, level, modId, true);
      this.quinqueOffhand.visible = deployed;
      this.leftHandSocket.add(this.quinqueOffhand);
    }

    const qDef = QUINQUE_MAP[quinqueId];
    const rarity = qDef ? qDef.rarity || 1 : 1;
    if (this.briefcase) {
      this.handSocket.remove(this.briefcase);
      disposeSubtree(this.briefcase);
    }
    this.briefcase = buildBriefcaseMesh(rarity);
    this.briefcase.visible = !deployed;
    this.handSocket.add(this.briefcase);
    this.weaponDeployed = deployed;
  }

  setWeaponDeployed(deployed) {
    this.weaponDeployed = deployed;
    if (this.kaguneMesh) this.kaguneMesh.visible = deployed;
    if (this.quinqueMesh) this.quinqueMesh.visible = deployed;
    if (this.quinqueOffhand) this.quinqueOffhand.visible = deployed;
    if (this.briefcase) this.briefcase.visible = !deployed;
    if (this.faction === 'ghoul' && this.faceMat) {
      this.faceMat.map = createFaceTexture('ghoul', deployed, this.oneEyed);
      this.faceMat.needsUpdate = true;
    }
  }

  setArmorActive(active, tier = 1) {
    if (active && (!this.armorMesh || this.armorTier !== tier)) {
      if (this.armorMesh) {
        this.body.remove(this.armorMesh);
        disposeSubtree(this.armorMesh);
        this.armorMesh = null;
      }
      this.armorTier = tier;
      this.armorMesh = buildArmorMesh(this.faction === 'ghoul' ? 'kakuja' : 'arata', tier);
      this.body.add(this.armorMesh);
    }
    if (this.armorMesh) this.armorMesh.visible = !!active;
    // Tam miğferli formlarda saç/maske çakışmasını azalt
    const hideHead = active && (this.faction === 'ccg' || tier >= 2);
    if (this.hairGroup) this.hairGroup.visible = !hideHead;
    if (this.maskMesh) this.maskMesh.visible = !active;
  }

  setScannerHighlight(active) {
    this.scannerHighlight = !!active;
    for (const m of this.materials) {
      if (!m.emissive) continue;
      if (active) {
        m.emissive.setHex(0xff1e42);
        m.emissiveIntensity = 1.4;
      } else if (this.hitFlashTimer <= 0) {
        m.emissive.copy(m.userData.baseEmissive);
        m.emissiveIntensity = m.userData.baseEmissiveInt;
      }
    }
  }

  flashHit(colorHex = 0xff3b5c) {
    this.hitFlashTimer = 0.14;
    for (const m of this.materials) {
      if (m.emissive) {
        m.emissive.setHex(colorHex);
        m.emissiveIntensity = 1.25;
      }
    }
  }

  update(dt, time, state) {
    if (this.hitFlashTimer > 0) {
      this.hitFlashTimer -= dt;
      if (this.hitFlashTimer <= 0) {
        this.setScannerHighlight(this.scannerHighlight);
      }
    }

    if (state.isDead) {
      this.body.rotation.x = Math.min(Math.PI * 0.48, this.body.rotation.x + dt * 5);
      this.body.position.y = Math.max(-0.35, this.body.position.y - dt * 1.6);
      return;
    }

    if (state.staggered || state.broken) {
      this.body.rotation.x = state.broken ? 0.35 : -0.32;
      this.body.position.y = state.broken ? -0.28 : 0;
      this.rightArm.rotation.x = 0.4;
      this.leftArm.rotation.x = 0.4;
      return;
    }

    const lean = state.isDashing ? 0.4 : this.archetype === 'leaper' ? 0.24 : state.speedRatio * 0.16;
    this.body.rotation.x = lean;
    const isMoving = state.speedRatio > 0.08;

    if (isMoving) {
      this.walkCycle += dt * (8.5 + state.speedRatio * 6);
      const swing = Math.sin(this.walkCycle) * 0.65 * state.speedRatio;
      this.rightLeg.rotation.x = swing;
      this.leftLeg.rotation.x = -swing;
      this.rightShin.rotation.x = Math.max(0, -Math.cos(this.walkCycle)) * 0.55;
      this.leftShin.rotation.x = Math.max(0, Math.cos(this.walkCycle)) * 0.55;
      this.rightArm.rotation.x = -swing * 0.65;
      this.leftArm.rotation.x = swing * 0.65;
      this.rightForearm.rotation.x = -0.35;
      this.leftForearm.rotation.x = -0.35;
      this.body.position.y = Math.abs(Math.cos(this.walkCycle)) * 0.065;
    } else {
      this.rightLeg.rotation.x *= 0.8;
      this.leftLeg.rotation.x *= 0.8;
      this.rightShin.rotation.x *= 0.8;
      this.leftShin.rotation.x *= 0.8;
      this.rightArm.rotation.x *= 0.8;
      this.leftArm.rotation.x *= 0.8;
      this.rightForearm.rotation.x = -0.18;
      this.leftForearm.rotation.x = -0.18;
      this.body.position.y = Math.sin(time * 2.8) * 0.022;
    }

    // Dinamik dalgalanan palto etekleri
    const flare = 0.12 + state.speedRatio * 0.52 + (state.isDashing ? 0.45 : 0) + Math.sin(time * 5.2) * 0.05;
    this.tailBack.rotation.x = flare;
    this.tailLeft.rotation.z = flare * 0.52;
    this.tailRight.rotation.z = -flare * 0.52;

    if (state.isParrying) {
      // Savuşturma (parry) çapraz gard duruşu
      this.rightArm.rotation.x = -1.35;
      this.rightArm.rotation.y = 0.72;
      this.rightForearm.rotation.x = -0.85;
      this.leftArm.rotation.x = -1.05;
      this.torso.rotation.y = -0.25;
    } else if (state.attackTimer > 0) {
      const p = 1 - Math.min(1, state.attackTimer / 0.34);
      const swing = Math.sin(p * Math.PI);
      if (state.comboStep === 1) {
        this.rightArm.rotation.x = -1.2 - swing * 0.85;
        this.rightArm.rotation.y = -0.9 + swing * 2.0;
        this.torso.rotation.y = 0.35 - swing * 0.7;
      } else if (state.comboStep === 2) {
        this.rightArm.rotation.x = -1.05 - swing * 0.9;
        this.rightArm.rotation.y = 0.9 - swing * 2.0;
        this.torso.rotation.y = -0.35 + swing * 0.75;
      } else {
        // 3. vuruş ağır yukarıdan/döner darbe
        this.rightArm.rotation.x = -2.2 + swing * 1.65;
        this.rightArm.rotation.y = -0.3 + swing * 1.1;
        this.torso.rotation.y = swing * 0.85;
      }
      this.leftArm.rotation.x = this.quinqueOffhand ? -1.15 - swing * 0.9 : -0.45;
      this.rightForearm.rotation.x = -0.15;
    } else {
      this.rightArm.rotation.y *= 0.78;
      this.torso.rotation.y *= 0.8;
    }

    if (this.kaguneMesh) animateKagune(this.kaguneMesh, time, state.attackTimer, isMoving);
    if (this.quinqueMesh) animateQuinque(this.quinqueMesh, time, state.attackTimer);
  }

  dispose() {
    disposeSubtree(this.root);
    for (let i = 0; i < this.materials.length; i++) {
      const m = this.materials[i];
      if (m && !m.userData?.shared && typeof m.dispose === 'function') {
        if (m.map && !m.map.userData?.shared && typeof m.map.dispose === 'function') m.map.dispose();
        if (m.emissiveMap && !m.emissiveMap.userData?.shared && typeof m.emissiveMap.dispose === 'function') m.emissiveMap.dispose();
        m.dispose();
      }
    }
    this.materials.length = 0;
    this.outlines.length = 0;
  }
}
