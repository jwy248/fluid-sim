// ui.js — 슬라이더와 버튼(모드 전환, 리셋, 벽 지우기). 슬라이더는 params 객체의 값을 직접 바꾼다.
// 점성/확산은 의미 있는 값이 1e-7 ~ 1e-3에 걸쳐 있어서 로그 스케일 슬라이더를 쓴다
// (맨 왼쪽은 정확히 0).

const SLIDERS = [
  { key: 'visc',  label: '점성 (viscosity)',       log: [-7, -3] },
  { key: 'diff',  label: '확산 (diffusion)',       log: [-7, -3] },
  { key: 'dt',    label: '시간 간격 (dt)',         min: 0.01, max: 0.5, step: 0.01, digits: 2 },
  { key: 'iters', label: '반복 횟수 (iterations)', min: 1, max: 60, step: 1, digits: 0 },
  { key: 'dissipation', label: '염료 감쇠 (dissipation)', min: 0, max: 0.05, step: 0.001, digits: 3 },
  { key: 'vorticity', label: '소용돌이 보강 (vorticity)', min: 0, max: 10, step: 0.1, digits: 1 },
  { key: 'inflow', label: '풍동 유입 속도 (inflow)', min: 0.01, max: 0.5, step: 0.01, digits: 2 },
  { key: 'sor', label: '압력 완화 계수 (SOR ω)', min: 1, max: 1.85, step: 0.05, digits: 2 },
];

const LOG_STEPS = 100;

// 로그 슬라이더: 위치 0 → 값 0, 위치 1..100 → 10^lo .. 10^hi
function logToValue([lo, hi], pos) {
  return pos === 0 ? 0 : Math.pow(10, lo + ((hi - lo) * (pos - 1)) / (LOG_STEPS - 1));
}

function valueToLog([lo, hi], v) {
  if (v <= 0) return 0;
  const t = (Math.log10(v) - lo) / (hi - lo);
  return Math.round(1 + Math.min(1, Math.max(0, t)) * (LOG_STEPS - 1));
}

function formatValue(def, v) {
  if (def.log) return v === 0 ? '0' : v.toExponential(1);
  return v.toFixed(def.digits);
}

// 누를 때마다 obj[key]를 labels의 다음 값으로 바꾸는 버튼. labels: { 값: 표시 문구 }
function cycleButton(container, obj, key, labels) {
  const values = Object.keys(labels);
  const b = document.createElement('button');
  b.textContent = labels[obj[key]];
  b.addEventListener('click', () => {
    const next = values[(values.indexOf(String(obj[key])) + 1) % values.length];
    obj[key] = typeof obj[key] === 'boolean' ? next === 'true' : next;
    b.textContent = labels[obj[key]];
  });
  container.append(b);
  return b;
}

// actions: { reset(), clearWalls(), input: attachInput의 상태 객체, view: { mode } 표시 상태 }
function createUI(container, params, actions) {
  for (const def of SLIDERS) {
    const row = document.createElement('label');
    row.className = 'row';

    const name = document.createElement('span');
    name.textContent = def.label;

    const value = document.createElement('output');

    const input = document.createElement('input');
    input.type = 'range';
    if (def.log) {
      input.min = 0;
      input.max = LOG_STEPS;
      input.step = 1;
      input.value = valueToLog(def.log, params[def.key]);
    } else {
      input.min = def.min;
      input.max = def.max;
      input.step = def.step;
      input.value = params[def.key];
    }

    const update = () => {
      const pos = Number(input.value);
      params[def.key] = def.log ? logToValue(def.log, pos) : pos;
      value.textContent = formatValue(def, params[def.key]);
    };
    input.addEventListener('input', update);
    update();

    row.append(name, value, input);
    container.append(row);
  }

  const button = (text, onClick) => {
    const b = document.createElement('button');
    b.textContent = text;
    b.addEventListener('click', () => onClick(b));
    container.append(b);
    return b;
  };

  cycleButton(container, actions.view, 'mode', {
    density: '표시: 밀도',
    speed: '표시: 속도 크기',
    vorticity: '표시: 와도 (시계 빨강 / 반시계 파랑)',
  });
  cycleButton(container, params, 'windTunnel', { false: '풍동: 꺼짐', true: '풍동: 켜짐' });
  cycleButton(container, params, 'maccormack', { false: 'advect: semi-Lagrangian', true: 'advect: MacCormack' });
  cycleButton(container, params, 'clampDensity', { true: '밀도 0~1 클램프: 켜짐', false: '밀도 0~1 클램프: 꺼짐' });
  cycleButton(container, actions.input, 'mode', { dye: '왼쪽 드래그: 염료', wall: '왼쪽 드래그: 벽' })
    .title = '오른쪽 드래그는 항상 벽 모드 (벽 위에서 시작하면 지우기)';

  button('리셋 (유체)', actions.reset);
  button('벽 모두 지우기', actions.clearWalls);
}
