// ゲーム状態管理 - 直接姿勢制御式

import { GamePhase, ReentryResult, BANK_CONTROL, EARTH } from './constants';
import { type ShipState, createShipState, updatePhysics, calculateScore } from './physics';
import { ParticleSystem } from './particles';
import { Renderer } from './renderer';

export class Game {
  phase: GamePhase = GamePhase.TITLE;
  renderer: Renderer;
  particles: ParticleSystem;

  ship: ShipState | null = null;
  targetTheta = 0.2;

  // 姿勢制御（上下入力）
  inputUp = false;          // 揚力UP入力
  inputDown = false;        // 揚力DOWN入力

  score = { score: 0, distanceBonus: 0, tempBonus: 0, rating: 'D' };
  time = 0;
  private lastTime = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new Renderer(canvas);
    this.particles = new ParticleSystem();
    this.setupInput(canvas);
  }

  // タッチ操作用の状態
  private touchStartY = 0;
  private touchActive = false;
  private touchZoneDead = 20; // デッドゾーン（px）

  private setupInput(canvas: HTMLCanvasElement) {
    // キーボード操作
    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (this.phase === GamePhase.TITLE) {
          this.startReentry();
        } else if (this.phase === GamePhase.RESULT) {
          if (this.ship && this.ship.resultTimer > 1) {
            this.phase = GamePhase.TITLE;
          }
        }
      }
      if (this.phase === GamePhase.REENTRY) {
        if (e.code === 'ArrowUp' || e.code === 'KeyW') {
          e.preventDefault();
          this.inputUp = true;
        }
        if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          e.preventDefault();
          this.inputDown = true;
        }
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        this.inputUp = false;
      }
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        this.inputDown = false;
      }
    });

    // タッチ/マウス（仮想ジョイスティック式）
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (this.phase === GamePhase.TITLE) {
        this.startReentry();
      } else if (this.phase === GamePhase.RESULT) {
        if (this.ship && this.ship.resultTimer > 1) {
          this.phase = GamePhase.TITLE;
        }
      } else if (this.phase === GamePhase.REENTRY) {
        this.touchStartY = e.clientY;
        this.touchActive = true;
        this.inputUp = false;
        this.inputDown = false;
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!this.touchActive || this.phase !== GamePhase.REENTRY) return;
      const dy = e.clientY - this.touchStartY;
      if (dy < -this.touchZoneDead) {
        this.inputUp = true;
        this.inputDown = false;
      } else if (dy > this.touchZoneDead) {
        this.inputUp = false;
        this.inputDown = true;
      } else {
        this.inputUp = false;
        this.inputDown = false;
      }
    });
    canvas.addEventListener('pointerup', () => {
      this.touchActive = false;
      this.inputUp = false;
      this.inputDown = false;
    });
    canvas.addEventListener('pointerleave', () => {
      this.touchActive = false;
      this.inputUp = false;
      this.inputDown = false;
    });
  }

  private startReentry() {
    this.phase = GamePhase.REENTRY;
    this.ship = createShipState();
    this.inputUp = false;
    this.inputDown = false;
    this.particles.clear();
    this.targetTheta = 0.7 + Math.random() * 0.4;
  }

  update(timestamp: number) {
    if (this.lastTime === 0) this.lastTime = timestamp;
    const dt = Math.min((timestamp - this.lastTime) / 1000, 0.05);
    this.lastTime = timestamp;
    this.time += dt;

    if (this.phase === GamePhase.REENTRY && this.ship) {
      // 姿勢制御: 上=LIFT UP、下=LIFT DOWN、無入力=ニュートラル復帰
      if (this.ship.result === ReentryResult.NONE) {
        if (this.inputUp) {
          // LIFT UP方向（minAngleに向かう）
          this.ship.bankAngle -= BANK_CONTROL.liftUpRate * dt;
        } else if (this.inputDown) {
          // LIFT DOWN方向（maxAngleに向かう）
          this.ship.bankAngle += BANK_CONTROL.liftDownRate * dt;
        } else {
          // ニュートラル復帰（90°に向かう）
          const diff = BANK_CONTROL.neutralAngle - this.ship.bankAngle;
          this.ship.bankAngle += Math.sign(diff) * Math.min(Math.abs(diff), BANK_CONTROL.neutralRate * dt);
        }
        this.ship.bankAngle = Math.max(BANK_CONTROL.minAngle, Math.min(BANK_CONTROL.maxAngle, this.ship.bankAngle));
      }

      // 物理演算
      updatePhysics(this.ship, dt);

      // パーティクル
      if (this.ship.result === ReentryResult.NONE && this.ship.temperature > 100) {
        const intensity = Math.min(1, this.ship.temperature / 2000);
        this.particles.emit(this.ship.theta, this.ship.altitude, Math.ceil(intensity * 3), {
          speedMin: 0.0005,
          speedMax: 0.003,
          dirThetaMin: -this.ship.vTheta * 0.5,
          dirThetaMax: -this.ship.vTheta * 1.5,
          dirAltMin: -this.ship.vAlt * 0.3,
          dirAltMax: -this.ship.vAlt * 1.2 + 0.01,
          lifeMin: 0.2,
          lifeMax: 0.6,
          sizeMin: 2,
          sizeMax: 5 * intensity,
          colors: ['#ff4400', '#ff6600', '#ffcc00', '#ff8800'],
        });

        if (this.ship.temperature > 1500) {
          this.renderer.shake(intensity * 5);
        }
      }

      if (this.ship.result === ReentryResult.BURNED && this.ship.resultTimer < 0.5) {
        this.particles.emit(this.ship.theta, this.ship.altitude, 5, {
          speedMin: 0.001, speedMax: 0.008,
          dirThetaMin: -1, dirThetaMax: 1,
          dirAltMin: -1, dirAltMax: 1,
          lifeMin: 0.5, lifeMax: 1.5,
          sizeMin: 3, sizeMax: 10,
          colors: ['#ff2200', '#ff6600', '#ffaa00', '#ffffff'],
        });
      }

      if (this.ship.result === ReentryResult.SUCCESS && this.ship.resultTimer < 0.3) {
        this.particles.emit(this.ship.theta, this.ship.altitude, 8, {
          speedMin: 0.0005, speedMax: 0.004,
          dirThetaMin: -0.5, dirThetaMax: 0.5,
          dirAltMin: 0.5, dirAltMax: 2,
          lifeMin: 0.4, lifeMax: 1.0,
          sizeMin: 2, sizeMax: 5,
          colors: ['#4488cc', '#66aadd', '#88ccff', '#ffffff'],
        });
      }

      if (this.ship.result !== ReentryResult.NONE && this.ship.resultTimer > 2.0) {
        this.score = calculateScore(this.ship, this.targetTheta);
        this.phase = GamePhase.RESULT;
      }
    }

    this.particles.update(dt);
  }

  draw() {
    if (this.ship && (this.phase === GamePhase.REENTRY || this.phase === GamePhase.RESULT)) {
      this.renderer.updateCamera(this.ship.theta, this.ship.altitude);
    } else {
      this.renderer.updateCamera(0, EARTH.orbitHeight / EARTH.atmosphereHeight);
    }

    this.renderer.beginFrame();

    this.renderer.beginWorldDraw();
    this.renderer.drawEarth();
    this.renderer.drawAtmosphere();
    this.renderer.drawStars(this.time);
    this.renderer.drawTarget(this.targetTheta);

    if (this.ship && (this.phase === GamePhase.REENTRY || this.phase === GamePhase.RESULT)) {
      this.renderer.drawTrail(this.ship);
      const shipRotAngle = Math.atan2(-this.ship.vAlt, this.ship.vTheta);
      this.renderer.drawShipAtPolar(
        this.ship.theta, this.ship.altitude,
        shipRotAngle, this.ship.temperature, this.ship.bankAngle
      );
      this.renderer.drawParticles(this.particles);
      if (this.ship.result === ReentryResult.NONE) {
        this.renderer.drawRollIndicator(
          this.ship.theta, this.ship.altitude, this.ship.bankAngle
        );
        this.renderer.drawTrajectoryVector(this.ship);
      }
    }

    this.renderer.endWorldDraw();

    // 画面固定UI
    if (this.phase === GamePhase.REENTRY && this.ship && this.ship.result === ReentryResult.NONE) {
      this.renderer.drawBankIndicator(this.ship.bankAngle, this.inputUp, this.inputDown);
      this.renderer.drawHUD(this.ship);
    }
    if (this.phase === GamePhase.REENTRY && this.ship && this.ship.result !== ReentryResult.NONE) {
      this.renderer.drawHUD(this.ship);
    }

    if (this.phase === GamePhase.TITLE) {
      this.renderer.drawTitle(this.time);
    }

    if (this.phase === GamePhase.RESULT && this.ship) {
      this.renderer.drawResult(this.ship, this.score, this.time);
    }
  }
}
