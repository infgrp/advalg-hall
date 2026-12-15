// 제4방 정사영과 정규직교기저 — 출구 문항 3개 (정사영 / 크기 1 인 벡터 / 그람-슈미트)
import { ri, riNZ, pick, mc } from "./util.js";

const vec = (v) => `(${v.join(",\\ ")})`;
const gcd = (x, y) => (y ? gcd(y, x % y) : Math.abs(x));
const fr = (n, d) => { // n/d 기약분수 LaTeX
  const g = gcd(n, d) || 1; const nn = n / g, dd = d / g;
  if (dd === 1) return `${nn}`;
  return nn < 0 ? `-\\frac{${-nn}}{${dd}}` : `\\frac{${nn}}{${dd}}`;
};

export default function gen(rng) {
  // q1: 정사영. v = k u + t u⊥ 로 만들어 계수 k 가 정수가 되게 한다.
  const u = [riNZ(rng, -2, 3), riNZ(rng, -2, 3)];
  const k = riNZ(rng, -2, 3), t = riNZ(rng, -2, 2);
  const v = [k * u[0] - t * u[1], k * u[1] + t * u[0]];
  const vu = v[0] * u[0] + v[1] * u[1], uu = u[0] * u[0] + u[1] * u[1];
  const ans1 = vec([k * u[0], k * u[1]]);
  const q1 = {
    q: `두 벡터 $\\vec u=${vec(u)}$, $\\vec v=${vec(v)}$ 에 대하여 정사영 $\\mathrm{proj}_{\\vec u}\\vec v$ 는?`,
    ...mc(rng, `$${ans1}$`, [
      `$${vec([vu * u[0], vu * u[1]])}$`,             // u·u 로 나누지 않음
      `$${vec([-k * u[0], -k * u[1]])}$`,             // 부호 실수
      `$${vec([(k + 1) * u[0], (k + 1) * u[1]])}$`,
      `$${vec([(k - 1) * u[0], (k - 1) * u[1]])}$`,
    ]),
    explain: `$\\vec v\\cdot\\vec u=${vu}$, $\\vec u\\cdot\\vec u=${uu}$ 이므로 $\\mathrm{proj}_{\\vec u}\\vec v=\\frac{${vu}}{${uu}}\\vec u=${k}${vec(u)}=${ans1}$`,
  };

  // q2: 방향이 같고 크기가 1 인 벡터 (피타고라스 수)
  const [p, q, r] = pick(rng, [[3, 4, 5], [4, 3, 5], [5, 12, 13], [12, 5, 13], [6, 8, 10], [8, 6, 10]]);
  const a = [pick(rng, [1, -1]) * p, pick(rng, [1, -1]) * q];
  const pair = (x, y) => `$\\left(${x},\\ ${y}\\right)$`;
  const ans2 = pair(fr(a[0], r), fr(a[1], r));
  const q2 = {
    q: `벡터 $\\vec a=${vec(a)}$ 와 방향이 같고 크기가 $1$ 인 벡터는?`,
    ...mc(rng, ans2, [
      pair(fr(a[1], r), fr(a[0], r)),                  // 성분 순서 바꿈
      pair(fr(a[0], r * r), fr(a[1], r * r)),          // 크기의 제곱으로 나눔
      pair(fr(-a[0], r), fr(-a[1], r)),                // 반대 방향
    ]),
    explain: `$|\\vec a|=\\sqrt{${p * p}+${q * q}}=${r}$ 이므로 $\\dfrac{\\vec a}{|\\vec a|}=\\left(${fr(a[0], r)},\\ ${fr(a[1], r)}\\right)$`,
  };

  // q3: 그람-슈미트 2차원. v2 = c v1 + s v1⊥ 이면 w2 = s v1⊥.
  const v1 = [riNZ(rng, -2, 2), ri(rng, -2, 2)];
  const c = riNZ(rng, -2, 2), s = riNZ(rng, -2, 2);
  const v2 = [c * v1[0] - s * v1[1], c * v1[1] + s * v1[0]];
  const w2 = [-s * v1[1], s * v1[0]];
  const n1 = v1[0] * v1[0] + v1[1] * v1[1], d21 = v2[0] * v1[0] + v2[1] * v1[1];
  const sh = [c * v1[0], c * v1[1]];
  const q3 = {
    q: `$\\vec v_1=${vec(v1)}$, $\\vec v_2=${vec(v2)}$ 를 그람-슈미트 직교화하여 $\\vec w_1=\\vec v_1$, $\\vec w_2=\\vec v_2-\\mathrm{proj}_{\\vec w_1}\\vec v_2$ 를 만들 때, $\\vec w_2$ 는?`,
    ...mc(rng, `$${vec(w2)}$`, [
      `$${vec([v2[0] - v1[0], v2[1] - v1[1]])}$`,      // 그림자 대신 v1 을 그대로 뺌
      `$${vec([v2[0] + sh[0], v2[1] + sh[1]])}$`,      // 빼지 않고 더함
      `$${vec([-w2[0], -w2[1]])}$`,
      `$${vec(sh)}$`,                                  // 그림자 자체
    ]),
    explain: `$\\vec v_2\\cdot\\vec w_1=${d21}$, $\\vec w_1\\cdot\\vec w_1=${n1}$ 이므로 그림자는 $${c}${vec(v1)}=${vec(sh)}$, $\\vec w_2=${vec(v2)}-${vec(sh)}=${vec(w2)}$`,
  };
  return [q1, q2, q3];
}
