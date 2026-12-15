// 퀴즈 생성 공용 도구. 모든 생성기는 rng()(0 이상 1 미만 균등 난수) 하나만 받는다.
// 같은 학생·같은 방이면 같은 시드 → 같은 문제 (서버가 다시 만들어 채점한다).
export const ri = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));          // a..b 정수
export const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
export const riNZ = (rng, a, b) => { let v = 0; while (v === 0) v = ri(rng, a, b); return v; }; // 0 이 아닌 정수
// 정답과 오답 후보로 4지선다를 만든다. 문자열이 같은 후보는 버리고, 모자라면 fallback 으로 채운다.
export function mc(rng, correct, distractors, fallback = []) {
  const seen = new Set([correct]); const wrong = [];
  for (const d of [...distractors, ...fallback]) { if (wrong.length === 3) break; if (!seen.has(d)) { seen.add(d); wrong.push(d); } }
  let k = 1; while (wrong.length < 3) { const d = `${correct}+${k++}`; if (!seen.has(d)) { seen.add(d); wrong.push(d); } }
  const choices = [correct, ...wrong];
  for (let i = choices.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [choices[i], choices[j]] = [choices[j], choices[i]]; }
  return { choices, answer: choices.indexOf(correct) };
}
// 행렬·벡터 LaTeX
export const pmat = (rows) => `\\begin{pmatrix}${rows.map((r) => r.join(" & ")).join(" \\\\ ")}\\end{pmatrix}`;
export const col = (v) => pmat(v.map((x) => [x]));
export const det2 = (a, b, c, d) => a * d - b * c;
export function frac(p, q) {           // 기약분수 LaTeX (정수면 정수)
  if (q < 0) { p = -p; q = -q; }
  const g = (x, y) => (y ? g(y, x % y) : Math.abs(x)); const d = g(p, q) || 1; p /= d; q /= d;
  if (q === 1) return `${p}`;
  return p < 0 ? `-\\frac{${-p}}{${q}}` : `\\frac{${p}}{${q}}`;
}
