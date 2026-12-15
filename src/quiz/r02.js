// 제2방 · 부분공간과 일차독립 — 출구 문항 3개
import { ri, riNZ, pick, mc, col } from "./util.js";

const line = (a, b) => {
  const ax = a === 1 ? "x" : a === -1 ? "-x" : `${a}x`;
  return b === 0 ? `y=${ax}` : `y=${ax}${b > 0 ? "+" : ""}${b}`;
};

export default function gen(rng) {
  // q1: 원점을 지나는 직선만 부분공간
  const slopes = [];
  while (slopes.length < 4) { const s = riNZ(rng, -4, 4); if (!slopes.includes(s)) slopes.push(s); }
  const good = `$\\{(x,\\ y)\\mid ${line(slopes[0], 0)}\\}$`;
  const bads = slopes.slice(1).map((s) => `$\\{(x,\\ y)\\mid ${line(s, riNZ(rng, -3, 3))}\\}$`);
  const q1 = {
    q: `다음 중 $\\mathbb{R}^2$ 의 부분공간인 것은?`,
    ...mc(rng, good, bads),
    explain: `부분공간은 영벡터 $(0,\\ 0)$ 을 포함해야 한다. 원점을 지나는 직선 $${line(slopes[0], 0)}$ 만 부분공간이고, 나머지는 원점을 지나지 않는다.`,
  };

  // q2: 두 벡터가 일차종속이 되는 k
  const a = riNZ(rng, -3, 3), b = riNZ(rng, -3, 3);
  let t = riNZ(rng, -3, 3); if (t === 1) t = 2;
  const k = t * b;
  const q2 = {
    q: `두 벡터 $${col([a, b])}$, $${col([t * a, "k"])}$ 가 일차종속이 되도록 하는 실수 $k$ 의 값은?`,
    ...mc(rng, `${k}`, [`${-k}`, `${t * a}`, `${k + t}`], [`${b}`, `${k - 1}`, `${k + 1}`]),
    explain: `일차종속이면 한 벡터가 다른 벡터의 실수배이다. 첫 성분이 $${t}$ 배이므로 $k=${t}\\times(${b})=${k}$`,
  };

  // q3: 세 벡터가 일차종속이 되는 k (v3 = p v1 + q v2)
  const p = riNZ(rng, -3, 3), q = riNZ(rng, -3, 3);
  const ans = p + q;
  const q3 = {
    q: `세 벡터 $${col([1, 0, 1])}$, $${col([0, 1, 1])}$, $${col([p, q, "k"])}$ 가 일차종속이 되도록 하는 실수 $k$ 의 값은?`,
    ...mc(rng, `${ans}`, [`${p - q}`, `${p * q}`, `${q - p}`], [`${-ans}`, `${ans + 1}`, `${ans - 1}`, "0"]),
    explain: `세 번째 벡터가 앞의 두 벡터의 일차결합 $${p}${col([1, 0, 1])}+(${q})${col([0, 1, 1])}=${col([p, q, ans])}$ 이면 일차종속이므로 $k=${ans}$`,
  };
  return [q1, q2, q3];
}
