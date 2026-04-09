// 物理演算 - バンク角揚力制御

import { PHYSICS, EARTH, LUNAR_RETURN, ReentryResult } from './constants';

export interface ShipState {
  theta: number;        // 地球中心角（ラジアン）
  altitude: number;     // 正規化高度（0=地表, 1=大気圏外）
  vTheta: number;       // 接線速度
  vAlt: number;         // 径方向速度（正=上昇）
  speed: number;
  temperature: number;
  maxTemp: number;
  angle: number;        // 進行角度（度）
  bankAngle: number;    // 現在のバンク角（0=揚力UP, 180=揚力DOWN）
  entryAngle: number;   // 初期突入角度（度）
  entrySpeed: number;   // 初期突入速度
  trail: { theta: number; altitude: number }[];
  result: ReentryResult;
  resultTimer: number;
}

export function createShipState(): ShipState {
  // ランダム化された突入条件
  const angleDeg = LUNAR_RETURN.entryAngleDeg
    + (Math.random() * 2 - 1) * LUNAR_RETURN.entryAngleRange;
  const speed = LUNAR_RETURN.entrySpeed
    + (Math.random() * 2 - 1) * LUNAR_RETURN.entrySpeedRange;

  const angleRad = (angleDeg * Math.PI) / 180;
  const startAlt = EARTH.orbitHeight / EARTH.atmosphereHeight;
  const vTheta = Math.cos(angleRad) * speed;
  const vAlt = -Math.sin(angleRad) * speed;

  // 突入前の軌跡を逆算して生成（宇宙から来た経路を表示）
  const preTrail: { theta: number; altitude: number }[] = [];
  const preSteps = 40;
  const preDt = 0.8; // 逆算の時間ステップ
  for (let i = preSteps; i >= 0; i--) {
    const t = i * preDt;
    // 宇宙空間では抗力なし、重力のみ → 等速直線+重力で逆算
    preTrail.push({
      theta: -vTheta * t,
      altitude: startAlt + vAlt * (-t) + 0.5 * PHYSICS.gravity * t * t,
    });
  }

  return {
    theta: 0,
    altitude: startAlt,
    vTheta,
    vAlt,
    speed,
    temperature: 0,
    maxTemp: 0,
    angle: angleDeg,
    bankAngle: 90,  // 初期: ニュートラル
    entryAngle: angleDeg,
    entrySpeed: speed,
    trail: preTrail,
    result: ReentryResult.NONE,
    resultTimer: 0,
  };
}

export function updatePhysics(ship: ShipState, dt: number): ShipState {
  if (ship.result !== ReentryResult.NONE) {
    ship.resultTimer += dt;
    return ship;
  }

  // 大気密度: 高度1.0以上は真空、0.0で最大
  const normAlt = Math.max(0, ship.altitude);
  const atmosphereDensity = normAlt >= 1.0 ? 0 :
    Math.pow(1 - normAlt, 1.5);

  // 重力
  ship.vAlt -= PHYSICS.gravity * dt;

  // 速度
  const totalSpeed = Math.sqrt(ship.vTheta * ship.vTheta + ship.vAlt * ship.vAlt);

  // 大気抵抗 + 揚力
  if (atmosphereDensity > 0.001 && totalSpeed > 0.001) {
    // 抗力
    const dragForce = PHYSICS.atmosphereDrag * atmosphereDensity * totalSpeed * dt;
    const dragRatio = Math.max(0, 1 - dragForce);
    ship.vTheta *= dragRatio;
    ship.vAlt *= dragRatio;

    // 揚力（密度×速度に比例する独立した力）
    const liftForce = PHYSICS.liftCoefficient * atmosphereDensity * totalSpeed * dt;

    // バンク角による揚力の径方向成分
    // bankAngle=0° → cos(0)=1 → 揚力UP（上向き）
    // bankAngle=180° → cos(π)=-1 → 揚力DOWN（下向き）
    const bankRad = (ship.bankAngle * Math.PI) / 180;
    ship.vAlt += Math.cos(bankRad) * liftForce;
  }

  // 位置更新
  ship.theta += ship.vTheta * dt;
  ship.altitude += ship.vAlt * dt;

  // 速度・角度
  ship.speed = Math.sqrt(ship.vTheta * ship.vTheta + ship.vAlt * ship.vAlt);
  ship.angle = Math.atan2(-ship.vAlt, ship.vTheta) * (180 / Math.PI);

  // 温度
  const heating = ship.speed * ship.speed * atmosphereDensity * PHYSICS.heatRate * dt * 60;
  const cooling = ship.temperature * PHYSICS.heatDissipation * dt * 60;
  ship.temperature = Math.max(0, ship.temperature + heating - cooling);
  ship.maxTemp = Math.max(ship.maxTemp, ship.temperature);

  // 軌跡
  const last = ship.trail[ship.trail.length - 1];
  const dTheta = ship.theta - last.theta;
  const dAlt = ship.altitude - last.altitude;
  if (dTheta * dTheta + dAlt * dAlt > 0.00001) {
    ship.trail.push({ theta: ship.theta, altitude: ship.altitude });
    if (ship.trail.length > 800) ship.trail.shift();
  }

  // 結果判定
  // スキップ: 大気圏に入った後（theta > 0.1）で上昇に転じた場合
  if (ship.vAlt > 0.03 && ship.altitude > 1.2 && ship.theta > 0.1) {
    ship.result = ReentryResult.SKIPPED;
  } else if (ship.altitude > 3.0) {
    ship.result = ReentryResult.SKIPPED;
  } else if (ship.temperature > PHYSICS.maxTemperature) {
    ship.result = ReentryResult.BURNED;
  } else if (ship.altitude <= 0) {
    ship.altitude = 0;
    ship.result = ReentryResult.SUCCESS;
  }

  return ship;
}

export function calculateScore(ship: ShipState, targetTheta: number): {
  score: number;
  distanceBonus: number;
  tempBonus: number;
  rating: string;
} {
  if (ship.result !== ReentryResult.SUCCESS) {
    return { score: 0, distanceBonus: 0, tempBonus: 0, rating: 'FAILED' };
  }

  const angleDiff = Math.abs(ship.theta - targetTheta);
  const distanceBonus = Math.max(0, Math.round(1000 - angleDiff * 5000));
  const tempRatio = Math.max(0, 1 - (ship.maxTemp / PHYSICS.maxTemperature));
  const tempBonus = Math.round(tempRatio * 500);
  const score = distanceBonus + tempBonus;

  let rating = 'D';
  if (score >= 1200) rating = 'S';
  else if (score >= 1000) rating = 'A';
  else if (score >= 700) rating = 'B';
  else if (score >= 400) rating = 'C';

  return { score, distanceBonus, tempBonus, rating };
}
