// 제8방 · 여러 가지 선형변환과 합성 — 출구 문항 3개
import { ri, riNZ, pick, mc, pmat, col } from "./util.js";

const mul = (A, B) => [[A[0][0] * B[0][0] + A[0][1] * B[1][0], A[0][0] * B[0][1] + A[0][1] * B[1][1]],
                       [A[1][0] * B[0][0] + A[1][1] * B[1][0], A[1][0] * B[0][1] + A[1][1] * B[1][1]]];
const app = (A, v) => [A[0][0] * v[0] + A[0][1] * v[1], A[1][0] * v[0] + A[1][1] * v[1]];
const same = (A, B) => A[0][0] === B[0][0] && A[0][1] === B[0][1] && A[1][0] === B[1][0] && A[1][1] === B[1][1];

const MAPS = [
  { name: "$x$축에 대한 대칭변환", M: [[1, 0], [0, -1]] },
  { name: "$y$축에 대한 대칭변환", M: [[-1, 0], [0, 1]] },
  { name: "직선 $y=x$ 에 대한 대칭변환", M: [[0, 1], [1, 0]] },
  { name: "원점에 대한 대칭변환", M: [[-1, 0], [0, -1]] },
  { name: "원점을 중심으로 $90^\\circ$ 회전하는 회전변환", M: [[0, -1], [1, 0]] },
];

export default function gen(rng) {
  // q1: 대칭·회전 변환에 의한 점의 상 (오답: 다른 대칭·회전의 결과)
  const T = pick(rng, MAPS);
  let x, y;
  do { x = riNZ(rng, -4, 4); y = riNZ(rng, -4, 4); } while (Math.abs(x) === Math.abs(y));
  const [X, Y] = app(T.M, [x, y]);
  const q1 = {
    q: `${T.name}에 의한 점 $(${x},\\ ${y})$ 의 상은?`,
    ...mc(rng, `$(${X},\\ ${Y})$`, [`$(${x},\\ ${-y})$`, `$(${-x},\\ ${y})$`, `$(${y},\\ ${x})$`, `$(${-x},\\ ${-y})$`, `$(${-y},\\ ${x})$`, `$(${y},\\ ${-x})$`]),
    explain: `이 변환의 행렬은 $${pmat(T.M)}$ 이므로 $${pmat(T.M)}${col([x, y])}=${col([X, Y])}$, 즉 $(${X},\\ ${Y})$ 입니다.`,
  };

  // q2: 합성변환 g∘f 의 행렬 = BA (AB ≠ BA 가 되도록 재추첨)
  let A, B;
  do {
    A = [[ri(rng, -2, 2), ri(rng, -2, 2)], [ri(rng, -2, 2), ri(rng, -2, 2)]];
    B = [[ri(rng, -2, 2), ri(rng, -2, 2)], [ri(rng, -2, 2), ri(rng, -2, 2)]];
  } while (same(mul(A, B), mul(B, A)));
  const BA = mul(B, A), AB = mul(A, B);
  const sum = [[A[0][0] + B[0][0], A[0][1] + B[0][1]], [A[1][0] + B[1][0], A[1][1] + B[1][1]]];
  const ent = [[A[0][0] * B[0][0], A[0][1] * B[0][1]], [A[1][0] * B[1][0], A[1][1] * B[1][1]]];
  const q2 = {
    q: `선형변환 $f$, $g$ 를 나타내는 행렬이 각각 $A=${pmat(A)}$, $B=${pmat(B)}$ 일 때, 합성변환 $g\\circ f$ 를 나타내는 행렬은?`,
    ...mc(rng, `$${pmat(BA)}$`, [`$${pmat(AB)}$`, `$${pmat(sum)}$`, `$${pmat(ent)}$`],
      [`$${pmat([[BA[0][0], BA[1][0]], [BA[0][1], BA[1][1]]])}$`, `$${pmat([[-BA[0][0], BA[0][1]], [BA[1][0], -BA[1][1]]])}$`]),
    explain: `$g\\circ f$ 는 $f$ 를 먼저 하므로 $A$ 가 오른쪽: $BA=${pmat(B)}${pmat(A)}=${pmat(BA)}$ 입니다. ($AB$ 와 순서를 헷갈리지 않도록!)`,
  };

  // q3: 역변환 — 행렬식 1 인 A 로 P 가 Q 로 옮겨질 때 P 구하기
  let M = null;
  while (!M) {
    const a = ri(rng, 1, 4), b = ri(rng, 1, 3);
    const cands = [];
    for (let c = 1; c <= 4; c++) for (let d = 1; d <= 4; d++) if (a * d - b * c === 1) cands.push([c, d]);
    if (cands.length) { const [c, d] = pick(rng, cands); M = [[a, b], [c, d]]; }
  }
  let p, q;
  do { p = riNZ(rng, -3, 3); q = riNZ(rng, -3, 3); } while (p === q);
  const [Qx, Qy] = app(M, [p, q]);
  const Minv = [[M[1][1], -M[0][1]], [-M[1][0], M[0][0]]];
  const [Wx, Wy] = app(M, [Qx, Qy]);                                       // 역행렬 대신 A 를 곱함
  const [Tx, Ty] = app([[M[1][1], M[0][1]], [M[1][0], M[0][0]]], [Qx, Qy]); // 역행렬에서 부호를 안 바꿈
  const q3 = {
    q: `행렬 $A=${pmat(M)}$ 로 나타내어지는 선형변환에 의하여 점 $\\mathrm{P}$ 가 점 $(${Qx},\\ ${Qy})$ 로 옮겨질 때, 점 $\\mathrm{P}$ 는?`,
    ...mc(rng, `$(${p},\\ ${q})$`, [`$(${Wx},\\ ${Wy})$`, `$(${Tx},\\ ${Ty})$`, `$(${q},\\ ${p})$`], [`$(${-p},\\ ${-q})$`, `$(${p},\\ ${-q})$`]),
    explain: `$ad-bc=1$ 이므로 $A^{-1}=${pmat(Minv)}$, $\\mathrm{P}=A^{-1}${col([Qx, Qy])}=${col([p, q])}$ 입니다.`,
  };
  return [q1, q2, q3];
}
