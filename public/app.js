// 고급 대수 온라인 학습관 — 복도(three.js) · 시청실 · 시청 기록 · 출구 문항
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const $ = (s) => document.querySelector(s);
const WINGS = [
  { name: "벡터공간", rooms: [1, 2, 3, 4], color: "#38bdf8" },
  { name: "행렬과 선형변환", rooms: [5, 6, 7, 8], color: "#2dd4bf" },
  { name: "행렬의 대각화", rooms: [9, 10, 11, 12], color: "#818cf8" },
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
scene.background = new THREE.Color("#e8e2d4"); scene.fog = new THREE.Fog("#e8e2d4", 34, 100);
const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 200);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.12, 0.4, 0.95);
composer.addPass(bloom); composer.addPass(new OutputPass());
function resize() { const w = innerWidth, h = innerHeight; renderer.setSize(w, h, false); composer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); }
addEventListener("resize", resize); resize();

scene.add(new THREE.HemisphereLight("#fffaf0", "#9a9080", 1.3));
scene.add(new THREE.AmbientLight("#ffffff", 0.35));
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
function rrect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const speck = (g, w, h, n, cols) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[(Math.random() * cols.length) | 0]; const s = 1 + Math.random() * 2.6; g.fillRect(Math.random() * w, Math.random() * h, s, s); } };
// 밝은 학교 벽에서도 읽히도록 날개색을 짙게
const deep = (hex, k = 0.45) => "#" + new THREE.Color(hex).lerp(new THREE.Color("#000000"), k).getHexString();

// ── 학교 복도: x ∈ [-4, 4], z 는 앞(-)으로 ──
const CORR_LEN = 86, Z0 = 6, ZEND = Z0 - CORR_LEN, W = 8, H = 5, ZMID = Z0 - CORR_LEN / 2;
const doorZ = (n) => { const wi = Math.floor((n - 1) / 4), k = (n - 1) % 4; return -6 - wi * 26 - Math.floor(k / 2) * 9; };
const doorSide = (n) => (((n - 1) % 4) % 2 === 0 ? -1 : 1);
const wingZ = (i) => -3 - i * 26;
function box(x, y, z, w, h, d, mat, parent = scene) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); parent.add(m); return m; }

// 바닥: 밝은 테라조 타일
const tileTex = canvasTex(512, 512, (g, w, h) => {
  for (const [x, y, c] of [[0, 0, "#d2cbbd"], [256, 0, "#c6beae"], [0, 256, "#c6beae"], [256, 256, "#d2cbbd"]]) { g.fillStyle = c; g.fillRect(x, y, 256, 256); }
  speck(g, w, h, 3200, ["rgba(95,88,78,.35)", "rgba(255,255,255,.55)", "rgba(150,128,100,.3)", "rgba(110,125,118,.3)"]);
  g.strokeStyle = "rgba(120,110,95,.5)"; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3);
  g.beginPath(); g.moveTo(256, 0); g.lineTo(256, h); g.moveTo(0, 256); g.lineTo(w, 256); g.stroke();
});
tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping; tileTex.repeat.set(W / 1.2, CORR_LEN / 1.2);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, CORR_LEN), new THREE.MeshStandardMaterial({ map: tileTex, roughness: 0.38, metalness: 0 }));
floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, ZMID); scene.add(floor);
// 입구 바닥에 붙인 기저 벡터 스티커 e₁, e₂
function floorArrow(dir, color, len) {
  const grp = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color });
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.006, len - 0.35), m); shaft.position.z = -(len - 0.35) / 2; grp.add(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.35, 3), m); head.rotation.x = -Math.PI / 2; head.position.z = -len + 0.17; head.scale.y = 0.05; grp.add(head);
  grp.rotation.y = dir; grp.position.set(0, 0.008, 2.5); return grp;
}
scene.add(floorArrow(0, "#c43d6e", 2), floorArrow(Math.PI / 2, "#2f8f57", 2));

// 천장: 흰 흡음 타일 + 네모난 평판 조명
const ceilTex = canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = "#f2efe7"; g.fillRect(0, 0, w, h); speck(g, w, h, 500, ["rgba(150,140,125,.25)"]);
  g.strokeStyle = "rgba(150,142,128,.7)"; g.lineWidth = 4; g.strokeRect(2, 2, w - 4, h - 4);
});
ceilTex.wrapS = ceilTex.wrapT = THREE.RepeatWrapping; ceilTex.repeat.set(W / 0.6, CORR_LEN / 0.6);
const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, CORR_LEN), new THREE.MeshStandardMaterial({ map: ceilTex, roughness: 0.95 }));
ceil.rotation.x = Math.PI / 2; ceil.position.set(0, H, ZMID); scene.add(ceil);
{
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.99, 0.95) });
  const lampFrMat = new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.6 });
  for (let zz = Z0 - 1.2; zz > ZEND + 0.5; zz -= 2.7) for (const lx of [-1.4, 1.4]) { box(lx, H - 0.012, zz, 0.7, 0.03, 1.3, lampFrMat); box(lx, H - 0.03, zz, 0.6, 0.02, 1.2, lampMat); }
  for (let zz = Z0 - 2; zz > ZEND + 6; zz -= 9) { const L = new THREE.PointLight(0xfff5e6, 9, 16, 1.4); L.position.set(0, H - 0.3, zz); scene.add(L); }
  const L = new THREE.PointLight(0xfff0dc, 3.2, 12, 1.6); L.position.set(0, H - 0.4, ZEND + 4.5); scene.add(L);
}

// 벽: 위는 미색 칠, 아래(징두리)는 연녹색 + 나무 손잡이 띠 + 걸레받이
const WH = 1.05, T_W = 0.24;
const creamMat = new THREE.MeshStandardMaterial({ color: 0xede6d4, roughness: 0.92 });
const wainMat = new THREE.MeshStandardMaterial({ color: 0x8fab98, roughness: 0.7 });
const railMat = new THREE.MeshStandardMaterial({ color: 0x96693f, roughness: 0.5 });
const baseMat = new THREE.MeshStandardMaterial({ color: 0x5e5248, roughness: 0.7 });
for (const s of [-1, 1]) {
  const d = Z0 - ZEND + 0.5, zc = ZMID, x = s * (W / 2 + T_W / 2), xi = s * W / 2;
  box(x, WH / 2, zc, T_W, WH, d, wainMat); box(x, WH + (H - WH) / 2, zc, T_W, H - WH, d, creamMat);
  box(xi, WH, zc, 0.06, 0.05, d, railMat); box(xi, 0.06, zc, 0.04, 0.12, d, baseMat);
}
for (const [zz, dz] of [[ZEND, 1], [Z0, -1]]) {
  box(0, H / 2, zz - dz * T_W / 2, W + 0.5, H, T_W, creamMat);
  box(0, WH / 2, zz + dz * 0.01, W, WH, 0.02, wainMat);
  box(0, WH, zz + dz * 0.025, W, 0.05, 0.05, railMat);
  box(0, 0.06, zz + dz * 0.02, W, 0.12, 0.04, baseMat);
}
function signPlane(w, h, tex, x, y, z, rotY = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
  m.position.set(x, y, z); m.rotation.y = rotY; scene.add(m); return m;
}
const chalkBg = (g, w, h, fr = 28) => {
  g.fillStyle = "#8a5a33"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#2f4b3e"; g.fillRect(fr, fr, w - 2 * fr, h - 2 * fr);
  g.save(); g.beginPath(); g.rect(fr, fr, w - 2 * fr, h - 2 * fr); g.clip();
  for (let i = 0; i < 70; i++) { g.strokeStyle = `rgba(255,255,255,${0.015 + Math.random() * 0.03})`; g.lineWidth = 20 + Math.random() * 50; g.lineCap = "round";
    const x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 120 + Math.random() * 220, y + (Math.random() - 0.5) * 50); g.stroke(); }
  g.restore();
};
// 복도 끝: 칠판
signPlane(5.6, 2.2, canvasTex(1600, 630, (g, w, h) => {
  chalkBg(g, w, h); g.textAlign = "center"; g.fillStyle = "#f3f1e7";
  g.font = SERIF(150); g.fillText("Av = λv", w / 2, 250);
  g.fillStyle = "#dde5dc"; g.font = KO(500, 52); g.fillText("변환해도 방향이 변하지 않는 벡터를 찾아서", w / 2, 380);
  g.font = KO(400, 40); g.fillStyle = "#c9d6cc"; g.fillText("복도 끝입니다 — 뒤로 돌아 다른 교실 문을 열어 보세요", w / 2, 500);
}), 0, 2.15, ZEND + 0.03);
box(0, 1.03, ZEND + 0.08, 4.8, 0.04, 0.14, railMat);   // 분필 받침
// 입구 뒤 벽: 학습관 이름판
signPlane(5.2, 0.98, canvasTex(1600, 300, (g, w, h) => {
  const wd = g.createLinearGradient(0, 0, 0, h); wd.addColorStop(0, "#c39a68"); wd.addColorStop(1, "#a97f4f");
  g.fillStyle = wd; rrect(g, 4, 4, w - 8, h - 8, 18); g.fill();
  g.strokeStyle = "rgba(70,45,20,.45)"; g.lineWidth = 6; rrect(g, 22, 22, w - 44, h - 44, 10); g.stroke();
  g.textAlign = "center"; g.textBaseline = "middle";
  g.fillStyle = "#2e2012"; g.font = SERIF(108); g.fillText("고급 대수 온라인 학습관", w / 2, 122);
  g.fillStyle = "#4a3520"; g.font = KO(500, 44); g.fillText("복도를 걸으며 제1강부터 교실 문을 열어 보세요", w / 2, 228);
}), 0, 3.4, Z0 - 0.03, Math.PI);

// 날개 경계: 천장 보와 기둥 + 매단 날개 표지(양면)
const beamMat = new THREE.MeshStandardMaterial({ color: 0xe3dccb, roughness: 0.9 });
WINGS.forEach((wg, i) => {
  const z = wingZ(i);
  box(0, H - 0.16, z, W, 0.32, 0.4, beamMat);
  for (const sx of [-1, 1]) box(sx * (W / 2 - 0.12), H / 2, z, 0.24, H, 0.4, beamMat);
  const tex = canvasTex(1400, 300, (g, w, h) => {
    g.fillStyle = "#fbf8f1"; rrect(g, 4, 4, w - 8, h - 8, 22); g.fill();
    g.strokeStyle = "rgba(60,50,40,.28)"; g.lineWidth = 3; g.stroke();
    g.fillStyle = deep(wg.color); g.fillRect(30, 4, w - 60, 16);
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = deep(wg.color); g.font = SERIF(120); g.fillText(["Ⅰ", "Ⅱ", "Ⅲ"][i], 150, h / 2 + 10);
    g.fillStyle = "#262a33"; g.font = KO(900, 100); g.fillText(wg.name, w / 2 + 70, h / 2 - 8);
    g.fillStyle = deep(wg.color); g.font = KO(700, 40); g.fillText(`제${wg.rooms[0]}강 ~ 제${wg.rooms[3]}강`, w / 2 + 70, h - 50);
  });
  const sy = H - 1.05, sh = 0.75;
  for (const [dz, ry] of [[-0.215, 0], [-0.225, Math.PI]]) signPlane(3.5, sh, tex, 0, sy, z + dz, ry);
  const wl = (H - 0.32) - (sy + sh / 2);
  for (const sx of [-1.5, 1.5]) { const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, wl, 6), new THREE.MeshBasicMaterial({ color: 0x77777a })); wire.position.set(sx, sy + sh / 2 + wl / 2, z - 0.22); scene.add(wire); }
});

// ── 벽 꾸밈: 창문 + 사물함, 게시판 (문·기둥 자리는 비운다) ──
const POSTERS = [
  [["벡터의 덧셈", "u + v", "평행사변형의 대각선"], ["일차독립", "c₁v₁ + c₂v₂ = 0", "⇒ c₁ = c₂ = 0"], ["내적", "u·v = |u||v|cos θ", "수직이면 u·v = 0"], ["정사영", "proj_u v", "그림자 벡터"]],
  [["가우스 소거법", "(A | b)", "행사다리꼴로!"], ["행렬식", "ad − bc", "넓이의 배율"], ["선형사상", "T(u+v) = Tu + Tv", "T(cv) = cTv"], ["합성", "(S∘T)v = S(Tv)", "행렬곱 BA"]],
  [["고유벡터", "Av = λv", "방향이 그대로"], ["특성방정식", "det(A − λI) = 0", "고윳값 구하기"], ["대각화", "P⁻¹AP = D", "고유벡터를 열로"], ["거듭제곱", "Aⁿ = PDⁿP⁻¹", "대각화의 활용"]],
];
const NOTES = [["복도에서는", "천천히 걸어요"], ["궁금한 건", "언제든 질문!"], ["출구 문항", "꼭 제출해요"], ["12강 중", "8강 이상 이수"], ["영상은", "끝까지 시청"]];
function pinAt(g, x, y, col) { g.fillStyle = "rgba(0,0,0,.3)"; g.beginPath(); g.arc(x + 2, y + 3, 9, 0, 7); g.fill(); g.fillStyle = col; g.beginPath(); g.arc(x, y, 9, 0, 7); g.fill(); }
function boardTex(wi, v) {
  return canvasTex(1024, 500, (g, w, h) => {
    g.fillStyle = "#c49a6c"; g.fillRect(0, 0, w, h);
    speck(g, w, h, 9000, ["rgba(120,80,40,.35)", "rgba(230,200,160,.35)", "rgba(90,60,30,.25)"]);
    const col = deep(WINGS[wi].color), pair = [[0, 1], [2, 3], [1, 2], [3, 0]][v % 4];
    pair.forEach((pi, j) => {
      const [t, f, c] = POSTERS[wi][pi], x = 36 + j * 396, y = 34, pw = 360, ph = 420;
      g.save(); g.translate(x + pw / 2, y + ph / 2); g.rotate(((j ? 1 : -1) * (0.012 + 0.01 * v))); g.translate(-pw / 2, -ph / 2);
      g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(6, 8, pw, ph);
      g.fillStyle = "#fbf9f3"; g.fillRect(0, 0, pw, ph); g.fillStyle = col; g.fillRect(0, 0, pw, 10);
      g.textAlign = "center"; g.fillStyle = col; g.font = KO(900, 46); g.fillText(t, pw / 2, 96);
      g.fillStyle = "#1f2430"; let fs = 52; g.font = SERIF(fs); while (g.measureText(f).width > pw - 30 && fs > 26) { fs -= 2; g.font = SERIF(fs); } g.fillText(f, pw / 2, 230);
      g.fillStyle = "#5d6270"; g.font = KO(500, 32); g.fillText(c, pw / 2, 330);
      pinAt(g, pw / 2, 22, "#d0463c"); g.restore();
    });
    const note = NOTES[(v * 2 + wi) % NOTES.length];
    g.save(); g.translate(900, 240); g.rotate(v % 2 ? 0.06 : -0.05);
    g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(-82, -94, 172, 180); g.fillStyle = "#f7e27a"; g.fillRect(-86, -98, 172, 180);
    g.textAlign = "center"; g.fillStyle = "#4a4126"; g.font = KO(500, 27); note.forEach((ln, i) => g.fillText(ln, 0, -22 + i * 40));
    pinAt(g, 0, -80, "#3c7bd0"); g.restore();
  });
}
const skyTex = canvasTex(512, 384, (g, w, h) => {
  const s = g.createLinearGradient(0, 0, 0, h); s.addColorStop(0, "#8fc3ea"); s.addColorStop(0.7, "#d7ecf7"); s.addColorStop(1, "#e9f2ea");
  g.fillStyle = s; g.fillRect(0, 0, w, h);
  g.fillStyle = "rgba(255,255,255,.85)"; for (const [x, y, r] of [[110, 90, 34], [150, 80, 42], [195, 95, 30], [380, 140, 26], [410, 130, 34], [445, 142, 24]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  g.fillStyle = "#6f9a63"; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 16) g.lineTo(x, h - 70 - 26 * Math.sin(x * 0.03) - 14 * Math.sin(x * 0.11)); g.lineTo(w, h); g.fill();
  g.fillStyle = "#5b8452"; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 12) g.lineTo(x, h - 34 - 12 * Math.sin(x * 0.07 + 1)); g.lineTo(w, h); g.fill();
});
const glassMat = new THREE.MeshBasicMaterial({ map: skyTex, toneMapped: false });
const alMat = new THREE.MeshStandardMaterial({ color: 0xc9ccd0, roughness: 0.35, metalness: 0.5 });
const lockerMat = new THREE.MeshStandardMaterial({ color: 0x7f97b0, roughness: 0.55, metalness: 0.3 });
const lockerTex = canvasTex(512, 256, (g, w, h) => {
  g.fillStyle = "#8fa6bf"; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 4; i++) { const x = i * 128; g.strokeStyle = "#5d7188"; g.lineWidth = 4; g.strokeRect(x + 4, 4, 120, h - 8);
    for (let k = 0; k < 4; k++) { g.fillStyle = "#6f839a"; g.fillRect(x + 30, 24 + k * 10, 68, 4); }
    g.fillStyle = "#3d4a59"; g.fillRect(x + 100, h / 2 - 18, 10, 36); g.fillStyle = "#fbf8f1"; g.fillRect(x + 24, h - 70, 52, 24); }
});
lockerTex.wrapS = THREE.RepeatWrapping;
function addWindow(side, z) {
  const xi = side * W / 2, rot = side < 0 ? Math.PI / 2 : -Math.PI / 2, ww = 2.4, wh = 1.5, wy = 2.25;
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(ww, wh), glassMat); glass.position.set(xi - side * 0.01, wy, z); glass.rotation.y = rot; scene.add(glass);
  for (const dz of [-ww / 2, 0, ww / 2]) box(xi - side * 0.04, wy, z + dz, 0.06, wh + 0.08, 0.07, alMat);
  for (const dy of [-wh / 2, wh / 2]) box(xi - side * 0.04, wy + dy, z, 0.06, 0.07, ww + 0.08, alMat);
  box(xi - side * 0.1, wy - wh / 2 - 0.06, z, 0.2, 0.04, ww + 0.2, railMat);   // 창턱
  // 창 아래 사물함(4칸짜리 두 묶음)
  const lk = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.0, ww), [lockerMat, lockerMat, lockerMat, lockerMat, lockerMat, lockerMat]);
  const face = lockerTex.clone(); face.needsUpdate = true; face.repeat.set(ww / 2.0, 1);
  const fm = new THREE.MeshStandardMaterial({ map: face, roughness: 0.5, metalness: 0.25 });
  lk.material[side < 0 ? 0 : 1] = fm; lk.position.set(xi - side * 0.25, 0.5, z); scene.add(lk);
}
const boardCache = {};
function addBoard(side, z, wi, v) {
  const xi = side * W / 2, key = wi * 4 + (v % 4), tex = boardCache[key] ||= boardTex(wi, v);
  box(xi - side * 0.02, 1.8, z, 0.04, 1.2, 2.38, railMat);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.12), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  m.position.set(xi - side * 0.042, 1.8, z); m.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2; scene.add(m);
}
{
  for (const side of [-1, 1]) {
    const blocks = [];
    for (let n = 1; n <= 12; n++) if (doorSide(n) === side) blocks.push([doorZ(n) - 1.7, doorZ(n) + 1.7]);
    WINGS.forEach((_, i) => blocks.push([wingZ(i) - 0.7, wingZ(i) + 0.7]));
    blocks.push([Z0 - 3.2, Z0 + 1]);   // 입구 쪽은 넓게 비운다
    let v = side < 0 ? 0 : 1;
    for (let z = Z0 - 3.4; z > ZEND + 1.6; ) {
      const ww = 2.6, z0 = z, z1 = z - ww;
      if (blocks.some(([a, b]) => z1 < b && z0 > a)) { z -= 0.3; continue; }
      const zc = (z0 + z1) / 2, wi = zc > wingZ(1) ? 0 : zc > wingZ(2) ? 1 : 2;
      if ((v + (side < 0 ? 0 : 1)) % 2 === 0) addWindow(side, zc); else addBoard(side, zc, wi, v);
      v++; z = z1 - 0.7;
    }
  }
}

// 날개마다 천장에 매단 선형대수 모빌
const deco = [];
function hangWire(x, y, z) { const l = H - y; const m = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, l, 5), new THREE.MeshBasicMaterial({ color: 0x77777a })); m.position.set(x, y + l / 2, z); scene.add(m); }
{ // Ⅰ: 평행사변형 법칙 u + v
  const g = new THREE.Group(); g.position.set(0, 3.1, -12); hangWire(0, 3.1, -12);
  const arrow = (to, color) => new THREE.ArrowHelper(to.clone().normalize(), new THREE.Vector3(), to.length(), color, 0.25, 0.14);
  const u = new THREE.Vector3(1.2, 0.1, 0.3), v = new THREE.Vector3(0.3, 0.9, -0.4);
  g.add(arrow(u, 0xc43d6e), arrow(v, 0x2f8f57), arrow(u.clone().add(v), 0xc88a00));
  const pts = [new THREE.Vector3(), u, u.clone().add(v), v, new THREE.Vector3()];
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x55607a })));
  scene.add(g); deco.push((t) => { g.rotation.y = t * 0.35; });
}
{ // Ⅱ: 격자가 행렬로 변형되는 모습
  const g = new THREE.Group(); g.position.set(0, 3.1, -38); g.rotation.x = 0.35; hangWire(0, 3.9, -38);
  const N = 4, lines = [];
  const mat = new THREE.LineBasicMaterial({ color: 0x2f5fb5 });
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
  const g = new THREE.Group(); g.position.set(0, 3.1, -64); hangWire(0, 3.75, -64);
  const pts = []; for (let i = 0; i <= 96; i++) { const th = (i / 96) * Math.PI * 2; pts.push(new THREE.Vector3(1.3 * Math.cos(th), 0.65 * Math.sin(th), 0)); }
  g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: 0x6a3fc0 })));
  g.add(new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1.3, 0xc43d6e, 0.2, 0.12), new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 0.65, 0x2f8f57, 0.2, 0.12));
  scene.add(g); deco.push((t) => { g.rotation.z = t * 0.25; g.rotation.y = Math.sin(t * 0.3) * 0.6; });
}

// ── 교실 문 12개: 나무 미닫이문 + 유리창 + 강 안내문 + 상태 스티커 ──
const doors = [];
const ST_COL = { locked: "#6b6f7d", done: "#2f8f57", doing: "#b67a00", open: "#2f6fd0" };
function drawDoor(g, w, h, n, st) {
  const wg = wingOf(n), m = META[n] || { title: `제${n}강` }, col = deep(wg.color);
  const locked = !st || !st.unlocked;
  g.clearRect(0, 0, w, h);
  const wd = g.createLinearGradient(0, 0, w, 0); wd.addColorStop(0, "#a87a4a"); wd.addColorStop(0.5, "#bb8c5a"); wd.addColorStop(1, "#a2744a");
  g.fillStyle = wd; g.fillRect(0, 0, w, h);
  g.strokeStyle = "rgba(80,50,25,.16)"; g.lineWidth = 2;
  for (let i = 0; i < 26; i++) { const x0 = 20 + i * 27 + ((i * 37) % 11); g.beginPath(); g.moveTo(x0, 0); for (let y = 0; y <= h; y += 40) g.lineTo(x0 + Math.sin(y * 0.01 + i) * 4, y); g.stroke(); }
  g.strokeStyle = "rgba(60,35,15,.4)"; g.lineWidth = 6; g.strokeRect(34, 34, w - 68, h - 68);
  // 유리창
  const gx = 90, gy = 70, gw = w - 180, gh = 250;
  const sk = g.createLinearGradient(0, gy, 0, gy + gh); sk.addColorStop(0, "#d6e6ee"); sk.addColorStop(1, "#a9c3d0");
  g.fillStyle = sk; g.fillRect(gx, gy, gw, gh);
  g.fillStyle = "rgba(255,255,255,.35)"; g.beginPath(); g.moveTo(gx + 40, gy); g.lineTo(gx + 120, gy); g.lineTo(gx + 20, gy + gh); g.lineTo(gx, gy + gh); g.closePath(); g.fill();
  g.strokeStyle = "#5a3b1e"; g.lineWidth = 12; g.strokeRect(gx, gy, gw, gh);
  if (locked) { g.font = `110px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji"`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("🔒", w / 2, gy + gh / 2 + 6); g.textBaseline = "alphabetic"; }
  // 강 안내문(종이)
  const px = 70, py = 370, pw = w - 160, ph = 430;
  g.fillStyle = "rgba(0,0,0,.22)"; g.fillRect(px + 6, py + 8, pw, ph);
  g.fillStyle = "#fbf8f1"; g.fillRect(px, py, pw, ph); g.fillStyle = locked ? "#9a9ca5" : col; g.fillRect(px, py, pw, 14);
  g.textAlign = "center"; g.fillStyle = locked ? "#8a8d97" : col; g.font = KO(900, 92); g.fillText(`제${n}강`, px + pw / 2, py + 120);
  g.fillStyle = locked ? "#7a7d87" : "#20242e"; g.font = KO(700, 50); const yEnd = wrapText(g, m.title || "", px + pw / 2, py + 210, pw - 50, 62);
  g.fillStyle = "#6b7080"; g.font = KO(500, 30); g.fillText(m.standards || "", px + pw / 2, Math.min(py + ph - 30, yEnd + 62));
  g.fillStyle = "#d0463c"; for (const qx of [px + 26, px + pw - 26]) { g.beginPath(); g.arc(qx, py + 34, 9, 0, 7); g.fill(); }
  // 손잡이 홈
  g.fillStyle = "#5a3b1e"; rrect(g, w - 58, 560, 22, 130, 8); g.fill();
  // 상태 스티커
  let label = "잠김 — 앞 강 출구 문항 제출", c = ST_COL.locked, pct = 0;
  if (!locked) {
    pct = st.watched || 0;
    if (st.videoDone && st.quizDone) { label = "✓ 이수"; c = ST_COL.done; }
    else if (st.videoDone) { label = "출구 문항 남음"; c = ST_COL.doing; }
    else if (pct > 0) { label = `시청 중 ${Math.round(pct * 100)}%`; c = ST_COL.doing; }
    else { label = "입장 가능"; c = ST_COL.open; }
  }
  const sx = 70, sy = h - 240, sw = w - 160, sh = 150;
  g.fillStyle = "rgba(0,0,0,.2)"; rrect(g, sx + 4, sy + 6, sw, sh, 18); g.fill();
  g.fillStyle = "#ffffff"; rrect(g, sx, sy, sw, sh, 18); g.fill(); g.strokeStyle = c; g.lineWidth = 6; g.stroke();
  g.fillStyle = c; let fs = 56; g.font = KO(900, fs); while (g.measureText(label).width > sw - 40 && fs > 30) { fs -= 2; g.font = KO(900, fs); } g.fillText(label, w / 2, sy + 72);
  g.fillStyle = "rgba(0,0,0,.1)"; g.fillRect(sx + 30, sy + 104, sw - 60, 16);
  g.fillStyle = c; g.fillRect(sx + 30, sy + 104, (sw - 60) * Math.min(1, pct), 16);
}
function plateTex(n) {
  const wg = wingOf(n);
  return canvasTex(512, 180, (g, w, h) => {
    g.fillStyle = "#fbf8f1"; g.fillRect(0, 0, w, h);
    g.fillStyle = deep(wg.color); g.fillRect(0, 0, 150, h);
    g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#ffffff"; g.font = SERIF(64); g.fillText(["Ⅰ", "Ⅱ", "Ⅲ"][Math.floor((n - 1) / 4)], 75, h / 2 + 4);
    g.strokeStyle = "rgba(60,50,40,.35)"; g.lineWidth = 6; g.strokeRect(3, 3, w - 6, h - 6);
    g.fillStyle = "#262a33"; g.font = KO(900, 84); g.fillText(`제${n}강`, 150 + (w - 150) / 2, h / 2 + 6);
  });
}
const doorFrameMat = new THREE.MeshStandardMaterial({ color: 0x6e4a2a, roughness: 0.6 });
for (let n = 1; n <= 12; n++) {
  const side = doorSide(n), z = doorZ(n), wg = wingOf(n);
  const grp = new THREE.Group(); grp.position.set(side * (W / 2 - 0.02), 0, z); grp.rotation.y = -side * Math.PI / 2;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.3, 3.4, 0.12), doorFrameMat); frame.position.y = 1.7; grp.add(frame);
  const tex = canvasTex(720, 1080, (g, w, h) => drawDoor(g, w, h, n, null));
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 3.0), new THREE.MeshStandardMaterial({ map: tex, emissive: "#ffffff", emissiveMap: tex, emissiveIntensity: 0.12, roughness: 0.6 }));
  panel.position.set(0, 1.6, 0.07); grp.add(panel);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12), new THREE.MeshBasicMaterial({ color: "#8a8d97" }));
  lamp.position.set(0, 3.25, 0.12); grp.add(lamp);
  const light = new THREE.PointLight(wg.color, 0, 4, 2); light.position.set(0, 2.6, 0.9); grp.add(light);
  scene.add(grp);
  // 복도로 튀어나온 교실 명패(양면)
  const pt = plateTex(n);
  for (const ry of [0, Math.PI]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.334), new THREE.MeshBasicMaterial({ map: pt, toneMapped: false })); p.position.set(side * (W / 2 - 0.52), 3.85, z + (ry ? -0.006 : 0.006)); p.rotation.y = ry; scene.add(p); }
  box(side * (W / 2 - 0.03), 3.85, z, 0.06, 0.06, 0.06, alMat);
  panel.userData.room = n;
  doors.push({ n, grp, panel, tex, lamp, light });
}
function paintDoors() {
  for (const d of doors) {
    const st = ME && ME.rooms[d.n - 1];
    const { g, c } = d.tex.userData; drawDoor(g, c.width, c.height, d.n, st); d.tex.needsUpdate = true;
    const locked = !st || !st.unlocked, done = st && st.videoDone && st.quizDone;
    d.lamp.material.color.set(locked ? "#8a8d97" : done ? ST_COL.done : deep(wingOf(d.n).color, 0.2));
    d.light.intensity = locked ? 0 : 1.6;
  }
}

// 시청실 = 교실 — 복도와 떨어진 곳에 하나 만들어 두고 강마다 색과 화면 글만 바꾼다
const TH = new THREE.Group(); TH.position.set(200, 0, 0); scene.add(TH);
const CW = 16, CD = 20, CH = 5.2;   // 교실 폭·깊이·높이 (칠판은 z = -CD/2)
{
  const add = (m) => (TH.add(m), m);
  // 나무 마루
  const woodTex = canvasTex(512, 512, (g, w, h) => {
    const cols = ["#b98d5e", "#a97d50", "#c29667", "#b08456"];
    for (let i = 0; i < 8; i++) {
      g.fillStyle = cols[i % 4]; g.fillRect(0, i * 64, w, 64);
      g.strokeStyle = "rgba(80,50,25,.18)"; g.lineWidth = 1.2;
      for (let k = 0; k < 6; k++) { const y0 = i * 64 + 8 + ((k * 53 + i * 17) % 48); g.beginPath(); g.moveTo(0, y0); for (let x = 0; x <= w; x += 32) g.lineTo(x, y0 + Math.sin(x * 0.02 + k) * 2.5); g.stroke(); }
      g.fillStyle = "rgba(60,38,18,.45)"; g.fillRect(0, i * 64, w, 2); g.fillRect(((i * 197) % 400) + 40, i * 64, 2, 64);
    }
  });
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping; woodTex.repeat.set(4, 5);
  const fl = add(new THREE.Mesh(new THREE.PlaneGeometry(CW, CD), new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.55 }))); fl.rotation.x = -Math.PI / 2;
  const ctex = ceilTex.clone(); ctex.needsUpdate = true; ctex.repeat.set(CW / 0.6, CD / 0.6);
  const cl = add(new THREE.Mesh(new THREE.PlaneGeometry(CW, CD), new THREE.MeshStandardMaterial({ map: ctex, roughness: 0.95 }))); cl.rotation.x = Math.PI / 2; cl.position.y = CH;
  const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.99, 0.95) });
  for (const lx of [-4, 0, 4]) for (const lz of [-6, -1, 4]) { box(lx, CH - 0.02, lz, 0.7, 0.03, 1.3, lampMat, TH); }
  for (const [lx, lz] of [[-4, -3], [4, -3], [-4, 5], [4, 5]]) { const L = new THREE.PointLight(0xfff5e6, 10, 16, 1.4); L.position.set(lx, CH - 0.4, lz); TH.add(L); }
  // 벽(징두리 · 손잡이 띠 · 걸레받이) 네 면
  for (const [x, z, w, d] of [[-CW / 2, 0, 0.2, CD], [CW / 2, 0, 0.2, CD], [0, -CD / 2, CW, 0.2], [0, CD / 2, CW, 0.2]]) {
    box(x, CH / 2, z, w, CH, d, creamMat, TH);
    const ix = x ? -Math.sign(x) * 0.11 : 0, iz = z ? -Math.sign(z) * 0.11 : 0, ww = w > 1 ? w : 0.02, dd = d > 1 ? d : 0.02;
    box(x + ix, WH / 2, z + iz, ww, WH, dd, wainMat, TH);
    box(x + ix * 1.2, WH, z + iz * 1.2, w > 1 ? w : 0.06, 0.05, d > 1 ? d : 0.06, railMat, TH);
  }
  // 왼쪽 벽: 큰 창 세 개(하늘·운동장)
  for (const z of [-5.5, 0, 5.5]) {
    const glass = add(new THREE.Mesh(new THREE.PlaneGeometry(3.6, 2.4), glassMat)); glass.position.set(-CW / 2 + 0.115, 2.65, z); glass.rotation.y = Math.PI / 2;
    for (const dz of [-1.8, 0, 1.8]) box(-CW / 2 + 0.14, 2.65, z + dz, 0.06, 2.48, 0.08, alMat, TH);
    for (const dy of [-1.2, 1.2]) box(-CW / 2 + 0.14, 2.65 + dy, z, 0.06, 0.08, 3.68, alMat, TH);
    box(-CW / 2 + 0.2, 1.42, z, 0.2, 0.04, 3.8, railMat, TH);
  }
  // 앞쪽: 녹색 칠판 + 분필 받침 + 교탁
  const board = add(new THREE.Mesh(new THREE.PlaneGeometry(11, 3.0), new THREE.MeshStandardMaterial({ map: canvasTex(1100, 300, (g, w, h) => chalkBg(g, w, h, 16)), roughness: 0.85 })));
  board.position.set(0, 2.75, -CD / 2 + 0.11);
  box(0, 1.22, -CD / 2 + 0.18, 11, 0.04, 0.16, railMat, TH);
  const deskWood = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 0.6 });
  box(0, 0.55, -CD / 2 + 1.7, 2.2, 1.1, 0.8, deskWood, TH); box(0, 1.12, -CD / 2 + 1.7, 2.4, 0.05, 0.95, railMat, TH);
  box(-0.5, 0.08, -CD / 2 + 1.3, 5.2, 0.16, 2.0, new THREE.MeshStandardMaterial({ color: 0x9b7048, roughness: 0.6 }), TH);   // 교단
  // 시계와 태극기 자리 대신 시계 하나
  const clock = add(new THREE.Mesh(new THREE.CircleGeometry(0.38, 40), new THREE.MeshBasicMaterial({ map: canvasTex(256, 256, (g, w) => {
    g.fillStyle = "#fbf8f1"; g.beginPath(); g.arc(w / 2, w / 2, 124, 0, 7); g.fill(); g.strokeStyle = "#333"; g.lineWidth = 10; g.stroke();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; g.fillStyle = "#333"; g.fillRect(w / 2 + Math.cos(a) * 100 - 3, w / 2 + Math.sin(a) * 100 - 3, 6, 6); }
    g.strokeStyle = "#222"; g.lineCap = "round"; g.lineWidth = 8; g.beginPath(); g.moveTo(128, 128); g.lineTo(128, 62); g.stroke(); g.lineWidth = 6; g.beginPath(); g.moveTo(128, 128); g.lineTo(178, 150); g.stroke();
  }), toneMapped: false })));
  clock.position.set(6.6, 4.5, -CD / 2 + 0.12);
  // 학생 책상·의자 (5줄 × 6개, 가운데 통로)
  const topMat = new THREE.MeshStandardMaterial({ color: 0xd8b98c, roughness: 0.5 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x5b6470, roughness: 0.4, metalness: 0.5 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x4f86b8, roughness: 0.6 });
  for (let r = 0; r < 4; r++) for (const cx of [-5.6, -3.6, -1.6, 1.6, 3.6, 5.6]) {
    const z = -3.6 + r * 2.4;
    box(cx, 0.74, z, 1.3, 0.05, 0.7, topMat, TH);
    for (const [dx, dz] of [[-0.58, -0.28], [0.58, -0.28], [-0.58, 0.28], [0.58, 0.28]]) box(cx + dx, 0.37, z + dz, 0.04, 0.74, 0.04, legMat, TH);
    box(cx, 0.6, z - 0.05, 1.2, 0.18, 0.5, legMat, TH);   // 서랍
    box(cx, 0.46, z + 0.75, 0.5, 0.04, 0.45, seatMat, TH);
    box(cx, 0.76, z + 0.98, 0.5, 0.5, 0.04, seatMat, TH);
    box(cx, 0.23, z + 0.75, 0.04, 0.46, 0.04, legMat, TH);
  }
  // 뒤쪽: 사물함 + 게시판
  const lk = new THREE.Mesh(new THREE.BoxGeometry(CW - 1, 1.2, 0.5), lockerMat); lk.position.set(0, 0.6, CD / 2 - 0.35); TH.add(lk);
  const face = lockerTex.clone(); face.needsUpdate = true; face.repeat.set((CW - 1) / 2, 1);
  const lf = add(new THREE.Mesh(new THREE.PlaneGeometry(CW - 1, 1.2), new THREE.MeshStandardMaterial({ map: face, roughness: 0.5, metalness: 0.25 }))); lf.position.set(0, 0.6, CD / 2 - 0.61); lf.rotation.y = Math.PI;
  for (const [x, v] of [[-3.6, 0], [3.6, 1]]) {
    const bm = add(new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.24), new THREE.MeshStandardMaterial({ map: boardTex(v * 2, v), roughness: 0.9 })));
    bm.position.set(x, 2.8, CD / 2 - 0.12); bm.rotation.y = Math.PI;
  }
}
// 칠판 위로 내린 스크린 (강마다 글을 바꾼다)
const thScreenTex = canvasTex(1600, 900, () => {});
const thScreen = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.6), new THREE.MeshBasicMaterial({ map: thScreenTex, toneMapped: false }));
thScreen.position.set(0, 2.85, -CD / 2 + 0.2); TH.add(thScreen);
box(0, 4.75, -CD / 2 + 0.25, 6.9, 0.16, 0.16, new THREE.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.4 }), TH);   // 스크린 통
const thGlow = new THREE.PointLight("#7cc8ff", 3, 10, 1.6); thGlow.position.set(0, 3, -6); TH.add(thGlow);
function paintTheater(n) {
  const wg = wingOf(n), m = META[n] || {}, col = deep(wg.color);
  thGlow.color.set(wg.color);
  const { g, c } = thScreenTex.userData; const w = c.width, h = c.height;
  g.fillStyle = "#f7f9fb"; g.fillRect(0, 0, w, h); g.fillStyle = "#e3e8ee"; g.fillRect(0, h - 30, w, 30);
  g.fillStyle = col; g.fillRect(0, 0, w, 22);
  g.textAlign = "center";
  g.fillStyle = col; g.font = KO(900, 120); g.fillText(`제${n}강`, w / 2, 330);
  g.fillStyle = "#1c2430"; g.font = KO(700, 92); wrapText(g, m.title || "", w / 2, 490, w - 200, 110);
  g.fillStyle = "#5d6878"; g.font = KO(500, 48); g.fillText(`${wg.name} · ${m.standards || ""}`, w / 2, 700);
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
  tip.textContent = `제${n}강 · ${(META[n] || {}).title || ""}${st && st.unlocked ? "" : " (잠김)"}`;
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
  if (mode === "room") { camera.position.set(200, 2.3, 8.2); camera.lookAt(200, 2.55, -10); }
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
    const el = document.createElement("div"); el.className = "wing"; el.style.borderTop = `4px solid ${wg.color}`;
    el.innerHTML = `<h4 style="color:${deep(wg.color, 0.4)}">${["Ⅰ", "Ⅱ", "Ⅲ"][i]} ${wg.name}</h4>`;
    for (const n of wg.rooms) {
      const st = ME.rooms[n - 1], m = META[n] || {};
      const r = document.createElement("div"); r.className = "mroom" + (st.unlocked ? "" : " locked");
      const s = !st.unlocked ? "🔒" : st.videoDone && st.quizDone ? `✓ 이수 · 문항 ${st.quizBest}/3` : st.videoDone ? "출구 문항 남음" : st.watched ? `시청 ${Math.round(st.watched * 100)}%` : "입장 가능";
      r.innerHTML = `<span class="no" style="color:${deep(wg.color, 0.4)}">제${n}강</span><span class="tt">${m.title || ""}<div class="pbar"><i style="width:${Math.round(st.watched * 100)}%"></i></div></span><span class="st">${s}</span>`;
      r.onclick = () => { if (!st.unlocked) return toast("앞 강의 출구 문항을 제출하면 열립니다."); $("#map").classList.add("hidden"); goToDoor(n); };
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
let R = null; // 현재 강 상태
function setStep(s) {
  document.querySelectorAll(".steps span").forEach((el) => { const k = +el.dataset.s; el.classList.toggle("on", k === s); el.classList.toggle("done", k < s); });
  $("#stEntry").classList.toggle("hidden", s !== 1); $("#stVideo").classList.toggle("hidden", s !== 2); $("#stQuiz").classList.toggle("hidden", s !== 3);
}
async function openRoom(n) {
  const st = ME.rooms[n - 1];
  if (!st.unlocked) return toast(`제${n}강은 제${n - 1}강의 출구 문항을 제출하면 열립니다.`);
  const z = doorZ(n), side = doorSide(n);
  $("#tip").classList.add("hidden");
  flyTo({ x: side * 2.9, z, yaw: side < 0 ? Math.PI / 2 : -Math.PI / 2, pitch: 0 }, 700, () => {
    $("#fade").classList.add("on");
    setTimeout(() => {
      mode = "room"; paintTheater(n);
      const m = META[n] || {};
      $("#rNo").textContent = `제${n}강`; $("#rTitle").textContent = m.title || "";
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
    const next = R.n < 12 ? `<p>제${R.n + 1}강이 열렸습니다.</p>` : "<p>12강을 모두 마쳤습니다. 수고했어요!</p>";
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
