import * as THREE from '../three.js';

export class InputManager {
  constructor(callbacks) {
    this.cb = callbacks; // { onAction, onLook, onUnlockAudio, onZoom }
    this.joyVec = { x: 0, y: 0 };
    this.joyPointerId = null;
    this.joyOrigin = { x: 0, y: 0 };
    this.joyMax = 42;
    this.joyKnob = null;

    this.camPointerId = null;
    this.camLast = { x: 0, y: 0 };
    this.lastCamTapTime = 0;

    this.keys = new Set();
    this.enabled = false;
    this.lookEnabled = false;
    this.layoutEditMode = false;
    this.touchLayout = {};
    this.onLayoutChange = null;
    this.actionBtns = [];
    this.clusterEl = null;
    this._attackChargeTimer = null;
    this._attackChargeFired = false;
    this._attackBtn = null;
    this._keyJTimer = null;
    this._keyJFired = false;

    this._bind();
  }

  _bind() {
    const joyZone = document.getElementById('joystick-zone');
    const joyBase = document.getElementById('joystick-base');
    this.joyKnob = document.getElementById('joystick-knob');
    const camZone = document.getElementById('camera-zone');
    this.clusterEl = document.getElementById('action-cluster');

    const unlock = () => this.cb.onUnlockAudio && this.cb.onUnlockAudio();

    if (joyZone && joyBase && this.joyKnob) {
      const updateKnob = (clientX, clientY) => {
        const dx = clientX - this.joyOrigin.x;
        const dy = clientY - this.joyOrigin.y;
        const dist = Math.hypot(dx, dy);
        const clamped = Math.min(dist, this.joyMax);
        const nx = dist > 4 ? (dx / dist) * (clamped / this.joyMax) : 0;
        const ny = dist > 4 ? (dy / dist) * (clamped / this.joyMax) : 0;
        this.joyVec.x = nx;
        this.joyVec.y = ny;
        this.joyKnob.style.transform = `translate(${nx * this.joyMax}px, ${ny * this.joyMax}px)`;
      };

      joyZone.addEventListener('pointerdown', (e) => {
        unlock();
        if (!this.enabled || this.layoutEditMode || this.joyPointerId !== null) return;
        this.joyPointerId = e.pointerId;
        joyZone.setPointerCapture?.(e.pointerId);
        const rect = joyBase.getBoundingClientRect();
        this.joyOrigin.x = rect.left + rect.width * 0.5;
        this.joyOrigin.y = rect.top + rect.height * 0.5;
        this.joyMax = Math.max(20, rect.width * 0.36);
        updateKnob(e.clientX, e.clientY);
      });

      joyZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        updateKnob(e.clientX, e.clientY);
      });

      const resetJoy = (e) => {
        if (e.pointerId !== this.joyPointerId) return;
        this.joyPointerId = null;
        this.joyVec.x = 0;
        this.joyVec.y = 0;
        this.joyKnob.style.transform = 'translate(0, 0)';
      };
      joyZone.addEventListener('pointerup', resetJoy);
      joyZone.addEventListener('pointercancel', resetJoy);
    }

    if (camZone) {
      let downTime = 0;
      let movedDist = 0;
      camZone.addEventListener('pointerdown', (e) => {
        unlock();
        if ((!this.enabled && !this.lookEnabled) || this.layoutEditMode || this.camPointerId !== null) return;
        if (e.button === 2 && this.enabled) {
          this.cb.onAction('skill');
          return;
        }
        this.camPointerId = e.pointerId;
        camZone.setPointerCapture?.(e.pointerId);
        this.camLast.x = e.clientX;
        this.camLast.y = e.clientY;
        downTime = performance.now();
        movedDist = 0;
      });

      camZone.addEventListener('pointermove', (e) => {
        if (e.pointerId !== this.camPointerId || (!this.enabled && !this.lookEnabled)) return;
        const dx = e.clientX - this.camLast.x;
        const dy = e.clientY - this.camLast.y;
        this.camLast.x = e.clientX;
        this.camLast.y = e.clientY;
        movedDist += Math.abs(dx) + Math.abs(dy);
        this.cb.onLook(dx, dy);
      });

      const endCam = (e) => {
        if (e.pointerId !== this.camPointerId) return;
        this.camPointerId = null;
        const now = performance.now();
        if (this.enabled && movedDist < 12 && now - downTime < 260) {
          if (e.pointerType !== 'mouse') {
            if (now - this.lastCamTapTime < 280) {
              this.lastCamTapTime = 0;
              this.cb.onAction('resetCamera');
              return;
            }
            this.lastCamTapTime = now;
          } else if (movedDist < 8 && now - downTime < 220) {
            this.cb.onAction('attack');
          }
        }
      };
      camZone.addEventListener('pointerup', endCam);
      camZone.addEventListener('pointercancel', endCam);
      camZone.addEventListener('contextmenu', (e) => e.preventDefault());
      camZone.addEventListener('wheel', (e) => {
        if (this.lookEnabled && !this.enabled && this.cb.onZoom) {
          e.preventDefault();
          this.cb.onZoom(e.deltaY);
        }
      }, { passive: false });
    }

    this.actionBtns = Array.from(document.querySelectorAll('[data-action]'));
    this.actionBtns.forEach((btn) => {
      const action = btn.dataset.action;
      if (action === 'attack') this._attackBtn = btn;
      let dragId = null;
      let chargePid = null;
      let startX = 0;
      let startY = 0;
      let origDx = 0;
      let origDy = 0;

      btn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        unlock();
        if (this.layoutEditMode && btn.id) {
          dragId = e.pointerId;
          btn.setPointerCapture?.(e.pointerId);
          startX = e.clientX;
          startY = e.clientY;
          const cur = this.touchLayout[btn.id] || { dx: 0, dy: 0 };
          origDx = cur.dx || 0;
          origDy = cur.dy || 0;
          btn.classList.add('dragging');
          return;
        }
        if (!this.enabled) return;
        btn.classList.add('pressed');
        if (action === 'attack') {
          chargePid = e.pointerId;
          btn.setPointerCapture?.(e.pointerId);
          clearTimeout(this._attackChargeTimer);
          this._attackChargeFired = false;
          btn.classList.add('charging');
          this._attackChargeTimer = setTimeout(() => {
            this._attackChargeTimer = null;
            this._attackChargeFired = true;
            btn.classList.remove('charging');
            if (this.enabled) this.cb.onAction('heavyAttack');
          }, 320);
          return;
        }
        this.cb.onAction(action);
      });

      btn.addEventListener('pointermove', (e) => {
        if (dragId === null || e.pointerId !== dragId || !this.layoutEditMode) return;
        const dx = Math.round(origDx + (e.clientX - startX));
        const dy = Math.round(origDy + (e.clientY - startY));
        this.touchLayout[btn.id] = { dx, dy };
        btn.style.transform = `translate(${dx}px, ${dy}px)`;
      });

      const rel = (e, cancelled = false) => {
        if (dragId !== null && e.pointerId === dragId) {
          dragId = null;
          btn.classList.remove('dragging');
          if (this.onLayoutChange) this.onLayoutChange({ ...this.touchLayout });
        }
        if (action === 'attack' && chargePid !== null && e.pointerId === chargePid) {
          chargePid = null;
          clearTimeout(this._attackChargeTimer);
          this._attackChargeTimer = null;
          btn.classList.remove('charging');
          if (!cancelled && !this._attackChargeFired && this.enabled) {
            this.cb.onAction('attack');
          }
          this._attackChargeFired = false;
        }
        btn.classList.remove('pressed');
      };
      btn.addEventListener('pointerup', (e) => rel(e, false));
      btn.addEventListener('pointercancel', (e) => rel(e, true));
      btn.addEventListener('pointerleave', () => btn.classList.remove('pressed'));
    });

    const interactBtn = document.getElementById('btn-interact');
    if (interactBtn) {
      interactBtn.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        unlock();
        if (this.enabled && !this.layoutEditMode) this.cb.onAction('interact');
      });
    }

    window.addEventListener('keydown', (e) => {
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      unlock();
      const code = e.code;
      this.keys.add(code);
      if (e.repeat) return;
      if (code === 'Escape' || code === 'KeyP') {
        this.cb.onAction('settings');
        return;
      }
      if (!this.enabled || this.layoutEditMode) return;
      if (code === 'Space' || code === 'ShiftLeft') { e.preventDefault(); this.cb.onAction('dash'); }
      else if (code === 'KeyJ') {
        clearTimeout(this._keyJTimer);
        this._keyJFired = false;
        this._attackBtn?.classList.add('charging');
        this._keyJTimer = setTimeout(() => {
          this._keyJTimer = null;
          this._keyJFired = true;
          this._attackBtn?.classList.remove('charging');
          if (this.enabled) this.cb.onAction('heavyAttack');
        }, 320);
      }
      else if (code === 'KeyK') this.cb.onAction('skill');
      else if (code === 'KeyL' || code === 'KeyV') this.cb.onAction('parry');
      else if (code === 'KeyF') this.cb.onAction('mode');
      else if (code === 'KeyR') this.cb.onAction('ult');
      else if (code === 'KeyQ') this.cb.onAction('heal');
      else if (code === 'KeyC') this.cb.onAction('gadget');
      else if (code === 'KeyX') this.cb.onAction('scan');
      else if (code === 'KeyG') this.cb.onAction('ally');
      else if (code === 'KeyM') this.cb.onAction('map');
      else if (code === 'KeyE') this.cb.onAction('interact');
      else if (code === 'KeyT') this.cb.onAction('lock');
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (e.code === 'KeyJ') {
        clearTimeout(this._keyJTimer);
        this._keyJTimer = null;
        this._attackBtn?.classList.remove('charging');
        if (!this._keyJFired && this.enabled && !this.layoutEditMode) {
          this.cb.onAction('attack');
        }
        this._keyJFired = false;
      }
    });
  }

  applyTouchLayout(layout) {
    this.touchLayout = layout && typeof layout === 'object' ? { ...layout } : {};
    for (let i = 0; i < this.actionBtns.length; i++) {
      const btn = this.actionBtns[i];
      if (!btn.id) continue;
      const pos = this.touchLayout[btn.id];
      if (pos && (pos.dx || pos.dy)) {
        btn.style.transform = `translate(${pos.dx}px, ${pos.dy}px)`;
      } else {
        btn.style.transform = '';
      }
    }
  }

  setLayoutEditMode(enabled, onChange = null) {
    this.layoutEditMode = !!enabled;
    this.onLayoutChange = onChange;
    this.clusterEl?.classList.toggle('layout-editing', this.layoutEditMode);
    for (let i = 0; i < this.actionBtns.length; i++) {
      this.actionBtns[i].classList.toggle('editable', this.layoutEditMode);
    }
  }

  reset() {
    this.joyPointerId = null;
    this.camPointerId = null;
    this.joyVec.x = 0;
    this.joyVec.y = 0;
    this.keys.clear();
    clearTimeout(this._attackChargeTimer);
    this._attackChargeTimer = null;
    this._attackChargeFired = false;
    clearTimeout(this._keyJTimer);
    this._keyJTimer = null;
    this._keyJFired = false;
    this._attackBtn?.classList.remove('charging', 'pressed');
    if (this.joyKnob) this.joyKnob.style.transform = 'translate(0, 0)';
  }

  getWorldMove(camYaw) {
    let sx = this.joyVec.x;
    let sy = this.joyVec.y;

    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) sx -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) sx += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) sy -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) sy += 1;

    const len = Math.hypot(sx, sy);
    if (len < 0.04) return new THREE.Vector3();
    if (len > 1) { sx /= len; sy /= len; }

    const fwd = -sy;
    const right = sx;
    return new THREE.Vector3(
      Math.sin(camYaw) * fwd - Math.cos(camYaw) * right,
      0,
      Math.cos(camYaw) * fwd + Math.sin(camYaw) * right
    );
  }
}
