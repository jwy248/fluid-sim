// fluid.js — Stable Fluids 계산 (Jos Stam, 1999 / "Real-Time Fluid Dynamics for Games", 2003).
// 공간 구조(인덱스, 이웃, 경계, 보간)는 grid.js, 선형 풀이는 solver.js, 이류는 advect.js에 맡기고,
// 여기서는 차원과 무관한 단계 흐름만 다룬다: add source → diffuse → advect → project.

class Fluid {
  constructor(grid) {
    this.g = grid;
    const n = grid.size;
    const field = () => new Float64Array(n);
    this.dens = field();   // 현재 밀도
    this.dens0 = field();  // 밀도 소스(입력) 겸 이전 값 버퍼
    this.vel = Array.from({ length: grid.dim }, field);   // 현재 속도 성분 [u, v]
    this.vel0 = Array.from({ length: grid.dim }, field);  // 속도 소스(힘) 겸 이전 값 버퍼
    this.p = field();      // project용 압력
    this.div = field();    // project용 발산
    this.curl = Array.from({ length: grid.curlCount }, field);  // 와도 성분
    this.curlMag = field();                                      // |와도|
    this.nVec = new Float64Array(grid.dim);       // confine 셀별 임시값: 기울기 방향 N
    this.wVec = new Float64Array(grid.curlCount); //                    와도 ω
    this.fVec = new Float64Array(grid.dim);       //                    힘 N × ω
    this.advect = createAdvector(grid);
  }

  reset() {
    for (const f of [this.dens, this.dens0, this.p, this.div, ...this.vel, ...this.vel0]) f.fill(0);
  }

  // 입력에서 호출: 다음 step에서 소스로 더해진다.
  addDensity(k, amount) {
    this.dens0[k] += amount;
  }

  addVelocity(k, force) {
    for (let a = 0; a < force.length; a++) this.vel0[a][k] += force[a];
  }

  // ── 한 프레임 진행 ─────────────────────────────────────────
  step({ dt, visc, diff, iters, dissipation, vorticity, windTunnel, inflow, sor, clampDensity, maccormack }) {
    // SOR은 압력(project)에만 쓴다. diffuse에 쓰면 점성·확산이 작을 때 답(x = x0)을
    // 지나쳐 진동하므로(ω = 1.9에서 20회 후 오차 12%) 일반 Gauss-Seidel을 유지한다.
    this.sor = sor;
    const g = this.g, D = g.dim;
    g.updateCells();  // 입력으로 바뀐 장애물을 이번 스텝부터 반영
    g.setInflow(windTunnel ? inflow : null);

    // 속도 단계 (Stam의 vel_step)
    for (let a = 0; a < D; a++) this.addSource(this.vel[a], this.vel0[a], dt);
    if (vorticity > 0) this.confine(vorticity, dt);
    for (let a = 0; a < D; a++) {
      this.swapVel(a);
      this.diffuse(a + 1, this.vel[a], this.vel0[a], visc, dt, iters);
    }
    this.project(this.vel, iters);
    for (let a = 0; a < D; a++) this.swapVel(a);
    for (let a = 0; a < D; a++) this.advect(a + 1, this.vel[a], this.vel0[a], this.vel0, dt, maccormack);
    this.project(this.vel, iters);

    // 밀도 단계 (Stam의 dens_step)
    this.addSource(this.dens, this.dens0, dt);
    [this.dens, this.dens0] = [this.dens0, this.dens];
    this.diffuse(0, this.dens, this.dens0, diff, dt, iters);
    [this.dens, this.dens0] = [this.dens0, this.dens];
    this.advect(0, this.dens, this.dens0, this.vel, dt, maccormack);
    const keep = 1 - dissipation;  // 염료 감쇠: 매 스텝 일정 비율만 남긴다
    for (let k = 0; k < this.dens.length; k++) this.dens[k] *= keep;
    if (windTunnel) {  // 유입구 줄무늬에 염료를 계속 채워 흐름선을 보이게 한다
      for (const k of g.inletStripes) if (!g.isSolid(k)) this.dens[k] = 1;
    }
    if (clampDensity) {
      for (let k = 0; k < this.dens.length; k++) this.dens[k] = Math.min(1, Math.max(0, this.dens[k]));
    }

    // 소스 버퍼는 이번 프레임에 소비됐으므로 비운다.
    this.dens0.fill(0);
    for (const f of this.vel0) f.fill(0);
  }

  swapVel(a) {
    [this.vel[a], this.vel0[a]] = [this.vel0[a], this.vel[a]];
  }

  // ① add source: x += dt * s
  addSource(x, s, dt) {
    for (let k = 0; k < x.length; k++) x[k] += dt * s[k];
  }

  // ①' vorticity confinement (Fedkiw et al. 2001): 수치 소산으로 뭉개지는 소용돌이를 되살리는 힘
  //     ω = ∇×u,  N = ∇|ω| / |∇|ω||,  f = ε·h·(N × ω),  u += dt·f
  confine(eps, dt) {
    const g = this.g, D = g.dim, C = g.curlCount, h = 1 / g.N;
    const w = this.curl, mag = this.curlMag, vel = this.vel;
    const n = this.nVec, wk = this.wVec, f = this.fVec;

    for (const k of g.cells) {
      let m = 0;
      for (let c = 0; c < C; c++) {
        w[c][k] = g.curl(vel, k, c) / h;
        m += w[c][k] * w[c][k];
      }
      mag[k] = Math.sqrt(m);
    }
    g.setBoundary(0, mag);

    for (const k of g.cells) {
      let len = 1e-10;  // 0으로 나누기 방지
      for (let a = 0; a < D; a++) {
        n[a] = g.centralDiff(mag, k, a);
        len += n[a] * n[a];
      }
      len = Math.sqrt(len);
      for (let a = 0; a < D; a++) n[a] /= len;
      for (let c = 0; c < C; c++) wk[c] = w[c][k];
      g.cross(n, wk, f);
      for (let a = 0; a < D; a++) vel[a][k] += dt * eps * h * f[a];
    }
  }

  // ② diffuse: 암시적(implicit) 확산 → 큰 dt·계수에서도 발산하지 않음
  diffuse(b, x, x0, rate, dt, iters) {
    const N = this.g.N;
    const a = dt * rate * N * N;  // dt·rate / h², h = 1/N
    linSolve(this.g, b, x, x0, a, 1 + this.g.neighborCount * a, iters);
  }

  // ③ advect: advect.js (createAdvector)

  // ④ project: 속도장에서 발산 성분을 빼 비압축성(∇·u = 0)으로 만든다
  //    ∇²p = ∇·u 를 풀고 u -= ∇p
  project(vel, iters) {
    const g = this.g, D = g.dim;
    const h = 1 / g.N;
    const p = this.p, div = this.div;

    for (const k of g.cells) {
      let s = 0;
      for (let a = 0; a < D; a++) s += g.centralDiff(vel[a], k, a);
      div[k] = -h * s;
      p[k] = 0;
    }
    g.setBoundary(0, div);
    g.setBoundary(g.PRESSURE, p);

    linSolve(g, g.PRESSURE, p, div, 1, g.neighborCount, iters, this.sor);

    for (const k of g.cells) {
      for (let a = 0; a < D; a++) vel[a][k] -= g.centralDiff(p, k, a) / h;
    }
    for (let a = 0; a < D; a++) g.setBoundary(a + 1, vel[a]);
  }
}
