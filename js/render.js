// render.js — 시뮬레이션 상태를 캔버스에 그린다.
// N×N 크기의 오프스크린 캔버스에 픽셀을 쓰고, 화면 캔버스로 확대해서 그린다.
// 표시 모드: 'density'(밀도) | 'speed'(속도 크기) | 'vorticity'(와도)

function createRenderer(canvas, grid) {
  const N = grid.N;
  const h = 1 / N;
  const ctx = canvas.getContext('2d');

  const off = document.createElement('canvas');
  off.width = off.height = N;
  const offCtx = off.getContext('2d');
  const img = offCtx.createImageData(N, N);
  const px = img.data;

  // 각 모드는 검정 → 아래 색으로 가는 단색 그라데이션
  const DYE = [90, 190, 255];    // 밀도
  const SPEED = [255, 200, 80];  // 속도 크기
  const CW = [255, 70, 60];      // 와도: 시계 방향
  const CCW = [60, 130, 255];    // 와도: 반시계 방향
  const WALL = [110, 110, 110];  // 장애물은 회색

  const SPEED_SCALE = 0.3;  // 이 속도에서 최대 밝기
  const VORT_SCALE = 30;    // 이 와도(|ω|)에서 최대 밝기

  function draw(fluid, mode) {
    const vel = fluid.vel;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = grid.IX(i + 1, j + 1);
        let color = WALL, t = 1;
        if (!grid.isSolid(k)) {
          if (mode === 'speed') {
            color = SPEED;
            t = Math.hypot(vel[0][k], vel[1][k]) / SPEED_SCALE;
          } else if (mode === 'vorticity') {
            const w = grid.curl(vel, k, 0) / h;  // ω > 0: 화면상 시계 방향 (grid.js 참고)
            color = w > 0 ? CW : CCW;
            t = Math.abs(w) / VORT_SCALE;
          } else {
            color = DYE;
            t = fluid.dens[k];
          }
          t = Math.min(1, Math.max(0, t));
        }
        const o = (j * N + i) * 4;
        px[o] = t * color[0];
        px[o + 1] = t * color[1];
        px[o + 2] = t * color[2];
        px[o + 3] = 255;
      }
    }
    offCtx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;  // 확대 시 부드럽게
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
  }

  return { draw };
}
