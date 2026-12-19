# Stable Fluids 2D

Jos Stam의 Stable Fluids를 브라우저에서 돌리는 2D 유체 시뮬레이션. `index.html`을 브라우저로 열면 된다.

**데모:** https://jwy248.github.io/fluid-sim/

## 측정 (bench)

풍동 + 원기둥 600스텝으로 semi-Lagrangian과 MacCormack advect를 비교한다 (Node.js 필요).

```
node tools/bench.js
```

염료 총량, 와도 크기(Σω²), 선명도(평균 d(1-d)), 한 스텝 시간을 표로 출력한다.
마지막 `exact` 두 줄은 코드를 정리한 뒤 결과가 그대로인지 비교할 때 쓴다.
