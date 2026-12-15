// 제11방 대각화와 직교대각화 — 출구 문항 3개 (학생마다 수치가 다름)
import { ri, riNZ, pick, mc, pmat, col, det2, frac } from "./util.js";

export default function gen(rng) {
  const diag = (x, y) => `$${pmat([[x, 0], [0, y]])}$`;

  // q1: 삼각행렬의 고윳값
  let a, b, d;
  do { a = ri(rng, 1, 5); d = ri(rng, 1, 5); b = ri(rng, -3, -1); } while (a === d);
  const pairStr = (x, y) => `$${Math.min(x, y)},\\ ${Math.max(x, y)}$`;
  const q1 = {
    q: `행렬 $A=${pmat([[a, b], [0, d]])}$ 의 고윳값을 모두 고르면?`,
    ...mc(rng, pairStr(a, d), [pairStr(a, b), pairStr(b, d), pairStr(a + d, a * d), pairStr(-a, -d), pairStr(a, -d), pairStr(-a, d), pairStr(b, b + 1)]),
    explain: `$\\det(A-\\lambda I)=(${a}-\\lambda)(${d}-\\lambda)=0$ 이므로 $\\lambda=${a},\\ ${d}$ — 삼각행렬의 고윳값은 대각선 성분입니다.`,
  };

  // q2: P=(1 1;0 1) 로 대각화 — A=(a, d-a; 0, d)
  let p, r;
  do { p = ri(rng, -2, 4); r = ri(rng, -2, 5); } while (p === r);
  const A2 = [[p, r - p], [0, r]];
  const q2 = {
    q: `행렬 $A=${pmat(A2)}$ 의 고유벡터는 $${col([1, 0])}$ 과 $${col([1, 1])}$ 이다. $P=${pmat([[1, 1], [0, 1]])}$ 일 때, $P^{-1}AP$ 는?`,
    ...mc(rng, diag(p, r), [diag(r, p), `$${pmat(A2)}$`, diag(p, r - p), diag(r - p, r)]),
    explain: `$A${col([1, 0])}=${p}${col([1, 0])}$, $A${col([1, 1])}=${r}${col([1, 1])}$ 이므로 $P$ 의 열 순서대로 고윳값을 대각선에 놓아 $P^{-1}AP=${pmat([[p, 0], [0, r]])}$.`,
  };

  // q3: 대칭행렬 (s t; t s) 의 고유벡터 (1,-1) 에 대응하는 고윳값
  let s, t;
  do { s = ri(rng, -2, 5); t = riNZ(rng, -3, 3); } while (s === 0 || s - t === 0 || s + t === 0 || s === t || s === -t);
  const q3 = {
    q: `대칭행렬 $A=${pmat([[s, t], [t, s]])}$ 의 서로 수직인 고유벡터는 $${col([1, 1])}$, $${col([1, -1])}$ 이다. 고유벡터 $${col([1, -1])}$ 에 대응하는 고윳값은?`,
    ...mc(rng, `$${s - t}$`, [`$${s + t}$`, `$${t - s}$`, `$${s}$`, `$${-s - t}$`]),
    explain: `$A${col([1, -1])}=${col([s - t, t - s])}=${s - t}${col([1, -1])}$ 이므로 고윳값은 $${s - t}$. (다른 고유벡터 $${col([1, 1])}$ 의 고윳값은 $${s + t}$, 두 고유벡터의 내적은 $0$ 으로 수직.)`,
  };
  return [q1, q2, q3];
}
