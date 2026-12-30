import * as THREE from 'three';

/**
 * 雙主角管理器 (Dual Protagonists)
 * 按 Tab 鍵在「旺角古惑仔 阿傑」與「中環駭客女拍檔 Chloe」之間無縫切換
 */
export class PlayerManager {
  constructor(scene, mapBuilder) {
    this.scene = scene;
    this.map = mapBuilder;

    this.protagonists = [
      this._createProtagonist({
        id: 'kit',
        name: '阿傑 (Ah Kit)',
        badge: '傑',
        startX: -6,
        startZ: -108,
        jacketColor: 0x263238,
        accentColor: 0xff2e93,
        hairColor: 0x111111
      }),
      this._createProtagonist({
        id: 'chloe',
        name: 'Chloe (中環駭客)',
        badge: 'C',
        startX: -12,
        startZ: 88,
        jacketColor: 0x0d47a1,
        accentColor: 0x00e5ff,
        hairColor: 0x4a148c
      })
    ];

    this.activeIndex = 0;
  }

  _createProtagonist(cfg) {
    const group = new THREE.Group();
    const y = this.map.getGroundHeight(cfg.startX, cfg.startZ, 0);
    group.position.set(cfg.startX, y, cfg.startZ);

    // 簡易人形組合幾何體
    const legs = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, 0.85, 0.35),
      new THREE.MeshStandardMaterial({ color: 0x1c2430 })
    );
    legs.position.y = 0.425;
    legs.castShadow = true;
    group.add(legs);

    const torsoMat = new THREE.MeshStandardMaterial({ color: cfg.jacketColor });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.8, 0.4), torsoMat);
    torso.position.y = 1.25;
    torso.castShadow = true;
    group.add(torso);

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.42, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xf1c27d })
    );
    head.position.y = 1.88;
    head.castShadow = true;
    group.add(head);

    const hair = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.16, 0.45),
      new THREE.MeshStandardMaterial({ color: cfg.hairColor })
    );
    hair.position.y = 2.12;
    group.add(hair);

    this.scene.add(group);

    return {
      ...cfg,
      mesh: group,
      torsoMat,
      hp: 100,
      vehicle: null,
      outfitIndex: 0,
      getPosition: () => (group.visible ? group.position : null)
    };
  }

  getActive() {
    const p = this.protagonists[this.activeIndex];
    return {
      ...p,
      getPosition: () => (p.vehicle ? p.vehicle.mesh.position : p.mesh.position),
      getRotationY: () => (p.vehicle ? p.vehicle.mesh.rotation.y : p.mesh.rotation.y)
    };
  }

  /**
   * 切換雙主角 (Tab)
   */
  switchProtagonist() {
    this.activeIndex = (this.activeIndex + 1) % this.protagonists.length;
    return this.getActive();
  }

  /**
   * 更換服裝顏色（清除通緝 [服裝] 線索）
   */
  changeOutfit() {
    const p = this.protagonists[this.activeIndex];
    const palette = [0x263238, 0x00695c, 0x880e4f, 0xe65100, 0x37474f];
    p.outfitIndex = (p.outfitIndex + 1) % palette.length;
    p.torsoMat.color.setHex(palette[p.outfitIndex]);
  }

  /**
   * 步行移動更新
   */
  update(dt, input) {
    const p = this.protagonists[this.activeIndex];
    if (p.vehicle) {
      // 上車時隱藏人形並跟隨車輛位置
      p.mesh.visible = false;
      p.mesh.position.copy(p.vehicle.mesh.position);
      return;
    }

    p.mesh.visible = true;
    const moveFwd = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const turn = (input.left ? 1 : 0) - (input.right ? 1 : 0);

    if (turn !== 0) {
      p.mesh.rotation.y += turn * 3.2 * dt;
    }

    if (moveFwd !== 0) {
      const speed = 8.5;
      const dx = Math.sin(p.mesh.rotation.y) * moveFwd * speed * dt;
      const dz = Math.cos(p.mesh.rotation.y) * moveFwd * speed * dt;
      const nx = p.mesh.position.x + dx;
      const nz = p.mesh.position.z + dz;

      if (!this.map.isWater(nx, nz) && !this._hitsBuilding(nx, nz)) {
        p.mesh.position.x = THREE.MathUtils.clamp(nx, -250, 250);
        p.mesh.position.z = THREE.MathUtils.clamp(nz, -250, 250);
      }
    }

    p.mesh.position.y = this.map.getGroundHeight(
      p.mesh.position.x,
      p.mesh.position.z,
      p.mesh.position.y
    );
  }

  _hitsBuilding(x, z) {
    for (const c of this.map.colliders) {
      if (x + 0.5 > c.minX && x - 0.5 < c.maxX && z + 0.5 > c.minZ && z - 0.5 < c.maxZ) {
        return true;
      }
    }
    return false;
  }
}
