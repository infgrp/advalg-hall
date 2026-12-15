// 제6방 역행렬과 행렬식 — 출구 문항 3개 (평행사변형 넓이=|행렬식| / 역행렬 공식 / 역행렬이 없을 조건)
import { ri, riNZ, pick, mc, pmat, det2 } from "./util.js";

const vec = (v) => `(${v.join(",\\ ")})`;

export default function gen(rng) {
  // q1: 두 벡터 (a, c), (b, d) 가 만드는 평행사변형의 넓이 = |ad - bc|
  let a, b, c, d, D;
  do { a = ri(rng, -2, 4); b = ri(rng, -3, 3); c = ri(rng, -3, 3); d = ri(rng, -2, 4); D = det2(a, b, c, d); }
  while (D === 0 || Math.abs(D) === Math.abs(a * d + b * c) || Math.abs(D) > 15);
  const area = Math.abs(D);
  const q1 = {
    q: `행렬 $A=${pmat([[a, b], [c, d]])}$ 의 두 열벡터 $${vec([a, c])}$, $${vec([b, d])}$ 가 만드는 평행사변형의 넓이는?`,
    ...mc(rng, `${area}`, [`${Math.abs(a * d + b * c)}`, `${Math.abs(a * c - b * d)}`, `${area + 1}`, `${area * 2}`, `${area + 2}`, `${area + 3}`]),
    explain: `넓이는 $|\\det A|=|(${a})(${d})-(${b})(${c})|=|${D}|=${area}$`,
  };

  // q2: 행렬식이 ±1 인 행렬의 역행렬
  let p, q, r, s, E;
  do { p = ri(rng, -3, 5); q = ri(rng, -3, 3); r = ri(rng, -3, 3); s = ri(rng, -3, 5); E = det2(p, q, r, s); }
  while (Math.abs(E) !== 1 || q === 0 || r === 0 || p === s);
  const inv = [[s * E, -q * E], [-r * E, p * E]];      // E = ±1 이므로 1/E = E
  const nz = (x) => (x === 0 ? 0 : x);
  const M = (m) => `$${pmat(m.map((row) => row.map(nz)))}$`;
  const q2 = {
    q: `행렬 $A=${pmat([[p, q], [r, s]])}$ 의 역행렬 $A^{-1}$ 은?`,
    ...mc(rng, M(inv), [
      M([[s * E, q * E], [r * E, p * E]]),             // 부호를 바꾸지 않음
      M([[p * E, -q * E], [-r * E, s * E]]),           // a, d 자리를 바꾸지 않음
      M([[-s * E, q * E], [r * E, -p * E]]),           // 행렬식 부호 실수
      M([[s, -r], [-q, p]]),
    ]),
    explain: `$\\det A=(${p})(${s})-(${q})(${r})=${E}$ 이므로 $A^{-1}=\\frac{1}{${E}}${pmat([[s, -q], [-r, p]])}=${pmat(inv.map((row) => row.map(nz)))}$`,
  };

  // q3: 역행렬이 존재하지 않도록 하는 k (kz - xy = 0)
  const z = pick(rng, [1, 2, 3]), t = riNZ(rng, -3, 3), y = riNZ(rng, -3, 3);
  const x = z * t;                                      // k = xy / z = t·y (정수)
  const k = t * y;
  const q3 = {
    q: `행렬 $${pmat([["k", x], [y, z]])}$ 의 역행렬이 존재하지 않도록 하는 실수 $k$ 의 값은?`,
    ...mc(rng, `${k}`, [`${-k}`, `${k + 1}`, `${k - 1}`, `${x + y}`]),
    explain: `역행렬이 없으려면 행렬식이 $0$: $${z === 1 ? "" : z}k-(${x})(${y})=0$ 이므로 $k=${k}$`,
  };
  return [q1, q2, q3];
}
