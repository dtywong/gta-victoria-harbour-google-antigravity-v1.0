import * as THREE from 'three';
import {
  createMinibusSignTexture,
  createLicensePlateTexture,
  createShopSignTexture
} from '../utils/Textures.js';

/**
 * 本土化載具定義與物理參數
 */
export const VEHICLE_SPECS = {
  taxi: {
    name: '市區紅色的士 (Crown Comfort)',
    maxSpeed: 34,
    accel: 24,
    turnSpeed: 2.9,
    driftGrip: 0.88,
    mass: 1.2,
    width: 2.0,
    length: 4.5,
    platePrefix: 'HK'
  },
  minibus: {
    name: '紅頂小巴 (16座亡命專線)',
    maxSpeed: 42,
    accel: 27,
    turnSpeed: 2.4,
    driftGrip: 0.72, // 低抓地力，模擬「亡命小巴」甩尾慣性
    mass: 1.8,
    width: 2.1,
    length: 5.4,
    platePrefix: 'MB'
  },
  bus: {
    name: '雙層巴士 (KMB/CTB)',
    maxSpeed: 25,
    accel: 14,
    turnSpeed: 1.7,
    driftGrip: 0.92,
    mass: 4.5, // 重型車身，撞擊水馬/垃圾桶威力極強
    width: 2.5,
    length: 8.6,
    platePrefix: 'KS'
  },
  police: {
    name: '警用衝鋒車 (EU Police Van)',
    maxSpeed: 38,
    accel: 26,
    turnSpeed: 2.6,
    driftGrip: 0.85,
    mass: 2.1,
    width: 2.2,
    length: 5.2,
    platePrefix: 'AM'
  }
};

/**
 * 載具管理器：負責生成、駕駛物理、碰撞火花/冒煙與警車 AI 追捕
 */
export class VehicleManager {
  constructor(scene, mapBuilder, soundEngine) {
    this.scene = scene;
    this.map = mapBuilder;
    this.sound = soundEngine;
    this.vehicles = [];
    this.particles = []; // 火花與黑煙粒子

    this._spawnInitialVehicles();
  }

  _spawnInitialVehicles() {
    // 旺角街頭載具
    this.spawnVehicle('taxi', -4, -102, 0);
    this.spawnVehicle('minibus', 5, -116, Math.PI);
    this.spawnVehicle('bus', -5, -142, 0);
    this.spawnVehicle('taxi', 4, -80, Math.PI);

    // 尖沙咀海濱載具
    this.spawnVehicle('taxi', -35, -56, Math.PI / 2);
    this.spawnVehicle('police', 18, -58, -Math.PI / 2, true);

    // 中環金融區載具
    this.spawnVehicle('taxi', -18, 69, Math.PI / 2);
    this.spawnVehicle('minibus', 20, 74, -Math.PI / 2);
    this.spawnVehicle('bus', 55, 70, Math.PI / 2);
    this.spawnVehicle('police', 8, 92, 0, true);

    // 山頂/斜坡附近
    this.spawnVehicle('taxi', -95, 88, Math.PI);
  }

  spawnVehicle(type, x, z, rotY = 0, isPoliceAI = false) {
    const spec = VEHICLE_SPECS[type];
    const plate = `${spec.platePrefix} ${Math.floor(1000 + Math.random() * 8999)}`;
    const group = this._buildVehicleMesh(type, plate);

    const groundY = this.map.getGroundHeight(x, z, 0);
    group.position.set(x, groundY, z);
    group.rotation.y = rotY;
    this.scene.add(group);

    const veh = {
      id: `${type}_${Math.random().toString(36).slice(2, 7)}`,
      type,
      spec,
      plate,
      mesh: group,
      vx: 0,
      vz: 0,
      speed: 0,
      steerAngle: 0,
      fuel: 100,
      hp: 100,
      driver: null,
      isPoliceAI,
      sirenTimer: 0,
      lightRed: group.userData.lightRed || null,
      lightBlue: group.userData.lightBlue || null
    };

    this.vehicles.push(veh);
    return veh;
  }

  _buildVehicleMesh(type, plate) {
    const g = new THREE.Group();
    const wheelMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x182635, roughness: 0.15, metalness: 0.7 });

    const addWheels = (wx, wzList) => {
      const wheelGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12);
      wheelGeo.rotateZ(Math.PI / 2);
      wzList.forEach((wz) => {
        [-wx, wx].forEach((sideX) => {
          const w = new THREE.Mesh(wheelGeo, wheelMat);
          w.position.set(sideX, 0.42, wz);
          g.add(w);
        });
      });
    };

    if (type === 'taxi') {
      // 市區紅色的士 (Crown Comfort)
      const redMat = new THREE.MeshStandardMaterial({ color: 0xc62828, roughness: 0.35, metalness: 0.3 });
      const silverMat = new THREE.MeshStandardMaterial({ color: 0xe0e0e0, roughness: 0.3, metalness: 0.5 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.85, 4.4), redMat);
      body.position.y = 0.75;
      body.castShadow = true;
      g.add(body);

      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.68, 2.3), silverMat);
      cabin.position.set(0, 1.5, -0.15);
      cabin.castShadow = true;
      g.add(cabin);

      // TAXI 燈箱
      const taxiBox = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 0.25, 0.35),
        new THREE.MeshBasicMaterial({ color: 0xfff59d })
      );
      taxiBox.position.set(0, 1.95, 0.2);
      g.add(taxiBox);

      addWheels(0.98, [1.35, -1.35]);
    } else if (type === 'minibus') {
      // 紅頂小巴
      const creamMat = new THREE.MeshStandardMaterial({ color: 0xfff3d6, roughness: 0.4 });
      const redRoofMat = new THREE.MeshStandardMaterial({ color: 0xd50000, roughness: 0.4 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.4, 5.2), creamMat);
      body.position.y = 1.05;
      body.castShadow = true;
      g.add(body);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.55, 5.15), redRoofMat);
      roof.position.y = 2.02;
      g.add(roof);

      const win = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.65, 0.1), glassMat);
      win.position.set(0, 1.55, 2.61);
      g.add(win);

      // 手寫紅藍字路線牌（「旺角 — 觀塘」）
      const signTex = createMinibusSignTexture('旺角 — 觀塘', '$12');
      const routeBoard = new THREE.Mesh(
        new THREE.PlaneGeometry(1.3, 0.42),
        new THREE.MeshBasicMaterial({ map: signTex })
      );
      routeBoard.position.set(0, 1.35, 2.66);
      g.add(routeBoard);

      addWheels(1.02, [1.65, -1.65]);
    } else if (type === 'bus') {
      // 雙層巴士 (紅白塗裝)
      const busRed = new THREE.MeshStandardMaterial({ color: 0xb71c1c, roughness: 0.4 });
      const busWhite = new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.4 });

      const lower = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.8, 8.4), busRed);
      lower.position.y = 1.3;
      lower.castShadow = true;
      g.add(lower);

      const upper = new THREE.Mesh(new THREE.BoxGeometry(2.48, 1.75, 8.35), busWhite);
      upper.position.y = 3.05;
      upper.castShadow = true;
      g.add(upper);

      const frontWin = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.0, 0.12), glassMat);
      frontWin.position.set(0, 3.1, 4.18);
      g.add(frontWin);

      addWheels(1.22, [2.7, -2.5]);
    } else if (type === 'police') {
      // 警用衝鋒車 (EU Police Van)
      const vanWhite = new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.35 });
      const vanBlue = new THREE.MeshStandardMaterial({ color: 0x0d47a1, roughness: 0.4 });

      const body = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.55, 5.1), vanWhite);
      body.position.y = 1.15;
      body.castShadow = true;
      g.add(body);

      const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.42, 5.12), vanBlue);
      stripe.position.y = 1.0;
      g.add(stripe);

      const badgeTex = createShopSignTexture('衝鋒隊 EU', 'POLICE 警察', '#0d47a1', '#ff1744');
      const sideBadge = new THREE.Mesh(
        new THREE.PlaneGeometry(2.2, 0.65),
        new THREE.MeshBasicMaterial({ map: badgeTex, side: THREE.DoubleSide })
      );
      sideBadge.position.set(1.11, 1.45, 0);
      sideBadge.rotation.y = Math.PI / 2;
      g.add(sideBadge);

      // 紅藍爆閃警燈
      const redLight = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.22, 0.45),
        new THREE.MeshBasicMaterial({ color: 0xff1744 })
      );
      redLight.position.set(-0.42, 2.05, 0.6);
      g.add(redLight);

      const blueLight = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.22, 0.45),
        new THREE.MeshBasicMaterial({ color: 0x00b0ff })
      );
      blueLight.position.set(0.42, 2.05, 0.6);
      g.add(blueLight);

      g.userData.lightRed = redLight;
      g.userData.lightBlue = blueLight;
      addWheels(1.05, [1.6, -1.6]);
    }

    // 車尾黃底黑字香港車牌
    const plateTex = createLicensePlateTexture(plate, true);
    const rearPlate = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.24),
      new THREE.MeshBasicMaterial({ map: plateTex })
    );
    rearPlate.position.set(0, 0.65, -(type === 'bus' ? 4.22 : 2.35));
    rearPlate.rotation.y = Math.PI;
    g.add(rearPlate);

    return g;
  }

  /**
   * 產生碰撞火花或低血量黑煙粒子
   */
  spawnParticle(x, y, z, isSmoke = false) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(isSmoke ? 0.55 : 0.16, isSmoke ? 0.55 : 0.16, isSmoke ? 0.55 : 0.16),
      new THREE.MeshBasicMaterial({
        color: isSmoke ? 0x333333 : 0xffab00,
        transparent: true,
        opacity: isSmoke ? 0.65 : 1.0
      })
    );
    mesh.position.set(x, y, z);
    this.scene.add(mesh);
    this.particles.push({
      mesh,
      vx: (Math.random() - 0.5) * (isSmoke ? 1.5 : 8),
      vy: isSmoke ? 2.5 + Math.random() * 2 : 3 + Math.random() * 5,
      vz: (Math.random() - 0.5) * (isSmoke ? 1.5 : 8),
      life: isSmoke ? 0.9 : 0.45,
      maxLife: isSmoke ? 0.9 : 0.45,
      isSmoke
    });
  }

  /**
   * 更新所有載具物理、AI 警車追捕與粒子
   */
  update(dt, input, activePlayer, wantedSystem) {
    let anyPoliceSiren = false;

    for (const veh of this.vehicles) {
      const isPlayerDriven = activePlayer.vehicle === veh;

      if (isPlayerDriven) {
        this._updatePlayerDriving(veh, dt, input);
      } else if (veh.isPoliceAI && wantedSystem.stars > 0) {
        this._updatePolicePursuit(veh, dt, activePlayer, wantedSystem);
        anyPoliceSiren = true;
      } else {
        // 無人駕駛滑行減速
        veh.vx *= Math.pow(0.15, dt);
        veh.vz *= Math.pow(0.15, dt);
        veh.speed = Math.hypot(veh.vx, veh.vz);
      }

      // 移動與建築碰撞
      this._integrateVehicle(veh, dt, isPlayerDriven);

      // 警車爆閃燈動畫
      if (veh.type === 'police' && veh.lightRed && veh.lightBlue) {
        const active = (veh.isPoliceAI && wantedSystem.stars > 0) || isPlayerDriven;
        if (active) {
          veh.sirenTimer += dt * 10;
          const phase = Math.sin(veh.sirenTimer) > 0;
          veh.lightRed.material.color.setHex(phase ? 0xff1744 : 0x33000a);
          veh.lightBlue.material.color.setHex(phase ? 0x001133 : 0x00b0ff);
        }
      }

      // 車輛損毀冒煙
      if (veh.hp < 45 && Math.random() < 0.25) {
        this.spawnParticle(
          veh.mesh.position.x,
          veh.mesh.position.y + 1.6,
          veh.mesh.position.z,
          true
        );
      }
    }

    this.sound.updateSiren(anyPoliceSiren, dt);
    this._updateParticles(dt);
  }

  _updatePlayerDriving(veh, dt, input) {
    const spec = veh.spec;
    const throttle = (input.forward ? 1 : 0) - (input.backward ? 1 : 0);
    const steer = (input.left ? 1 : 0) - (input.right ? 1 : 0);

    // 沒油或車身全毀無法加速
    const canDrive = veh.fuel > 0 && veh.hp > 5;
    const forwardDir = new THREE.Vector3(
      Math.sin(veh.mesh.rotation.y),
      0,
      Math.cos(veh.mesh.rotation.y)
    );

    if (canDrive && throttle !== 0) {
      const accelForce = throttle > 0 ? spec.accel : spec.accel * 0.65;
      veh.vx += forwardDir.x * throttle * accelForce * dt;
      veh.vz += forwardDir.z * throttle * accelForce * dt;
      veh.fuel = Math.max(0, veh.fuel - dt * 0.65);
    }

    // 手煞車 (Space)
    if (input.brake) {
      veh.vx *= Math.pow(0.08, dt);
      veh.vz *= Math.pow(0.08, dt);
    }

    // 轉向與小巴飄移慣性模擬
    const speed = Math.hypot(veh.vx, veh.vz);
    const forwardDot = veh.vx * forwardDir.x + veh.vz * forwardDir.z;
    if (speed > 0.6) {
      const reverseSign = forwardDot >= -0.1 ? 1 : -1;
      const steerFactor = Math.min(1, speed / 8);
      veh.mesh.rotation.y += steer * spec.turnSpeed * steerFactor * reverseSign * dt;
    }

    // 側向抓地力（小巴 grip 較低，過彎容易甩尾）
    const rightDir = new THREE.Vector3(forwardDir.z, 0, -forwardDir.x);
    const lateralVel = veh.vx * rightDir.x + veh.vz * rightDir.z;
    const gripFactor = input.brake ? 0.55 : spec.driftGrip;
    const dampedLateral = lateralVel * Math.pow(1 - gripFactor, dt * 8);
    const forwardVel = forwardDot * Math.pow(0.75, dt);

    veh.vx = forwardDir.x * forwardVel + rightDir.x * dampedLateral;
    veh.vz = forwardDir.z * forwardVel + rightDir.z * dampedLateral;

    // 限速
    const curSpeed = Math.hypot(veh.vx, veh.vz);
    if (curSpeed > spec.maxSpeed) {
      const ratio = spec.maxSpeed / curSpeed;
      veh.vx *= ratio;
      veh.vz *= ratio;
    }
    veh.speed = Math.hypot(veh.vx, veh.vz);
  }

  _updatePolicePursuit(veh, dt, activePlayer, wantedSystem) {
    const targetPos = activePlayer.getPosition();
    const pos = veh.mesh.position;
    const dx = targetPos.x - pos.x;
    const dz = targetPos.z - pos.z;
    const dist = Math.hypot(dx, dz);

    // 若玩家正在被通緝，衝鋒車朝玩家位置加速追捕
    const targetAngle = Math.atan2(dx, dz);
    let diff = targetAngle - veh.mesh.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;

    veh.mesh.rotation.y += Math.sign(diff) * Math.min(Math.abs(diff), 2.1 * dt);

    const desiredSpeed = dist > 12 ? 22 + wantedSystem.stars * 2.2 : 0;
    const fx = Math.sin(veh.mesh.rotation.y);
    const fz = Math.cos(veh.mesh.rotation.y);
    veh.vx = THREE.MathUtils.lerp(veh.vx, fx * desiredSpeed, dt * 2.2);
    veh.vz = THREE.MathUtils.lerp(veh.vz, fz * desiredSpeed, dt * 2.2);
    veh.speed = Math.hypot(veh.vx, veh.vz);
  }

  _integrateVehicle(veh, dt, isPlayerDriven) {
    const pos = veh.mesh.position;
    const nextX = pos.x + veh.vx * dt;
    const nextZ = pos.z + veh.vz * dt;

    // 防止開進維港海面
    if (this.map.isWater(nextX, nextZ)) {
      veh.vx *= -0.4;
      veh.vz *= -0.4;
      return;
    }

    // 靜態建築 AABB 碰撞檢查
    let collided = false;
    const r = veh.spec.width * 0.6;
    for (const c of this.map.colliders) {
      if (nextX + r > c.minX && nextX - r < c.maxX && nextZ + r > c.minZ && nextZ - r < c.maxZ) {
        collided = true;
        break;
      }
    }

    if (collided) {
      if (veh.speed > 7 && isPlayerDriven) {
        const dmg = Math.min(24, (veh.speed - 6) * 0.8);
        veh.hp = Math.max(0, veh.hp - dmg);
        this.sound.playCrash(veh.speed / 35);
        for (let i = 0; i < 6; i++) {
          this.spawnParticle(pos.x, pos.y + 1.0, pos.z, false);
        }
      }
      veh.vx *= -0.35;
      veh.vz *= -0.35;
    } else {
      pos.x = THREE.MathUtils.clamp(nextX, -255, 255);
      pos.z = THREE.MathUtils.clamp(nextZ, -255, 255);
    }

    // 貼合地面/斜坡/隧道/天橋高度
    pos.y = this.map.getGroundHeight(pos.x, pos.z, pos.y);

    // 撞飛路邊水馬與垃圾桶
    for (const k of this.map.knockables) {
      if (k.knocked) continue;
      const dist = Math.hypot(pos.x - k.mesh.position.x, pos.z - k.mesh.position.z);
      if (dist < r + 0.8 && veh.speed > 4) {
        k.knocked = true;
        k.vx = veh.vx * (0.7 + veh.spec.mass * 0.15);
        k.vy = 4 + veh.speed * 0.25;
        k.vz = veh.vz * (0.7 + veh.spec.mass * 0.15);
        k.rotVel = 8;
        if (isPlayerDriven) this.sound.playCrash(0.3);
      }
    }
  }

  _updateParticles(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.scene.remove(p.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      p.mesh.position.x += p.vx * dt;
      p.mesh.position.y += p.vy * dt;
      p.mesh.position.z += p.vz * dt;
      if (!p.isSmoke) p.vy -= 14 * dt;
      p.mesh.material.opacity = (p.life / p.maxLife) * (p.isSmoke ? 0.65 : 1);
    }
  }
}
