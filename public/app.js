// 고급 대수 온라인 학습관 — 복도(three.js) · 시청실 · 시청 기록 · 출구 문항
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const $ = (s) => document.querySelector(s);
const WINGS = [
  { name: "벡터공간", rooms: [1, 2, 3, 4], color: "#7cc8ff" },
  { name: "행렬과 선형변환", rooms: [5, 6, 7, 8], color: "#ffd479" },
  { name: "행렬의 대각화", rooms: [9, 10, 11, 12], color: "#c4a8ff" },
];
const wingOf = (n) => WINGS[Math.floor((n - 1) / 4)];
let META = {};          // rooms.json
let ME = null;          // /api/me
let TOKEN = localStorage.getItem("aa_token");

// ── API ──────────────────────────────────────────────────────────────────
async function api(path, body) {
  const res = await fetch(path, {
    method: body ? "POST" : "GET",
    headers: { "content-type": "application/json", ...(TOKEN ? { authorization: "Bearer " + TOKEN } : {}) },
    body: body ? JSON.stringify(body) : undefined, keepalive: !!body,
  });
  const data = await res.json().catch(() => ({ error: "서버 응답 오류" }));
  if (res.status === 409 && data.kicked) { kicked(data.error); throw new Error(data.error); }
  if (res.status === 401 && path !== "/api/login") { logoutLocal(data.error); throw new Error(data.error); }
  if (!res.ok) throw new Error(data.error || "오류");
  return data;
}
function toast(msg, ms = 3200) { const t = $("#toast"); t.textContent = msg; t.classList.remove("hidden"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add("hidden"), ms); }
function kicked(msg) { stopPlayer(); logoutLocal(msg || "다른 기기에서 로그인하여 이 기기의 학습이 중지되었습니다."); }
function logoutLocal(msg) {
  TOKEN = null; localStorage.removeItem("aa_token"); ME = null;
  stopPlayer();
  $("#room").classList.add("hidden"); $("#hud").classList.add("hidden"); $("#map").classList.add("hidden");
  $("#login").classList.remove("hidden"); $("#loginMsg").textContent = msg || "";
  mode = "login";
}
const fmt = (s) => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const math = (el) => window.renderMathInElement && renderMathInElement(el, { delimiters: [{ left: "$$", right: "$$", display: true }, { left: "$", right: "$", display: false }], throwOnError: false });

// ── 로그인 ───────────────────────────────────────────────────────────────
$("#loginForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#loginMsg").textContent = "";
  try {
    const r = await api("/api/login", { id: $("#lid").value.trim(), pw: $("#lpw").value });
    TOKEN = r.token; localStorage.setItem("aa_token", TOKEN); $("#lpw").value = "";
    await enterHall();
  } catch (err) { $("#loginMsg").textContent = err.message; }
});
$("#btnLogout").onclick = async () => { try { await api("/api/logout", {}); } catch {} logoutLocal("로그아웃했습니다."); };

async function refreshMe() {
  ME = await api("/api/me");
  const done = ME.rooms.filter((r) => r.videoDone && r.quizDone).length;
  $("#whoName").textContent = ME.role === "teacher" ? "선생님 (미리 보기)" : `${ME.name} (${ME.id})`;
  $("#whoProg").textContent = ME.role === "teacher" ? "기록이 남지 않습니다" : `이수 ${done}/12 · 기준 8차시`;
  $("#btnTeacher").classList.toggle("hidden", ME.role !== "teacher");
  paintDoors(); buildMap();
}
async function enterHall() {
  if (!Object.keys(META).length) META = await (await fetch("rooms.json")).json();
  await refreshMe();
  $("#login").classList.add("hidden"); $("#hud").classList.remove("hidden");
  mode = "hall";
}

// ── 3D 장면 ──────────────────────────────────────────────────────────────
const canvas = $("#gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
scene.background = new THREE.Color("#05070f"); scene.fog = new THREE.Fog("#05070f", 18, 70);
const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 200);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.55, 0.5, 0.82);
composer.addPass(bloom); composer.addPass(new OutputPass());
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();

scene.add(new THREE.HemisphereLight("#9fb4ff", "#10131f", 0.55));
const KO = (w, px) => `${w} ${px}px "Noto Sans KR", sans-serif`;
const SERIF = (px) => `700 ${px}px "Gowun Batang", serif`;
function canvasTex(w, h, draw) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData = { c, g, draw }; return t;
}
function wrapText(g, text, x, y, maxW, lh) {
  const words = [...text]; let line = "", yy = y;
  for (const ch of words) { const test = line + ch; if (g.measureText(test).width > maxW && line) { g.fillText(line, x, yy); line = ch; yy += lh; } else line = test; }
  if (line) g.fillText(line, x, yy); return yy;
}

// 복도: x ∈ [-4, 4], z 는 앞(-)으로. 바닥은 좌표평면.
const CORR_LEN = 86, Z0 = 6, ZEND = Z0 - CORR_LEN, W = 8, H = 5;
const floorTex = canvasTex(1024, 1024, (g, w) => {
  g.fillStyle = "#0a0e1d"; g.fillRect(0, 0, w, w);
  for (let i = 0; i <= 16; i++) { const p = (i / 16) * w; g.strokeStyle = i % 4 === 0 ? "rgba(120,150,255,.35)" : "rgba(120,150,255,.12)"; g.lineWidth = i % 4 === 0 ? 3 : 1.5; g.beginPath(); g.moveTo(p, 0); g.lineTo(p, w); g.stroke(); g.beginPath(); g.moveTo(0, p); g.lineTo(w, p); g.stroke(); }
});
floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(W / 4, CORR_LEN / 4);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, CORR_LEN), new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55, metalness: 0.25 }));
floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, Z0 - CORR_LEN / 2); scene.add(floor);
// 바닥 가운데 x축(금색) 과 기저 벡터 e1, e2
const axisMat = new THREE.MeshBasicMaterial({ color: "#ffd479" });
const axis = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.01, CORR_LEN), axisMat); axis.position.set(0, 0.006, Z0 - CORR_LEN / 2); scene.add(axis);
function floorArrow(dir, color, len) {
  const grp = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color });
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.01, len - 0.35), m); shaft.position.z = -(len - 0.35) / 2; grp.add(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.35, 3), m); head.rotation.x = -Math.PI / 2; head.position.z = -len + 0.17; head.scale.y = 0.05; grp.add(head);
  grp.rotation.y = dir; grp.position.set(0, 0.012, 2.5); return grp;
}
scene.add(floorArrow(0, "#ff8fb8", 2), floorArrow(Math.PI / 2, "#7de3a8", 2));

const wallMat = new THREE.MeshStandardMaterial({ color: "#121833", roughness: 0.85, metalness: 0.1 });
for (const s of [-1, 1]) { const wall = new THREE.Mesh(new THREE.PlaneGeometry(CORR_LEN, H), wallMat); wall.rotation.y = -s * Math.PI / 2; wall.position.set(s * W / 2, H / 2, Z0 - CORR_LEN / 2); scene.add(wall); }
const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, CORR_LEN), new THREE.MeshStandardMaterial({ color: "#0b0f22", roughness: 1 }));
ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, Z0 - CORR_LEN / 2); scene.add(ceil);
// 천장 조명 띠
for (let z = Z0 - 3; z > ZEND + 2; z -= 6) {
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.04, 3.4), new THREE.MeshBasicMaterial({ color: "#cfe0ff" })); strip.position.set(0, H - 0.03, z); scene.add(strip);
  const l = new THREE.PointLight("#bcd0ff", 6, 11, 1.6); l.position.set(0, H - 0.4, z); scene.add(l);
}
// 끝 벽 + 현수막
const endWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: canvasTex(1600, 1000, (g, w, h) => {
  g.fillStyle = "#121833"; g.fillRect(0, 0, w, h); g.textAlign = "center"; g.fillStyle = "#ffd479"; g.font = SERIF(120); g.fillText("Av = λv", w / 2, 420);
  g.fillStyle = "#c7cff5"; g.font = KO(500, 54); g.fillText("변환해도 방향이 변하지 않는 벡터를 찾아서", w / 2, 560);
}), roughness: 0.9 }));
endWall.position.set(0, H / 2, ZEND); scene.add(endWall);
const startWall = new THREE.Mesh(new THREE.PlaneGeometry(W, H), wallMat); startWall.rotation.y = Math.PI; startWall.position.set(0, H / 2, Z0); scene.add(startWall);

// 날개(분야) 아치 현수막
const doorZ = (n) => { const wi = Math.floor((n - 1) / 4), k = (n - 1) % 4; return -6 - wi * 26 - Math.floor(k / 2) * 9; };
const doorSide = (n) => (((n - 1) % 4) % 2 === 0 ? -1 : 1);
WINGS.forEach((wg, i) => {
  const z = -3 - i * 26;
  const tex = canvasTex(1600, 260, (g, w, h) => {
    g.fillStyle = "rgba(10,14,32,.94)"; g.fillRect(0, 0, w, h); g.strokeStyle = wg.color; g.lineWidth = 6; g.strokeRect(6, 6, w - 12, h - 12);
    g.textAlign = "center"; g.fillStyle = wg.color; g.font = KO(900, 96); g.fillText(`${["Ⅰ", "Ⅱ", "Ⅲ"][i]}  ${wg.name}`, w / 2, 135);
    g.fillStyle = "#aab3da"; g.font = KO(500, 46); g.fillText(`제${wg.rooms[0]}방 ~ 제${wg.rooms[3]}방`, w / 2, 210);
  });
  const ban = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 1.0), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
  ban.position.set(0, H - 0.75, z); scene.add(ban);
  const glow = new THREE.PointLight(wg.color, 4, 9, 1.5); glow.position.set(0, H - 1.4, z - 1); scene.add(glow);
});

// 날개마다 천장 아래에 떠 있는 선형대수 조형물
const deco = [];
{ // Ⅰ: 평행사변형 법칙 u + v
  const g = new THREE.Group(); g.position.set(0, 3.0, -12);
  const arrow = (to, color) => new THREE.ArrowHelper(to.clone().normalize(), new THREE.Vector3(), to.length(), color, 0.25, 0.14);
  const u = new THREE.Vector3(1.2, 0.1, 0.3), v = new THREE.Vector3(0.3, 0.9, -0.4);
  g.add(arrow(u, 0xff8fb8), arrow(v, 0x7de3a8), arrow(u.clone().add(v), 0xffd479));
  const pts = [new THREE.Vector3(), u, u.clone().add(v), v, new THREE.Vector3()];
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0x8899cc })));
  scene.add(g); deco.push((t) => { g.rotation.y = t * 0.35; });
}
{ // Ⅱ: 격자가 행렬로 변형되는 모습
  const g = new THREE.Group(); g.position.set(0, 3.0, -38); g.rotation.x = 0.35;
  const N = 4, lines = [];
  const mat = new THREE.LineBasicMaterial({ color: 0xffd479, transparent: true, opacity: 0.85 });
  for (let i = -N; i <= N; i++) for (const dir of [0, 1]) { const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]); const ln = new THREE.Line(geo, mat); ln.userData = { i, dir }; g.add(ln); lines.push(ln); }
  scene.add(g);
  deco.push((t) => {
    const s = (Math.sin(t * 0.6) + 1) / 2, a = 1 + 0.3 * s, b = 0.8 * s, c = 0.15 * s, d = 1 - 0.15 * s, k = 0.22;
    for (const ln of lines) {
      const { i, dir } = ln.userData, p = ln.geometry.attributes.position;
      for (let e = 0; e < 2; e++) { const tt = e ? N : -N; const x = dir ? i : tt, y = dir ? tt : i; p.setXYZ(e, (a * x + b * y) * k, (c * x + d * y) * k, 0); }
      p.needsUpdate = true;
    }
    g.rotation.y = Math.sin(t * 0.2) * 0.5;
  });
}
{ // Ⅲ: 타원과 고유벡터 두 축
  const g = new THREE.Group(); g.position.set(0, 3.0, -64);
  const pts = []; for (let i = 0; i <= 96; i++) { const th = (i / 96) * Math.PI * 2; pts.push(new THREE.Vector3(1.3 * Math.cos(th), 0.65 * Math.sin(th), 0)); }
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0xc4a8ff })));
  g.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1.3, 0xff8fb8, 0.2, 0.12), new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 0.65, 0x7de3a8, 0.2, 0.12));
  scene.add(g); deco.push((t) => { g.rotation.z = t * 0.25; g.rotation.y = Math.sin(t * 0.3) * 0.6; });
}

// 문 12개
const doors = [];
function drawDoor(g, w, h, n, st) {
  const wg = wingOf(n), m = META[n] || { title: `제${n}방` };
  const locked = !st || !st.unlocked;
  g.clearRect(0, 0, w, h);
  const grd = g.createLinearGradient(0, 0, 0, h); grd.addColorStop(0, locked ? "#1a1f33" : "#1b2550"); grd.addColorStop(1, locked ? "#0e1120" : "#0d1330");
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.strokeStyle = locked ? "#3a4060" : wg.color; g.lineWidth = 10; g.strokeRect(14, 14, w - 28, h - 28);
  g.textAlign = "center"; g.fillStyle = locked ? "#69708f" : wg.color; g.font = KO(900, 92); g.fillText(`제${n}방`, w / 2, 150);
  g.fillStyle = locked ? "#7d84a3" : "#eef1ff"; g.font = KO(700, 56); const yEnd = wrapText(g, m.title || "", w / 2, 270, w - 90, 70);
  g.fillStyle = "#8f98c0"; g.font = KO(500, 34); g.fillText(m.standards || "", w / 2, yEnd + 70);
  // 개념 그림 자리: 방 번호에 맞춘 작은 행렬/벡터 기호
  g.fillStyle = locked ? "#4a5070" : "rgba(255,255,255,.75)"; g.font = SERIF(66); g.fillText(m.glyph || "", w / 2, h * 0.62);
  let label = "🔒 잠김", col = "#69708f", pct = 0;
  if (!locked) {
    pct = st.watched || 0;
    if (st.videoDone && st.quizDone) { label = "✓ 이수"; col = "#7de3a8"; }
    else if (st.videoDone) { label = "출구 문항 남음"; col = "#ffd479"; }
    else if (pct > 0) { label = `시청 중 ${Math.round(pct * 100)}%`; col = "#ffd479"; }
    else { label = "입장 가능"; col = "#7cc8ff"; }
  }
  g.fillStyle = col; g.font = KO(900, 60); g.fillText(label, w / 2, h - 170);
  g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(80, h - 120, w - 160, 18);
  g.fillStyle = col; g.fillRect(80, h - 120, (w - 160) * Math.min(1, pct), 18);
}
for (let n = 1; n <= 12; n++) {
  const side = doorSide(n), z = doorZ(n), wg = wingOf(n);
  const grp = new THREE.Group(); grp.position.set(side * (W / 2 - 0.02), 0, z); grp.rotation.y = -side * Math.PI / 2;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 3.5, 0.12), new THREE.MeshStandardMaterial({ color: "#2a3156", metalness: 0.6, roughness: 0.35 }));
  frame.position.y = 1.75; grp.add(frame);
  const tex = canvasTex(720, 1080, (g, w, h) => drawDoor(g, w, h, n, null));
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 3.0), new THREE.MeshStandardMaterial({ map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.6 }));
  panel.position.set(0, 1.6, 0.07); grp.add(panel);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), new THREE.MeshBasicMaterial({ color: "#555a70" }));
  lamp.position.set(0, 3.35, 0.12); grp.add(lamp);
  const light = new THREE.PointLight(wg.color, 0, 4, 2); light.position.set(0, 2.6, 0.9); grp.add(light);
  scene.add(grp);
  panel.userData.room = n;
  doors.push({ n, grp, panel, tex, lamp, light });
}
function paintDoors() {
  for (const d of doors) {
    const st = ME && ME.rooms[d.n - 1];
    const { g, c } = d.tex.userData; drawDoor(g, c.width, c.height, d.n, st); d.tex.needsUpdate = true;
    const locked = !st || !st.unlocked, done = st && st.videoDone && st.quizDone;
    d.lamp.material.color.set(locked ? "#555a70" : done ? "#7de3a8" : wingOf(d.n).color);
    d.light.intensity = locked ? 0 : 3;
  }
}

// 시청실(극장) — 복도와 떨어진 곳에 하나 만들어 두고 방마다 색과 화면 글만 바꾼다
const TH = new THREE.Group(); TH.position.set(200, 0, 0); scene.add(TH);
const thWallMat = new THREE.MeshStandardMaterial({ color: "#151a36", roughness: 0.9 });
{
  const room = new THREE.Mesh(new THREE.BoxGeometry(18, 8, 20), new THREE.MeshStandardMaterial({ color: "#10142b", roughness: 0.95, side: THREE.BackSide }));
  room.position.set(0, 4, 0); TH.add(room);
  const seatMat = new THREE.MeshStandardMaterial({ color: "#3a1e3d", roughness: 0.7 });
  for (let row = 0; row < 5; row++) for (let c = -5; c <= 5; c++) {
    if (c === 0) continue;
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.8), seatMat); seat.position.set(c * 1.1, 0.45 + row * 0.35, 1 + row * 1.6); TH.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.9, 0.15), seatMat); back.position.set(c * 1.1, 1.2 + row * 0.35, 1.4 + row * 1.6); TH.add(back);
  }
  for (let i = -1; i <= 1; i += 2) for (let z = -8; z <= 8; z += 4) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.06), new THREE.MeshBasicMaterial({ color: "#ffd479" })); l.position.set(i * 0.5, 0.05, z); TH.add(l); }
}
const thScreenTex = canvasTex(1600, 900, () => {});
const thScreen = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 7.2 * 0.92), new THREE.MeshBasicMaterial({ map: thScreenTex }));
thScreen.position.set(0, 4.2, -9.6); TH.add(thScreen);
const thGlow = new THREE.PointLight("#7cc8ff", 30, 22, 1.4); thGlow.position.set(0, 4, -6); TH.add(thGlow);
const thSide = [new THREE.PointLight("#7cc8ff", 8, 12, 1.5), new THREE.PointLight("#7cc8ff", 8, 12, 1.5)];
thSide[0].position.set(-8, 6, 0); thSide[1].position.set(8, 6, 0); TH.add(...thSide);
function paintTheater(n) {
  const wg = wingOf(n), m = META[n] || {};
  thGlow.color.set(wg.color); thSide.forEach((l) => l.color.set(wg.color));
  const { g, c } = thScreenTex.userData; const w = c.width, h = c.height;
  g.fillStyle = "#04060e"; g.fillRect(0, 0, w, h); g.textAlign = "center";
  g.fillStyle = wg.color; g.font = KO(900, 90); g.fillText(`제${n}방`, w / 2, 360);
  g.fillStyle = "#eef1ff"; g.font = KO(700, 76); g.fillText(m.title || "", w / 2, 490);
  g.fillStyle = "#7f88b0"; g.font = KO(500, 40); g.fillText(wg.name, w / 2, 580);
  thScreenTex.needsUpdate = true;
}

// ── 이동 ─────────────────────────────────────────────────────────────────
let mode = "login"; // login | hall | fly | room
const cam = { x: 0, z: 4.6, yaw: 0, pitch: 0.06 };
let keys = {}, drag = null, walkBtn = 0;
addEventListener("keydown", (e) => { if (e.target.tagName === "INPUT") return; keys[e.key.toLowerCase()] = true; });
addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
canvas.addEventListener("pointerdown", (e) => { if (mode !== "hall") return; drag = { x: e.clientX, y: e.clientY, yaw: cam.yaw, pitch: cam.pitch, moved: 0 }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", (e) => {
  if (mode !== "hall") return;
  if (drag) { const dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy)); cam.yaw = drag.yaw + dx * 0.004; cam.pitch = Math.max(-0.6, Math.min(0.5, drag.pitch + dy * 0.003)); }
  hover(e);
});
canvas.addEventListener("pointerup", (e) => { if (mode !== "hall") return; const click = drag && drag.moved < 6; drag = null; if (click) pick(e); });
canvas.addEventListener("wheel", (e) => { if (mode === "hall") cam.z = clampZ(cam.z + e.deltaY * 0.01); }, { passive: true });
const hold = (el, v) => { el.addEventListener("pointerdown", () => (walkBtn = v)); for (const ev of ["pointerup", "pointerleave", "pointercancel"]) el.addEventListener(ev, () => (walkBtn = 0)); };
hold($("#wUp"), 1); hold($("#wDn"), -1);
const clampZ = (z) => Math.max(ZEND + 2.2, Math.min(Z0 - 1, z));
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function hit(e) { ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); const h = ray.intersectObjects(doors.map((d) => d.panel))[0]; return h && h.distance < 16 ? h.object.userData.room : null; }
function hover(e) {
  const n = hit(e), tip = $("#tip");
  if (!n) { tip.classList.add("hidden"); canvas.style.cursor = "grab"; return; }
  const st = ME && ME.rooms[n - 1];
  tip.textContent = `제${n}방 · ${(META[n] || {}).title || ""}${st && st.unlocked ? "" : " (잠김)"}`;
  tip.style.left = e.clientX + "px"; tip.style.top = e.clientY + "px"; tip.classList.remove("hidden");
  canvas.style.cursor = st && st.unlocked ? "pointer" : "not-allowed";
}
function pick(e) { const n = hit(e); if (n) openRoom(n); }

let fly = null;
function flyTo(target, dur, done) { fly = { from: { ...cam }, to: target, t0: performance.now(), dur, done }; mode = "fly"; }
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

let last = performance.now();
function frame(t) {
  const dt = Math.min(0.05, (t - last) / 1000); last = t;
  if (mode === "hall") {
    const f = (keys["w"] || keys["arrowup"] ? 1 : 0) - (keys["s"] || keys["arrowdown"] ? 1 : 0) + walkBtn;
    const turn = (keys["a"] || keys["arrowleft"] ? 1 : 0) - (keys["d"] || keys["arrowright"] ? 1 : 0);
    cam.yaw += turn * dt * 1.4;
    if (f) { cam.z = clampZ(cam.z - Math.cos(cam.yaw) * f * dt * 5.5); cam.x = Math.max(-2.6, Math.min(2.6, cam.x - Math.sin(cam.yaw) * f * dt * 5.5)); }
  } else if (mode === "fly" && fly) {
    const k = Math.min(1, (t - fly.t0) / fly.dur), e = ease(k);
    for (const key of ["x", "z", "yaw", "pitch"]) cam[key] = fly.from[key] + (fly.to[key] - fly.from[key]) * e;
    if (k >= 1) { const d = fly.done; fly = null; d && d(); }
  }
  if (mode === "room") { camera.position.set(200, 3.0, 9.5); camera.lookAt(200, 3.9, -9.6); }
  else { camera.position.set(cam.x, 1.65, cam.z); camera.rotation.set(cam.pitch, cam.yaw, 0, "YXZ"); }
  const ts = t / 1000; for (const f of deco) f(ts);
  doors.forEach((d) => { if (d.light.intensity) d.lamp.scale.setScalar(1 + 0.15 * Math.sin(ts * 3 + d.n)); });
  composer.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ── 안내도 ───────────────────────────────────────────────────────────────
function buildMap() {
  const box = $("#mapGrid"); box.innerHTML = "";
  WINGS.forEach((wg, i) => {
    const el = document.createElement("div"); el.className = "wing"; el.style.borderColor = wg.color + "55";
    el.innerHTML = `<h4 style="color:${wg.color}">${["Ⅰ", "Ⅱ", "Ⅲ"][i]} ${wg.name}</h4>`;
    for (const n of wg.rooms) {
      const st = ME.rooms[n - 1], m = META[n] || {};
      const r = document.createElement("div"); r.className = "mroom" + (st.unlocked ? "" : " locked");
      const s = !st.unlocked ? "🔒" : st.videoDone && st.quizDone ? `✓ 이수 · 문항 ${st.quizBest}/3` : st.videoDone ? "출구 문항 남음" : st.watched ? `시청 ${Math.round(st.watched * 100)}%` : "입장 가능";
      r.innerHTML = `<span class="no" style="color:${wg.color}">제${n}방</span><span class="tt">${m.title || ""}<div class="pbar"><i style="width:${Math.round(st.watched * 100)}%"></i></div></span><span class="st">${s}</span>`;
      r.onclick = () => { if (!st.unlocked) return toast("앞 방의 출구 문항을 제출하면 열립니다."); $("#map").classList.add("hidden"); goToDoor(n); };
      el.appendChild(r);
    }
    box.appendChild(el);
  });
}
$("#btnMap").onclick = () => $("#map").classList.remove("hidden");
$("#mapClose").onclick = () => $("#map").classList.add("hidden");
function goToDoor(n) {
  const z = doorZ(n), side = doorSide(n);
  flyTo({ x: side * 1.2, z: z, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2, pitch: 0 }, 1400, () => { mode = "hall"; openRoom(n); });
}

// ── 시청실 ───────────────────────────────────────────────────────────────
let R = null; // 현재 방 상태
function setStep(s) {
  document.querySelectorAll(".steps span").forEach((el) => { const k = +el.dataset.s; el.classList.toggle("on", k === s); el.classList.toggle("done", k < s); });
  $("#stEntry").classList.toggle("hidden", s !== 1); $("#stVideo").classList.toggle("hidden", s !== 2); $("#stQuiz").classList.toggle("hidden", s !== 3);
}
async function openRoom(n) {
  const st = ME.rooms[n - 1];
  if (!st.unlocked) return toast(`제${n}방은 제${n - 1}방의 출구 문항을 제출하면 열립니다.`);
  const z = doorZ(n), side = doorSide(n);
  $("#tip").classList.add("hidden");
  flyTo({ x: side * 2.9, z, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2, pitch: 0 }, 700, () => {
    $("#fade").classList.add("on");
    setTimeout(() => {
      mode = "room"; paintTheater(n);
      const m = META[n] || {};
      $("#rNo").textContent = `제${n}방`; $("#rTitle").textContent = m.title || "";
      $("#rStd").textContent = `${wingOf(n).name} · 성취기준 ${m.standards || ""}`;
      $("#rQ").textContent = m.question || ""; $("#rGoals").innerHTML = (m.goals || []).map((g) => `<li>${g}</li>`).join("");
      math($("#stEntry"));
      $("#btnStart").textContent = st.videoDone ? "영상 다시 보기" : st.watched > 0 ? `이어 보기 (${Math.round(st.watched * 100)}%)` : "영상 시청 시작";
      $("#hud").classList.add("hidden"); $("#room").classList.remove("hidden");
      R = { n, st }; setStep(1);
      $("#fade").classList.remove("on");
    }, 450);
  });
}
$("#btnStart").onclick = () => { setStep(2); startPlayer(R.n); };
$("#roomExit").onclick = async () => {
  await flushHB(); stopPlayer();
  $("#fade").classList.add("on");
  setTimeout(async () => {
    $("#room").classList.add("hidden"); $("#hud").classList.remove("hidden");
    const n = R ? R.n : 1; R = null;
    const side = doorSide(n); cam.x = side * 1.2; cam.z = doorZ(n) + 0.01; cam.yaw = side < 0 ? Math.PI / 2 : -Math.PI / 2; mode = "hall";
    $("#fade").classList.remove("on");
    try { await refreshMe(); } catch {}
  }, 450);
};

// ── 플레이어: 실제 재생 구간 기록 · 건너뛰기/배속 방지 · 화면 이탈 · 참여 확인 ──
const vid = $("#vid");
let P = null, hls = null;
const isTeacher = () => ME && ME.role === "teacher";
function startPlayer(n) {
  stopPlayer();
  const st = ME.rooms[n - 1];
  P = {
    n, dur: st.duration || 0, maxPos: isTeacher() ? 1e9 : st.maxPos || 0, done: st.videoDone, segs: [], segStart: null, lastT: null,
    playClock: 0, nextCheck: 140 + Math.random() * 60, lastCheckPos: st.lastPos || 0, checking: false, hbTimer: null, cues: [],
  };
  const src = `video/r${String(n).padStart(2, "0")}/index.m3u8`;
  if (vid.canPlayType("application/vnd.apple.mpegurl")) vid.src = src;
  else if (window.Hls && Hls.isSupported()) { hls = new Hls({ maxBufferLength: 30 }); hls.loadSource(src); hls.attachMedia(vid); }
  else vid.src = src;
  loadCues(n);
  vid.playbackRate = 1;
  vid.addEventListener("loadedmetadata", () => {
    if (!P) return;
    if (!P.dur) P.dur = vid.duration;
    const resume = P.done ? 0 : Math.min(st.lastPos || 0, P.maxPos);
    if (resume > 2 && resume < P.dur - 3) vid.currentTime = resume;
    drawBar();
  }, { once: true });
  P.hbTimer = setInterval(sendHB, 10000);
  showPaused(st.watched > 0 && !st.videoDone ? "이어서 재생합니다." : "");
  updateInfo();
}
function stopPlayer() {
  if (!P) return;
  clearInterval(P.hbTimer); clearInterval(P.checkTimer);
  vid.pause(); if (hls) { hls.destroy(); hls = null; } vid.removeAttribute("src"); vid.load();
  $("#check").classList.add("hidden");
  P = null;
}
function closeSeg() { if (P && P.segStart !== null && P.lastT !== null && P.lastT > P.segStart) P.segs.push([P.segStart, P.lastT]); if (P) { P.segStart = null; P.lastT = null; } }
vid.addEventListener("timeupdate", () => {
  if (!P) return;
  const t = vid.currentTime;
  if (!vid.paused && !P.checking) {
    if (P.lastT !== null && t - P.lastT > 0 && t - P.lastT < 1.6) { P.playClock += t - P.lastT; P.lastT = t; }
    else { closeSeg(); P.segStart = t; P.lastT = t; }
    if (t > P.maxPos && t - P.maxPos < 2) P.maxPos = t;
    if (!P.done && !isTeacher() && P.playClock >= P.nextCheck) startCheck();
  }
  showCue(t); drawBar();
});
vid.addEventListener("seeking", () => {
  if (!P) return;
  closeSeg();
  if (!P.done && vid.currentTime > P.maxPos + 1) { vid.currentTime = P.maxPos; toast("처음 보는 구간은 앞으로 건너뛸 수 없습니다."); }
});
vid.addEventListener("ratechange", () => { if (vid.playbackRate !== 1) vid.playbackRate = 1; });
vid.addEventListener("pause", () => { closeSeg(); $("#cPlay").textContent = "▶"; sendHB(); });
vid.addEventListener("play", () => { $("#cPlay").textContent = "❚❚"; $("#paused").classList.add("hidden"); });
vid.addEventListener("ended", async () => { closeSeg(); await sendHB(); updateInfo(); });
function showPaused(msg) { $("#pausedMsg").textContent = msg || ""; $("#paused").classList.remove("hidden"); }
$("#bigPlay").onclick = () => vid.play().catch(() => {});
$("#cPlay").onclick = () => (vid.paused ? vid.play().catch(() => {}) : vid.pause());
vid.addEventListener("click", () => (vid.paused ? vid.play().catch(() => {}) : vid.pause()));
$("#cVol").oninput = (e) => (vid.volume = +e.target.value);
$("#cCC").onclick = (e) => { e.target.classList.toggle("on"); showCue(vid.currentTime); };
$("#cFull").onclick = () => { const p = $("#player"); document.fullscreenElement ? document.exitFullscreen() : p.requestFullscreen && p.requestFullscreen(); };
$("#bar").addEventListener("click", (e) => {
  if (!P || !P.dur) return;
  const r = e.currentTarget.getBoundingClientRect(); let t = ((e.clientX - r.left) / r.width) * P.dur;
  if (!P.done && t > P.maxPos) { t = P.maxPos; toast("처음 보는 구간은 앞으로 건너뛸 수 없습니다."); }
  vid.currentTime = t;
});
function drawBar() {
  if (!P || !P.dur) return;
  const seen = $("#barSeen"); const segs = P.done ? [[0, P.dur]] : [[0, Math.min(P.maxPos, P.dur)]];
  seen.innerHTML = segs.map(([a, b]) => `<i style="left:${(a / P.dur) * 100}%;width:${((b - a) / P.dur) * 100}%"></i>`).join("");
  $("#barHead").style.left = (vid.currentTime / P.dur) * 100 + "%";
  $("#cTime").textContent = `${fmt(vid.currentTime)} / ${fmt(P.dur)}`;
}
function updateInfo(w) {
  if (!R) return;
  const st = ME.rooms[R.n - 1]; const pct = Math.round(((w ?? st.watched) || 0) * 100);
  const done = (P && P.done) || st.videoDone;
  $("#wInfo").textContent = isTeacher() ? "교사 미리 보기: 기록이 남지 않고 건너뛰기가 허용됩니다." : done ? `시청 인정 완료 (${pct}%)` : `실제 시청 ${pct}% · 95% 이상 시청하면 출구 문항이 열립니다.`;
  $("#btnToQuiz").classList.toggle("hidden", !(done || isTeacher()));
}
async function sendHB() {
  if (!P) return;
  if (!vid.paused) { closeSeg(); P.segStart = vid.currentTime; P.lastT = vid.currentTime; }
  const segs = P.segs.splice(0);
  if (!segs.length && vid.paused) return;
  try {
    const r = await api("/api/hb", { room: P.n, segs, pos: vid.currentTime });
    if (r.preview || !P) return;
    ME.rooms[P.n - 1].watched = r.watched; ME.rooms[P.n - 1].maxPos = r.maxPos;
    if (!P.done && r.maxPos < P.maxPos - 4) P.maxPos = r.maxPos;
    if (r.videoDone && !P.done) { P.done = true; ME.rooms[P.n - 1].videoDone = true; toast("영상 시청이 인정되었습니다. 출구 문항을 풀어 보세요."); }
    updateInfo(r.watched);
  } catch (e) { /* 네트워크 오류는 다음 하트비트에서 */ }
}
async function flushHB() { if (P) { closeSeg(); await sendHB(); } }

// 화면 이탈 감지
function away(why) {
  if (!P || vid.paused || mode !== "room") return;
  vid.pause(); showPaused("학습 화면을 벗어나 영상이 멈췄습니다. 다시 재생하려면 ▶ 를 누르세요.");
  if (!isTeacher()) api("/api/event", { room: P.n, kind: "blur", detail: why }).catch(() => {});
}
document.addEventListener("visibilitychange", () => { if (document.hidden) away("탭 이동/최소화"); });
addEventListener("blur", () => away("다른 창으로 이동"));

// 참여 확인: 불규칙한 간격으로 멈추고 60초 안에 응답
const SHAPES = [
  { k: "circle", name: "파란 원", svg: '<circle cx="30" cy="30" r="20" fill="#5aa9ff"/>' },
  { k: "tri", name: "노란 삼각형", svg: '<polygon points="30,8 52,50 8,50" fill="#ffd479"/>' },
  { k: "sq", name: "초록 사각형", svg: '<rect x="11" y="11" width="38" height="38" fill="#7de3a8"/>' },
  { k: "star", name: "분홍 별", svg: '<polygon points="30,6 36,23 54,23 40,34 45,52 30,41 15,52 20,34 6,23 24,23" fill="#ff8fb8"/>' },
  { k: "arrow", name: "보라 화살표", svg: '<polygon points="8,24 34,24 34,12 54,30 34,48 34,36 8,36" fill="#c4a8ff"/>' },
];
function startCheck() {
  if (!P || P.checking) return;
  P.checking = true; closeSeg(); vid.pause(); $("#paused").classList.add("hidden");
  const opts = [...SHAPES].sort(() => Math.random() - 0.5).slice(0, 4), target = opts[Math.floor(Math.random() * 4)];
  $("#checkAsk").innerHTML = `영상을 계속 보려면 <b>${target.name}</b>을(를) 누르세요.`;
  const box = $("#checkBtns"); box.innerHTML = "";
  for (const o of opts) {
    const b = document.createElement("button"); b.innerHTML = `<svg viewBox="0 0 60 60" width="60%">${o.svg}</svg>`;
    b.onclick = () => { if (o.k === target.k) finishCheck(true); else { toast("다시 확인해 보세요."); } };
    box.appendChild(b);
  }
  $("#check").classList.remove("hidden");
  const t0 = Date.now();
  P.checkTimer = setInterval(() => {
    const left = 60 - (Date.now() - t0) / 1000;
    $("#checkBar").style.width = Math.max(0, (left / 60) * 100) + "%"; $("#checkLeft").textContent = `${Math.ceil(Math.max(0, left))}초 남음`;
    if (left <= 0) finishCheck(false);
  }, 250);
}
async function finishCheck(ok) {
  if (!P) return;
  clearInterval(P.checkTimer); $("#check").classList.add("hidden"); P.checking = false;
  P.playClock = 0; P.nextCheck = 120 + Math.random() * 60;
  const pos = vid.currentTime;
  if (ok) {
    P.lastCheckPos = pos;
    api("/api/event", { room: P.n, kind: "check_ok", detail: `${Math.round(pos)}s` }).catch(() => {});
    vid.play().catch(() => {});
  } else {
    await sendHB();
    try {
      const r = await api("/api/event", { room: P.n, kind: "check_miss", from: P.lastCheckPos, to: pos });
      if (P && !P.done) { P.maxPos = r.maxPos; vid.currentTime = P.lastCheckPos; }
    } catch {}
    showPaused("60초 안에 응답하지 않아 직전 확인 이후의 구간을 다시 시청합니다.");
  }
}

// 자막 (WebVTT 를 직접 읽어 화면에 표시)
async function loadCues(n) {
  try {
    const txt = await (await fetch(`video/r${String(n).padStart(2, "0")}/sub.vtt`)).text();
    const cues = []; const re = /(\d+):(\d\d):(\d\d)[.,](\d+)\s*-->\s*(\d+):(\d\d):(\d\d)[.,](\d+)[^\n]*\n([\s\S]*?)(?:\n\n|$)/g; let m;
    const sec = (h, mi, s, ms) => +h * 3600 + +mi * 60 + +s + +ms / 1000;
    while ((m = re.exec(txt.replace(/\r/g, "")))) cues.push([sec(m[1], m[2], m[3], m[4]), sec(m[5], m[6], m[7], m[8]), m[9].trim()]);
    if (P) P.cues = cues;
  } catch {}
}
function showCue(t) {
  const el = $("#cue");
  if (!P || !$("#cCC").classList.contains("on")) { el.textContent = ""; return; }
  const c = P.cues.find(([a, b]) => t >= a && t <= b); el.textContent = c ? c[2] : "";
}

// ── 출구 문항 ────────────────────────────────────────────────────────────
let Q = null;
$("#btnToQuiz").onclick = async () => {
  await flushHB(); vid.pause(); setStep(3);
  $("#quizResult").classList.add("hidden"); $("#btnSubmit").classList.remove("hidden"); $("#btnSubmit").disabled = false;
  const box = $("#quizBox"); box.innerHTML = "<p class='sub'>문항을 불러오는 중…</p>";
  try {
    Q = await api(`/api/quiz/${R.n}`);
    box.innerHTML = Q.questions.map((q, i) => `<div class="qitem"><div class="qq"><b>${i + 1}.</b>${q.q}</div><div class="choices">${q.choices.map((c, j) =>
      `<label data-q="${i}" data-c="${j}"><input type="radio" name="q${i}" value="${j}"><span>${c}</span></label>`).join("")}</div><div class="explain hidden" id="ex${i}"></div></div>`).join("");
    if (Q.preview) { Q.questions.forEach((q, i) => { box.querySelector(`label[data-q="${i}"][data-c="${q.answer}"]`).classList.add("right"); const ex = $("#ex" + i); ex.innerHTML = q.explain; ex.classList.remove("hidden"); }); $("#btnSubmit").classList.add("hidden"); }
    math(box);
  } catch (e) { box.innerHTML = `<p class="msg">${e.message}</p>`; $("#btnSubmit").classList.add("hidden"); }
};
$("#btnSubmit").onclick = async () => {
  const answers = [0, 1, 2].map((i) => { const c = document.querySelector(`input[name=q${i}]:checked`); return c ? +c.value : null; });
  if (answers.includes(null)) return toast("세 문항에 모두 답하세요.");
  $("#btnSubmit").disabled = true;
  try {
    const r = await api(`/api/quiz/${R.n}`, { attempt: Q.attempt, answers });
    r.results.forEach((x, i) => {
      document.querySelectorAll(`label[data-q="${i}"]`).forEach((l) => { const c = +l.dataset.c; if (c === x.answer) l.classList.add("right"); else if (c === x.chosen) l.classList.add("wrong"); l.querySelector("input").disabled = true; });
      const ex = $("#ex" + i); ex.innerHTML = x.explain; ex.classList.remove("hidden"); math(ex);
    });
    $("#btnSubmit").classList.add("hidden");
    const res = $("#quizResult"); res.classList.remove("hidden");
    const next = R.n < 12 ? `<p>제${R.n + 1}방이 열렸습니다.</p>` : "<p>12개 방을 모두 돌았습니다. 수고했어요!</p>";
    res.innerHTML = `<div class="score">${r.correct} / 3</div>` + (r.correct < 2
      ? `<p>틀린 문항의 풀이를 읽고, 영상의 관련 구간을 다시 보세요. (다시 보기는 진행 막대를 눌러 원하는 곳으로 옮길 수 있습니다)</p><button class="btn" id="reWatch">영상 다시 보기</button> <button class="btn" id="reQuiz">새 문항으로 다시 풀기</button>`
      : `<p>잘했어요!</p><button class="btn" id="reQuiz">새 문항으로 한 번 더 풀기</button>`) + next;
    const rw = $("#reWatch"); if (rw) rw.onclick = () => { setStep(2); vid.currentTime = 0; };
    $("#reQuiz").onclick = () => $("#btnToQuiz").onclick();
    refreshMe().catch(() => {});
  } catch (e) { toast(e.message); $("#btnSubmit").disabled = false; }
};

// 시작
(async () => {
  if (TOKEN) { try { await enterHall(); } catch { logoutLocal(""); } }
})();
