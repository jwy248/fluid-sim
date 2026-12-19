// grid.js — 그리드의 "공간 구조"에 관한 모든 것.
// 인덱스 계산, 이웃 합, 중앙 차분, 와도, 역추적 보간, 경계 처리(벽·풍동), 장애물 판정을 이 파일에만 둔다.
// fluid.js는 차원 수(dim)를 모른 채 이 함수들만 호출하므로,
// 3D로 확장할 때는 이 파일만 3D 버전으로 바꾸면 된다.

function createGrid(N) {
  const W = N + 2;          // 경계 셀(양쪽 1칸씩) 포함 한 변 길이
  const size = W * W;       // 전체 배열 길이
  const dim = 2;            // 공간 차원 수 (속도 성분 개수)
  const neighborCount = 4;  // 한 셀의 이웃 수 (2D: 상하좌우)
  const axisStride = [1, W]; // 축 a 방향으로 한 칸 이동할 때 인덱스 증가량

  // (i, j) → 1차원 배열 인덱스. i, j ∈ [0, N+1], 0과 N+1은 경계 셀.
  function IX(i, j) {
    return i + W * j;
  }

  // ── 장애물 ────────────────────────────────────────────────
  // solid[k] = 1이면 장애물 칸. 계산 루프는 grid.cells(유체 칸 목록)만 돌고,
  // 장애물 칸 값은 setBoundary에서 정한다.
  const solid = new Uint8Array(size);
  const neighborOffsets = [-1, 1, -W, W];
  let dirty = true;

  function isSolid(k) {
    return solid[k] === 1;
  }

  // 내부 칸(1..N)만 장애물이 될 수 있다. 실제 반영은 updateCells()에서.
  function setSolid(i, j, on) {
    if (i < 1 || i > N || j < 1 || j > N) return;
    solid[IX(i, j)] = on ? 1 : 0;
    dirty = true;
  }

  function clearSolids() {
    solid.fill(0);
    dirty = true;
  }

  // 바뀐 장애물이 있으면 유체 칸 목록(cells)과 장애물 칸 목록(solidCells)을 다시 만든다.
  function updateCells() {
    if (!dirty) return;
    const fluidList = [], solidList = [];
    for (let j = 1; j <= N; j++) {
      for (let i = 1; i <= N; i++) {
        const k = IX(i, j);
        (solid[k] ? solidList : fluidList).push(k);
      }
    }
    grid.cells = Int32Array.from(fluidList);
    grid.solidCells = Int32Array.from(solidList);
    dirty = false;
  }

  // 장애물 칸 경계 처리.
  //  - 속도(b > 0): 0 → 벽을 뚫지 못하고, project가 흐름을 주변으로 돌린다.
  //  - 스칼라·압력(b ≤ 0): 이웃 유체 칸의 평균 → 벽 너머로 밀도·압력 기울기가 생기지 않음(노이만 조건).
  function setObstacleBoundary(b, x) {
    for (const k of grid.solidCells) {
      if (b > 0) { x[k] = 0; continue; }
      let sum = 0, count = 0;
      for (const o of neighborOffsets) {
        if (!solid[k + o]) { sum += x[k + o]; count++; }
      }
      x[k] = count ? sum / count : 0;
    }
  }

  // 셀 k의 이웃 값 합 (선형 시스템 풀이용)
  function neighborSum(x, k) {
    return x[k - 1] + x[k + 1] + x[k - W] + x[k + W];
  }

  // 축 a 방향 중앙 차분: (x[k+1] - x[k-1]) / 2  (격자 간격 h는 호출 측에서 처리)
  function centralDiff(x, k, a) {
    const s = axisStride[a];
    return 0.5 * (x[k + s] - x[k - s]);
  }

  // ── 와도(curl) ────────────────────────────────────────────
  // 2D에서 와도는 z성분 하나(curlCount = 1), 3D에서는 벡터(curlCount = 3).
  // ω_z = ∂v/∂x − ∂u/∂y  (격자 칸 단위. 1/h는 호출 측에서 곱한다)
  // y축이 화면 아래 방향이라 ω > 0 이 화면상 시계 방향 회전이다.
  const curlCount = 1;
  function curl(vel, k, c) {
    return centralDiff(vel[1], k, 0) - centralDiff(vel[0], k, 1);
  }

  // out = n × ω  (2D: ω = (0, 0, w) 이므로 (n_y·w, −n_x·w))
  function cross(n, w, out) {
    out[0] = n[1] * w[0];
    out[1] = -n[0] * w[0];
  }

  // 셀 k의 중심에서 속도 vel을 따라 dt0만큼 거꾸로 거슬러 간 위치의 d0 값을
  // 쌍선형 보간으로 구한다 (semi-Lagrangian advection의 핵심).
  // range를 주면 보간에 쓴 주변 칸 값의 [최솟값, 최댓값]을 담는다 (MacCormack limiter용).
  function traceBack(d0, vel, k, dt0, range) {
    const i = k % W;
    const j = (k - i) / W;
    let x = i - dt0 * vel[0][k];
    let y = j - dt0 * vel[1][k];
    x = Math.min(Math.max(x, 0.5), N + 0.5);
    y = Math.min(Math.max(y, 0.5), N + 0.5);
    const i0 = Math.floor(x), i1 = i0 + 1;
    const j0 = Math.floor(y), j1 = j0 + 1;
    const s1 = x - i0, s0 = 1 - s1;
    const t1 = y - j0, t0 = 1 - t1;
    const a = d0[IX(i0, j0)], b = d0[IX(i0, j1)], c = d0[IX(i1, j0)], e = d0[IX(i1, j1)];
    if (range) {
      range[0] = Math.min(a, b, c, e);
      range[1] = Math.max(a, b, c, e);
    }
    return s0 * (t0 * a + t1 * b) + s1 * (t0 * c + t1 * e);
  }

  // ── 풍동 ──────────────────────────────────────────────────
  // inflow가 null이면 사방이 벽. 숫자면 왼쪽에서 그 속도로 유입, 오른쪽으로 유출.
  let inflow = null;
  function setInflow(speed) {
    inflow = speed;
  }

  // 유입구(왼쪽 첫 열)의 가로 줄무늬 칸들. 풍동에서 염료를 넣는 자리.
  const STRIPE_GAP = 8, STRIPE_WIDTH = 2;
  const inletStripes = [];
  for (let j = 1; j <= N; j++) {
    if (j % STRIPE_GAP < STRIPE_WIDTH) inletStripes.push(IX(1, j));
  }

  // 경계 조건. b = 0: 스칼라(밀도 등) → 경계에 값 복사
  //            b = PRESSURE: 압력 → 벽에서는 복사, 풍동 출구에서는 0 (유체가 빠져나갈 수 있게)
  //            b = a+1: 속도의 a축 성분 → 그 축에 수직인 벽에서 부호 반전 (벽을 못 뚫음)
  const PRESSURE = -1;
  function setBoundary(b, x) {
    for (let n = 1; n <= N; n++) {
      x[IX(n, 0)]     = b === 2 ? -x[IX(n, 1)] : x[IX(n, 1)];
      x[IX(n, N + 1)] = b === 2 ? -x[IX(n, N)] : x[IX(n, N)];
      if (inflow === null) {
        x[IX(0, n)]     = b === 1 ? -x[IX(1, n)] : x[IX(1, n)];
        x[IX(N + 1, n)] = b === 1 ? -x[IX(N, n)] : x[IX(N, n)];
      } else {
        x[IX(0, n)]     = b === 1 ? inflow : b === 2 ? 0 : x[IX(1, n)];
        x[IX(N + 1, n)] = b === PRESSURE ? 0 : x[IX(N, n)];
      }
    }
    x[IX(0, 0)]         = 0.5 * (x[IX(1, 0)] + x[IX(0, 1)]);
    x[IX(0, N + 1)]     = 0.5 * (x[IX(1, N + 1)] + x[IX(0, N)]);
    x[IX(N + 1, 0)]     = 0.5 * (x[IX(N, 0)] + x[IX(N + 1, 1)]);
    x[IX(N + 1, N + 1)] = 0.5 * (x[IX(N, N + 1)] + x[IX(N + 1, N)]);
    setObstacleBoundary(b, x);
  }

  const grid = {
    N, size, dim, neighborCount, curlCount, PRESSURE, inletStripes,
    cells: null,       // 유체 칸 인덱스 목록 (updateCells가 채움)
    solidCells: null,  // 장애물 칸 인덱스 목록
    IX, neighborSum, centralDiff, curl, cross, traceBack, setBoundary,
    isSolid, setSolid, clearSolids, updateCells, setInflow,
  };
  updateCells();
  return grid;
}
