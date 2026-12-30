/**
 * GTA 6 擬真通緝與目擊者系統 (Witness & Heat System)
 * 1. 犯罪不會立即觸發警車瞬移，而是先啟動「目擊者舉報進度條」
 * 2. 鎖定線索：[面容]、[服裝]、[車牌/車型]
 * 3. 換衫可清除 [服裝]；換車可清除 [車牌/車型]；逃離警車視野扇形區可逐步消星
 */
export class WantedSystem {
  constructor(soundEngine, onSubtitle) {
    this.sound = soundEngine;
    this.onSubtitle = onSubtitle;

    this.stars = 0;
    this.witnessActive = false;
    this.witnessProgress = 0;
    this.witnessCrime = '';
    this.pendingStars = 0;

    this.clues = {
      face: false,
      outfit: false,
      vehicle: false
    };

    this.inPoliceSight = false;
    this.escapeTimer = 0;
    this.bustTimer = 0;
  }

  /**
   * 觸發目擊者舉報流程
   */
  reportCrime(crimeName, targetStars, clueFlags = {}) {
    if (clueFlags.face) this.clues.face = true;
    if (clueFlags.outfit) this.clues.outfit = true;
    if (clueFlags.vehicle) this.clues.vehicle = true;

    // 若已經在通緝中，直接升級星數
    if (this.stars > 0) {
      this.stars = Math.min(6, Math.max(this.stars, targetStars));
      this.escapeTimer = 0;
      this.onSubtitle(`*警告：通緝升級至 ${this.stars} 星！(${crimeName})*`);
      return;
    }

    // 否則啟動目擊者舉報倒數
    this.witnessActive = true;
    this.witnessCrime = crimeName;
    this.pendingStars = Math.max(this.pendingStars, targetStars);
    this.sound.playAlert();
    this.onSubtitle(`*有街坊目擊你「${crimeName}」，正致電 999 報警！*`);
  }

  /**
   * 清除服裝線索（進入時裝店/後巷換衫）
   */
  clearOutfitClue() {
    this.clues.outfit = false;
    this._recalculateHeatReduction('你已更換衣服，警方失去 [服裝] 線索！');
  }

  /**
   * 清除車牌/車型線索（更換另一輛車）
   */
  clearVehicleClue() {
    if (this.clues.vehicle) {
      this.clues.vehicle = false;
      this._recalculateHeatReduction('你已更換座駕，警方失去 [車牌/車型] 線索！');
    }
  }

  _recalculateHeatReduction(msg) {
    this.onSubtitle(`*${msg}*`);
    if (this.stars > 1 && !this.inPoliceSight) {
      this.stars = Math.max(1, this.stars - 1);
    }
  }

  /**
   * 每幀更新目擊者進度、警車視野偵測、消星與拘捕判定
   */
  update(dt, activePlayer, vehicles, onBusted) {
    // 1. 目擊者舉報進度條推進
    if (this.witnessActive) {
      this.witnessProgress += dt * 36; // 約 2.8 秒完成報警
      if (this.witnessProgress >= 100) {
        this.witnessActive = false;
        this.witnessProgress = 0;
        this.stars = Math.min(6, this.pendingStars || 1);
        this.pendingStars = 0;
        this.escapeTimer = 0;
        const plateInfo = activePlayer.vehicle ? `鎖定車牌 ${activePlayer.vehicle.plate}` : '鎖定疑犯外貌';
        this.onSubtitle(`*警告：你已被西九龍衝鋒隊${plateInfo}！*`);
      }
    }

    if (this.stars <= 0) {
      this.inPoliceSight = false;
      this.bustTimer = 0;
      return;
    }

    // 2. 檢查是否在任何警用衝鋒車的視野範圍內
    const pPos = activePlayer.getPosition();
    let seen = false;
    let closestPoliceDist = Infinity;

    for (const v of vehicles) {
      if (!v.isPoliceAI) continue;
      const dist = Math.hypot(pPos.x - v.mesh.position.x, pPos.z - v.mesh.position.z);
      if (dist < closestPoliceDist) closestPoliceDist = dist;
      if (dist < 58) {
        seen = true;
      }
    }

    this.inPoliceSight = seen;

    // 3. 消星冷卻：脫離警車視野一段時間後自動降星
    if (!seen) {
      const coolRate = (!this.clues.outfit && !this.clues.vehicle) ? 1.8 : 1.0;
      this.escapeTimer += dt * coolRate;
      if (this.escapeTimer >= 9.0) {
        this.escapeTimer = 0;
        this.stars = Math.max(0, this.stars - 1);
        if (this.stars === 0) {
          this.clues = { face: false, outfit: false, vehicle: false };
          this.onSubtitle('*你已成功甩掉警方追截，通緝解除！*');
        }
      }
    } else {
      this.escapeTimer = 0;
    }

    // 4. 拘捕判定 (Busted)：警車貼近且玩家車速極低或步行未逃離
    const playerSpeed = activePlayer.vehicle ? activePlayer.vehicle.speed : 0;
    if (closestPoliceDist < 6.5 && playerSpeed < 3.5) {
      this.bustTimer += dt;
      if (this.bustTimer >= 2.2) {
        this.bustTimer = 0;
        this.reset();
        onBusted();
      }
    } else {
      this.bustTimer = Math.max(0, this.bustTimer - dt * 1.5);
    }
  }

  reset() {
    this.stars = 0;
    this.witnessActive = false;
    this.witnessProgress = 0;
    this.pendingStars = 0;
    this.clues = { face: false, outfit: false, vehicle: false };
    this.inPoliceSight = false;
    this.escapeTimer = 0;
    this.bustTimer = 0;
  }
}
