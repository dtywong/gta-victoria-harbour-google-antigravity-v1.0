import * as THREE from 'three';

/**
 * 旺角與中環街頭行人系統
 * 兼作 GTA 6 目擊者系統之「街頭目擊者」
 */
export class TrafficAndPeds {
  constructor(scene, mapBuilder) {
    this.scene = scene;
    this.map = mapBuilder;
    this.peds = [];
    this._spawnPeds();
  }

  _spawnPeds() {
    const shirtColors = [0xff5252, 0x448aff, 0x69f0ae, 0xffd740, 0xe040fb, 0xffffff];
    const zones = [
      { x: -7, z: -95 }, { x: 8, z: -108 }, { x: -8, z: -130 }, { x: 12, z: -150 },
      { x: -16, z: 68 }, { x: 22, z: 75 }, { x: -5, z: 105 }, { x: 32, z: 90 }
    ];

    zones.forEach((zPos, i) => {
      for (let k = 0; k < 2; k++) {
        const g = new THREE.Group();
        const shirt = new THREE.Mesh(
          new THREE.BoxGeometry(0.55, 0.85, 0.35),
          new THREE.MeshStandardMaterial({ color: shirtColors[(i + k) % shirtColors.length] })
        );
        shirt.position.y = 1.0;
        g.add(shirt);

        const head = new THREE.Mesh(
          new THREE.BoxGeometry(0.36, 0.36, 0.36),
          new THREE.MeshStandardMaterial({ color: 0xf1c27d })
        );
        head.position.y = 1.65;
        g.add(head);

        const px = zPos.x + (Math.random() - 0.5) * 10;
        const pz = zPos.z + (Math.random() - 0.5) * 12;
        g.position.set(px, this.map.getGroundHeight(px, pz, 0), pz);
        this.scene.add(g);

        this.peds.push({
          mesh: g,
          dir: Math.random() * Math.PI * 2,
          speed: 1.6 + Math.random() * 1.1,
          turnTimer: 2 + Math.random() * 4,
          hitCooldown: 0
        });
      }
    });
  }

  update(dt, activePlayer, wantedSystem) {
    const pPos = activePlayer.getPosition();

    for (const ped of this.peds) {
      if (ped.hitCooldown > 0) ped.hitCooldown -= dt;

      ped.turnTimer -= dt;
      if (ped.turnTimer <= 0) {
        ped.dir += (Math.random() - 0.5) * 2.2;
        ped.turnTimer = 2 + Math.random() * 4;
      }

      const nx = ped.mesh.position.x + Math.sin(ped.dir) * ped.speed * dt;
      const nz = ped.mesh.position.z + Math.cos(ped.dir) * ped.speed * dt;
      if (!this.map.isWater(nx, nz)) {
        ped.mesh.position.x = THREE.MathUtils.clamp(nx, -150, 150);
        ped.mesh.position.z = THREE.MathUtils.clamp(nz, -210, 160);
      } else {
        ped.dir += Math.PI;
      }
      ped.mesh.position.y = this.map.getGroundHeight(ped.mesh.position.x, ped.mesh.position.z, 0);
      ped.mesh.rotation.y = ped.dir;

      // 檢測玩家是否開車撞到路人（觸發目擊者報警）
      if (activePlayer.vehicle && activePlayer.vehicle.speed > 6 && ped.hitCooldown <= 0) {
        const dist = Math.hypot(pPos.x - ped.mesh.position.x, pPos.z - ped.mesh.position.z);
        if (dist < 2.2) {
          ped.hitCooldown = 3.0;
          wantedSystem.reportCrime('襲擊路人', 2, { face: true, outfit: true, vehicle: true });
        }
      }
    }
  }
}
