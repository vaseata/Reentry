// パーティクルシステム - 極座標系

export interface Particle {
  theta: number;    // 地球角度
  altitude: number; // 高度
  vTheta: number;
  vAlt: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  alpha: number;
}

export class ParticleSystem {
  particles: Particle[] = [];

  emit(theta: number, altitude: number, count: number, config: {
    speedMin: number;
    speedMax: number;
    dirThetaMin: number;  // 接線方向の速度範囲
    dirThetaMax: number;
    dirAltMin: number;    // 径方向の速度範囲
    dirAltMax: number;
    lifeMin: number;
    lifeMax: number;
    sizeMin: number;
    sizeMax: number;
    colors: string[];
  }) {
    for (let i = 0; i < count; i++) {
      const speed = config.speedMin + Math.random() * (config.speedMax - config.speedMin);
      const life = config.lifeMin + Math.random() * (config.lifeMax - config.lifeMin);
      const dirTheta = config.dirThetaMin + Math.random() * (config.dirThetaMax - config.dirThetaMin);
      const dirAlt = config.dirAltMin + Math.random() * (config.dirAltMax - config.dirAltMin);
      this.particles.push({
        theta,
        altitude,
        vTheta: dirTheta * speed,
        vAlt: dirAlt * speed,
        life,
        maxLife: life,
        size: config.sizeMin + Math.random() * (config.sizeMax - config.sizeMin),
        color: config.colors[Math.floor(Math.random() * config.colors.length)],
        alpha: 1,
      });
    }
  }

  update(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.theta += p.vTheta * dt;
      p.altitude += p.vAlt * dt;
      p.life -= dt;
      p.alpha = Math.max(0, p.life / p.maxLife);
      if (p.life <= 0) {
        this.particles.splice(i, 1);
      }
    }
  }

  clear() {
    this.particles = [];
  }
}
