// Canvas描画 - 曲面地球 + カメラ追従

import {
  LOGICAL_WIDTH, EARTH, ATMOSPHERE_LAYERS, COLORS,
  ReentryResult, PHYSICS, BANK_CONTROL
} from './constants';
import type { ShipState } from './physics';
import type { ParticleSystem } from './particles';

export class Renderer {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private stars: { angle: number; dist: number; size: number; brightness: number }[] = [];
  private shakeAmount = 0;
  private shakeDecay = 0.9;

  // カメラ状態
  private camTheta = 0;
  private camAlt = EARTH.orbitHeight / EARTH.atmosphereHeight;
  private scale = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.generateStars();
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  private generateStars() {
    this.stars = [];
    for (let i = 0; i < 300; i++) {
      this.stars.push({
        angle: Math.random() * Math.PI * 2,
        dist: EARTH.radius + EARTH.atmosphereHeight + 200 + Math.random() * 3000,
        size: Math.random() * 2 + 0.5,
        brightness: Math.random() * 0.5 + 0.5,
      });
    }
  }

  resize() {
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = window.innerWidth * dpr;
    this.canvas.height = window.innerHeight * dpr;
  }

  shake(amount: number) {
    this.shakeAmount = Math.max(this.shakeAmount, amount);
  }

  private s(v: number): number {
    return (v / LOGICAL_WIDTH) * this.canvas.width * this.scale;
  }

  // 極座標 → ワールド座標
  private polarToWorld(theta: number, altitude: number): { wx: number; wy: number } {
    const r = EARTH.radius + altitude * EARTH.atmosphereHeight;
    return {
      wx: Math.sin(theta) * r,
      wy: -Math.cos(theta) * r, // 上がマイナス（theta=0で真上）
    };
  }

  updateCamera(theta: number, altitude: number) {
    this.camTheta = theta;
    this.camAlt = altitude;
    // スケール: 高高度では大きく引いて地球の丸みを見せる
    const altPx = altitude * EARTH.atmosphereHeight;
    this.scale = Math.max(0.15, Math.min(0.8, 300 / (altPx + 400)));
  }

  beginFrame() {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // 宇宙の背景色
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    // シェイク
    if (this.shakeAmount > 0.5) {
      this.shakeAmount *= this.shakeDecay;
    } else {
      this.shakeAmount = 0;
    }
  }

  // カメラ変換を適用（地球・大気・宇宙船などワールド描画用）
  beginWorldDraw() {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.save();

    // 1. 画面中央を基準に
    const centerX = w / 2;
    const centerY = h * 0.35; // 宇宙船を画面上部寄りに

    // シェイク
    const sx = this.shakeAmount > 0.5 ? (Math.random() - 0.5) * this.shakeAmount * 2 : 0;
    const sy = this.shakeAmount > 0.5 ? (Math.random() - 0.5) * this.shakeAmount * 2 : 0;

    ctx.translate(centerX + this.s(sx), centerY + this.s(sy));

    // 2. スケール
    const pixelScale = (this.canvas.width / LOGICAL_WIDTH) * this.scale;
    ctx.scale(pixelScale, pixelScale);

    // 3. 地球中心を宇宙船の下に配置
    const camR = EARTH.radius + this.camAlt * EARTH.atmosphereHeight;
    ctx.translate(0, camR);

    // 4. カメラ回転（宇宙船の角度に合わせて地球が常に「下」に見える）
    ctx.rotate(-this.camTheta);
  }

  endWorldDraw() {
    this.ctx.restore();
  }

  drawEarth() {
    const ctx = this.ctx;
    const R = EARTH.radius;

    // 地球本体（グラデーション）
    const earthGrad = ctx.createRadialGradient(0, 0, R * 0.5, 0, 0, R);
    earthGrad.addColorStop(0, COLORS.earthDark);
    earthGrad.addColorStop(0.7, COLORS.earthSurface);
    earthGrad.addColorStop(0.9, COLORS.sea);
    earthGrad.addColorStop(1, COLORS.seaDeep);
    ctx.fillStyle = earthGrad;
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, Math.PI * 2);
    ctx.fill();

    // 海面のハイライト線
    ctx.strokeStyle = 'rgba(100, 200, 255, 0.3)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, R, -Math.PI * 0.8, Math.PI * 0.8);
    ctx.stroke();
  }

  drawAtmosphere() {
    const ctx = this.ctx;
    const R = EARTH.radius;
    const atmH = EARTH.atmosphereHeight;

    // 大気層を同心円弧で描画
    for (const layer of ATMOSPHERE_LAYERS) {
      const innerR = R + layer.bottom * atmH;
      const outerR = R + layer.top * atmH;

      // 放射状グラデーション
      const grad = ctx.createRadialGradient(0, 0, innerR, 0, 0, outerR);
      grad.addColorStop(0, layer.color1 + '40'); // 半透明
      grad.addColorStop(1, layer.color2 + '20');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, outerR, 0, Math.PI * 2);
      ctx.arc(0, 0, innerR, Math.PI * 2, 0, true);
      ctx.fill();
    }

    // 大気の薄い光彩（地球の縁に輝き）
    const glowGrad = ctx.createRadialGradient(0, 0, R, 0, 0, R + atmH * 0.3);
    glowGrad.addColorStop(0, 'rgba(100, 180, 255, 0.15)');
    glowGrad.addColorStop(1, 'rgba(100, 180, 255, 0)');
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.arc(0, 0, R + atmH * 0.3, 0, Math.PI * 2);
    ctx.fill();
  }

  drawStars(time: number) {
    const ctx = this.ctx;
    for (const star of this.stars) {
      const flicker = 0.7 + Math.sin(time * 2 + star.angle * 10) * 0.3;
      const sx = Math.sin(star.angle) * star.dist;
      const sy = -Math.cos(star.angle) * star.dist;
      ctx.globalAlpha = star.brightness * flicker;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, sy, star.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawTarget(targetTheta: number) {
    const ctx = this.ctx;
    const pos = this.polarToWorld(targetTheta, 0);

    // ターゲットマーカー（地表の点）
    ctx.save();
    ctx.translate(pos.wx, pos.wy);
    ctx.rotate(targetTheta);

    const size = 10;

    ctx.strokeStyle = COLORS.target;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, -size * 4);
    ctx.lineTo(0, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // 三角マーカー
    ctx.fillStyle = COLORS.target;
    ctx.beginPath();
    ctx.moveTo(0, -size);
    ctx.lineTo(-size * 0.6, -size * 2);
    ctx.lineTo(size * 0.6, -size * 2);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  drawShipAtPolar(theta: number, altitude: number, rotAngle: number, temperature: number, bankAngle: number = 90) {
    const ctx = this.ctx;
    const pos = this.polarToWorld(theta, altitude);

    ctx.save();
    ctx.translate(pos.wx, pos.wy);
    ctx.rotate(theta + rotAngle);

    const tempRatio = Math.min(1, temperature / PHYSICS.maxTemperature);

    // Orion型フラスタム（截頭円錐）- ヒートシールド（広い底面）が進行方向前方
    // 進行方向 = 右(+x)、ヒートシールドが右側
    const w = 16;   // 幅（ヒートシールド側の半径）
    const nw = 8;   // 上部（狭い側）の半径
    const len = 20;  // 長さ

    // 圧縮熱エフェクト（ヒートシールド前方のプラズマグロー）
    if (tempRatio > 0.05) {
      const glowIntensity = Math.min(1, tempRatio * 1.5);
      const glowSize = 20 + glowIntensity * 40;

      // プラズマグロー（複数レイヤー）
      const grad = ctx.createRadialGradient(6, 0, 2, 6, 0, glowSize);
      if (tempRatio > 0.6) {
        grad.addColorStop(0, `rgba(255, 255, 220, ${glowIntensity * 0.8})`);
        grad.addColorStop(0.2, `rgba(255, 160, 40, ${glowIntensity * 0.6})`);
        grad.addColorStop(0.5, `rgba(255, 60, 0, ${glowIntensity * 0.3})`);
        grad.addColorStop(1, 'rgba(255, 30, 0, 0)');
      } else {
        grad.addColorStop(0, `rgba(255, 200, 100, ${glowIntensity * 0.5})`);
        grad.addColorStop(0.3, `rgba(255, 100, 30, ${glowIntensity * 0.3})`);
        grad.addColorStop(1, 'rgba(255, 50, 0, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(6, 0, glowSize, 0, Math.PI * 2);
      ctx.fill();

      // ショックウェーブライン（高温時）
      if (tempRatio > 0.3) {
        ctx.strokeStyle = `rgba(255, 200, 100, ${glowIntensity * 0.4})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(10 + glowIntensity * 5, 0, w + 8, -Math.PI * 0.4, Math.PI * 0.4);
        ctx.stroke();
      }
    }

    // 本体（截頭円錐）
    let bodyColor: string = '#aabbcc';
    if (tempRatio > 0.5) bodyColor = '#cc8866';
    else if (tempRatio > 0.2) bodyColor = '#bbaa88';
    ctx.fillStyle = bodyColor;
    ctx.beginPath();
    ctx.moveTo(0, -w);           // ヒートシールド下端
    ctx.lineTo(-len, -nw);       // 上部左下
    ctx.lineTo(-len, nw);        // 上部左上
    ctx.lineTo(0, w);            // ヒートシールド上端
    ctx.closePath();
    ctx.fill();

    // ヒートシールド（前面の丸い弧）
    let shieldColor: string = '#667788';
    if (tempRatio > 0.7) shieldColor = '#ff4400';
    else if (tempRatio > 0.4) shieldColor = '#ff8844';
    else if (tempRatio > 0.1) shieldColor = '#cc8855';
    ctx.fillStyle = shieldColor;
    ctx.beginPath();
    ctx.moveTo(0, -w);
    ctx.quadraticCurveTo(6, -w * 0.5, 6, 0);
    ctx.quadraticCurveTo(6, w * 0.5, 0, w);
    ctx.closePath();
    ctx.fill();

    // ヒートシールドのエッジライン
    ctx.strokeStyle = tempRatio > 0.3 ? '#ffaa44' : '#556677';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -w);
    ctx.quadraticCurveTo(6, -w * 0.5, 6, 0);
    ctx.quadraticCurveTo(6, w * 0.5, 0, w);
    ctx.stroke();

    // 上部のディテール（ドッキングポート風）
    ctx.fillStyle = '#778899';
    ctx.fillRect(-len - 3, -nw * 0.4, 3, nw * 0.8);

    // ロールマーカー — バンク角の位置を示す窓とライン
    // bankAngle: 0°=揚力UP（窓が上）、90°=横向き、180°=揚力DOWN（窓が下）
    const bankRad = (bankAngle * Math.PI) / 180;
    const markerOffset = Math.cos(bankRad); // +1=上, -1=下
    const markerCross = Math.sin(bankRad);  // 奥行き感（0=正面, ±1=横）

    // 窓の位置（カプセル側面に沿って回転）
    const winX = -len * 0.5;
    const winY = markerOffset * w * 0.5;
    const winSize = 3.5;
    const winAlpha = 0.3 + Math.abs(markerOffset) * 0.7; // 正面に近いほど明るい

    ctx.globalAlpha = winAlpha;
    ctx.fillStyle = '#aaddff';
    ctx.beginPath();
    ctx.arc(winX, winY, winSize, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#88bbdd';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.globalAlpha = 1;

    // ロール方向ストライプ（側面のライン）
    const stripeY = markerOffset * w * 0.35;
    ctx.strokeStyle = `rgba(200,220,240,${0.2 + Math.abs(markerOffset) * 0.3})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-len * 0.2, stripeY * 0.9);
    ctx.lineTo(-len * 0.8, stripeY * 0.7);
    ctx.stroke();

    // 奥行き影（ロール角でカプセルの上面/下面に陰影）
    if (Math.abs(markerCross) > 0.3) {
      const shadowSide = markerCross > 0 ? -1 : 1; // 影がつく側
      ctx.fillStyle = `rgba(0,0,0,${Math.abs(markerCross) * 0.25})`;
      ctx.beginPath();
      ctx.moveTo(0, shadowSide * w * 0.2);
      ctx.lineTo(-len, shadowSide * nw * 0.2);
      ctx.lineTo(-len, shadowSide * nw);
      ctx.lineTo(0, shadowSide * w);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  drawTrail(ship: ShipState) {
    if (ship.trail.length < 2) return;
    const ctx = this.ctx;

    // 一定の線で全軌道を描画（侵入角度が視覚的にわかるように）
    ctx.strokeStyle = 'rgba(200, 220, 255, 0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const first = this.polarToWorld(ship.trail[0].theta, ship.trail[0].altitude);
    ctx.moveTo(first.wx, first.wy);
    for (let i = 1; i < ship.trail.length; i++) {
      const pos = this.polarToWorld(ship.trail[i].theta, ship.trail[i].altitude);
      ctx.lineTo(pos.wx, pos.wy);
    }
    ctx.stroke();
  }

  drawParticles(particles: ParticleSystem) {
    const ctx = this.ctx;
    for (const p of particles.particles) {
      const pos = this.polarToWorld(p.theta, p.altitude);
      ctx.save();
      ctx.globalAlpha = p.alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(pos.wx, pos.wy, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // --- ワールド座標内UI ---

  // カプセルのロール角度表示
  drawRollIndicator(theta: number, altitude: number, bankAngle: number) {
    const ctx = this.ctx;
    const pos = this.polarToWorld(theta, altitude);
    const radius = 30;

    ctx.save();
    ctx.translate(pos.wx, pos.wy);
    // 地球の「上」方向に合わせて回転
    ctx.rotate(theta);

    // ロールリング（外枠）
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();

    // ロール角度マーカー（バンク角の位置を示す）
    const bankRad = (bankAngle * Math.PI) / 180;
    // 0°=上（揚力UP）、180°=下（揚力DOWN）
    const markerX = Math.sin(bankRad) * radius;
    const markerY = -Math.cos(bankRad) * radius;

    // マーカーのライン
    ctx.strokeStyle = bankAngle < 60 ? COLORS.liftUp : bankAngle > 120 ? COLORS.liftDown : '#88cc88';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(markerX, markerY);
    ctx.stroke();

    // マーカーの点
    ctx.fillStyle = ctx.strokeStyle;
    ctx.beginPath();
    ctx.arc(markerX, markerY, 4, 0, Math.PI * 2);
    ctx.fill();

    // 上マーク（揚力UP方向）
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '8px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('▲', 0, -radius - 5);

    ctx.restore();
  }

  // 進行ベクトル矢印（バンク角に基づく予測軌道方向）
  drawTrajectoryVector(ship: ShipState) {
    const ctx = this.ctx;
    const pos = this.polarToWorld(ship.theta, ship.altitude);
    const arrowLen = 50;

    // 現在の速度方向 + 揚力の影響を反映した予測方向
    // vTheta = 接線方向（地表に沿って移動）、vAlt = 径方向（高度変化）
    // 揚力の影響: bankAngle < 90° → vAltが増加（上昇傾向）、> 90° → 減少（降下傾向）
    const bankRad = (ship.bankAngle * Math.PI) / 180;
    const liftEffect = Math.cos(bankRad) * 0.02; // 揚力による高度変化の予測

    const predictedVTheta = ship.vTheta;
    const predictedVAlt = ship.vAlt + liftEffect;

    // ワールド座標系での矢印方向
    // 接線方向 = theta + 90°（地球表面に沿う）、径方向 = theta（地球中心から外向き）
    const tangentAngle = ship.theta + Math.PI / 2;
    const radialAngle = ship.theta;

    const dirX = Math.cos(tangentAngle) * predictedVTheta + Math.cos(radialAngle) * predictedVAlt;
    const dirY = Math.sin(tangentAngle) * predictedVTheta + Math.sin(radialAngle) * predictedVAlt;

    const dirLen = Math.sqrt(dirX * dirX + dirY * dirY);
    if (dirLen < 0.0001) { return; }

    const nx = (dirX / dirLen) * arrowLen;
    const ny = (dirY / dirLen) * arrowLen;

    const endX = pos.wx + nx;
    const endY = pos.wy + ny;

    // 色判定: 適切なバンク角かどうか
    const isGoodAngle = ship.bankAngle >= 65 && ship.bankAngle <= 100
      && predictedVAlt < 0; // 降下中であること
    const color = isGoodAngle ? '#00ff66' : '#ff3333';

    ctx.save();

    // 矢印のライン
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pos.wx, pos.wy);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // 矢印の先端（三角形）
    const headLen = 8;
    const angle = Math.atan2(ny, nx);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(endX, endY);
    ctx.lineTo(
      endX - Math.cos(angle - 0.4) * headLen,
      endY - Math.sin(angle - 0.4) * headLen,
    );
    ctx.lineTo(
      endX - Math.cos(angle + 0.4) * headLen,
      endY - Math.sin(angle + 0.4) * headLen,
    );
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  // バンク角インジケーター（画面下部、上下操作式）
  drawBankIndicator(bankAngle: number, inputUp: boolean, inputDown: boolean) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const pxScale = w / LOGICAL_WIDTH;
    const s = (v: number) => v * pxScale;

    // 縦バー（右側に配置）
    const barW = s(16);
    const barH = s(200);
    const x = w - s(60);
    const y = h / 2 - barH / 2;

    // 背景バー
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x, y, barW, barH);

    // グラデーション（上=LIFT UP, 下=LIFT DOWN）
    const grad = ctx.createLinearGradient(0, y, 0, y + barH);
    grad.addColorStop(0, COLORS.liftUp);
    grad.addColorStop(0.5, '#446644');
    grad.addColorStop(1, COLORS.liftDown);
    ctx.fillStyle = grad;
    ctx.globalAlpha = 0.4;
    ctx.fillRect(x, y, barW, barH);
    ctx.globalAlpha = 1;

    // 中央マーク（ニュートラル）
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y + barH / 2);
    ctx.lineTo(x + barW, y + barH / 2);
    ctx.stroke();

    // インジケーター（minAngle〜maxAngleの範囲にマッピング）
    const ratio = (bankAngle - BANK_CONTROL.minAngle) / (BANK_CONTROL.maxAngle - BANK_CONTROL.minAngle);
    const indY = y + barH * ratio;
    const activeColor = inputUp ? COLORS.liftUp : inputDown ? COLORS.liftDown : '#ffffff';
    ctx.fillStyle = activeColor;
    ctx.fillRect(x - s(3), indY - s(2), barW + s(6), s(4));

    // 枠
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, barW, barH);

    // ラベル
    const midLow = BANK_CONTROL.neutralAngle - 10;
    const midHigh = BANK_CONTROL.neutralAngle + 10;
    const bankLabel = bankAngle < midLow ? 'LIFT UP' : bankAngle > midHigh ? 'LIFT DOWN' : 'NEUTRAL';
    const labelColor = bankAngle < midLow ? COLORS.liftUp : bankAngle > midHigh ? COLORS.liftDown : '#88aa88';
    ctx.fillStyle = labelColor;
    ctx.font = `bold ${s(12)}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.save();
    ctx.translate(x + barW / 2, y - s(12));
    ctx.fillText(bankLabel, 0, 0);
    ctx.restore();

    // 上下矢印ラベル
    ctx.fillStyle = inputUp ? COLORS.liftUp : 'rgba(255,255,255,0.3)';
    ctx.font = `${s(14)}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('▲', x + barW / 2, y - s(20));

    ctx.fillStyle = inputDown ? COLORS.liftDown : 'rgba(255,255,255,0.3)';
    ctx.fillText('▼', x + barW / 2, y + barH + s(16));

    // 操作ヒント（画面下部）
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.font = `${s(10)}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('↑/W: Lift Up    ↓/S: Lift Down    Touch: Drag Up/Down', w / 2, h - s(15));
  }

  drawHUD(ship: ShipState) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const pxScale = w / LOGICAL_WIDTH;
    const s = (v: number) => v * pxScale;
    const margin = s(20);
    const fontSize = s(14);

    ctx.font = `${fontSize}px "Courier New", monospace`;
    ctx.textAlign = 'left';

    const altKm = Math.max(0, ship.altitude * 400).toFixed(0);
    ctx.fillStyle = COLORS.hud;
    ctx.fillText(`ALT: ${altKm} km`, margin, margin + fontSize);

    const speedKms = (ship.speed * 8).toFixed(1);
    ctx.fillText(`SPD: ${speedKms} km/s`, margin, margin + fontSize * 2.5);

    const tempRatio = Math.min(1, ship.temperature / PHYSICS.maxTemperature);
    let tempColor: string = COLORS.hud;
    if (tempRatio > 0.7) tempColor = COLORS.hudDanger;
    else if (tempRatio > 0.4) tempColor = COLORS.hudWarning;
    ctx.fillStyle = tempColor;
    ctx.fillText(`TEMP: ${ship.temperature.toFixed(0)}°C`, margin, margin + fontSize * 4);

    const barW = s(150);
    const barH = s(8);
    const barX = margin;
    const barY = margin + fontSize * 4.8;
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(barX, barY, barW, barH);
    ctx.fillStyle = tempColor;
    ctx.fillRect(barX, barY, barW * tempRatio, barH);
    ctx.strokeStyle = tempColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, barW, barH);

    ctx.fillStyle = COLORS.hud;
    ctx.fillText(`ANG: ${Math.abs(ship.angle).toFixed(1)}°`, margin, margin + fontSize * 6.5);

    // バンク角
    const bankLabel = ship.bankAngle < 80 ? 'LIFT UP' : ship.bankAngle > 100 ? 'LIFT DOWN' : 'NEUTRAL';
    ctx.fillText(`BANK: ${ship.bankAngle.toFixed(0)}° (${bankLabel})`, margin, margin + fontSize * 8);

    // 突入条件（右上）
    ctx.textAlign = 'right';
    ctx.fillStyle = 'rgba(150,180,200,0.5)';
    ctx.font = `${fontSize * 0.85}px "Courier New", monospace`;
    const entrySpeedKms = (ship.entrySpeed / 0.03 * 11).toFixed(1);
    ctx.fillText(`ENTRY: ${ship.entryAngle.toFixed(1)}° / ${entrySpeedKms} km/s`, w - margin, margin + fontSize);
    ctx.textAlign = 'left';

    // ブラックアウト演出
    if (ship.altitude < 0.5 && ship.altitude > 0.15 && ship.temperature > 500) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)';
      ctx.fillRect(0, 0, w, this.canvas.height);

      ctx.strokeStyle = `rgba(255,255,255,${0.05 + Math.random() * 0.1})`;
      ctx.lineWidth = 1;
      for (let i = 0; i < 8; i++) {
        const ny = Math.random() * this.canvas.height;
        ctx.beginPath();
        ctx.moveTo(0, ny);
        ctx.lineTo(w, ny);
        ctx.stroke();
      }

      ctx.fillStyle = COLORS.hudWarning;
      ctx.font = `bold ${s(18)}px "Courier New", monospace`;
      ctx.textAlign = 'center';
      if (Math.random() > 0.3) {
        ctx.fillText('/// SIGNAL LOST ///', w / 2, s(50));
      }
      ctx.textAlign = 'left';
    }
  }

  drawTitle(time: number) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const pxScale = w / LOGICAL_WIDTH;
    const s = (v: number) => v * pxScale;

    const glow = 0.7 + Math.sin(time * 2) * 0.3;
    ctx.globalAlpha = glow;
    ctx.fillStyle = '#ff6600';
    ctx.font = `bold ${s(64)}px "Courier New", monospace`;
    ctx.textAlign = 'center';
    ctx.fillText('REENTRY', w / 2, h * 0.32);
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#88aacc';
    ctx.font = `${s(20)}px "Courier New", monospace`;
    ctx.fillText('大 気 圏 再 突 入', w / 2, h * 0.32 + s(40));

    const blink = Math.sin(time * 4) > 0;
    if (blink) {
      ctx.fillStyle = '#aaaaaa';
      ctx.font = `${s(16)}px "Courier New", monospace`;
      ctx.fillText('TAP or PRESS SPACE to START', w / 2, h * 0.55);
    }

    ctx.fillStyle = '#666666';
    ctx.font = `${s(13)}px "Courier New", monospace`;
    ctx.fillText('↑/W = Lift Up    ↓/S = Lift Down    Touch = Drag Up/Down', w / 2, h * 0.66);

    ctx.fillStyle = '#555555';
    ctx.font = `${s(11)}px "Courier New", monospace`;
    ctx.fillText('月帰還軌道から大気圏に突入。RCSスラスターで姿勢を制御し、安全に着水せよ', w / 2, h * 0.73);
  }

  drawResult(ship: ShipState, score: { score: number; distanceBonus: number; tempBonus: number; rating: string }, time: number) {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const pxScale = w / LOGICAL_WIDTH;
    const s = (v: number) => v * pxScale;

    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(0, 0, w, h);
    const centerY = h * 0.32;

    if (ship.result === ReentryResult.SUCCESS) {
      ctx.fillStyle = '#00ff88';
      ctx.font = `bold ${s(48)}px "Courier New", monospace`;
      ctx.textAlign = 'center';
      ctx.fillText('LANDING SUCCESS', w / 2, centerY);

      const ratingColors: Record<string, string> = { S: '#ffdd00', A: '#ff8800', B: '#00ccff', C: '#88aa88', D: '#888888' };
      ctx.fillStyle = ratingColors[score.rating] || '#ffffff';
      ctx.font = `bold ${s(72)}px "Courier New", monospace`;
      ctx.fillText(score.rating, w / 2, centerY + s(80));

      ctx.fillStyle = '#cccccc';
      ctx.font = `${s(16)}px "Courier New", monospace`;
      ctx.fillText(`DISTANCE BONUS: ${score.distanceBonus}`, w / 2, centerY + s(120));
      ctx.fillText(`TEMP BONUS: ${score.tempBonus}`, w / 2, centerY + s(145));
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${s(24)}px "Courier New", monospace`;
      ctx.fillText(`TOTAL: ${score.score}`, w / 2, centerY + s(180));
    } else {
      let title = '';
      let subtitle = '';
      switch (ship.result) {
        case ReentryResult.SKIPPED:
          title = 'SKIPPED OFF';
          subtitle = '角度が浅すぎて大気圏に弾かれた...';
          break;
        case ReentryResult.BURNED:
          title = 'BURN UP';
          subtitle = '高速のまま大気圏に突入し燃え尽きた...';
          break;
      }
      ctx.fillStyle = '#ff3333';
      ctx.font = `bold ${s(48)}px "Courier New", monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(title, w / 2, centerY);
      ctx.fillStyle = '#cc8888';
      ctx.font = `${s(18)}px "Courier New", monospace`;
      ctx.fillText(subtitle, w / 2, centerY + s(40));
    }

    const blink = Math.sin(time * 4) > 0;
    if (blink) {
      ctx.fillStyle = '#aaaaaa';
      ctx.font = `${s(16)}px "Courier New", monospace`;
      ctx.textAlign = 'center';
      ctx.fillText('TAP or PRESS SPACE to RETRY', w / 2, h * 0.82);
    }
  }
}
