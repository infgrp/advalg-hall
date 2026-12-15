// 제9방 · 고윳값과 고유벡터 — 출구 문항 3개
import { ri, pick, mc, pmat, col } from "./util.js";

// λ^2 + pλ + q = 0 꼴을 보기 좋게
function charEq(p, q) {
  let s = "\\lambda^2";
  if (p === 1) s += "+\\lambda"; else if (p === -1) s += "-\\lambda"; else if (p > 0) s += `+${p}\\lambda`; else if (p < 0) s += `${p}\\lambda`;
  if (q > 0) s += `+${q}`; else if (q < 0) s += `${q}`;
  return `$${s}=0$`;
}

// 정수 고윳값 λ1 ≠ λ2 를 갖는 행렬 A = P D P^{-1}, P = (1 s; t 1+st) (행렬식 1)
function eigMatrix(rng) {
  for (;;) {
    const s = ri(rng, -1, 1), t = ri(rng, -1, 1);
    if (s === 0 && t === 0) continue;
    const l1 = ri(rng, -2, 5), l2 = ri(rng, -2, 5);
    if (l1 === l2) continue;
    const P = [[1, s], [t, 1 + s * t]], Pi = [[1 + s * t, -s], [-t, 1]];
    const PD = [[P[0][0] * l1, P[0][1] * l2], [P[1][0] * l1, P[1][1] * l2]];
    const A = [[PD[0][0] * Pi[0][0] + PD[0][1] * Pi[1][0], PD[0][0] * Pi[0][1] + PD[0][1] * Pi[1][1]],
               [PD[1][0] * Pi[0][0] + PD[1][1] * Pi[1][0], PD[1][0] * Pi[0][1] + PD[1][1] * Pi[1][1]]];
    if (A.flat().some((x) => Math.abs(x) > 9)) continue;
    return { A, l1, l2, v1: [P[0][0], P[1][0]], v2: [P[0][1], P[1][1]] };
  }
}

const lin = (l) => (l === 0 ? "\\lambda" : l > 0 ? `\\lambda-${l}` : `\\lambda+${-l}`);
const shift = (l) => (l === 0 ? "A" : l > 0 ? `A-${l}I` : `A+${-l}I`);

export default function gen(rng) {
  // q1: 특성방정식
  let a, b, c, d;
  do { a = ri(rng, -3, 5); b = ri(rng, -3, 4); c = ri(rng, -3, 4); d = ri(rng, -3, 5); }
  while (a + d === 0 || b * c === 0 || a * d - b * c === 0 || a * d + b * c === 0);
  const tr = a + d, det = a * d - b * c;
  const q1 = {
    q: `행렬 $A=${pmat([[a, b], [c, d]])}$ 의 특성방정식 $\\det(A-\\lambda I)=0$ 은?`,
    ...mc(rng, charEq(-tr, det), [charEq(tr, det), charEq(-tr, a * d + b * c), charEq(-tr, -det)], [charEq(tr, -det), charEq(-det, tr)]),
    explain: `$\\det(A-\\lambda I)=(${a}-\\lambda)(${d}-\\lambda)-(${b})\\cdot(${c})=\\lambda^2-(${tr})\\lambda+(${det})$ 이므로 ${charEq(-tr, det)} 입니다.`,
  };

  // q2: 고윳값
  const E = eigMatrix(rng);
  const [m1, m2] = E.l1 < E.l2 ? [E.l1, E.l2] : [E.l2, E.l1];
  const pair = (x, y) => { const [p, q] = x < y ? [x, y] : [y, x]; return p === q ? `$\\lambda=${p}$` : `$\\lambda=${p},\\ ${q}$`; };
  const trE = E.A[0][0] + E.A[1][1], detE = m1 * m2;
  const q2 = {
    q: `행렬 $A=${pmat(E.A)}$ 의 고윳값을 모두 구하면?`,
    ...mc(rng, pair(m1, m2), [pair(-m1, -m2), pair(E.A[0][0], E.A[1][1]), pair(m1 + 1, m2 + 1), pair(m1 - 1, m2 - 1)], [pair(trE, detE), pair(m1, -m2), pair(-m1, m2)]),
    explain: `특성방정식 ${charEq(-trE, detE)} 에서 $(${lin(m1)})(${lin(m2)})=0$ 이므로 고윳값은 $${m1},\\ ${m2}$ 입니다.`,
  };

  // q3: 주어진 고윳값에 대한 고유벡터 고르기
  const F = eigMatrix(rng);
  const v = F.v1;
  const par = (u, w) => u[0] * w[1] - u[1] * w[0] === 0;
  const cands = [F.v2, [v[1], v[0]], [v[0], -v[1]], [-v[1], v[0]], [1, 1], [1, -1], [1, 2], [2, 1], [1, 0], [0, 1]]
    .filter((w) => !(w[0] === 0 && w[1] === 0) && !par(w, v));
  const uniq = [];
  for (const w of cands) if (!uniq.some((u) => par(u, w))) uniq.push(w);
  const Av = [F.A[0][0] * v[0] + F.A[0][1] * v[1], F.A[1][0] * v[0] + F.A[1][1] * v[1]];
  const q3 = {
    q: `행렬 $A=${pmat(F.A)}$ 의 고윳값 $\\lambda=${F.l1}$ 에 대한 고유벡터인 것은?`,
    ...mc(rng, `$${col(v)}$`, uniq.map((w) => `$${col(w)}$`)),
    explain: `$A${col(v)}=${col(Av)}=${F.l1}${col(v)}$ 이므로 $${col(v)}$ 는 $\\lambda=${F.l1}$ 에 대한 고유벡터입니다. ($(${shift(F.l1)})\\mathbf{v}=\\mathbf{0}$ 을 풀어도 같은 결과)`,
  };
  return [q1, q2, q3];
}
