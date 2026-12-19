// input.js — 마우스/터치 드래그를 밀도·힘 소스, 또는 장애물 그리기로 바꾼다.
//  - 왼쪽 드래그: 현재 모드 (염료 / 벽)
//  - 오른쪽 드래그: 항상 벽 모드
//  - 벽 모드: 빈 칸에서 시작하면 그리기, 벽 위에서 시작하면 지우기

function attachInput(canvas, grid, fluid, params) {
  const N = grid.N;
  const RADIUS = 2;        // 염료 붓 반경 (셀)
  const WALL_RADIUS = 2;   // 벽 붓 반경 (셀)
  const DENSITY = 0.5;     // 한 번 찍을 때 들어가는 염료 양 (dt 곱하기 전 기준으로 보정)
  const FORCE = 0.3;       // 드래그 속도 → 유체 속도 배율

  const state = { mode: 'dye' };  // 왼쪽 드래그 모드: 'dye' | 'wall' (UI가 바꿈)
  let last = null;  // 직전 포인터 위치 (격자 좌표, 연속값)
  let tool = null;  // 이번 드래그의 동작: 'dye' | 'draw' | 'erase'

  // 화면 좌표 → 격자 좌표 (내부 셀이 1..N이 되도록)
  function toGrid(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / r.width) * N + 0.5,
      y: ((e.clientY - r.top) / r.height) * N + 0.5,
    };
  }

  // (cx, cy) 중심 원 안의 내부 셀마다 fn(i, j) 호출
  function forBrush(cx, cy, radius, fn) {
    const ci = Math.round(cx), cj = Math.round(cy);
    for (let dj = -radius; dj <= radius; dj++) {
      for (let di = -radius; di <= radius; di++) {
        if (di * di + dj * dj > radius * radius) continue;
        const i = ci + di, j = cj + dj;
        if (i >= 1 && i <= N && j >= 1 && j <= N) fn(i, j);
      }
    }
  }

  // 한 지점에 이번 드래그 동작을 적용한다.
  function apply(cx, cy, fx, fy) {
    if (tool === 'dye') {
      forBrush(cx, cy, RADIUS, (i, j) => {
        const k = grid.IX(i, j);
        if (grid.isSolid(k)) return;
        // add source는 dt를 곱하므로, dt와 무관하게 같은 양이 들어가도록 나눠 둔다.
        fluid.addDensity(k, DENSITY / params.dt);
        fluid.addVelocity(k, [fx, fy]);
      });
    } else {
      forBrush(cx, cy, WALL_RADIUS, (i, j) => grid.setSolid(i, j, tool === 'draw'));
    }
  }

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.button !== 2) return;
    canvas.setPointerCapture(e.pointerId);
    last = toGrid(e);
    if (e.button === 2 || state.mode === 'wall') {
      const k = grid.IX(Math.round(last.x), Math.round(last.y));
      tool = grid.isSolid(k) ? 'erase' : 'draw';
    } else {
      tool = 'dye';
    }
    apply(last.x, last.y, 0, 0);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!last) return;
    const p = toGrid(e);
    const dx = p.x - last.x, dy = p.y - last.y;
    const dt = params.dt;
    // 마우스가 한 프레임에 dx칸 움직이면 유체도 대략 그만큼 움직이도록 하는 속도 소스.
    // (advect 이동량 = dt·N·u, add source 증가량 = dt·s 이므로 s = dx / (N·dt²))
    const fx = (FORCE * dx) / (N * dt * dt);
    const fy = (FORCE * dy) / (N * dt * dt);
    // 빠른 드래그에서도 끊기지 않게 직전 위치부터 선을 따라 찍는다.
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy)));
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      apply(last.x + dx * t, last.y + dy * t, fx / steps, fy / steps);
    }
    last = p;
  });

  const end = () => { last = null; tool = null; };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', end);

  return state;
}
