// ゲーム定数

export const LOGICAL_WIDTH = 1280;
export const LOGICAL_HEIGHT = 720;

// 地球パラメータ
export const EARTH = {
  radius: 3000,
  atmosphereHeight: 400,
  orbitHeight: 440,           // 大気圏のすぐ上（altitude ~1.1）からスタート
} as const;

// 大気圏の層
export const ATMOSPHERE_LAYERS = [
  { name: '対流圏', bottom: 0.0, top: 0.15, color1: '#88ccee', color2: '#4488cc' },
  { name: '成層圏', bottom: 0.15, top: 0.35, color1: '#4488cc', color2: '#2244aa' },
  { name: '中間圏', bottom: 0.35, top: 0.55, color1: '#2244aa', color2: '#1a1a60' },
  { name: '熱圏', bottom: 0.55, top: 0.75, color1: '#1a1a60', color2: '#0a0a40' },
  { name: '外気圏', bottom: 0.75, top: 1.0, color1: '#0a0a40', color2: '#000022' },
] as const;

// 月帰還突入条件（ランダム範囲付き）
export const LUNAR_RETURN = {
  entryAngleDeg: 6.5,      // 基準突入角度（度）
  entryAngleRange: 1.5,    // ±ランダム幅 → 5.0°〜8.0°（実際の回廊5.4°-7.4°より少し広い）
  entrySpeed: 0.03,         // 基準突入速度（ゲーム単位、~11 km/s相当）
  entrySpeedRange: 0.003,  // ±ランダム幅 → 0.027〜0.033
} as const;

// 物理パラメータ
export const PHYSICS = {
  gravity: 0.003,            // 重力 → NUETRALだと降下して加熱死
  atmosphereDrag: 0.25,      // 抗力 → 大気圏内で減速
  liftCoefficient: 2.0,      // 揚力係数 → LIFT UPで上層に留まり減速可能
  heatRate: 35000,           // 加熱 → 高速+高密度で危険
  heatDissipation: 0.06,     // 放熱 → 温度比例
  maxTemperature: 3000,
} as const;

// バンク角制御（上下ボタン操作）
export const BANK_CONTROL = {
  liftUpRate: 40,       // 上ボタン: minAngleに向かう速度
  liftDownRate: 40,     // 下ボタン: maxAngleに向かう速度
  neutralRate: 25,      // ニュートラル復帰速度
  neutralAngle: 90,     // ニュートラル角度（中立、揚力ゼロ）
  minAngle: 50,         // 最大LIFT UP（揚力上向き最大）
  maxAngle: 130,        // 最大LIFT DOWN（揚力下向き最大）
} as const;

// 色定数
export const COLORS = {
  ship: '#ccddff',
  shipHot: '#ff6633',
  shipBurning: '#ff2200',
  earthSurface: '#1a6b3a',
  earthDark: '#0d3d1f',
  sea: '#0055aa',
  seaDeep: '#003366',
  hud: '#00ff88',
  hudWarning: '#ffaa00',
  hudDanger: '#ff3333',
  target: '#00ff00',
  liftUp: '#44aaff',
  liftDown: '#ff6644',
} as const;

export const GamePhase = {
  TITLE: 'TITLE',
  REENTRY: 'REENTRY',
  RESULT: 'RESULT',
} as const;
export type GamePhase = typeof GamePhase[keyof typeof GamePhase];

export const ReentryResult = {
  NONE: 'NONE',
  SUCCESS: 'SUCCESS',
  SKIPPED: 'SKIPPED',
  BURNED: 'BURNED',
} as const;
export type ReentryResult = typeof ReentryResult[keyof typeof ReentryResult];
