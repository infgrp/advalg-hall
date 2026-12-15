// 고급 대수 온라인 학습관 — Cloudflare Worker (정적 파일은 public/, API 는 /api/*)
import { QUIZ } from "./quiz/index.js";
import DURATIONS from "./durations.json";

const ROOMS = 12;
const DONE_RATIO = 0.95;               // 95% 이상 시청해야 차시 인정
const SESSION_IDLE_MS = 12 * 3600e3;   // 12시간 쓰지 않으면 로그아웃
const PBKDF2_ITER = 20000;

// ── 공용 ────────────────────────────────────────────────────────────────
const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
const bad = (msg, status = 400, extra = {}) => json({ error: msg, ...extra }, status);
const now = () => Date.now();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const randHex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((x) => x.toString(16).padStart(2, "0")).join("");

async function hashPw(pw, salt) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations: PBKDF2_ITER }, key, 256);
  return b64(bits);
}
function safeEq(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
// 구간 합집합
function union(segs) {
  const s = segs.filter((x) => x[1] - x[0] > 0.01).sort((p, q) => p[0] - q[0]);
  const out = [];
  for (const [a, b] of s) {
    if (out.length && a <= out[out.length - 1][1] + 0.5) out[out.length - 1][1] = Math.max(out[out.length - 1][1], b);
    else out.push([a, b]);
  }
  return out.map(([a, b]) => [Math.round(a * 10) / 10, Math.round(b * 10) / 10]);
}
const total = (segs) => segs.reduce((t, [a, b]) => t + (b - a), 0);
function subtract(segs, from, to) {
  const out = [];
  for (const [a, b] of segs) {
    if (b <= from || a >= to) out.push([a, b]);
    else { if (a < from) out.push([a, from]); if (b > to) out.push([to, b]); }
  }
  return out;
}
// 학생·강·시도마다 같은 난수열 (서버가 같은 문제를 다시 만들어 채점)
function seeded(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) { h = Math.imul(h ^ str.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const makeQuiz = (uid, room, attempt) => QUIZ[room](seeded(`${uid}|${room}|${attempt}`));

async function logEvent(env, uid, room, kind, detail = null) {
  await env.DB.prepare("INSERT INTO events (user_id, room, kind, detail, at) VALUES (?,?,?,?,?)").bind(uid, room, kind, detail, now()).run();
}

// ── 인증 ────────────────────────────────────────────────────────────────
async function auth(req, env) {
  const h = req.headers.get("authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!token) return { error: bad("로그인이 필요합니다.", 401) };
  const s = await env.DB.prepare("SELECT * FROM sessions WHERE token = ?").bind(token).first();
  if (!s) return { error: bad("로그인이 필요합니다.", 401) };
  if (!s.active) return { error: bad("다른 기기에서 로그인하여 이 기기의 학습이 중지되었습니다.", 409, { kicked: true }) };
  if (now() - s.last_seen > SESSION_IDLE_MS) return { error: bad("오래 사용하지 않아 로그아웃되었습니다.", 401) };
  if (now() - s.last_seen > 30e3) await env.DB.prepare("UPDATE sessions SET last_seen = ? WHERE token = ?").bind(now(), token).run();
  return { uid: s.user_id, token };
}

// 교사 비밀번호: 현황판에서 바꾸면 D1 settings 에 해시로 저장하고, 없으면 비밀 값 TEACHER_PASSWORD 를 쓴다
async function teacherPwOk(env, pw) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL)").run();
  const row = await env.DB.prepare("SELECT v FROM settings WHERE k = ?").bind("teacher_pw").first();
  if (row) { const { hash, salt } = JSON.parse(row.v); return safeEq(await hashPw(String(pw), salt), hash); }
  return !!env.TEACHER_PASSWORD && safeEq(String(pw), env.TEACHER_PASSWORD);
}
async function changeTeacherPw(req, env, token) {
  const { current, next } = await req.json().catch(() => ({}));
  if (!current || !next) return bad("현재 비밀번호와 새 비밀번호를 입력하세요.");
  const fail = await env.DB.prepare("SELECT * FROM login_fail WHERE id = ?").bind("teacher").first();
  if (fail && fail.n >= 10 && fail.until > now()) return bad("비밀번호를 여러 번 틀려 10분 동안 바꿀 수 없습니다.", 429);
  if (!(await teacherPwOk(env, current))) {
    const n = fail && fail.until > now() ? fail.n + 1 : 1;
    await env.DB.prepare("INSERT INTO login_fail (id, n, until) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET n = excluded.n, until = excluded.until").bind("teacher", n, now() + 600e3).run();
    return bad("현재 비밀번호가 맞지 않습니다.");   // 401 이면 현황판이 로그아웃으로 처리하므로 400
  }
  const pw = String(next);
  if (pw.length < 8 || pw.length > 100) return bad("새 비밀번호는 8자 이상이어야 합니다.");
  if (pw === String(current)) return bad("새 비밀번호가 현재 비밀번호와 같습니다.");
  const salt = randHex(16);
  await env.DB.prepare("INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind("teacher_pw", JSON.stringify({ hash: await hashPw(pw, salt), salt, at: now() })).run();
  // 다른 기기에 열려 있는 교사 세션은 닫는다 (지금 쓰는 세션은 유지)
  await env.DB.prepare("UPDATE sessions SET active = 0 WHERE user_id = ? AND active = 1 AND token != ?").bind("teacher", token).run();
  return json({ ok: true });
}

async function login(req, env) {
  const { id, pw } = await req.json().catch(() => ({}));
  const uid = String(id || "").trim();
  if (!uid || !pw) return bad("아이디와 비밀번호를 입력하세요.");
  const fail = await env.DB.prepare("SELECT * FROM login_fail WHERE id = ?").bind(uid).first();
  if (fail && fail.n >= 10 && fail.until > now()) return bad("비밀번호를 여러 번 틀려 10분 동안 로그인할 수 없습니다.", 429);
  let ok = false, name = "선생님";
  if (uid === "teacher") ok = await teacherPwOk(env, pw);
  else {
    const u = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(uid).first();
    if (u) { ok = safeEq(await hashPw(String(pw), u.salt), u.pw_hash); name = u.name; }
  }
  if (!ok) {
    const n = fail && fail.until > now() ? fail.n + 1 : 1;
    await env.DB.prepare("INSERT INTO login_fail (id, n, until) VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET n = excluded.n, until = excluded.until").bind(uid, n, now() + 600e3).run();
    return bad("아이디 또는 비밀번호가 맞지 않습니다.", 401);
  }
  await env.DB.prepare("DELETE FROM login_fail WHERE id = ?").bind(uid).run();
  // 동시 접속은 기기 1대: 먼저 접속한 기기의 세션을 끊고 기록한다
  const old = await env.DB.prepare("SELECT COUNT(*) AS n FROM sessions WHERE user_id = ? AND active = 1").bind(uid).first();
  if (uid !== "teacher" && old.n > 0) {
    await env.DB.prepare("UPDATE sessions SET active = 0 WHERE user_id = ? AND active = 1").bind(uid).run();
    await logEvent(env, uid, null, "kicked", `이전 기기 ${old.n}대 접속 종료`);
  }
  const token = randHex(24);
  const ua = (req.headers.get("user-agent") || "").slice(0, 160);
  await env.DB.prepare("INSERT INTO sessions (token, user_id, active, ua, created_at, last_seen) VALUES (?,?,?,?,?,?)").bind(token, uid, 1, ua, now(), now()).run();
  if (uid !== "teacher") await logEvent(env, uid, null, "login", ua);
  return json({ token, id: uid, name, role: uid === "teacher" ? "teacher" : "student" });
}

// ── 학생 ────────────────────────────────────────────────────────────────
async function roomStates(env, uid) {
  const prog = (await env.DB.prepare("SELECT room, duration, watched, max_pos, last_pos, video_done_at, blur_count, check_ok, check_miss FROM progress WHERE user_id = ?").bind(uid).all()).results;
  const quiz = (await env.DB.prepare("SELECT room, MAX(correct) AS best, COUNT(submitted_at) AS n FROM quiz WHERE user_id = ? AND submitted_at IS NOT NULL GROUP BY room").bind(uid).all()).results;
  const P = Object.fromEntries(prog.map((p) => [p.room, p])), Q = Object.fromEntries(quiz.map((q) => [q.room, q]));
  const out = [];
  for (let r = 1; r <= ROOMS; r++) {
    const p = P[r], q = Q[r], dur = DURATIONS[r] || 0;
    out.push({
      no: r, duration: dur,
      unlocked: r === 1 || !!Q[r - 1],
      watched: p ? Math.min(1, p.watched / (dur || 1)) : 0,
      videoDone: !!(p && p.video_done_at), lastPos: p ? p.last_pos : 0, maxPos: p ? p.max_pos : 0,
      quizBest: q ? q.best : null, quizDone: !!q,
    });
  }
  return out;
}

async function heartbeat(req, env, uid) {
  const { room, segs = [], pos = 0 } = await req.json().catch(() => ({}));
  const r = Number(room), dur = DURATIONS[r];
  if (!dur) return bad("강 번호가 올바르지 않습니다.");
  const states = await roomStates(env, uid);
  if (!states[r - 1].unlocked) return bad("아직 열리지 않은 강입니다.", 403);
  const t = now();
  let p = await env.DB.prepare("SELECT * FROM progress WHERE user_id = ? AND room = ?").bind(uid, r).first();
  if (!p) {
    await env.DB.prepare("INSERT INTO progress (user_id, room, duration, first_at, updated_at) VALUES (?,?,?,?,?)").bind(uid, r, dur, t, t).run();
    p = { intervals: "[]", watched: 0, max_pos: 0, last_hb: null, rejected: 0, video_done_at: null };
  }
  let cur = JSON.parse(p.intervals), maxPos = p.max_pos, rejected = p.rejected;
  const before = total(cur);
  // 처음 보는 구간의 앞으로 이동은 인정하지 않는다
  const accepted = [];
  for (let [a, b] of (Array.isArray(segs) ? segs : []).slice(0, 50)) {
    a = Math.max(0, Number(a)); b = Math.min(dur, Number(b));
    if (!(b > a)) continue;
    if (a > maxPos + 3) { await logEvent(env, uid, r, "seek_block", `${a.toFixed(1)}s`); continue; }
    accepted.push([a, b]); maxPos = Math.max(maxPos, b);
  }
  let next = union([...cur, ...accepted]);
  let gain = total(next) - before;
  // 서버에서 잰 경과 시간보다 많이 본 것으로 올라오면 초과분은 불인정 (1배속 고정)
  const allowed = p.last_hb ? (t - p.last_hb) / 1000 + 3 : 15;
  if (gain > allowed) {
    const excess = gain - allowed;
    rejected += excess;
    await logEvent(env, uid, r, "over_time", `${excess.toFixed(1)}s`);
    // 새로 더한 구간을 뒤에서부터 잘라 낸다
    let cut = excess; const trimmed = accepted.sort((x, y) => x[0] - y[0]);
    for (let i = trimmed.length - 1; i >= 0 && cut > 0; i--) { const len = trimmed[i][1] - trimmed[i][0]; const c = Math.min(len, cut); trimmed[i][1] -= c; cut -= c; }
    next = union([...cur, ...trimmed]);
    maxPos = Math.min(maxPos, Math.max(p.max_pos, ...trimmed.map((s) => s[1]), 0));
    gain = total(next) - before;
  }
  const watched = total(next);
  const done = p.video_done_at || (watched >= DONE_RATIO * dur ? t : null);
  await env.DB.prepare("UPDATE progress SET intervals = ?, watched = ?, max_pos = ?, last_pos = ?, last_hb = ?, rejected = ?, video_done_at = ?, updated_at = ? WHERE user_id = ? AND room = ?")
    .bind(JSON.stringify(next), watched, maxPos, Math.min(dur, Math.max(0, Number(pos) || 0)), t, rejected, done, t, uid, r).run();
  return json({ watched: watched / dur, maxPos, videoDone: !!done, need: DONE_RATIO });
}

async function roomEvent(req, env, uid) {
  const { room, kind, from, to, detail } = await req.json().catch(() => ({}));
  const r = Number(room);
  if (!DURATIONS[r]) return bad("강 번호가 올바르지 않습니다.");
  const t = now();
  await env.DB.prepare("INSERT OR IGNORE INTO progress (user_id, room, duration, first_at, updated_at) VALUES (?,?,?,?,?)").bind(uid, r, DURATIONS[r], t, t).run();
  if (kind === "blur") {
    await env.DB.prepare("UPDATE progress SET blur_count = blur_count + 1, updated_at = ? WHERE user_id = ? AND room = ?").bind(t, uid, r).run();
    await logEvent(env, uid, r, "blur", String(detail || "").slice(0, 60));
  } else if (kind === "check_ok") {
    await env.DB.prepare("UPDATE progress SET check_ok = check_ok + 1, updated_at = ? WHERE user_id = ? AND room = ?").bind(t, uid, r).run();
    await logEvent(env, uid, r, "check_ok", String(detail || "").slice(0, 60));
  } else if (kind === "check_miss") {
    // 60초 안에 응답하지 않으면 직전 확인 이후 구간을 다시 시청
    const p = await env.DB.prepare("SELECT intervals, max_pos, video_done_at FROM progress WHERE user_id = ? AND room = ?").bind(uid, r).first();
    const a = Math.max(0, Number(from) || 0), b = Math.max(a, Number(to) || a);
    const next = p.video_done_at ? JSON.parse(p.intervals) : subtract(JSON.parse(p.intervals), a, b);
    const maxPos = p.video_done_at ? p.max_pos : Math.min(p.max_pos, a);
    await env.DB.prepare("UPDATE progress SET check_miss = check_miss + 1, intervals = ?, watched = ?, max_pos = ?, updated_at = ? WHERE user_id = ? AND room = ?")
      .bind(JSON.stringify(next), total(next), maxPos, t, uid, r).run();
    await logEvent(env, uid, r, "check_miss", `${a.toFixed(0)}~${b.toFixed(0)}s`);
    return json({ maxPos });
  } else return bad("알 수 없는 기록입니다.");
  return json({ ok: true });
}

async function quizGet(env, uid, r) {
  const states = await roomStates(env, uid);
  if (!states[r - 1].videoDone) return bad("영상을 95% 이상 시청해야 출구 문항이 열립니다.", 403);
  let q = await env.DB.prepare("SELECT attempt FROM quiz WHERE user_id = ? AND room = ? AND submitted_at IS NULL ORDER BY attempt DESC LIMIT 1").bind(uid, r).first();
  let attempt;
  if (q) attempt = q.attempt;
  else {
    const m = await env.DB.prepare("SELECT MAX(attempt) AS a FROM quiz WHERE user_id = ? AND room = ?").bind(uid, r).first();
    attempt = (m.a || 0) + 1;
    await env.DB.prepare("INSERT INTO quiz (user_id, room, attempt, started_at) VALUES (?,?,?,?)").bind(uid, r, attempt, now()).run();
  }
  const qs = makeQuiz(uid, r, attempt).map(({ q, choices }) => ({ q, choices }));
  return json({ attempt, questions: qs });
}

async function quizPost(req, env, uid, r) {
  const { attempt, answers } = await req.json().catch(() => ({}));
  const row = await env.DB.prepare("SELECT * FROM quiz WHERE user_id = ? AND room = ? AND attempt = ?").bind(uid, r, Number(attempt)).first();
  if (!row) return bad("문항을 다시 불러오세요.");
  if (row.submitted_at) return bad("이미 제출한 문항입니다.");
  if (!Array.isArray(answers) || answers.length !== 3) return bad("세 문항에 모두 답하세요.");
  const qs = makeQuiz(uid, r, row.attempt);
  const correct = qs.reduce((n, q, i) => n + (Number(answers[i]) === q.answer ? 1 : 0), 0);
  const t = now();
  await env.DB.prepare("UPDATE quiz SET answers = ?, correct = ?, submitted_at = ? WHERE user_id = ? AND room = ? AND attempt = ?")
    .bind(JSON.stringify(answers.map(Number)), correct, t, uid, r, row.attempt).run();
  await logEvent(env, uid, r, "quiz", `${correct}/3 (${Math.round((t - row.started_at) / 1000)}초)`);
  return json({ correct, results: qs.map((q, i) => ({ answer: q.answer, chosen: Number(answers[i]), explain: q.explain })) });
}

// ── 교사 ────────────────────────────────────────────────────────────────
async function overview(env) {
  const users = (await env.DB.prepare("SELECT id, name, created_at FROM users ORDER BY id").all()).results;
  const prog = (await env.DB.prepare("SELECT user_id, room, watched, duration, blur_count, check_ok, check_miss, video_done_at, rejected, first_at, updated_at FROM progress").all()).results;
  const quiz = (await env.DB.prepare("SELECT user_id, room, MAX(correct) AS best, COUNT(*) AS n, MAX(submitted_at) AS at FROM quiz WHERE submitted_at IS NOT NULL GROUP BY user_id, room").all()).results;
  const last = (await env.DB.prepare("SELECT user_id, MAX(last_seen) AS t FROM sessions GROUP BY user_id").all()).results;
  const kicks = (await env.DB.prepare("SELECT user_id, COUNT(*) AS n FROM events WHERE kind = 'kicked' GROUP BY user_id").all()).results;
  const L = Object.fromEntries(last.map((x) => [x.user_id, x.t])), K = Object.fromEntries(kicks.map((x) => [x.user_id, x.n]));
  const rows = users.map((u) => {
    const rooms = [];
    for (let r = 1; r <= ROOMS; r++) {
      const p = prog.find((x) => x.user_id === u.id && x.room === r), q = quiz.find((x) => x.user_id === u.id && x.room === r);
      const dur = DURATIONS[r] || 1;
      const checks = p ? p.check_ok + p.check_miss : 0;
      rooms.push({
        r, watch: p ? Math.min(1, p.watched / dur) : 0, done: !!(p && p.video_done_at), blur: p ? p.blur_count : 0,
        checkOk: p ? p.check_ok : 0, checkMiss: p ? p.check_miss : 0, respRate: checks ? p.check_ok / checks : null,
        rejected: p ? Math.round(p.rejected) : 0, quiz: q ? q.best : null, quizN: q ? q.n : 0, first: p ? p.first_at : null, last: p ? p.updated_at : null,
        flag: !!p && (p.check_miss >= 2 || p.blur_count >= 5),
      });
    }
    const completed = rooms.filter((x) => x.done && x.quiz !== null).length;
    return { id: u.id, name: u.name, lastSeen: L[u.id] || null, kicked: K[u.id] || 0, completed, pass: completed >= 8, rooms };
  });
  return json({ durations: DURATIONS, rows });
}

async function upsertStudents(req, env) {
  const { rows } = await req.json().catch(() => ({}));
  if (!Array.isArray(rows) || !rows.length) return bad("학생 목록이 비어 있습니다.");
  let n = 0; const errs = [];
  for (const row of rows.slice(0, 300)) {
    const id = String(row.id || "").trim(), name = String(row.name || "").trim(), pw = String(row.pw || "");
    if (!/^[A-Za-z0-9_.-]{2,30}$/.test(id) || id === "teacher") { errs.push(`${id}: 아이디는 영문·숫자 2~30자`); continue; }
    if (!name) { errs.push(`${id}: 이름이 없습니다`); continue; }
    if (pw.length < 4) { errs.push(`${id}: 비밀번호는 4자 이상`); continue; }
    const salt = randHex(12);
    await env.DB.prepare("INSERT INTO users (id, name, pw_hash, salt, created_at) VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, pw_hash = excluded.pw_hash, salt = excluded.salt")
      .bind(id, name, await hashPw(pw, salt), salt, now()).run();
    n++;
  }
  return json({ saved: n, errors: errs });
}

async function teacherAction(req, env, action) {
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  if (!id || id === "teacher") return bad("학생 아이디가 필요합니다.");
  if (action === "delete") {
    for (const tbl of ["users", "sessions", "progress", "quiz", "events", "login_fail"]) await env.DB.prepare(`DELETE FROM ${tbl} WHERE ${tbl === "users" || tbl === "login_fail" ? "id" : "user_id"} = ?`).bind(id).run();
  } else if (action === "logout") {
    await env.DB.prepare("UPDATE sessions SET active = 0 WHERE user_id = ?").bind(id).run();
  } else if (action === "reset-room") {
    const r = Number(body.room);
    await env.DB.prepare("DELETE FROM progress WHERE user_id = ? AND room = ?").bind(id, r).run();
    await env.DB.prepare("DELETE FROM quiz WHERE user_id = ? AND room = ?").bind(id, r).run();
    await logEvent(env, id, r, "reset", "교사가 다시 학습하도록 초기화");
  } else return bad("알 수 없는 요청");
  return json({ ok: true });
}

async function events(env, id) {
  const rs = (await env.DB.prepare("SELECT room, kind, detail, at FROM events WHERE user_id = ? ORDER BY at DESC LIMIT 400").bind(id).all()).results;
  return json({ events: rs });
}

// ── 라우터 ──────────────────────────────────────────────────────────────
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;
    if (!p.startsWith("/api/")) return env.ASSETS.fetch(req);
    try {
      if (p === "/api/login" && req.method === "POST") return await login(req, env);
      const a = await auth(req, env);
      if (a.error) return a.error;
      const { uid, token } = a;
      if (p === "/api/logout" && req.method === "POST") { await env.DB.prepare("UPDATE sessions SET active = 0 WHERE token = ?").bind(token).run(); return json({ ok: true }); }
      if (p.startsWith("/api/t/")) {
        if (uid !== "teacher") return bad("교사만 볼 수 있습니다.", 403);
        if (p === "/api/t/overview") return await overview(env);
        if (p === "/api/t/students" && req.method === "POST") return await upsertStudents(req, env);
        if (p === "/api/t/password" && req.method === "POST") return await changeTeacherPw(req, env, token);
        if (p === "/api/t/events") return await events(env, url.searchParams.get("id") || "");
        const m = p.match(/^\/api\/t\/(delete|logout|reset-room)$/);
        if (m && req.method === "POST") return await teacherAction(req, env, m[1]);
        return bad("없는 주소", 404);
      }
      if (uid === "teacher") {
        if (p === "/api/hb" || p === "/api/event") return json({ preview: true });
        if (p === "/api/me") return json({ id: uid, name: "선생님", role: "teacher", rooms: (await roomStates(env, "__preview__")).map((x) => ({ ...x, unlocked: true })) });
      }
      if (p === "/api/me") {
        const u = await env.DB.prepare("SELECT id, name FROM users WHERE id = ?").bind(uid).first();
        if (!u) return bad("계정이 없습니다.", 401);
        return json({ ...u, role: "student", rooms: await roomStates(env, uid) });
      }
      if (p === "/api/hb" && req.method === "POST") return await heartbeat(req, env, uid);
      if (p === "/api/event" && req.method === "POST") return await roomEvent(req, env, uid);
      const qm = p.match(/^\/api\/quiz\/(\d+)$/);
      if (qm) {
        const r = Number(qm[1]);
        if (!QUIZ[r]) return bad("강 번호가 올바르지 않습니다.");
        if (uid === "teacher") { const qs = makeQuiz("teacher-preview", r, 1); return json({ attempt: 0, preview: true, questions: qs }); }
        return req.method === "POST" ? await quizPost(req, env, uid, r) : await quizGet(env, uid, r);
      }
      return bad("없는 주소", 404);
    } catch (e) {
      return bad("서버 오류: " + (e && e.message ? e.message : e), 500);
    }
  },
};
