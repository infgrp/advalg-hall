// 제12방 대각화의 활용 — 출구 문항 3개 (학생마다 수치가 다름)
import { ri, riNZ, pick, mc, pmat, col, det2, frac } from "./util.js";

const dec = (k) => (k / 10).toFixed(1); // 7 → "0.7"

export default function gen(rng) {
  // q1: A=(1, k-1; 0, k) = P D P^{-1}, P=(1 1;0 1), D=diag(1,k) → A^n 의 (1,2) 성분 = k^n - 1
  const k = ri(rng, 2, 3), n = ri(rng, 3, 5);
  const kn = k ** n;
  const q1 = {
    q: `$A=${pmat([[1, k - 1], [0, k]])}=PDP^{-1}$, $P=${pmat([[1, 1], [0, 1]])}$, $D=${pmat([[1, 0], [0, k]])}$ 이다. $A^n=PD^nP^{-1}$ 을 이용할 때, $A^{${n}}$ 의 $(1,\\ 2)$ 성분은?`,
    ...mc(rng, `$${kn - 1}$`, [`$${kn}$`, `$${kn + 1}$`, `$${n * (k - 1)}$`, `$${k ** (n - 1)}$`, `$${k ** (n - 1) - 1}$`]),
    explain: `$A^n=${pmat([[1, 1], [0, 1]])}${pmat([[1, 0], [0, `${k}^n`]])}${pmat([[1, -1], [0, 1]])}=${pmat([[1, `${k}^n-1`], [0, `${k}^n`]])}$ 이므로 $(1,\\ 2)$ 성분은 $${k}^{${n}}-1=${kn - 1}$.`,
  };

  // q2: ax^2 + 2bxy + ay^2 = 1 → (a+b)X^2 + (a-b)Y^2 = 1 (X 축은 (1,1) 방향)
  const a = ri(rng, 3, 6), b = ri(rng, 1, a - 2);
  const form = (p, q, sgn = "+") => `$${p === 1 ? "" : p}X^2${sgn}${q === 1 ? "" : q}Y^2=1$`;
  const q2 = {
    q: `이차곡선 $${a}x^2+${2 * b}xy+${a}y^2=1$ 을 대칭행렬 $${pmat([[a, b], [b, a]])}$ 의 직교대각화로 회전하여 표준형으로 나타내면? (단, $X$ 축은 고유벡터 $${col([1, 1])}$ 의 방향)`,
    ...mc(rng, form(a + b, a - b), [form(a + 2 * b, a - 2 * b), form(a + b, a - b, "-"), form(a, a), form(a + 2 * b, a), form(2 * a, 2 * b)]),
    explain: `대칭행렬 $${pmat([[a, b], [b, a]])}$ 의 고윳값은 $${a + b}$ (고유벡터 $${col([1, 1])}$), $${a - b}$ (고유벡터 $${col([-1, 1])}$). 고윳값이 새 계수가 되어 ${form(a + b, a - b)}. ($xy$ 의 계수 $${2 * b}$ 의 절반인 $${b}$ 를 비대각 성분에 놓는다.)`,
  };

  // q3: 전이행렬 T=(s r; 1-s 1-r) 의 장기 상태 맑음 확률 p = r/(r+1-s)
  let P, R;
  do { P = ri(rng, 5, 9); R = ri(rng, 1, 8); } while (R === 10 - P || R === P);
  const den = R + 10 - P;
  const q3 = {
    q: `맑음과 비 두 상태의 전이행렬이 $T=${pmat([[dec(P), dec(R)], [dec(10 - P), dec(10 - R)]])}$ 일 때 (첫째 열: 오늘 맑음, 둘째 열: 오늘 비), 장기적으로 맑을 확률 $p$ 는?`,
    ...mc(rng, `$${frac(R, den)}$`, [`$${frac(10 - P, den)}$`, `$${frac(P, P + R)}$`, `$\\frac{1}{2}$`, `$${frac(R, 10)}$`, `$${frac(P, 10)}$`], [`$\\frac{1}{3}$`, `$\\frac{2}{3}$`, `$\\frac{1}{4}$`]),
    explain: `장기 상태는 $T\\mathbf{x}=\\mathbf{x}$ 인 고유벡터(고윳값 $1$): $${dec(P)}p+${dec(R)}q=p$ 에서 $${dec(R)}q=${dec(10 - P)}p$. $p+q=1$ 과 함께 풀면 $p=${frac(R, den)}$.`,
  };
  return [q1, q2, q3];
}
