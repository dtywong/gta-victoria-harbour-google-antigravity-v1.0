import * as THREE from 'three';
import {
  createNeonSignTexture,
  createShopSignTexture,
  createBuildingFacadeTexture,
  createRoadTexture
} from '../utils/Textures.js';

/**
 * 全香港實景開放世界地圖建構器
 * 包含：中環金融區、旺角與油麻地、維多利亞港與尖沙咀、太平山頂與盤山公路
 * 效能優化：使用 InstancedMesh 渲染密集唐樓、路燈與交通錐
 */
export class MapBuilder {
  constructor(scene) {
    this.scene = scene;
    this.colliders = [];      // 靜態建築碰撞盒 { minX, maxX, minZ, maxZ, maxY }
    this.knockables = [];     // 可撞飛路邊物件（水馬、垃圾桶、雪糕筒）
    this.neonSigns = [];      // 霓虹燈招牌（八號風球時會隨風搖曳）
    this.trams = [];          // 中環叮叮車
    this.ferries = [];        // 維港天星小輪
    this.pois = [];           // 互動點：ATM、油站、便利店、換衫點
    this.speedCameras = [];   // 快相機（超速觸發通緝）
    this.waterMesh = null;
    this.waterGeo = null;
    this.roadMat = null;

    this.buildWorld();
  }

  /**
   * 根據 (x, z) 計算地面高度，支援：
   * 1. 紅磡海底隧道 (x ≈ 30, |z| < 75)
   * 2. 西九龍高架天橋 (x ≈ -95, |z| < 135)
   * 3. 中環石板街/蘭桂坊斜坡
   * 4. 太平山頂盤山公路與凌霄閣觀景台
   */
  getGroundHeight(x, z, currentY = 0) {
    // 1. 紅磡海底隧道斜坡與海床通道 (x = 30, 寬 18m)
    if (Math.abs(x - 30) < 9.5 && Math.abs(z) < 76) {
      const az = Math.abs(z);
      if (az <= 42) return -6.5;
      // 42m ~ 76m 線性斜坡接回地面 0
      return -6.5 * (1 - (az - 42) / 34);
    }

    // 2. 西九龍高架天橋 (x = -95, 寬 14m) - 若玩家在橋上或引道範圍
    if (Math.abs(x + 95) < 7.5 && Math.abs(z) < 135) {
      const az = Math.abs(z);
      const bridgeY = az <= 85 ? 9.5 : 9.5 * (1 - (az - 85) / 50);
      // 只有當玩家高度接近橋面或位於引道區才吸附上橋，避免從橋下穿過時瞬間彈上去
      if (az > 85 || currentY > 4.5) {
        return bridgeY;
      }
    }

    // 3. 太平山頂與盤山公路 (西南方 x < -115, z > 75)
    if (x < -115 && z > 75) {
      // 凌霄閣山頂平台 (x: -230..-160, z: 155..220)
      if (x >= -235 && x <= -155 && z >= 155 && z <= 225) {
        return 26;
      }
      // 平滑盤山斜坡：由 (-115, 75) 爬升至 (-185, 175)
      const dx = Math.max(0, (-115 - x) / 85);
      const dz = Math.max(0, (z - 75) / 100);
      const t = Math.min(1, (dx * 0.55 + dz * 0.45));
      return t * 26;
    }

    // 4. 中環石板街 / 蘭桂坊斜坡 (x: -18..18, z: 122..166)
    if (x >= -18 && x <= 18 && z >= 122 && z <= 166) {
      return ((z - 122) / 44) * 5.2;
    }

    return 0;
  }

  /**
   * 判斷該位置是否在維港海面上
   */
  isWater(x, z) {
    if (z > -42 && z < 42) {
      // 隧道內部不算落水
      if (Math.abs(x - 30) < 9.5) return false;
      return true;
    }
    return false;
  }

  buildWorld() {
    this._buildGroundAndHarbour();
    this._buildRoadsAndCrossings();
    this._buildCentralDistrict();
    this._buildMongKokDistrict();
    this._buildTSTWaterfront();
    this._buildThePeak();
    this._buildInstancedProps();
    this._buildDynamicTransit();
    this._buildInteractivePOIs();
  }

  _buildGroundAndHarbour() {
    // 港島地面 (z > 42)
    const hkIsland = new THREE.Mesh(
      new THREE.BoxGeometry(560, 4, 240),
      new THREE.MeshStandardMaterial({ color: 0x262b34, roughness: 0.9 })
    );
    hkIsland.position.set(0, -2, 162);
    hkIsland.receiveShadow = true;
    this.scene.add(hkIsland);

    // 九龍地面 (z < -42)
    const kowloon = new THREE.Mesh(
      new THREE.BoxGeometry(560, 4, 240),
      new THREE.MeshStandardMaterial({ color: 0x242932, roughness: 0.9 })
    );
    kowloon.position.set(0, -2, -162);
    kowloon.receiveShadow = true;
    this.scene.add(kowloon);

    // 維多利亞港動態波浪水面 (z: -42 .. +42)
    this.waterGeo = new THREE.PlaneGeometry(580, 86, 72, 20);
    this.waterGeo.rotateX(-Math.PI / 2);
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x062c49,
      emissive: 0x03182b,
      roughness: 0.18,
      metalness: 0.72,
      flatShading: true
    });
    this.waterMesh = new THREE.Mesh(this.waterGeo, waterMat);
    this.waterMesh.position.set(0, -1.2, 0);
    this.waterMesh.receiveShadow = true;
    this.scene.add(this.waterMesh);

    // 海濱防波堤石壆
    const seawallMat = new THREE.MeshStandardMaterial({ color: 0x555d69, roughness: 0.85 });
    [-42.5, 42.5].forEach((zPos) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(560, 2.2, 1.4), seawallMat);
      wall.position.set(0, -0.5, zPos);
      this.scene.add(wall);
    });
  }

  _buildRoadsAndCrossings() {
    const roadTex = createRoadTexture();
    roadTex.repeat.set(1, 16);
    this.roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: 0.75,
      metalness: 0.1
    });

    // 主要南北幹道：彌敦道 (九龍 x=0) 與中環干諾道/遮打道
    const nathanRoad = new THREE.Mesh(new THREE.PlaneGeometry(18, 220), this.roadMat);
    nathanRoad.rotation.x = -Math.PI / 2;
    nathanRoad.position.set(0, 0.04, -155);
    nathanRoad.receiveShadow = true;
    this.scene.add(nathanRoad);

    // 東西向幹道：九龍梳士巴利道 (z=-58)、旺角亞皆老街 (z=-120)、中環德輔道中 (z=72)
    const roadTexH = createRoadTexture();
    roadTexH.repeat.set(1, 22);
    const hRoadMat = new THREE.MeshStandardMaterial({ map: roadTexH, roughness: 0.75 });
    [-58, -120, 72, 118].forEach((zPos) => {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(16, 360), hRoadMat);
      road.rotation.x = -Math.PI / 2;
      road.rotation.z = Math.PI / 2;
      road.position.set(0, 0.04, zPos);
      road.receiveShadow = true;
      this.scene.add(road);
    });

    // 紅磡海底隧道 (x = 30, z: -76 .. +76)
    const tunnelFloor = new THREE.Mesh(
      new THREE.BoxGeometry(16, 0.5, 86),
      new THREE.MeshStandardMaterial({ color: 0x2b303a, roughness: 0.7 })
    );
    tunnelFloor.position.set(30, -6.7, 0);
    this.scene.add(tunnelFloor);

    // 隧道兩側發光牆壁與頂棚
    const tunnelWallMat = new THREE.MeshStandardMaterial({
      color: 0xdfe6e9,
      emissive: 0x2d3436,
      roughness: 0.5
    });
    [-7.5, 7.5].forEach((dx) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 5.5, 84), tunnelWallMat);
      wall.position.set(30 + dx, -3.8, 0);
      this.scene.add(wall);
    });
    const tunnelRoof = new THREE.Mesh(
      new THREE.BoxGeometry(16.5, 0.8, 84),
      new THREE.MeshStandardMaterial({ color: 0x1e272e })
    );
    tunnelRoof.position.set(30, -1.2, 0);
    this.scene.add(tunnelRoof);

    // 隧道南北斜坡引道
    [1, -1].forEach((dir) => {
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(16, 0.5, 35.5), tunnelFloor.material);
      ramp.position.set(30, -3.45, dir * 59);
      ramp.rotation.x = dir * Math.atan2(6.5, 34);
      this.scene.add(ramp);
    });

    // 隧道入口龍門架招牌
    const tunnelSignTex = createShopSignTexture('紅磡海底隧道', 'CROSS-HARBOUR TUNNEL', '#1b5e20', '#ffb300');
    [-72, 72].forEach((zPos) => {
      const gantry = new THREE.Mesh(
        new THREE.BoxGeometry(18, 3.2, 0.6),
        new THREE.MeshBasicMaterial({ map: tunnelSignTex })
      );
      gantry.position.set(30, 5.2, zPos);
      this.scene.add(gantry);
    });

    // 西九龍高架天橋 (x = -95, y = 9.5)
    const bridgeDeck = new THREE.Mesh(
      new THREE.BoxGeometry(14, 1.2, 170),
      new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.75 })
    );
    bridgeDeck.position.set(-95, 8.9, 0);
    bridgeDeck.castShadow = true;
    bridgeDeck.receiveShadow = true;
    this.scene.add(bridgeDeck);

    // 天橋斜坡引道
    [1, -1].forEach((dir) => {
      const ramp = new THREE.Mesh(new THREE.BoxGeometry(14, 1.0, 51), bridgeDeck.material);
      ramp.position.set(-95, 4.25, dir * 110);
      ramp.rotation.x = dir * Math.atan2(9.5, 50);
      this.scene.add(ramp);
    });
  }

  _buildCentralDistrict() {
    const glassTex = createBuildingFacadeTexture('glass');
    const glassMat = new THREE.MeshStandardMaterial({
      map: glassTex,
      roughness: 0.2,
      metalness: 0.65,
      emissive: 0x0b1f33,
      emissiveIntensity: 0.45
    });

    // 1. 中銀大廈 (Bank of China Tower) - 幾何三角形稜鏡結構 (x=45, z=115)
    const bocGroup = new THREE.Group();
    bocGroup.position.set(45, 0, 115);
    const bocMat = new THREE.MeshStandardMaterial({
      color: 0x80d8ff,
      emissive: 0x0b3b59,
      roughness: 0.15,
      metalness: 0.85
    });
    const prismHeights = [95, 76, 58, 42];
    const prismOffsets = [
      [-6, -6], [6, -6], [-6, 6], [6, 6]
    ];
    prismHeights.forEach((h, i) => {
      const geo = new THREE.CylinderGeometry(7.2, 7.2, h, 3);
      const mesh = new THREE.Mesh(geo, bocMat);
      mesh.position.set(prismOffsets[i][0], h / 2, prismOffsets[i][1]);
      mesh.rotation.y = (i * Math.PI) / 4;
      mesh.castShadow = true;
      bocGroup.add(mesh);
    });
    // 頂部雙天線
    [-3, 3].forEach((dx) => {
      const spire = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.35, 22, 6),
        new THREE.MeshBasicMaterial({ color: 0xe1f5fe })
      );
      spire.position.set(dx, 105, -2);
      bocGroup.add(spire);
    });
    this.scene.add(bocGroup);
    this.colliders.push({ minX: 31, maxX: 59, minZ: 101, maxZ: 129, maxY: 110 });

    // 2. IFC 國際金融中心二期 (x=-35, z=84)
    const ifcGroup = new THREE.Group();
    ifcGroup.position.set(-35, 0, 84);
    const ifcMain = new THREE.Mesh(new THREE.BoxGeometry(22, 108, 22), glassMat);
    ifcMain.position.y = 54;
    ifcMain.castShadow = true;
    ifcGroup.add(ifcMain);
    const ifcCrown = new THREE.Mesh(new THREE.BoxGeometry(15, 16, 15), glassMat);
    ifcCrown.position.y = 114;
    ifcGroup.add(ifcCrown);
    this.scene.add(ifcGroup);
    this.colliders.push({ minX: -46, maxX: -24, minZ: 73, maxZ: 95, maxY: 125 });

    // 周邊中環商業摩天大廈
    const centralTowers = [
      { x: 85, z: 92, w: 22, d: 20, h: 68 },
      { x: 85, z: 138, w: 24, d: 22, h: 82 },
      { x: -65, z: 108, w: 20, d: 20, h: 62 },
      { x: 14, z: 92, w: 18, d: 18, h: 55 }
    ];
    centralTowers.forEach((b) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), glassMat);
      m.position.set(b.x, b.h / 2, b.z);
      m.castShadow = true;
      this.scene.add(m);
      this.colliders.push({
        minX: b.x - b.w / 2,
        maxX: b.x + b.w / 2,
        minZ: b.z - b.d / 2,
        maxZ: b.z + b.d / 2,
        maxY: b.h
      });
    });

    // 3. 中環叮叮車軌道 (沿德輔道中 z = 72)
    const railMat = new THREE.MeshStandardMaterial({ color: 0x90a4ae, metalness: 0.9, roughness: 0.3 });
    [-1.1, 1.1].forEach((dz) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(280, 0.08, 0.14), railMat);
      rail.position.set(10, 0.07, 72 + dz);
      this.scene.add(rail);
    });

    // 4. 中環石板街 / 蘭桂坊斜坡 (x: -18..18, z: 122..166)
    const slopeGeo = new THREE.BoxGeometry(36, 0.6, 45);
    const slopeMat = new THREE.MeshStandardMaterial({ color: 0x454e59, roughness: 0.85 });
    const slope = new THREE.Mesh(slopeGeo, slopeMat);
    slope.position.set(0, 2.3, 144);
    slope.rotation.x = -Math.atan2(5.2, 44);
    slope.receiveShadow = true;
    this.scene.add(slope);

    // 蘭桂坊霓虹拱門
    const lkfTex = createNeonSignTexture('蘭桂坊 LKF', '#00e5ff', '#0b1021');
    const lkfSign = new THREE.Mesh(
      new THREE.PlaneGeometry(12, 3.6),
      new THREE.MeshBasicMaterial({ map: lkfTex, side: THREE.DoubleSide })
    );
    lkfSign.position.set(0, 7.5, 130);
    this.scene.add(lkfSign);
  }

  _buildMongKokDistrict() {
    // 1. 使用 InstancedMesh 批量渲染密集旺角/油麻地唐樓群 (效能優化 60 FPS)
    const tongLauTex = createBuildingFacadeTexture('tonglau');
    const tongLauMat = new THREE.MeshStandardMaterial({
      map: tongLauTex,
      roughness: 0.85
    });

    const blocks = [];
    // 彌敦道兩旁密集唐樓座標
    for (let z = -85; z >= -205; z -= 24) {
      blocks.push({ x: -24, z, w: 18, h: 20 + ((Math.abs(z) * 7) % 16), d: 18 });
      blocks.push({ x: -50, z, w: 20, h: 24 + ((Math.abs(z) * 5) % 18), d: 18 });
      blocks.push({ x: 56, z, w: 20, h: 22 + ((Math.abs(z) * 3) % 15), d: 18 });
      if (z < -130) {
        blocks.push({ x: 24, z, w: 18, h: 22 + ((Math.abs(z) * 9) % 14), d: 18 });
      }
    }

    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const instancedTongLau = new THREE.InstancedMesh(unitBox, tongLauMat, blocks.length);
    instancedTongLau.castShadow = true;
    instancedTongLau.receiveShadow = true;

    const dummy = new THREE.Object3D();
    blocks.forEach((b, i) => {
      dummy.position.set(b.x, b.h / 2, b.z);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      instancedTongLau.setMatrixAt(i, dummy.matrix);
      this.colliders.push({
        minX: b.x - b.w / 2,
        maxX: b.x + b.w / 2,
        minZ: b.z - b.d / 2,
        maxZ: b.z + b.d / 2,
        maxY: b.h
      });
    });
    this.scene.add(instancedTongLau);

    // 2. 高懸半空的巨型繁體中文霓虹燈招牌
    const signConfigs = [
      { text: '大押', color: '#ff1744', x: -8, y: 10.5, z: -96, w: 9, h: 4 },
      { text: '海鮮酒家', color: '#00e5ff', x: 9, y: 12.0, z: -112, w: 12, h: 4.2 },
      { text: '麻雀館', color: '#00e676', x: -9, y: 9.5, z: -138, w: 10, h: 4 },
      { text: '桑拿浴池', color: '#ff2e93', x: 9, y: 11.5, z: -158, w: 11, h: 4.2 },
      { text: '夜總會', color: '#ffd600', x: -8, y: 12.5, z: -182, w: 10, h: 4 }
    ];

    signConfigs.forEach((cfg) => {
      const tex = createNeonSignTexture(cfg.text, cfg.color);
      const signMesh = new THREE.Mesh(
        new THREE.BoxGeometry(cfg.w, cfg.h, 0.45),
        new THREE.MeshBasicMaterial({ map: tex })
      );
      signMesh.position.set(cfg.x, cfg.y, cfg.z);
      this.scene.add(signMesh);
      this.neonSigns.push({ mesh: signMesh, baseRotZ: 0, phase: Math.random() * 6.28 });
    });

    // 3. 廟街夜市攤檔與綠色鐵皮大排檔 (x: 16..28, z: -85..-105)
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0x1b5e20, roughness: 0.7 });
    const stallMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.8 });
    for (let i = 0; i < 4; i++) {
      const sz = -84 - i * 6.5;
      const stall = new THREE.Mesh(new THREE.BoxGeometry(5, 2.8, 4.2), stallMat);
      stall.position.set(17, 1.4, sz);
      this.scene.add(stall);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.2, 5), canopyMat);
      roof.position.set(17, 3.0, sz);
      this.scene.add(roof);
    }

    // 4. 旺角紅頂小巴站頭牌
    const minibusStopTex = createShopSignTexture('旺角小巴總站', '往 觀塘 / 荃灣 / 銅鑼灣', '#b71c1c', '#ffd600');
    const stopBoard = new THREE.Mesh(
      new THREE.BoxGeometry(5.5, 2.2, 0.3),
      new THREE.MeshBasicMaterial({ map: minibusStopTex })
    );
    stopBoard.position.set(12, 3.2, -116);
    this.scene.add(stopBoard);
  }

  _buildTSTWaterfront() {
    // 尖沙咀鐘樓 (x = -65, z = -50)
    const brickMat = new THREE.MeshStandardMaterial({ color: 0xa1493b, roughness: 0.85 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(7, 22, 7), brickMat);
    base.position.set(-65, 11, -50);
    base.castShadow = true;
    this.scene.add(base);

    const clockTop = new THREE.Mesh(
      new THREE.ConeGeometry(4.5, 8, 4),
      new THREE.MeshStandardMaterial({ color: 0xd7ccc8 })
    );
    clockTop.position.set(-65, 26, -50);
    clockTop.rotation.y = Math.PI / 4;
    this.scene.add(clockTop);
    this.colliders.push({ minX: -69, maxX: -61, minZ: -54, maxZ: -46, maxY: 30 });

    // 星光大道欄杆 (z = -43.5)
    const railMat = new THREE.MeshStandardMaterial({ color: 0xb0bec5, metalness: 0.7, roughness: 0.3 });
    const handrail = new THREE.Mesh(new THREE.BoxGeometry(190, 0.12, 0.12), railMat);
    handrail.position.set(-20, 1.1, -43.5);
    this.scene.add(handrail);
  }

  _buildThePeak() {
    // 太平山頂盤山公路斜坡幾何 (西南方 x < -115, z > 75)
    const mountainMat = new THREE.MeshStandardMaterial({ color: 0x1b3324, roughness: 0.95 });
    const peakHill = new THREE.Mesh(new THREE.ConeGeometry(95, 27, 8), mountainMat);
    peakHill.position.set(-195, 13, 190);
    this.scene.add(peakHill);

    // 盤山斜坡路面
    const peakRoad = new THREE.Mesh(
      new THREE.BoxGeometry(22, 1.0, 130),
      new THREE.MeshStandardMaterial({ color: 0x2c323d, roughness: 0.8 })
    );
    peakRoad.position.set(-155, 12.8, 126);
    peakRoad.rotation.y = -0.52;
    peakRoad.rotation.x = -0.21;
    peakRoad.receiveShadow = true;
    this.scene.add(peakRoad);

    // 山頂平台與凌霄閣 (The Peak Tower)
    const plateau = new THREE.Mesh(
      new THREE.BoxGeometry(75, 26, 68),
      new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.85 })
    );
    plateau.position.set(-195, 13, 190);
    plateau.receiveShadow = true;
    this.scene.add(plateau);

    // 凌霄閣招牌「鑊形」觀景台建築
    const towerBase = new THREE.Mesh(
      new THREE.BoxGeometry(24, 10, 16),
      new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.4 })
    );
    towerBase.position.set(-205, 31, 200);
    this.scene.add(towerBase);

    const wokRoof = new THREE.Mesh(
      new THREE.CylinderGeometry(18, 11, 5.5, 4),
      new THREE.MeshStandardMaterial({ color: 0x455a64, emissive: 0x0d2137, metalness: 0.6 })
    );
    wokRoof.position.set(-205, 38, 200);
    wokRoof.rotation.y = Math.PI / 4;
    this.scene.add(wokRoof);

    const peakSignTex = createNeonSignTexture('太平山頂 凌霄閣', '#00e5ff', '#0c1524');
    const peakSign = new THREE.Mesh(
      new THREE.BoxGeometry(14, 3.2, 0.4),
      new THREE.MeshBasicMaterial({ map: peakSignTex })
    );
    peakSign.position.set(-205, 35, 191.5);
    this.scene.add(peakSign);
  }

  _buildInstancedProps() {
    // 使用 InstancedMesh 渲染全城路燈與交通錐
    const lampPositions = [];
    for (let z = -210; z <= -70; z += 28) {
      lampPositions.push([-10.5, 0, z], [10.5, 0, z]);
    }
    for (let x = -80; x <= 110; x += 32) {
      lampPositions.push([x, 0, 62], [x, 0, 82]);
    }

    const poleGeo = new THREE.CylinderGeometry(0.14, 0.18, 6.5, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x607d8b, metalness: 0.6 });
    const instancedPoles = new THREE.InstancedMesh(poleGeo, poleMat, lampPositions.length);
    const bulbGeo = new THREE.SphereGeometry(0.35, 8, 8);
    const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffe082 });
    const instancedBulbs = new THREE.InstancedMesh(bulbGeo, bulbMat, lampPositions.length);

    const dummy = new THREE.Object3D();
    lampPositions.forEach((pos, i) => {
      dummy.position.set(pos[0], 3.25, pos[2]);
      dummy.updateMatrix();
      instancedPoles.setMatrixAt(i, dummy.matrix);

      dummy.position.set(pos[0], 6.6, pos[2]);
      dummy.updateMatrix();
      instancedBulbs.setMatrixAt(i, dummy.matrix);
    });
    this.scene.add(instancedPoles, instancedBulbs);

    // 可撞飛的路邊水馬與垃圾桶（供雙層巴士等撞飛）
    const barrierGeo = new THREE.BoxGeometry(1.8, 0.95, 0.7);
    const barrierMatRed = new THREE.MeshStandardMaterial({ color: 0xe53935, roughness: 0.4 });
    const binGeo = new THREE.CylinderGeometry(0.35, 0.32, 1.0, 8);
    const binMat = new THREE.MeshStandardMaterial({ color: 0xff6f00, roughness: 0.5 });

    const propCoords = [
      { x: 9.5, z: -78, type: 'barrier' }, { x: 9.5, z: -82, type: 'barrier' },
      { x: -9.5, z: -102, type: 'bin' }, { x: -9.5, z: -128, type: 'bin' },
      { x: 18, z: 66, type: 'barrier' }, { x: 22, z: 66, type: 'barrier' },
      { x: -25, z: 66, type: 'bin' }, { x: 40, z: 66, type: 'bin' }
    ];

    propCoords.forEach((p) => {
      const mesh = new THREE.Mesh(
        p.type === 'barrier' ? barrierGeo : binGeo,
        p.type === 'barrier' ? barrierMatRed : binMat
      );
      mesh.position.set(p.x, 0.5, p.z);
      mesh.castShadow = true;
      this.scene.add(mesh);
      this.knockables.push({
        mesh,
        vx: 0,
        vy: 0,
        vz: 0,
        rotVel: 0,
        knocked: false
      });
    });

    // 快相機 (Speed Cameras) - 超速衝過會被拍照觸發通緝
    const camCoords = [
      { x: 10.5, z: -145, label: '彌敦道快相機' },
      { x: -20, z: 63, label: '中環干諾道快相機' }
    ];
    camCoords.forEach((c) => {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.8, 1.2, 0.8),
        new THREE.MeshStandardMaterial({ color: 0xffd600 })
      );
      box.position.set(c.x, 2.4, c.z);
      this.scene.add(box);
      this.speedCameras.push({ x: c.x, z: c.z, label: c.label, cooldown: 0 });
    });
  }

  _buildDynamicTransit() {
    // 1. 中環雙層綠色「叮叮車」
    for (let i = 0; i < 2; i++) {
      const tram = new THREE.Group();
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(8.5, 4.4, 2.3),
        new THREE.MeshStandardMaterial({ color: 0x1b5e20, roughness: 0.4 })
      );
      body.position.y = 2.4;
      tram.add(body);
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(8.6, 0.4, 2.4),
        new THREE.MeshStandardMaterial({ color: 0xf5f5f5 })
      );
      roof.position.y = 4.7;
      tram.add(roof);

      tram.position.set(i === 0 ? -90 : 80, 0, 72 + (i === 0 ? -1.1 : 1.1));
      this.scene.add(tram);
      this.trams.push({ mesh: tram, dir: i === 0 ? 1 : -1, speed: 9 });
    }

    // 2. 維港天星小輪 (Star Ferry)
    for (let i = 0; i < 2; i++) {
      const ferry = new THREE.Group();
      const hull = new THREE.Mesh(
        new THREE.BoxGeometry(6.5, 2.0, 16),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 })
      );
      hull.position.y = 0.2;
      ferry.add(hull);
      const lower = new THREE.Mesh(
        new THREE.BoxGeometry(6.2, 1.4, 13),
        new THREE.MeshStandardMaterial({ color: 0x1b5e20 })
      );
      lower.position.y = 1.6;
      ferry.add(lower);
      const upper = new THREE.Mesh(
        new THREE.BoxGeometry(5.6, 1.6, 11),
        new THREE.MeshStandardMaterial({ color: 0xfafafa })
      );
      upper.position.y = 3.0;
      ferry.add(upper);

      ferry.position.set(i === 0 ? -62 : 68, -0.8, i === 0 ? -25 : 22);
      this.scene.add(ferry);
      this.ferries.push({ mesh: ferry, dir: i === 0 ? 1 : -1, speed: 5.5 });
    }
  }

  _buildInteractivePOIs() {
    const addPOI = (type, x, z, title, sub, bg, accent, promptText) => {
      const group = new THREE.Group();
      group.position.set(x, 0, z);

      const pillar = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 3.6, 2.2),
        new THREE.MeshStandardMaterial({ color: 0x263238 })
      );
      pillar.position.y = 1.8;
      group.add(pillar);

      const signTex = createShopSignTexture(title, sub, bg, accent);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 1.2),
        new THREE.MeshBasicMaterial({ map: signTex, side: THREE.DoubleSide })
      );
      sign.position.set(0, 4.3, 0);
      group.add(sign);

      // 發光地面互動光環
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(2.2, 2.7, 24),
        new THREE.MeshBasicMaterial({ color: accent, side: THREE.DoubleSide })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      group.add(ring);

      this.scene.add(group);
      this.pois.push({ type, x, z, radius: 5.5, promptText, label: title });
    };

    // 便利店（搶劫獲取隨身現金）
    addPOI('store', -14, -92, '7-11 便利店', '24小時營業 (按 E 搶劫)', '#00695c', '#ff6d00', '按 [E] 搶劫便利店收銀機');
    addPOI('store', 18, 102, 'OK 便利店', '中環分店 (按 E 搶劫)', '#0d47a1', '#ff1744', '按 [E] 搶劫便利店收銀機');

    // 匯豐 / 中銀櫃員機 (ATM 洗錢存入銀行)
    addPOI('atm', 13, -104, '匯豐 HSBC ATM', '存入隨身現金至銀行', '#b71c1c', '#00e676', '按 [E] 使用 ATM 存入所有現金');
    addPOI('atm', 26, 86, '中銀 BOC ATM', '存入隨身現金至銀行', '#880e4f', '#00e676', '按 [E] 使用 ATM 存入所有現金');

    // 加德士 / 蜆殼油站 (維修車身 + 入油)
    addPOI('gas', -36, -68, '加德士 CALTEX', '入油 & 車身快修', '#c62828', '#ff9100', '按 [E] 免費入油並維修座駕');
    addPOI('gas', 62, 62, '蜆殼 SHELL', '入油 & 車身快修', '#f9a825', '#ff3d00', '按 [E] 免費入油並維修座駕');

    // 後巷 / 時裝店 (更換衣服清除 [服裝] 通緝線索)
    addPOI('outfit', -28, -135, '旺角潮流時裝 / 後巷', '更換服裝清除通緝特徵', '#4a148c', '#ff4081', '按 [E] 更換衣服 (清除服裝線索)');
    addPOI('outfit', -10, 128, '蘭桂坊後巷', '更換服裝清除通緝特徵', '#311b92', '#ff4081', '按 [E] 更換衣服 (清除服裝線索)');
  }

  /**
   * 每幀更新水面波浪、天星小輪、叮叮車、可撞飛物件與霓虹燈風吹搖擺
   */
  update(dt, time, windStrength = 0) {
    // 1. 維港波浪動畫
    if (this.waterGeo) {
      const pos = this.waterGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const vz = pos.getZ(i);
        const wave = Math.sin(vx * 0.08 + time * 1.8) * 0.25 + Math.cos(vz * 0.12 + time * 1.4) * 0.2;
        pos.setY(i, wave);
      }
      pos.needsUpdate = true;
    }

    // 2. 叮叮車巡航
    this.trams.forEach((t) => {
      t.mesh.position.x += t.dir * t.speed * dt;
      if (t.mesh.position.x > 130) t.dir = -1;
      if (t.mesh.position.x < -110) t.dir = 1;
    });

    // 3. 天星小輪來回航行
    this.ferries.forEach((f) => {
      f.mesh.position.z += f.dir * f.speed * dt;
      f.mesh.rotation.y = f.dir > 0 ? 0 : Math.PI;
      if (f.mesh.position.z > 30) f.dir = -1;
      if (f.mesh.position.z < -30) f.dir = 1;
    });

    // 4. 八號風球強風吹動霓虹燈招牌
    this.neonSigns.forEach((n) => {
      if (windStrength > 0.05) {
        n.mesh.rotation.z = Math.sin(time * 5.5 + n.phase) * 0.09 * windStrength;
      } else {
        n.mesh.rotation.z *= 0.9;
      }
    });

    // 5. 被撞飛的水馬/垃圾桶物理衰減
    this.knockables.forEach((k) => {
      if (!k.knocked) return;
      k.mesh.position.x += k.vx * dt;
      k.mesh.position.y += k.vy * dt;
      k.mesh.position.z += k.vz * dt;
      k.mesh.rotation.x += k.rotVel * dt;
      k.mesh.rotation.z += k.rotVel * 0.7 * dt;
      k.vy -= 18 * dt;
      if (k.mesh.position.y < 0.45) {
        k.mesh.position.y = 0.45;
        k.vy = 0;
        k.vx *= 0.85;
        k.vz *= 0.85;
        k.rotVel *= 0.85;
      }
    });

    // 6. 快相機冷卻
    this.speedCameras.forEach((c) => {
      if (c.cooldown > 0) c.cooldown -= dt;
    });
  }
}
