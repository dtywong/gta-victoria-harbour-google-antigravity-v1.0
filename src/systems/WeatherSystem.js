import * as THREE from 'three';

/**
 * 動態天氣與日夜循環系統
 * 支援：維港夜景 (night)、晴朗黃昏 (dusk)、八號風球暴雨 (typhoon)
 */
export class WeatherSystem {
  constructor(scene, mapBuilder) {
    this.scene = scene;
    this.map = mapBuilder;
    this.mode = 'night';
    this.windStrength = 0;

    // 燈光建立
    this.ambientLight = new THREE.AmbientLight(0x4a6491, 0.85);
    this.scene.add(this.ambientLight);

    this.sunLight = new THREE.DirectionalLight(0x90caf9, 1.15);
    this.sunLight.position.set(80, 120, 60);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 420;
    const d = 160;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.scene.add(this.sunLight);

    // 八號風球雨滴粒子系統
    this.rainCount = 1200;
    this.rainGeo = new THREE.BufferGeometry();
    const positions = new Float32Array(this.rainCount * 3);
    for (let i = 0; i < this.rainCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 140;
      positions[i * 3 + 1] = Math.random() * 50;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 140;
    }
    this.rainGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const rainMat = new THREE.PointsMaterial({
      color: 0xaad8ff,
      size: 0.45,
      transparent: true,
      opacity: 0.65
    });
    this.rainPoints = new THREE.Points(this.rainGeo, rainMat);
    this.rainPoints.visible = false;
    this.scene.add(this.rainPoints);

    this.setWeather('night');
  }

  setWeather(mode) {
    this.mode = mode;

    if (mode === 'night') {
      this.scene.background = new THREE.Color(0x060b19);
      this.scene.fog = new THREE.FogExp2(0x060b19, 0.0032);
      this.ambientLight.color.setHex(0x4b6584);
      this.ambientLight.intensity = 0.9;
      this.sunLight.color.setHex(0x82b1ff);
      this.sunLight.intensity = 1.05;
      this.sunLight.position.set(80, 120, 60);
      this.rainPoints.visible = false;
      this.windStrength = 0.1;
      if (this.map.roadMat) {
        this.map.roadMat.roughness = 0.65;
        this.map.roadMat.metalness = 0.15;
      }
    } else if (mode === 'dusk') {
      this.scene.background = new THREE.Color(0xff7e5f);
      this.scene.fog = new THREE.FogExp2(0xd96b52, 0.0026);
      this.ambientLight.color.setHex(0xffb74d);
      this.ambientLight.intensity = 1.05;
      this.sunLight.color.setHex(0xffab40);
      this.sunLight.intensity = 1.7;
      this.sunLight.position.set(-140, 48, 40);
      this.rainPoints.visible = false;
      this.windStrength = 0.15;
      if (this.map.roadMat) {
        this.map.roadMat.roughness = 0.78;
        this.map.roadMat.metalness = 0.08;
      }
    } else if (mode === 'typhoon') {
      // 八號風球暴雨：陰暗天色、濕滑路面高反光、強風與暴雨粒子
      this.scene.background = new THREE.Color(0x0d1520);
      this.scene.fog = new THREE.FogExp2(0x101c2b, 0.0055);
      this.ambientLight.color.setHex(0x3a4f66);
      this.ambientLight.intensity = 0.75;
      this.sunLight.color.setHex(0x64b5f6);
      this.sunLight.intensity = 0.75;
      this.rainPoints.visible = true;
      this.windStrength = 1.0;
      if (this.map.roadMat) {
        this.map.roadMat.roughness = 0.18;
        this.map.roadMat.metalness = 0.55;
      }
    }
  }

  update(dt, targetPos) {
    if (!this.rainPoints.visible) return;

    this.rainPoints.position.set(targetPos.x, 0, targetPos.z);
    const posAttr = this.rainGeo.attributes.position;
    for (let i = 0; i < this.rainCount; i++) {
      let x = posAttr.getX(i) + 12 * dt; // 強風斜雨
      let y = posAttr.getY(i) - 48 * dt;
      if (y < 0) y = 45;
      if (x > 70) x = -70;
      posAttr.setX(i, x);
      posAttr.setY(i, y);
    }
    posAttr.needsUpdate = true;
  }
}
