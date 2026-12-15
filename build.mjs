// 빌드: 강 안내(rooms.json) 합치기 + 영상(mp4·srt) → HLS·WebVTT + 길이(durations.json)
// 사용: node build.mjs [영상 폴더]   (기본: D:/python_projects/manimgx_lessons/advanced_algebra/out)
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = path.dirname(new URL(import.meta.url).pathname).replace(/^\/(\w:)/, "$1");
const SRC = process.argv[2] || "D:/python_projects/manimgx_lessons/advanced_algebra/out";
const GLYPH = { 1: "u + v", 2: "c₁v₁ + c₂v₂ = 0", 3: "u · v", 4: "proj_u v", 5: "[A | b]", 6: "ad − bc", 7: "T(x) = Ax", 8: "BA", 9: "Av = λv", 10: "A² − tA + dI = O", 11: "P⁻¹AP = D", 12: "Aⁿ = PDⁿP⁻¹" };

const meta = {};
for (let n = 1; n <= 12; n++) {
  const f = path.join(ROOT, "src/rooms", `r${String(n).padStart(2, "0")}.json`);
  meta[n] = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : { no: n, title: `제${n}강` };
  meta[n].glyph = GLYPH[n];
}
fs.writeFileSync(path.join(ROOT, "public/rooms.json"), JSON.stringify(meta, null, 1));

const ONLY = (process.env.ONLY || "").split(",").filter(Boolean).map(Number);   // 예: ONLY=7,8,9 node build.mjs
const durFile = path.join(ROOT, "src/durations.json");
const dur = fs.existsSync(durFile) ? JSON.parse(fs.readFileSync(durFile, "utf8")) : {};
for (let n = 1; n <= 12; n++) {
  if (ONLY.length && !ONLY.includes(n)) continue;
  const id = `r${String(n).padStart(2, "0")}`;
  const mp4 = path.join(SRC, `${id}.mp4`);
  if (!fs.existsSync(mp4)) { console.log(`${id}: 영상 없음 (건너뜀)`); continue; }
  const out = path.join(ROOT, "public/video", id);
  const stamp = path.join(out, ".src-mtime");
  const mt = String(fs.statSync(mp4).mtimeMs);
  const d = parseFloat(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", mp4]).toString());
  dur[n] = Math.round(d * 10) / 10;
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, "utf8") === mt) { console.log(`${id}: 그대로 (${dur[n]}s)`); continue; }
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", mp4, "-c:v", "libx264", "-preset", "medium", "-crf", "22", "-pix_fmt", "yuv420p", "-g", "60", "-keyint_min", "60", "-sc_threshold", "0",
    "-c:a", "aac", "-b:a", "96k", "-ac", "1", "-f", "hls", "-hls_time", "6", "-hls_playlist_type", "vod", "-hls_segment_filename", path.join(out, "s%03d.ts"), path.join(out, "index.m3u8")], { stdio: "inherit" });
  const srt = mp4.replace(/\.mp4$/, ".srt");
  let vtt = "WEBVTT\n\n";
  if (fs.existsSync(srt)) vtt += fs.readFileSync(srt, "utf8").replace(/\r/g, "").replace(/^\d+\n(?=\d\d:\d\d)/gm, "").replace(/(\d\d:\d\d:\d\d),(\d\d\d)/g, "$1.$2");
  fs.writeFileSync(path.join(out, "sub.vtt"), vtt);
  fs.writeFileSync(stamp, mt);
  console.log(`${id}: HLS 완료 (${dur[n]}s)`);
}
for (let n = 1; n <= 12; n++) if (!dur[n]) dur[n] = 600;   // 영상이 아직 없으면 자리값
fs.writeFileSync(durFile, JSON.stringify(dur));
console.log("durations", dur);
