// エントリーポイント

import { Game } from './game';

function init() {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = window.innerWidth * dpr;
  canvas.height = window.innerHeight * dpr;

  const game = new Game(canvas);

  // requestAnimationFrame with setInterval fallback
  let useRAF = true;
  let rafId = 0;

  function gameLoop() {
    const now = performance.now();
    game.update(now);
    game.draw();

    if (useRAF) {
      rafId = requestAnimationFrame(gameLoop);
    }
  }

  // Try rAF first; if it doesn't fire within 200ms, fall back to setInterval
  let rafFired = false;
  rafId = requestAnimationFrame(() => {
    rafFired = true;
    gameLoop();
  });

  setTimeout(() => {
    if (!rafFired) {
      useRAF = false;
      cancelAnimationFrame(rafId);
      // Use setInterval at ~60fps
      setInterval(() => {
        gameLoop();
      }, 16);
    }
  }, 200);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
