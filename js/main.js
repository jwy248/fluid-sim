// main.js — 모듈들을 조립하고 애니메이션 루프를 돌린다.

const N = 128;

const params = {
  visc: 0,      // 점성
  diff: 0,      // 확산
  dt: 0.1,      // 시간 간격
  iters: 20,    // Gauss-Seidel 반복 횟수
  dissipation: 0, // 염료 감쇠 (매 스텝 밀도에 1 - 이 값을 곱함)
  vorticity: 0,   // 소용돌이 보강 세기 ε
  windTunnel: false,
  inflow: 0.1,    // 풍동 유입 속도
  sor: 1.7,       // 압력 풀이 SOR 완화 계수 (1 = 기존 Gauss-Seidel)
  clampDensity: true, // 밀도를 0~1로 자른다
  maccormack: true,   // advect 방식: false = semi-Lagrangian, true = MacCormack
};

const view = { mode: 'density' };  // 표시 모드 (ui가 바꿈)

const grid = createGrid(N);
const fluid = new Fluid(grid);
const canvas = document.getElementById('view');
const renderer = createRenderer(canvas, grid);

const input = attachInput(canvas, grid, fluid, params);
createUI(document.getElementById('panel'), params, {
  input,
  view,
  reset: () => fluid.reset(),
  clearWalls: () => grid.clearSolids(),
});

function frame() {
  fluid.step(params);
  renderer.draw(fluid, view.mode);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
