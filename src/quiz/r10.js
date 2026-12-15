// 제10방 케일리-해밀턴 정리 — 출구 문항 3개 (학생마다 수치가 다름)
import { ri, riNZ, pick, mc, pmat, col, det2, frac } from "./util.js";

const term = (k, X) => (k === 1 ? X : k === -1 ? `-${X}` : `${k}${X}`);   // 계수 붙이기: A, -A, 3A
const sterm = (k, X) => (k < 0 ? `-${term(-k, X)}` : `+${term(k, X)}`);  // 부호 붙은 항: +2I, -I
const lin = (p, q) => (p === 0 ? term(q, "I") : `${term(p, "A")}${q === 0 ? "" : sterm(q, "I")}`); // pA + qI

export default function gen(rng) {
  // q1: A^2 - pA + qI = O 의 (p, q)
  let a, b, c, d;
  do { a = ri(rng, -3, 4); b = riNZ(rng, -3, 3); c = riNZ(rng, -3, 3); d = ri(rng, -3, 4); }
  while (a + d === 0 || det2(a, b, c, d) === 0 || a + d === det2(a, b, c, d) || a + d === -det2(a, b, c, d));
  const t = a + d, D = det2(a, b, c, d);
  const pair = (x, y) => `$(${x},\\ ${y})$`;
  const q1 = {
    q: `행렬 $A=${pmat([[a, b], [c, d]])}$ 가 $A^2-pA+qI=O$ 를 만족할 때, 실수 $p,\\ q$ 의 순서쌍 $(p,\\ q)$ 는?`,
    ...mc(rng, pair(t, D), [pair(-t, D), pair(t, -D), pair(D, t), pair(-t, -D)]),
    explain: `케일리-해밀턴 정리: $A^2-(a+d)A+(ad-bc)I=O$. $a+d=${t}$, $ad-bc=${D}$ 이므로 $(p,\\ q)=(${t},\\ ${D})$.`,
  };

  // q2: A^2 - (a+d)A 를 행렬로
  let a2, b2, c2, d2;
  do { a2 = ri(rng, 1, 4); b2 = riNZ(rng, -3, 3); c2 = riNZ(rng, -3, 3); d2 = ri(rng, 0, 4); }
  while (det2(a2, b2, c2, d2) === 0);
  const t2 = a2 + d2, D2 = det2(a2, b2, c2, d2);
  const dg = (v) => `$${pmat([[v, 0], [0, v]])}$`;
  const q2 = {
    q: `행렬 $A=${pmat([[a2, b2], [c2, d2]])}$ 에 대하여 $A^2-${t2 === 1 ? "" : t2}A$ 를 구하면?`,
    ...mc(rng, dg(-D2), [dg(D2), dg(-t2), dg(t2), `$${pmat([[0, 0], [0, 0]])}$`], [dg(-D2 + 1), dg(-D2 - 1), dg(2 * D2)]),
    explain: `$a+d=${t2}$, $ad-bc=${D2}$ 이므로 케일리-해밀턴 정리에서 $A^2-${t2 === 1 ? "" : t2}A${sterm(D2, "I")}=O$, 즉 $A^2-${t2 === 1 ? "" : t2}A=${term(-D2, "I")}$ 입니다.`,
  };

  // q3: A^2 = sA + tI 일 때 A^3 = pA + qI 의 p + q
  let s, u;
  do { s = ri(rng, 1, 3); u = pick(rng, [-3, -2, -1, 1, 2, 3]); } while (s * s + u === 0);
  const p3 = s * s + u, r3 = s * u;
  const ans = p3 + r3;
  const q3 = {
    q: `행렬 $A$ 가 $A^2=${lin(s, u)}$ 를 만족한다. $A^3=pA+qI$ 일 때, $p+q$ 의 값은? (단, $p,\\ q$ 는 실수)`,
    ...mc(rng, `${ans}`, [`${s * s + u}`, `${s + u + s * u}`, `${s * s + s * u}`, `${ans + 1}`, `${ans - 1}`, `${ans + 2}`]),
    explain: `$A^3=A\\cdot A^2=${term(s, "A^2")}${sterm(u, "A")}=${s === 1 ? "" : s}(${lin(s, u)})${sterm(u, "A")}=${lin(p3, r3)}$ 이므로 $p+q=${p3}+${r3 < 0 ? `(${r3})` : r3}=${ans}$.`,
  };
  return [q1, q2, q3];
}
