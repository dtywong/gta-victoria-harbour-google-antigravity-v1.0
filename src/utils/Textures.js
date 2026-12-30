import * as THREE from 'three';

/**
 * 動態 Canvas 貼圖產生器
 * 零外部圖片依賴，即時繪製繁體中文霓虹燈招牌、小巴牌、的士車牌、路面標線等
 */

/**
 * 建立繁體中文霓虹燈招牌貼圖
 * @param {string} text 招牌文字（如「大押」、「海鮮酒家」）
 * @param {string} fgColor 霓虹發光顏色
 * @param {string} bgColor 底色
 */
export function createNeonSignTexture(text, fgColor = '#ff2e93', bgColor = '#12081a') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const ctx = canvas.getContext('2d');

  // 深色底板與雙層霓虹邊框
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = fgColor;
  ctx.lineWidth = 8;
  ctx.shadowColor = fgColor;
  ctx.shadowBlur = 18;
  ctx.strokeRect(14, 14, canvas.width - 28, canvas.height - 28);

  // 繁體中文大字
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 82px "Noto Sans TC", "PingFang HK", "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = fgColor;
  ctx.shadowBlur = 24;
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 建立紅頂小巴手寫風格路線牌貼圖（「旺角 — 觀塘」）
 */
export function createMinibusSignTexture(routeText = '旺角 — 觀塘', priceText = '$12') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#fffdf2';
  ctx.fillRect(0, 0, 256, 96);
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 92);

  // 紅藍手寫字感
  ctx.fillStyle = '#d50000';
  ctx.font = 'bold 34px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(routeText, 14, 48);

  ctx.fillStyle = '#0d47a1';
  ctx.font = 'bold 28px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(priceText, 242, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 建立香港車牌貼圖（黃底黑字或白底黑字）
 */
export function createLicensePlateTexture(plate = 'HK 8526', isRear = false) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = isRear ? '#ffd600' : '#f5f5f5';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#111111';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, 252, 60);

  ctx.fillStyle = '#111111';
  ctx.font = 'bold 38px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plate, 128, 34);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 建立商店/設施招牌貼圖（7-11、OK便利店、匯豐ATM、加德士油站等）
 */
export function createShopSignTexture(title, subTitle, bg = '#00695c', accent = '#ff6d00') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 128, 512, 32);

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 54px "Noto Sans TC", "Microsoft JhengHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 62);

  ctx.fillStyle = '#e0f7fa';
  ctx.font = 'bold 24px "Noto Sans TC", sans-serif';
  ctx.fillText(subTitle, 256, 108);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 建立摩天大樓或唐樓窗戶貼圖
 */
export function createBuildingFacadeTexture(type = 'glass') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  if (type === 'glass') {
    ctx.fillStyle = '#0d1b2a';
    ctx.fillRect(0, 0, 256, 512);
    for (let y = 8; y < 512; y += 24) {
      for (let x = 8; x < 256; x += 24) {
        const lit = Math.random() > 0.35;
        ctx.fillStyle = lit ? (Math.random() > 0.5 ? '#4fc3f7' : '#ffe082') : '#1b2d45';
        ctx.fillRect(x, y, 16, 16);
      }
    }
  } else {
    // 唐樓舊式外牆與鐵窗花
    ctx.fillStyle = '#4e4a45';
    ctx.fillRect(0, 0, 256, 512);
    for (let y = 14; y < 512; y += 44) {
      for (let x = 14; x < 256; x += 48) {
        const lit = Math.random() > 0.45;
        ctx.fillStyle = lit ? '#ffcc80' : '#262320';
        ctx.fillRect(x, y, 28, 26);
        ctx.strokeStyle = '#757575';
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, 28, 26);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 建立港式柏油路貼圖（含雙黃線 / 虛線）
 */
export function createRoadTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = '#1f232b';
  ctx.fillRect(0, 0, 256, 256);

  // 細微瀝青顆粒
  for (let i = 0; i < 600; i++) {
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
  }

  // 中央黃色雙實線
  ctx.fillStyle = '#f5b800';
  ctx.fillRect(123, 0, 3, 256);
  ctx.fillRect(130, 0, 3, 256);

  // 兩側白色虛線
  ctx.fillStyle = '#cfd8dc';
  for (let y = 10; y < 256; y += 48) {
    ctx.fillRect(62, y, 3, 24);
    ctx.fillRect(191, y, 3, 24);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
