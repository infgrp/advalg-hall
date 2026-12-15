// 제7방 · 선형변환과 행렬 — 출구 문항 3개
import { ri, riNZ, pick, mc, pmat, col } from "./util.js";

export default function gen(rng) {
  // q1: 표준기저의 상 → 행렬 (열로 세우기)
  let a, b, c, d;
  do { a = riNZ(rng, -3, 4); b = ri(rng, -3, 3); c = ri(rng, -3, 3); d = riNZ(rng, -3, 4); } while (b === c);
  const q1 = {
    q: `선형변환 $T$ 에 대하여 $T(\\mathbf{e}_1)=${col([a, c])}$, $T(\\mathbf{e}_2)=${col([b, d])}$ 일 때, $T$ 를 나타내는 행렬은?`,
    ...mc(rng, `$${pmat([[a, b], [c, d]])}$`, [
      `$${pmat([[a, c], [b, d]])}$`,   // 행으로 세움 (행·열 혼동)
      `$${pmat([[b, a], [d, c]])}$`,   // 열 순서 바꿈
      `$${pmat([[c, d], [a, b]])}$`,   // 행 순서 바꿈
    ], [`$${pmat([[-a, b], [c, -d]])}$`, `$${pmat([[d, b], [c, a]])}$`]),
    explain: `행렬의 첫째 열은 $T(\\mathbf{e}_1)$, 둘째 열은 $T(\\mathbf{e}_2)$ 이므로 $${pmat([[a, b], [c, d]])}$ 입니다.`,
  };

  // q2: 행렬 × 벡터
  const p = ri(rng, 1, 4), q = ri(rng, -2, 3), r = ri(rng, -2, 3), s = ri(rng, 1, 4);
  let x, y;
  do { x = riNZ(rng, -2, 3); y = riNZ(rng, -2, 3); } while (x === y);
  const X = p * x + q * y, Y = r * x + s * y;
  const q2 = {
    q: `행렬 $A=${pmat([[p, q], [r, s]])}$ 로 나타내어지는 선형변환에 의한 벡터 $${col([x, y])}$ 의 상은?`,
    ...mc(rng, `$${col([X, Y])}$`, [
      `$${col([p * x + r * y, q * x + s * y])}$`, // 행 대신 열로 곱함 (전치)
      `$${col([p * x + q * x, r * y + s * y])}$`, // 성분을 잘못 짝지음
      `$${col([Y, X])}$`,                          // 순서 바꿈
    ], [`$${col([X, -Y])}$`, `$${col([-X, Y])}$`, `$${col([X + 1, Y])}$`, `$${col([X, Y + 1])}$`]),
    explain: `$${pmat([[p, q], [r, s]])}${col([x, y])}=${col([`${p}\\cdot(${x})+${q}\\cdot(${y})`, `${r}\\cdot(${x})+${s}\\cdot(${y})`])}=${col([X, Y])}$ 입니다.`,
  };

  // q3: 선형성 — T(u), T(v) 를 알 때 T(ku + v)
  let u1, u2, v1, v2;
  do { u1 = ri(rng, -3, 3); u2 = ri(rng, -3, 3); v1 = ri(rng, -3, 3); v2 = ri(rng, -3, 3); } while ((u1 === 0 && u2 === 0) || (v1 === 0 && v2 === 0));
  const k = pick(rng, [2, 3, -1]);
  const A1 = k * u1 + v1, A2 = k * u2 + v2;
  const kTex = k === -1 ? "-" : `${k}`;
  const q3 = {
    q: `선형변환 $T$ 에 대하여 $T(\\mathbf{u})=${col([u1, u2])}$, $T(\\mathbf{v})=${col([v1, v2])}$ 일 때, $T(${kTex}\\mathbf{u}+\\mathbf{v})$ 는?`,
    ...mc(rng, `$${col([A1, A2])}$`, [
      `$${col([u1 + v1, u2 + v2])}$`,                 // k 를 빠뜨림
      `$${col([k * u1 + k * v1, k * u2 + k * v2])}$`, // k 를 둘 다에 곱함
      `$${col([u1 + k * v1, u2 + k * v2])}$`,         // k 를 v 에 곱함
    ], [`$${col([A1, -A2])}$`, `$${col([-A1, A2])}$`, `$${col([A1 + 1, A2])}$`, `$${col([A1, A2 + 1])}$`]),
    explain: `선형변환은 합과 실수배를 보존하므로 $T(${kTex}\\mathbf{u}+\\mathbf{v})=${kTex}T(\\mathbf{u})+T(\\mathbf{v})=${col([A1, A2])}$ 입니다.`,
  };
  return [q1, q2, q3];
}
