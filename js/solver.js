// solver.js — 선형 시스템 풀이. diffuse와 project가 공유한다.

// Gauss-Seidel 반복으로 x = (x0 + a·Σ이웃) / c 를 푼다.
// omega > 1이면 SOR(과완화): GS가 가려는 방향으로 omega배만큼 더 간다. omega = 1이면 GS 그대로.
function linSolve(g, b, x, x0, a, c, iters, omega = 1) {
  const cells = g.cells;
  // x ← (1-ω)·x + ω·(x0 + a·Σ이웃)/c 를 상수를 미리 곱해 둔 형태로 쓴다.
  // GS는 방금 갱신한 이웃 값에 의존하므로, 이웃 합 뒤의 연산 사슬이 짧을수록 빠르다.
  const keep = 1 - omega, wSrc = omega / c, wNbr = (omega * a) / c;
  for (let it = 0; it < iters; it++) {
    for (let n = 0; n < cells.length; n++) {
      const k = cells[n];
      x[k] = keep * x[k] + wSrc * x0[k] + wNbr * g.neighborSum(x, k);
    }
    g.setBoundary(b, x);
  }
}
