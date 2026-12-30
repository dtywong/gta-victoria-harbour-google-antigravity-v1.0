/**
 * 港式 HUD 與左下角圓形雷達小地圖繪製器
 */
export class HUD {
  constructor() {
    this.elName = document.getElementById('protagonist-name');
    this.elAvatar = document.getElementById('protagonist-avatar');
    this.elZone = document.getElementById('protagonist-zone');
    this.elHpBar = document.getElementById('hp-bar');

    this.elStarsWrap = document.getElementById('wanted-stars');
    this.starEls = Array.from(this.elStarsWrap.querySelectorAll('.star'));
    this.elClueFace = document.getElementById('clue-face');
    this.elClueOutfit = document.getElementById('clue-outfit');
    this.elClueVehicle = document.getElementById('clue-vehicle');

    this.elCash = document.getElementById('cash-amount');
    this.elBank = document.getElementById('bank-amount');

    this.elWitnessBox = document.getElementById('witness-container');
    this.elWitnessCrime = document.getElementById('witness-crime');
    this.elWitnessBar = document.getElementById('witness-bar-fill');

    this.elVehHud = document.getElementById('vehicle-hud');
    this.elVehName = document.getElementById('veh-name');
    this.elVehSpeed = document.getElementById('veh-speed-val');
    this.elFuelBar = document.getElementById('fuel-bar');
    this.elVehHpBar = document.getElementById('veh-hp-bar');

    this.elPrompt = document.getElementById('interaction-prompt');
    this.elSubtitle = document.getElementById('subtitle-box');
    this.subtitleTimer = 0;

    this.elOverlay = document.getElementById('status-overlay');
    this.elOverlayTitle = document.getElementById('overlay-title');
    this.elOverlayDesc = document.getElementById('overlay-desc');

    this.minimapCanvas = document.getElementById('minimap-canvas');
    this.mCtx = this.minimapCanvas.getContext('2d');
  }

  showSubtitle(text, duration = 4.2) {
    this.elSubtitle.textContent = text;
    this.elSubtitle.classList.remove('hidden');
    this.subtitleTimer = duration;
  }

  showOverlay(title, desc) {
    this.elOverlayTitle.textContent = title;
    this.elOverlayDesc.textContent = desc;
    this.elOverlay.classList.remove('hidden');
    setTimeout(() => this.elOverlay.classList.add('hidden'), 3200);
  }

  /**
   * 判斷主角當前所處香港分區名稱
   */
  _getZoneName(x, z) {
    if (z > -42 && z < 42) {
      if (Math.abs(x - 30) < 12) return '紅磡海底隧道';
      if (Math.abs(x + 95) < 10) return '西九龍高架天橋';
      return '維多利亞港';
    }
    if (z <= -42 && z > -75) return '尖沙咀海濱 / 星光大道';
    if (z <= -75) return '旺角 / 油麻地';
    if (x < -120 && z > 80) return '太平山頂 / 凌霄閣';
    return '中環金融區';
  }

  update(dt, state) {
    const { player, cash, bank, wanted, vehicles, pois, promptText } = state;
    const pos = player.getPosition();

    // 字幕倒數
    if (this.subtitleTimer > 0) {
      this.subtitleTimer -= dt;
      if (this.subtitleTimer <= 0) {
        this.elSubtitle.classList.add('hidden');
      }
    }

    // 主角資訊
    this.elName.textContent = player.name;
    this.elAvatar.textContent = player.badge;
    this.elZone.textContent = this._getZoneName(pos.x, pos.z);
    this.elHpBar.style.width = `${player.hp}%`;

    // 金錢
    this.elCash.textContent = `$HKD ${cash.toLocaleString()}`;
    this.elBank.textContent = `$HKD ${bank.toLocaleString()}`;

    // 通緝星數與線索
    this.starEls.forEach((el, idx) => {
      el.classList.toggle('active', idx < wanted.stars);
    });
    this.elStarsWrap.classList.toggle('flashing', wanted.stars > 0 && wanted.inPoliceSight);

    this.elClueFace.classList.toggle('locked', wanted.clues.face);
    this.elClueOutfit.classList.toggle('locked', wanted.clues.outfit);
    this.elClueVehicle.classList.toggle('locked', wanted.clues.vehicle);

    // 目擊者報警進度條
    if (wanted.witnessActive) {
      this.elWitnessBox.classList.remove('hidden');
      this.elWitnessCrime.textContent = wanted.witnessCrime;
      this.elWitnessBar.style.width = `${Math.min(100, wanted.witnessProgress)}%`;
    } else {
      this.elWitnessBox.classList.add('hidden');
    }

    // 載具儀表板
    if (player.vehicle) {
      this.elVehHud.classList.remove('hidden');
      this.elVehName.textContent = `${player.vehicle.spec.name} [${player.vehicle.plate}]`;
      this.elVehSpeed.textContent = Math.round(player.vehicle.speed * 3.2);
      this.elFuelBar.style.width = `${player.vehicle.fuel}%`;
      this.elVehHpBar.style.width = `${player.vehicle.hp}%`;
    } else {
      this.elVehHud.classList.add('hidden');
    }

    // 互動提示
    if (promptText) {
      this.elPrompt.textContent = promptText;
      this.elPrompt.classList.remove('hidden');
    } else {
      this.elPrompt.classList.add('hidden');
    }

    // 繪製圓形雷達小地圖
    this._drawMinimap(pos, player.getRotationY(), vehicles, pois, wanted.stars > 0);
  }

  _drawMinimap(playerPos, rotY, vehicles, pois, isWanted) {
    const ctx = this.mCtx;
    const size = 210;
    const half = size / 2;
    const scale = 0.55; // 1m = 0.55px

    ctx.clearRect(0, 0, size, size);
    ctx.save();
    ctx.beginPath();
    ctx.arc(half, half, half - 2, 0, Math.PI * 2);
    ctx.clip();

    // 陸地背景
    ctx.fillStyle = '#141d2e';
    ctx.fillRect(0, 0, size, size);

    // 座標轉換輔助：以玩家為中心
    const toMap = (wx, wz) => ({
      x: half + (wx - playerPos.x) * scale,
      y: half + (wz - playerPos.z) * scale
    });

    // 維多利亞港海岸線 (z: -42 .. +42)
    const harbourTop = toMap(0, -42).y;
    const harbourBot = toMap(0, 42).y;
    ctx.fillStyle = '#072a4a';
    ctx.fillRect(0, harbourTop, size, harbourBot - harbourTop);

    // 主要道路線條
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 6;
    // 彌敦道 x=0
    const nathanX = toMap(0, 0).x;
    ctx.beginPath();
    ctx.moveTo(nathanX, 0);
    ctx.lineTo(nathanX, harbourTop);
    ctx.stroke();

    // 紅磡海底隧道 x=30 與 西九龍天橋 x=-95
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 5;
    [30, -95].forEach((rx) => {
      const mx = toMap(rx, 0).x;
      ctx.beginPath();
      ctx.moveTo(mx, 0);
      ctx.lineTo(mx, size);
      ctx.stroke();
    });

    // POI 圖示 (ATM / 油站 / 便利店 / 換衫)
    pois.forEach((p) => {
      const mp = toMap(p.x, p.z);
      ctx.fillStyle =
        p.type === 'atm' ? '#00e676' : p.type === 'gas' ? '#ff9100' : '#ff4081';
      ctx.beginPath();
      ctx.arc(mp.x, mp.y, 4, 0, Math.PI * 2);
      ctx.fill();
    });

    // 警車位置與視野扇形區域
    vehicles.forEach((v) => {
      if (!v.isPoliceAI) return;
      const mp = toMap(v.mesh.position.x, v.mesh.position.z);

      if (isWanted) {
        // 警車視野扇形
        ctx.fillStyle = 'rgba(255, 42, 85, 0.25)';
        ctx.beginPath();
        ctx.moveTo(mp.x, mp.y);
        const angle = Math.PI / 2 - v.mesh.rotation.y;
        ctx.arc(mp.x, mp.y, 32, angle - 0.55, angle + 0.55);
        ctx.closePath();
        ctx.fill();
      }

      ctx.fillStyle = '#00b0ff';
      ctx.beginPath();
      ctx.arc(mp.x, mp.y, 4.2, 0, Math.PI * 2);
      ctx.fill();
    });

    // 玩家中心箭頭
    ctx.save();
    ctx.translate(half, half);
    ctx.rotate(-rotY + Math.PI);
    ctx.fillStyle = '#ffea00';
    ctx.beginPath();
    ctx.moveTo(0, -7);
    ctx.lineTo(5, 6);
    ctx.lineTo(0, 3);
    ctx.lineTo(-5, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }
}
