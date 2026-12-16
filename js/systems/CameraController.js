import * as THREE from '../three.js';

export class CameraController {
  constructor(camera) {
    this.camera = camera;
    this.yaw = Math.PI;
    this.pitch = 0.28;
    this.distance = 6.8;
    this.photoDist = 5.4;
    this.targetFov = 60;
    this.fovPunch = 0;
    this.shake = 0;
    this.sensitivity = 1.0;
    this.lockTarget = null;
    this.finisherTarget = null;
    this.finisherTimer = 0;
    this.finisherMax = 0.65;
    this.currentPos = new THREE.Vector3(-28, 7, 18);
    this.lookAt = new THREE.Vector3(0, 1.8, 0);
  }

  setSensitivity(s) {
    this.sensitivity = s;
  }

  addShake(amount) {
    this.shake = Math.min(0.85, this.shake + amount);
  }

  addFovPunch(delta) {
    this.fovPunch = Math.max(-10, Math.min(12, this.fovPunch + delta));
  }

  resetBehind(yaw) {
    this.yaw = yaw;
    this.pitch = 0.28;
    this.lockTarget = null;
  }

  snapTo(player, yaw) {
    this.yaw = yaw;
    this.pitch = 0.28;
    this.lockTarget = null;
    this.finisherTimer = 0;
    this.finisherTarget = null;
    this.fovPunch = 0;
    this.currentPos.set(
      player.position.x - Math.sin(yaw) * this.distance,
      player.position.y + 3.8,
      player.position.z - Math.cos(yaw) * this.distance
    );
  }

  triggerFinisher(target, duration = 0.65) {
    this.finisherTarget = target;
    this.finisherTimer = duration;
    this.finisherMax = Math.max(0.1, duration);
  }

  adjustPhotoZoom(delta) {
    this.photoDist = Math.max(2.6, Math.min(11.5, this.photoDist + delta * 0.005));
  }

  rotate(dx, dy) {
    const k = 0.0052 * this.sensitivity;
    this.yaw -= dx * k;
    this.pitch = Math.max(-0.18, Math.min(0.88, this.pitch + dy * k));
  }

  updateMenu(time) {
    const r = 36;
    const x = -18 + Math.cos(time * 0.14) * r;
    const z = 18 + Math.sin(time * 0.14) * r;
    this.camera.position.set(x, 12.5 + Math.sin(time * 0.25) * 1.5, z);
    this.camera.lookAt(-10, 3.4, 14);
    if (this.camera.fov !== 56) {
      this.camera.fov = 56;
      this.camera.updateProjectionMatrix();
    }
  }

  updatePhoto(dt, player) {
    if (!player) return;
    const pivotX = player.position.x;
    const pivotY = player.position.y + 1.45;
    const pivotZ = player.position.z;
    const horiz = Math.cos(this.pitch) * this.photoDist;
    const vert = Math.sin(this.pitch) * this.photoDist;
    const idealX = pivotX - Math.sin(this.yaw) * horiz;
    const idealY = Math.max(player.position.y + 0.35, pivotY + vert);
    const idealZ = pivotZ - Math.cos(this.yaw) * horiz;
    const lerp = Math.min(1, dt * 10);
    this.currentPos.x += (idealX - this.currentPos.x) * lerp;
    this.currentPos.y += (idealY - this.currentPos.y) * lerp;
    this.currentPos.z += (idealZ - this.currentPos.z) * lerp;
    this.camera.position.copy(this.currentPos);
    this.lookAt.set(pivotX, pivotY, pivotZ);
    this.camera.lookAt(this.lookAt);
    if (Math.abs(this.camera.fov - 50) > 0.1) {
      this.camera.fov += (50 - this.camera.fov) * Math.min(1, dt * 8);
      this.camera.updateProjectionMatrix();
    }
  }

  updateShakeOnly(dt) {
    if (this.shake <= 0) return;
    const sx = (Math.random() - 0.5) * this.shake;
    const sy = (Math.random() - 0.5) * this.shake;
    this.shake = Math.max(0, this.shake - dt * 1.4);
    this.camera.position.set(this.currentPos.x + sx, this.currentPos.y + sy, this.currentPos.z);
    this.camera.lookAt(this.lookAt);
  }

  updatePlay(dt, player, collision) {
    if (this.finisherTimer > 0 && this.finisherTarget) {
      this.finisherTimer = Math.max(0, this.finisherTimer - dt);
      const midX = (player.position.x + this.finisherTarget.position.x) * 0.5;
      const midY = (player.position.y + this.finisherTarget.position.y) * 0.5 + 1.5;
      const midZ = (player.position.z + this.finisherTarget.position.z) * 0.5;
      const sideYaw = player.yaw + 0.95;
      const idealX = midX - Math.sin(sideYaw) * 3.4;
      const idealY = midY + 0.65;
      const idealZ = midZ - Math.cos(sideYaw) * 3.4;
      const lerp = Math.min(1, dt * 12);
      this.currentPos.x += (idealX - this.currentPos.x) * lerp;
      this.currentPos.y += (idealY - this.currentPos.y) * lerp;
      this.currentPos.z += (idealZ - this.currentPos.z) * lerp;
      this.camera.position.copy(this.currentPos);
      this.lookAt.set(midX, midY, midZ);
      this.camera.lookAt(this.lookAt);
      if (Math.abs(this.fovPunch) > 0.01) {
        this.fovPunch += (0 - this.fovPunch) * Math.min(1, dt * 8);
      } else {
        this.fovPunch = 0;
      }
      const finFov = Math.max(42, Math.min(62, 48 + this.fovPunch * 0.5));
      if (Math.abs(this.camera.fov - finFov) > 0.08) {
        this.camera.fov += (finFov - this.camera.fov) * Math.min(1, dt * 10);
        this.camera.updateProjectionMatrix();
      }
      if (this.finisherTimer <= 0) this.finisherTarget = null;
      return;
    }

    if (this.lockTarget && (this.lockTarget.dead || this.lockTarget.position.distanceTo(player.position) > 28)) {
      this.lockTarget = null;
    }

    if (this.lockTarget) {
      const dx = this.lockTarget.position.x - player.position.x;
      const dz = this.lockTarget.position.z - player.position.z;
      const desiredYaw = Math.atan2(dx, dz);
      let diff = ((desiredYaw - this.yaw + Math.PI) % (Math.PI * 2)) - Math.PI;
      if (diff < -Math.PI) diff += Math.PI * 2;
      this.yaw += diff * Math.min(1, dt * 6.8);
    }

    const shoulder = 0.55;
    const pivotX = player.position.x - Math.cos(this.yaw) * shoulder;
    const pivotY = player.position.y + 1.85;
    const pivotZ = player.position.z + Math.sin(this.yaw) * shoulder;

    const horiz = Math.cos(this.pitch) * this.distance;
    const vert = Math.sin(this.pitch) * this.distance;
    const idealX = pivotX - Math.sin(this.yaw) * horiz;
    const idealY = Math.max(player.position.y + 0.75, pivotY + vert);
    const idealZ = pivotZ - Math.cos(this.yaw) * horiz;

    const t = collision ? collision.raycastCamera(pivotX, pivotY, pivotZ, idealX, idealY, idealZ) : 1;
    const safeT = Math.max(0.28, t - 0.08);
    const finalX = pivotX + (idealX - pivotX) * safeT;
    const finalY = pivotY + (idealY - pivotY) * safeT;
    const finalZ = pivotZ + (idealZ - pivotZ) * safeT;

    const lerp = Math.min(1, dt * 14);
    this.currentPos.x += (finalX - this.currentPos.x) * lerp;
    this.currentPos.y += (finalY - this.currentPos.y) * lerp;
    this.currentPos.z += (finalZ - this.currentPos.z) * lerp;

    let sx = 0;
    let sy = 0;
    if (this.shake > 0) {
      sx = (Math.random() - 0.5) * this.shake;
      sy = (Math.random() - 0.5) * this.shake;
      this.shake = Math.max(0, this.shake - dt * 1.9);
    }

    this.camera.position.set(this.currentPos.x + sx, this.currentPos.y + sy, this.currentPos.z);

    if (this.lockTarget) {
      this.lookAt.set(
        player.position.x * 0.55 + this.lockTarget.position.x * 0.45,
        (player.position.y * 0.55 + this.lockTarget.position.y * 0.45) + 1.45,
        player.position.z * 0.55 + this.lockTarget.position.z * 0.45
      );
    } else {
      this.lookAt.set(
        pivotX + Math.sin(this.yaw) * 6,
        pivotY - Math.sin(this.pitch) * 1.8,
        pivotZ + Math.cos(this.yaw) * 6
      );
    }
    this.camera.lookAt(this.lookAt);

    if (Math.abs(this.fovPunch) > 0.01) {
      this.fovPunch += (0 - this.fovPunch) * Math.min(1, dt * 10);
    } else {
      this.fovPunch = 0;
    }
    const baseFov = player.dashTimer > 0 ? 70 : player.ultActive ? 65 : 60;
    const desiredFov = Math.max(46, Math.min(78, baseFov + this.fovPunch));
    if (Math.abs(this.camera.fov - desiredFov) > 0.08) {
      this.camera.fov += (desiredFov - this.camera.fov) * Math.min(1, dt * 12);
      this.camera.updateProjectionMatrix();
    }
  }
}
