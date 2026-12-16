import * as THREE from '../three.js';
import { CharacterRig } from '../entities/CharacterMesh.js';

export class Preview3D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas ? canvas.getContext?.('2d') : null;
    this.width = canvas?.width || 210;
    this.height = canvas?.height || 280;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x162038);

    this.camera = new THREE.PerspectiveCamera(34, this.width / Math.max(1, this.height), 0.1, 20);
    this.camera.position.set(0, 1.42, 4.15);
    this.camera.lookAt(0, 1.02, 0);

    const hemi = new THREE.HemisphereLight(0xb2d2ff, 0x2c2038, 1.65);
    this.scene.add(hemi);

    const key = new THREE.DirectionalLight(0xffffff, 1.68);
    key.position.set(2.5, 4.2, 3.6);
    this.scene.add(key);

    this.rimLight = new THREE.DirectionalLight(0xff2549, 1.6);
    this.rimLight.position.set(-2.6, 2.4, -3.2);
    this.scene.add(this.rimLight);

    this.pedGeo = new THREE.CylinderGeometry(0.95, 1.12, 0.16, 20);
    this.pedMat = new THREE.MeshBasicMaterial({ color: 0x151c2e });
    const ped = new THREE.Mesh(this.pedGeo, this.pedMat);
    ped.position.y = -0.08;
    this.scene.add(ped);

    this.ringGeo = new THREE.TorusGeometry(0.98, 0.03, 6, 24);
    this.ringGeo.rotateX(Math.PI / 2);
    this.ringMat = new THREE.MeshBasicMaterial({ color: 0xff2549 });
    const ring = new THREE.Mesh(this.ringGeo, this.ringMat);
    ring.position.y = 0.01;
    this.scene.add(ring);

    this.rig = null;
    this.yaw = 0.28;
    this.dragging = false;
    this.lastX = 0;
    this.deployWeapon = true;
    this.previewArmor = false;
    this.lastTime = 0;

    this._bindDrag();
  }

  _bindDrag() {
    if (!this.canvas) return;
    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX;
      this.canvas.setPointerCapture?.(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      const dx = e.clientX - this.lastX;
      this.lastX = e.clientX;
      this.yaw += dx * 0.014;
    });
    const end = () => { this.dragging = false; };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  syncFromPlayer(player, opts = {}) {
    if (!player) return;
    if (opts.deployWeapon !== undefined) this.deployWeapon = !!opts.deployWeapon;
    if (opts.previewArmor !== undefined) this.previewArmor = !!opts.previewArmor;

    if (this.rig) {
      this.scene.remove(this.rig.root);
      this.rig.dispose();
      this.rig = null;
    }

    const isGhoul = player.faction === 'ghoul';
    const baseAccent = isGhoul ? 0xff2549 : (player.getArmorTier?.() >= 2 ? 0x00f5d4 : 0x2fd6ff);
    const accent = player.getCustomEnergyHex?.() ?? baseAccent;
    this.rimLight.color.setHex(accent);
    this.ringMat.color.setHex(accent);

    this.rig = new CharacterRig({
      faction: player.faction,
      outfitId: player.outfitId,
      hairStyle: player.hairStyle,
      hairColor: player.hairColor,
      armorPrimary: player.armorPrimary ?? null,
      armorEnergy: player.armorEnergy ?? null,
      oneEyed: isGhoul,
    });

    if (isGhoul) {
      this.rig.setKagune(player.rcType, player.kaguneTier, this.deployWeapon, player.getActiveChimeraRc?.() || null);
      this.rig.setMask(player.maskId);
    } else {
      const lvl = player.quinqueLevels?.[player.equippedQuinque] || 1;
      this.rig.setQuinque(player.equippedQuinque, player.weaponMode || 0, lvl, this.deployWeapon, player.getEquippedMod?.() || 'none');
    }
    this.rig.setArmorActive(this.previewArmor, player.getArmorTier?.() || 1);
    this.rig.root.rotation.y = this.yaw;
    this.scene.add(this.rig.root);
  }

  render(renderer, time) {
    if (!this.canvas || !this.ctx || !this.rig || !renderer || !renderer.domElement) return;
    const dt = this.lastTime > 0 ? Math.min(0.05, Math.max(0.001, time - this.lastTime)) : 0.016;
    this.lastTime = time;
    if (!this.dragging) this.yaw += dt * 0.25;
    this.rig.root.rotation.y = this.yaw;
    this.rig.update(dt, time, { speedRatio: 0, attackTimer: 0, comboStep: 0, isDashing: false, isDead: false });

    const dom = renderer.domElement;
    const canvasW = dom.width || 0;
    const canvasH = dom.height || 0;
    if (canvasW < 4 || canvasH < 4) return;

    const dpr = typeof renderer.getPixelRatio === 'function' ? (renderer.getPixelRatio() || 1) : 1;
    const cssW = canvasW / dpr;
    const cssH = canvasH / dpr;
    const pw = this.canvas.width || 210;
    const ph = this.canvas.height || 280;
    const vpW = Math.max(1, Math.min(pw / dpr, cssW));
    const vpH = Math.max(1, Math.min(ph / dpr, cssH));
    const srcW = Math.max(1, Math.min(canvasW, Math.round(vpW * dpr)));
    const srcH = Math.max(1, Math.min(canvasH, Math.round(vpH * dpr)));

    const aspect = vpW / Math.max(1, vpH);
    if (Math.abs(this.camera.aspect - aspect) > 0.01) {
      this.camera.aspect = aspect;
      this.camera.updateProjectionMatrix();
    }

    try {
      renderer.setScissorTest?.(true);
      renderer.setScissor?.(0, 0, vpW, vpH);
      renderer.setViewport?.(0, 0, vpW, vpH);
      renderer.render(this.scene, this.camera);
      this.ctx.clearRect(0, 0, pw, ph);
      if (typeof this.ctx.drawImage === 'function') {
        this.ctx.drawImage(dom, 0, canvasH - srcH, srcW, srcH, 0, 0, pw, ph);
      }
    } catch {
      // Headless veya boyut uyuşmazlığında sessizce geç
    } finally {
      try {
        renderer.setScissorTest?.(false);
        renderer.setViewport?.(0, 0, cssW, cssH);
      } catch { /* ignore */ }
    }
  }

  dispose() {
    if (this.rig) {
      this.scene.remove(this.rig.root);
      this.rig.dispose();
      this.rig = null;
    }
    this.pedGeo.dispose();
    this.pedMat.dispose();
    this.ringGeo.dispose();
    this.ringMat.dispose();
  }
}
