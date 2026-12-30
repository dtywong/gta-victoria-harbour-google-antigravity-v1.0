import * as THREE from 'three';
import { SoundEngine } from './audio/SoundEngine.js';
import { MapBuilder } from './world/MapBuilder.js';
import { VehicleManager } from './entities/VehicleManager.js';
import { PlayerManager } from './entities/PlayerManager.js';
import { TrafficAndPeds } from './entities/TrafficAndPeds.js';
import { WantedSystem } from './systems/WantedSystem.js';
import { WeatherSystem } from './systems/WeatherSystem.js';
import { HUD } from './ui/HUD.js';

/**
 * 《GTA: Victoria Harbour》主程式入口
 */
class Game {
  constructor() {
    this.container = document.getElementById('game-container');
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.5, 900);
    this.camPos = new THREE.Vector3(0, 20, -130);
    this.camLook = new THREE.Vector3(0, 0, -108);
    this.cameraMode = 'third'; // 'third' | 'top'

    // 雙軌金錢系統
    this.cash = 2500;
    this.bank = 15000;

    // 核心系統初始化
    this.sound = new SoundEngine();
    this.hud = new HUD();
    this.map = new MapBuilder(this.scene);
    this.weather = new WeatherSystem(this.scene, this.map);
    this.wanted = new WantedSystem(this.sound, (msg) => this.hud.showSubtitle(msg));
    this.vehicles = new VehicleManager(this.scene, this.map, this.sound);
    this.players = new PlayerManager(this.scene, this.map);
    this.peds = new TrafficAndPeds(this.scene, this.map);

    this.keys = {};
    this.clock = new THREE.Clock();

    this._bindEvents();
    this.hud.showSubtitle('歡迎來到《GTA: Victoria Harbour》— 按 F 搶車，Tab 切換雙主角，1/2/3 切換天氣！', 6);
    this._loop();
  }

  _bindEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    window.addEventListener('keydown', (e) => {
      this.sound.unlock();
      const code = e.code;
      this.keys[code] = true;

      if (code === 'KeyF') this._handleEnterExitVehicle();
      if (code === 'KeyE') this._handleInteractPOI();
      if (code === 'Tab') {
        e.preventDefault();
        const nextP = this.players.switchProtagonist();
        this.hud.showSubtitle(`已切換主角：${nextP.name}`);
      }
      if (code === 'KeyV') this._toggleCamera();
      if (code === 'Digit1') this._switchWeather('night');
      if (code === 'Digit2') this._switchWeather('dusk');
      if (code === 'Digit3') this._switchWeather('typhoon');
    });

    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
    });

    // HUD 按鈕綁定
    document.querySelectorAll('.weather-controls .hud-btn[data-weather]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.sound.unlock();
        this._switchWeather(btn.dataset.weather);
      });
    });

    document.getElementById('btn-camera').addEventListener('click', () => {
      this.sound.unlock();
      this._toggleCamera();
    });
  }

  _switchWeather(mode) {
    this.weather.setWeather(mode);
    document.querySelectorAll('.weather-controls .hud-btn[data-weather]').forEach((b) => {
      b.classList.toggle('active', b.dataset.weather === mode);
    });
    const labels = { night: '維港夜景', dusk: '晴朗黃昏', typhoon: '八號風球暴雨' };
    this.hud.showSubtitle(`天氣已切換為：${labels[mode]}`);
  }

  _toggleCamera() {
    this.cameraMode = this.cameraMode === 'third' ? 'top' : 'third';
    this.hud.showSubtitle(`鏡頭模式：${this.cameraMode === 'third' ? '第三人稱追隨' : '經典俯視角'}`);
  }

  /**
   * 讀取鍵盤與手掣 (Gamepad API) 輸入
   */
  _getInput() {
    const input = {
      forward: this.keys['KeyW'] || this.keys['ArrowUp'],
      backward: this.keys['KeyS'] || this.keys['ArrowDown'],
      left: this.keys['KeyA'] || this.keys['ArrowLeft'],
      right: this.keys['KeyD'] || this.keys['ArrowRight'],
      brake: this.keys['Space']
    };

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = pads[0];
    if (gp) {
      if (gp.axes[1] < -0.25 || gp.buttons[7]?.pressed) input.forward = true;
      if (gp.axes[1] > 0.25 || gp.buttons[6]?.pressed) input.backward = true;
      if (gp.axes[0] < -0.25) input.left = true;
      if (gp.axes[0] > 0.25) input.right = true;
      if (gp.buttons[0]?.pressed) input.brake = true;
    }
    return input;
  }

  /**
   * 按 F 鍵上車 / 搶車 / 落車
   */
  _handleEnterExitVehicle() {
    const p = this.players.protagonists[this.players.activeIndex];
    if (p.vehicle) {
      // 落車
      const v = p.vehicle;
      v.driver = null;
      p.vehicle = null;
      p.mesh.visible = true;
      p.mesh.position.set(
        v.mesh.position.x + Math.cos(v.mesh.rotation.y) * 2.2,
        v.mesh.position.y,
        v.mesh.position.z - Math.sin(v.mesh.rotation.y) * 2.2
      );
      return;
    }

    // 尋找最近載具
    let nearest = null;
    let bestDist = 5.5;
    for (const v of this.vehicles.vehicles) {
      const d = Math.hypot(
        p.mesh.position.x - v.mesh.position.x,
        p.mesh.position.z - v.mesh.position.z
      );
      if (d < bestDist) {
        bestDist = d;
        nearest = v;
      }
    }

    if (nearest) {
      p.vehicle = nearest;
      nearest.driver = p;
      // 搶車若原本在通緝且換了另一部車，可清除舊車牌線索；否則觸發搶車目擊
      if (this.wanted.stars > 0 && this.wanted.clues.vehicle) {
        this.wanted.clearVehicleClue();
      } else {
        this.wanted.reportCrime('街頭搶車', nearest.type === 'police' ? 3 : 1, {
          face: true,
          outfit: true,
          vehicle: true
        });
      }
    }
  }

  /**
   * 尋找附近可互動設施 (便利店 / ATM / 油站 / 換衫)
   */
  _findNearbyPOI() {
    const pPos = this.players.getActive().getPosition();
    for (const poi of this.map.pois) {
      const d = Math.hypot(pPos.x - poi.x, pPos.z - poi.z);
      if (d <= poi.radius) return poi;
    }
    return null;
  }

  _handleInteractPOI() {
    const poi = this._findNearbyPOI();
    if (!poi) return;
    const p = this.players.protagonists[this.players.activeIndex];

    if (poi.type === 'store') {
      const loot = 1800 + Math.floor(Math.random() * 2500);
      this.cash += loot;
      this.sound.playCash();
      this.wanted.reportCrime(`搶劫 ${poi.label}`, 2, {
        face: true,
        outfit: true,
        vehicle: Boolean(p.vehicle)
      });
      this.hud.showSubtitle(`搶劫成功！獲得隨身現金 $HKD ${loot.toLocaleString()}，快去 ATM 存錢！`);
    } else if (poi.type === 'atm') {
      if (this.cash > 0) {
        const deposited = this.cash;
        this.bank += deposited;
        this.cash = 0;
        this.sound.playCash();
        this.hud.showSubtitle(`已透過 ${poi.label} 存入 $HKD ${deposited.toLocaleString()} 至銀行戶口！`);
      } else {
        this.hud.showSubtitle('你身上沒有現金需要存入。');
      }
    } else if (poi.type === 'gas') {
      if (p.vehicle) {
        p.vehicle.fuel = 100;
        p.vehicle.hp = 100;
        this.sound.playCash();
        this.hud.showSubtitle(`已在 ${poi.label} 入滿油並修復車身損毀！`);
      } else {
        this.hud.showSubtitle('請先駕駛載具駛入油站！');
      }
    } else if (poi.type === 'outfit') {
      this.players.changeOutfit();
      this.wanted.clearOutfitClue();
    }
  }

  /**
   * 檢測中環/彌敦道快相機超速
   */
  _checkSpeedCameras(activePlayer) {
    if (!activePlayer.vehicle || activePlayer.vehicle.speed < 25) return;
    const pos = activePlayer.getPosition();
    for (const cam of this.map.speedCameras) {
      if (cam.cooldown > 0) continue;
      const d = Math.hypot(pos.x - cam.x, pos.z - cam.z);
      if (d < 10) {
        cam.cooldown = 12;
        this.wanted.reportCrime(`${cam.label} 超速衝卡`, 1, { vehicle: true });
      }
    }
  }

  _handleBusted() {
    const lost = this.cash;
    this.cash = 0;
    this.hud.showOverlay(
      'BUSTED 已被拘捕',
      `隨身現金 $HKD ${lost.toLocaleString()} 已被警方沒收，銀行存款 $HKD ${this.bank.toLocaleString()} 安全保留。`
    );
    // 重置主角位置到安全地點
    const p = this.players.protagonists[this.players.activeIndex];
    if (p.vehicle) {
      p.vehicle.driver = null;
      p.vehicle = null;
    }
    p.mesh.visible = true;
    p.mesh.position.set(-6, 0, -108);
  }

  _updateCamera(dt, activePlayer) {
    const pos = activePlayer.getPosition();
    const rotY = activePlayer.getRotationY();

    let desiredPos;
    let desiredLook;

    if (this.cameraMode === 'top') {
      desiredPos = new THREE.Vector3(pos.x, pos.y + 52, pos.z + 20);
      desiredLook = new THREE.Vector3(pos.x, pos.y, pos.z);
    } else {
      const dist = activePlayer.vehicle ? 11.5 : 6.8;
      const height = activePlayer.vehicle ? 4.8 : 3.2;
      desiredPos = new THREE.Vector3(
        pos.x - Math.sin(rotY) * dist,
        pos.y + height,
        pos.z - Math.cos(rotY) * dist
      );
      desiredLook = new THREE.Vector3(
        pos.x + Math.sin(rotY) * 4,
        pos.y + 1.4,
        pos.z + Math.cos(rotY) * 4
      );
    }

    // 平滑過渡（切換雙主角時會有電影感飛鏡效果）
    const lerpSpeed = Math.min(1, dt * 6.5);
    this.camPos.lerp(desiredPos, lerpSpeed);
    this.camLook.lerp(desiredLook, lerpSpeed);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
  }

  _loop() {
    requestAnimationFrame(() => this._loop());

    const dt = Math.min(0.05, this.clock.getDelta());
    const elapsed = this.clock.elapsedTime;
    const input = this._getInput();
    const activePlayer = this.players.getActive();

    this.map.update(dt, elapsed, this.weather.windStrength);
    this.players.update(dt, input);
    this.vehicles.update(dt, input, activePlayer, this.wanted);
    this.peds.update(dt, activePlayer, this.wanted);
    this._checkSpeedCameras(activePlayer);
    this.wanted.update(dt, activePlayer, this.vehicles.vehicles, () => this._handleBusted());
    this.weather.update(dt, activePlayer.getPosition());
    this._updateCamera(dt, activePlayer);

    const nearbyPOI = this._findNearbyPOI();
    this.hud.update(dt, {
      player: activePlayer,
      cash: this.cash,
      bank: this.bank,
      wanted: this.wanted,
      vehicles: this.vehicles.vehicles,
      pois: this.map.pois,
      promptText: nearbyPOI ? nearbyPOI.promptText : ''
    });

    this.renderer.render(this.scene, this.camera);
  }
}

new Game();
