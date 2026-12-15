// 제1방 · n차원 벡터와 벡터공간 — 출구 문항 3개
import { ri, riNZ, pick, mc, col } from "./util.js";

const vecStr = (v) => col(v);

export default function gen(rng) {
  // q1: 3차원 벡터의 덧셈 (같은 자리 성분끼리)
  const u = [ri(rng, -3, 4), ri(rng, -3, 4), ri(rng, -3, 4)];
  const v = [ri(rng, -3, 4), ri(rng, -3, 4), ri(rng, -3, 4)];
  const sum = u.map((x, i) => x + v[i]);
  const diff = u.map((x, i) => x - v[i]);
  const swap = [sum[0], sum[2], sum[1]];
  const prod = u.map((x, i) => x * v[i]);
  const q1 = {
    q: `두 벡터 $\\vec{u}=${vecStr(u)}$, $\\vec{v}=${vecStr(v)}$ 에 대하여 $\\vec{u}+\\vec{v}$ 는?`,
    ...mc(rng, `$${vecStr(sum)}$`, [`$${vecStr(diff)}$`, `$${vecStr(prod)}$`, `$${vecStr(swap)}$`],
      [`$${vecStr(sum.map((x) => -x))}$`, `$${vecStr(sum.map((x, i) => (i === 0 ? x + 1 : x)))}$`]),
    explain: `같은 자리 성분끼리 더한다: $${vecStr(u)}+${vecStr(v)}=${vecStr(sum)}$`,
  };

  // q2: 실수배와 뺄셈 k u - v (4차원)
  const k = pick(rng, [2, 3, -2]);
  const a = [ri(rng, -2, 3), ri(rng, -2, 3), ri(rng, -2, 3), ri(rng, -2, 3)];
  const b = [ri(rng, -2, 3), ri(rng, -2, 3), ri(rng, -2, 3), ri(rng, -2, 3)];
  const ans2 = a.map((x, i) => k * x - b[i]);
  const w1 = a.map((x, i) => k * x + b[i]);          // 부호 실수
  const w2 = a.map((x, i) => k * (x - b[i]));        // 분배 실수 (v 에도 k)
  const w3 = a.map((x, i) => x - b[i]);              // 실수배 빠뜨림
  const q2 = {
    q: `$\\vec{u}=${vecStr(a)}$, $\\vec{v}=${vecStr(b)}$ 일 때 $${k}\\vec{u}-\\vec{v}$ 는?`,
    ...mc(rng, `$${vecStr(ans2)}$`, [`$${vecStr(w1)}$`, `$${vecStr(w2)}$`, `$${vecStr(w3)}$`],
      [`$${vecStr(ans2.map((x) => -x))}$`, `$${vecStr(ans2.map((x, i) => (i === 3 ? x + 1 : x)))}$`]),
    explain: `먼저 $${k}\\vec{u}=${vecStr(a.map((x) => k * x))}$ 를 구한 뒤 같은 자리 성분끼리 $\\vec{v}$ 를 뺀다: $${vecStr(ans2)}$`,
  };

  // q3: 벡터 방정식 2x + u = w  (x 는 정수가 되게 만든다)
  const x = [ri(rng, -3, 3), ri(rng, -3, 3), ri(rng, -3, 3)];
  const p = [riNZ(rng, -3, 3), ri(rng, -3, 3), riNZ(rng, -3, 3)];
  const w = x.map((t, i) => 2 * t + p[i]);
  const e1 = w.map((t, i) => (t + p[i]) / 2);        // 역벡터 대신 더함
  const e2 = w.map((t, i) => t - p[i]);              // 1/2 빠뜨림
  const e3 = w.map((t, i) => (t - p[i]) * 2);        // 2를 곱함
  const fmt = (arr) => `$${vecStr(arr.map((t) => (Number.isInteger(t) ? t : `${t < 0 ? "-" : ""}\\frac{${Math.abs(2 * t)}}{2}`)))}$`;
  const q3 = {
    q: `$\\vec{u}=${vecStr(p)}$, $\\vec{w}=${vecStr(w)}$ 일 때 $2\\vec{x}+\\vec{u}=\\vec{w}$ 를 만족하는 벡터 $\\vec{x}$ 는?`,
    ...mc(rng, fmt(x), [fmt(e1), fmt(e2), fmt(e3)], [fmt(x.map((t) => -t))]),
    explain: `양변에 역벡터 $-\\vec{u}$ 를 더하면 $2\\vec{x}=\\vec{w}-\\vec{u}=${vecStr(w.map((t, i) => t - p[i]))}$, 양변에 $\\frac{1}{2}$ 을 곱하면 $\\vec{x}=${vecStr(x)}$`,
  };
  return [q1, q2, q3];
}
