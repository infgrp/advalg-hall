# 고급 대수 온라인 학습관

2학년 「고급 대수」 최소 성취수준 보장지도(추가학습) 12차시를 위한 3D 온라인 학습관입니다.
[3차원 수학 체험센터](https://github.com/infgrp/math-3d-center)처럼 학교 복도를 걸어 제1강~제12강 교실(시청실)에 들어가고,
각 강에서 ManimGX로 만든 영상(20~25분)을 본 뒤 출구 문항 3개를 풉니다. Cloudflare Workers + D1 으로 배포합니다.

| 날개 | 강 |
|---|---|
| Ⅰ 벡터공간 | 1 n차원 벡터와 벡터공간 · 2 부분공간과 일차독립 · 3 기저와 내적 · 4 정사영과 정규직교기저 |
| Ⅱ 행렬과 선형변환 | 5 가우스 소거법 · 6 역행렬과 행렬식 · 7 선형변환과 행렬 · 8 여러 가지 선형변환과 합성 |
| Ⅲ 행렬의 대각화 | 9 고윳값과 고유벡터 · 10 케일리-해밀턴 정리 · 11 대각화와 직교대각화 · 12 대각화의 활용 |

영상 소스는 [manimgx-lessons/advanced_algebra](https://github.com/infgrp/manimgx-lessons/tree/main/advanced_algebra) 에 있습니다.

## 학생

- 교사가 안내한 아이디와 비밀번호로 로그인합니다. 다른 기기에서 로그인하면 먼저 접속한 기기의 재생이 멈춥니다.
- 각 강은 ① 입구 안내(성취기준·핵심 질문) → ② 영상 시청 → ③ 출구 문항 3개 순서입니다. 출구 문항을 제출하면 다음 강이 열리고, 마친 강은 언제든 다시 볼 수 있습니다.
- 입구 안내의 **📄 강의노트 PDF** 단추로 그 강의 강의노트(개념 정리·그림·영상 예제 풀이·확인 문제 풀이·연습 문제와 답)를 내려받습니다.

## 학습 이행 모니터링 (운영계획서 '라' 항목)

| 점검 항목 | 구현 |
|---|---|
| 본인 확인 | 학생별 계정, 동시 접속 1대(새 로그인 시 이전 세션 종료·기록) |
| 실제 시청 구간 | 재생한 구간을 10초마다 서버에 보내 합집합으로 저장, 반복 구간은 한 번만, 95% 이상이면 차시 인정 |
| 건너뛰기·배속 방지 | 처음 보는 구간 앞으로 이동 차단(클라이언트+서버), 재생 속도 1배 고정, 서버 경과 시간보다 많이 본 것으로 오면 초과분 불인정 |
| 화면 이탈 | 탭 이동·창 최소화·다른 창 이동 시 자동 정지, 횟수·시각 기록 |
| 참여 확인 | 2~3분의 불규칙한 간격으로 멈추고 도형 고르기, 60초 안에 응답하지 않으면 직전 확인 이후 구간을 다시 시청 |
| 출구 문항 | 학생·시도마다 수치가 다른 3문항(서버가 같은 시드로 다시 만들어 채점), 답·풀이 시간 저장, 2문항 미만이면 다시 보기 안내 |
| 교사용 현황판 | `teacher.html` — 학생 × 12강 시청률·문항·이탈·확인 응답률·접속 시각, 대면 확인 필요 표시, CSV·인쇄 |

수집 항목: 아이디(학번), 이름, 접속·시청·응답 기록. 카메라·위치 정보는 수집하지 않습니다.

## 교사

- `https://<배포 주소>/teacher.html` 에서 아이디 `teacher` 와 교사 비밀번호(Cloudflare 비밀 값 `TEACHER_PASSWORD`)로 로그인합니다.
- "학생 계정 등록"에 `아이디,이름,비밀번호` 를 한 줄에 한 명씩 붙여 넣습니다(비밀번호를 비우면 6자리 숫자 자동 생성). 같은 아이디를 다시 넣으면 비밀번호가 바뀝니다.
- "🔑 비밀번호 변경"으로 교사 비밀번호를 바꿀 수 있습니다(8자 이상, 해시로 D1에 저장). 바꾼 뒤에는 Cloudflare 비밀 값 대신 새 비밀번호를 씁니다.
- 학생 이름을 누르면 강별 기록과 접속 기록이 나오고, "다시 학습"으로 한 강의 기록을 지울 수 있습니다.

## 구조와 배포

```
public/            정적 파일 (index.html 학습관, teacher.html 현황판, app.js 3D·플레이어, rooms.json, video/rNN/ HLS)
src/worker.js      API (/api/*) — 로그인·하트비트·이벤트·출구 문항·교사용
src/quiz/rNN.js    강별 출구 문항 생성기 (rng → 3문항)
src/rooms/rNN.json 입구 안내(제목·성취기준·핵심 질문·학습 목표)
schema.sql         D1 스키마
notes/rNN.tex      강의노트 원본 (공용 스타일 advnotes.sty) → bash notes/build_notes.sh → public/notes/rNN.pdf
build.mjs          rooms.json 합치기 + 영상 mp4/srt → HLS(6초 조각)/WebVTT + durations.json
```

```powershell
node build.mjs D:/python_projects/manimgx_lessons/advanced_algebra/out   # 영상 → public/video
npx wrangler d1 execute advalg-hall --remote --file schema.sql            # 처음 한 번
npx wrangler secret put TEACHER_PASSWORD                                  # 처음 한 번
npx wrangler deploy
```

영상은 Workers 정적 파일의 파일당 25 MiB 제한 때문에 HLS 조각으로 나누어 올립니다(`public/video/` 는 git 에 넣지 않음).
