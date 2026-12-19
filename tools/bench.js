// bench.js — 풍동 + 원기둥 600스텝으로 semi-Lagrangian과 MacCormack을 비교한다.
// 실행: node tools/bench.js   (브라우저 없이 grid/solver/advect/fluid만 불러온다)
const fs = require('fs'), path = require('path'), vm = require('vm');

const root = path.join(__dirname, '..');
for (const f of ['grid.js', 'solver.js', 'advect.js', 'fluid.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(root, 'js', f), 'utf8'), { filename: f });
}
const Fluid = vm.runInThisContext('Fluid');  // class 선언은 전역 객체에 붙지 않으므로 직접 꺼낸다

const N = 128, STEPS = 600;

function run(maccormack, clampDensity = true) {
  const g = createGrid(N), f = new Fluid(g);
  const cx = N / 4, cy = N / 2, r = N / 16;  // 원기둥
  for (let j = 1; j <= N; j++) {
    for (let i = 1; i <= N; i++) if ((i - cx) ** 2 + (j - cy) ** 2 <= r * r) g.setSolid(i, j, true);
  }
  const params = { visc: 0, diff: 0, dt: 0.1, iters: 20, dissipation: 0, vorticity: 0,
    windTunnel: true, inflow: 0.1, sor: 1.7, clampDensity, maccormack };
  let ms = 0;
  for (let s = 0; s < STEPS; s++) {
    const t = performance.now();
    f.step(params);
    ms += performance.now() - t;
  }
  const h = 1 / N;
  let dye = 0, w2 = 0, gray = 0, lo = Infinity, hi = -Infinity;
  for (const k of g.cells) {
    const d = f.dens[k], w = g.curl(f.vel, k, 0) / h;
    dye += d;
    gray += d * (1 - d);
    lo = Math.min(lo, d);
    hi = Math.max(hi, d);
    w2 += w * w;
  }
  const n = g.cells.length;
  return { dye, mean: dye / n, w2, gray: gray / n, lo, hi, ms: ms / STEPS };
}

run(false); run(true);  // JIT 예열
const sl = run(false), mc = run(true);

console.log(`풍동 + 원기둥, N=${N}, ${STEPS}스텝`);
console.table({
  'semi-Lagrangian': fmt(sl),
  MacCormack: fmt(mc),
  'MC / SL': { '염료 총량': ratio(mc.dye, sl.dye), 'Σω²': ratio(mc.w2, sl.w2),
    '평균 d(1-d)': ratio(mc.gray, sl.gray), '스텝 시간(ms)': ratio(mc.ms, sl.ms) },
});
console.log('클램프 끈 밀도 범위 (limiter 확인, [0, 1] 안이어야 함)');
for (const m of [false, true]) {
  const r = run(m, false);
  console.log(`  ${m ? 'MacCormack     ' : 'semi-Lagrangian'} ${r.lo.toFixed(4)} ~ ${r.hi.toFixed(4)}`);
}
// 리팩터링 전후 결과가 비트 단위로 같은지 비교할 때 쓰는 원값
console.log('exact SL', sl.dye, sl.w2, sl.gray);
console.log('exact MC', mc.dye, mc.w2, mc.gray);

function fmt(r) {
  return { '염료 총량': r.dye.toFixed(1), '평균 밀도': r.mean.toFixed(4), 'Σω²': r.w2.toExponential(3),
    '평균 d(1-d)': r.gray.toFixed(4), '스텝 시간(ms)': r.ms.toFixed(2) };
}
function ratio(a, b) {
  return (a / b).toFixed(3);
}
