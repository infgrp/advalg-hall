// 제3방 · 기저와 내적 — 출구 문항 3개
import { ri, riNZ, pick, mc, col } from "./util.js";

export default function gen(rng) {
  // q1: 내적 계산 (3차원)
  const u = [ri(rng, -3, 4), ri(rng, -3, 4), ri(rng, -3, 4)];
  const v = [ri(rng, -3, 4), ri(rng, -3, 4), ri(rng, -3, 4)];
  const dot = u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const sum = u.reduce((s, x, i) => s + x + v[i], 0);
  const cross = u[0] * v[1] + u[1] * v[2] + u[2] * v[0];
  const q1 = {
    q: `두 벡터 $\\vec{u}=${col(u)}$, $\\vec{v}=${col(v)}$ 의 내적 $\\vec{u}\\cdot\\vec{v}$ 의 값은?`,
    ...mc(rng, `${dot}`, [`${sum}`, `${cross}`, `${-dot}`], [`${dot + 1}`, `${dot - 1}`, `${dot + 2}`]),
    explain: `같은 자리 성분끼리 곱해 모두 더한다: $(${u[0]})(${v[0]})+(${u[1]})(${v[1]})+(${u[2]})(${v[2]})=${dot}$`,
  };

  // q2: 크기 (정수가 되는 세 성분)
  const [a, b, c, n] = pick(rng, [[1, 2, 2, 3], [2, 3, 6, 7], [2, 6, 9, 11], [4, 4, 7, 9], [1, 4, 8, 9], [2, 1, 2, 3], [3, 4, 12, 13]]);
  const sg = () => (rng() < 0.5 ? -1 : 1);
  const w = [sg() * a, sg() * b, sg() * c];
  const q2 = {
    q: `벡터 $\\vec{w}=${col(w)}$ 의 크기 $|\\vec{w}|$ 는?`,
    ...mc(rng, `${n}`, [`${n * n}`, `${a + b + c}`, `${w[0] + w[1] + w[2]}`], [`${n + 1}`, `${n - 1}`, `${n + 2}`]),
    explain: `$|\\vec{w}|=\\sqrt{${a}^2+${b}^2+${c}^2}=\\sqrt{${n * n}}=${n}$`,
  };

  // q3: 수직이 되는 k  (p,k) ⊥ (q,r) : pq + kr = 0, 정수해가 되도록 k 를 먼저 정한다
  const k = riNZ(rng, -4, 4);
  const r = riNZ(rng, -3, 3);
  const p = riNZ(rng, -3, 3);
  const q = -k * r, R = r * p;  // (p, k)·(q, R) = -pkr + krp = 0 이므로 정답 k 가 정수로 유일
  const q3 = {
    q: `두 벡터 $${col([p, "k"])}$, $${col([q, R])}$ 가 서로 수직일 때, 실수 $k$ 의 값은?`,
    ...mc(rng, `${k}`, [`${-k}`, `${q}`, `${k + 1}`], [`${k - 1}`, `${R}`, `${2 * k}`]),
    explain: `수직이면 내적이 0 이다: $${p}\\times(${q})+k\\times(${R})=0$ 에서 $k=${k}$`,
  };
  return [q1, q2, q3];
}
