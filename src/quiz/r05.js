// 제5방 가우스 소거법 — 출구 문항 3개 (행연산 결과 / 2원 연립방정식 풀이 / 해의 개수 판정)
import { ri, riNZ, pick, mc } from "./util.js";

const aug = (rows) => `\\left(\\begin{array}{cc|c}${rows.map((r) => r.join(" & ")).join(" \\\\ ")}\\end{array}\\right)`;
const row = (r) => `$(${r[0]}\\ \\ ${r[1]}\\ \\,|\\,\\ ${r[2]})$`;
const term = (coef, v, first) => {        // 계수 coef 인 항 (첫 항이면 + 생략)
  if (coef === 1) return first ? v : `+${v}`;
  if (coef === -1) return `-${v}`;
  return coef < 0 ? `${coef}${v}` : first ? `${coef}${v}` : `+${coef}${v}`;
};

export default function gen(rng) {
  // q1: (2행) - k×(1행) 의 결과 (1행의 첫 수는 1)
  const b = riNZ(rng, -3, 3), e = ri(rng, -4, 6), k = riNZ(rng, 2, 4) * pick(rng, [1, -1]);
  const d = ri(rng, -4, 5), f = ri(rng, -5, 9);
  const R1 = [1, b, e], R2 = [k, d, f];
  const ans1 = [0, d - k * b, f - k * e];
  const q1 = {
    q: `첨가행렬 $${aug([R1, R2])}$ 에서 (2행) $-$ $${k}\\times$(1행) 을 하면 2행은?`,
    ...mc(rng, row(ans1), [
      row([2 * k, d + k * b, f + k * e]),          // 빼지 않고 더함
      row([k - 1, d - b, f - e]),                  // 1배만 뺌
      row([0, d - k * b, f + k * e]),              // 상수항 부호 실수
      row([0, k * b - d, k * e - f]),              // 순서 바꿔 뺌
    ]),
    explain: `2행의 각 수에서 1행의 ${k}배를 뺍니다: $(${k}-(${k})\\cdot1,\\ ${d}-(${k})(${b}),\\ ${f}-(${k})(${e}))=(0,\\ ${ans1[1]},\\ ${ans1[2]})$`,
  };

  // q2: x + p y = s, c x + q y = t 의 해 (q - c p ≠ 0, 해는 정수)
  let p, c, qq, x, y;
  do { p = riNZ(rng, -3, 3); c = riNZ(rng, 2, 3) * pick(rng, [1, -1]); qq = riNZ(rng, -3, 4); } while (qq - c * p === 0);
  do { x = riNZ(rng, -3, 4); y = riNZ(rng, -3, 4); } while (x === y || x === -y);
  const s = x + p * y, t = c * x + qq * y;
  const eq1 = `x${term(p, "y", false)}=${s}`, eq2 = `${term(c, "x", true)}${term(qq, "y", false)}=${t}`;
  const pr = (u, v) => `$x=${u},\\ y=${v}$`;
  const q2 = {
    q: `연립방정식 $\\left\\{\\begin{array}{l}${eq1}\\\\${eq2}\\end{array}\\right.$ 의 해는?`,
    ...mc(rng, pr(x, y), [pr(y, x), pr(-x, y), pr(x, -y), pr(x + 1, y - 1), pr(-x, -y)]),
    explain: `첨가행렬 $${aug([[1, p, s], [c, qq, t]])}$ 에서 (2행)$-(${c})\\times$(1행) 을 하면 2행이 $(0\\ \\ ${qq - c * p}\\ |\\ ${t - c * s})$ 이므로 $y=${y}$, 1행에서 $x=${s}-(${p})(${y})=${x}$`,
  };

  // q3: 해의 개수 판정 (일치 / 평행 / 한 점)
  const A = riNZ(rng, 1, 3), B = riNZ(rng, -3, 3), E = ri(rng, -4, 6), m2 = pick(rng, [2, 3, -1, -2]);
  const kind = pick(rng, ["one", "none", "many"]);
  let C2, D2, F2;
  if (kind === "many") { C2 = m2 * A; D2 = m2 * B; F2 = m2 * E; }
  else if (kind === "none") { C2 = m2 * A; D2 = m2 * B; F2 = m2 * E + pick(rng, [1, 2, -1, 3]); }
  else { C2 = m2 * A; D2 = m2 * B + pick(rng, [1, -1, 2]); F2 = ri(rng, -5, 8); }
  const l1 = `${term(A, "x", true)}${term(B, "y", false)}=${E}`;
  const l2 = `${term(C2, "x", true)}${D2 === 0 ? "" : term(D2, "y", false)}=${F2}`;
  const r2 = [0, D2 - m2 * B, F2 - m2 * E];
  const label = { one: "해가 하나", none: "해가 없다", many: "해가 무수히 많다" };
  const why = {
    one: "계단이 꽉 차므로(두 직선이 한 점에서 만남) 해가 하나입니다.",
    none: `$0=${r2[2]}$ 이라는 모순이므로(두 직선이 평행) 해가 없습니다.`,
    many: "모두 0 인 행이 생겨 식이 하나 사라지므로(두 직선이 일치) 해가 무수히 많습니다.",
  };
  const q3 = {
    q: `연립방정식 $\\left\\{\\begin{array}{l}${l1}\\\\${l2}\\end{array}\\right.$ 의 해에 대한 설명으로 옳은 것은?`,
    ...mc(rng, label[kind], ["해가 하나", "해가 없다", "해가 무수히 많다", "해가 두 개"].filter((z) => z !== label[kind])),
    explain: `첨가행렬에서 (2행)$-(${m2})\\times$(1행) 을 하면 2행이 $(0\\ \\ ${r2[1]}\\ |\\ ${r2[2]})$ 이 됩니다. ${why[kind]}`,
  };
  return [q1, q2, q3];
}
