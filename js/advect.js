// advect.js — 이류(advection): 값을 속도장을 따라 옮긴다.
// createAdvector(grid)는 MacCormack용 임시 버퍼를 한 번만 만들고 advect 함수를 돌려준다.

function createAdvector(g) {
  const back = new Float64Array(g.size);  // MacCormack: 되돌려 보낸 값 φ̃
  const lo = new Float64Array(g.size);    //             limiter 하한·상한
  const hi = new Float64Array(g.size);
  const range = new Float64Array(2);      //             traceBack이 돌려주는 [min, max]

  // 각 셀에서 속도를 거꾸로 따라가 이전 값을 가져온다 (semi-Lagrangian)
  // MacCormack (Selle et al. 2008): 앞으로 옮긴 φ̂를 다시 뒤로 옮긴 φ̃와 원래 φ0의 차이가
  // 왕복 오차의 두 배이므로, 그 절반을 되돌린다: φ = φ̂ + (φ0 − φ̃) / 2  → 2차 정확도
  return function advect(b, d, d0, vel, dt, maccormack) {
    const dt0 = dt * g.N;  // 격자 칸 단위로 환산한 dt
    if (!maccormack) {
      for (const k of g.cells) d[k] = g.traceBack(d0, vel, k, dt0);
      g.setBoundary(b, d);
      return;
    }
    for (const k of g.cells) {
      d[k] = g.traceBack(d0, vel, k, dt0, range);  // φ̂ (semi-Lagrangian 결과)
      lo[k] = range[0];
      hi[k] = range[1];
    }
    g.setBoundary(b, d);
    for (const k of g.cells) back[k] = g.traceBack(d, vel, k, -dt0);  // φ̃
    // limiter: 보정값이 역추적 위치 주변 칸들의 범위를 벗어나면 잘라 새 극값(진동)을 막는다
    for (const k of g.cells) d[k] = Math.min(hi[k], Math.max(lo[k], d[k] + 0.5 * (d0[k] - back[k])));
    g.setBoundary(b, d);
  };
}
