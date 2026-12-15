-- 고급 대수 온라인 학습관 D1 스키마
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,            -- 로그인 아이디 (교사가 안내, 보통 학번)
  name TEXT NOT NULL,
  pw_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,          -- 'teacher' 는 교사
  active INTEGER NOT NULL DEFAULT 1,
  ua TEXT,
  created_at INTEGER NOT NULL,
  last_seen INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id, active);

CREATE TABLE IF NOT EXISTS progress (
  user_id TEXT NOT NULL,
  room INTEGER NOT NULL,
  duration REAL NOT NULL DEFAULT 0,     -- 영상 길이(초)
  intervals TEXT NOT NULL DEFAULT '[]', -- 실제로 재생한 구간의 합집합 [[a,b],...]
  watched REAL NOT NULL DEFAULT 0,      -- 합집합 길이(초)
  max_pos REAL NOT NULL DEFAULT 0,      -- 처음 보는 구간의 끝 (앞으로 건너뛰기 한계)
  last_pos REAL NOT NULL DEFAULT 0,
  last_hb INTEGER,                      -- 마지막 하트비트 서버 시각(ms)
  rejected REAL NOT NULL DEFAULT 0,     -- 서버 경과 시간을 넘어 불인정한 초
  blur_count INTEGER NOT NULL DEFAULT 0,
  check_ok INTEGER NOT NULL DEFAULT 0,
  check_miss INTEGER NOT NULL DEFAULT 0,
  video_done_at INTEGER,                -- 95% 이상 시청한 시각
  first_at INTEGER,
  updated_at INTEGER,
  PRIMARY KEY (user_id, room)
);

CREATE TABLE IF NOT EXISTS quiz (
  user_id TEXT NOT NULL,
  room INTEGER NOT NULL,
  attempt INTEGER NOT NULL,
  answers TEXT,                         -- 학생이 고른 번호 [i,i,i]
  correct INTEGER,
  started_at INTEGER NOT NULL,
  submitted_at INTEGER,
  PRIMARY KEY (user_id, room, attempt)
);

CREATE TABLE IF NOT EXISTS events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  room INTEGER,
  kind TEXT NOT NULL,                   -- login, kicked, blur, check_ok, check_miss, seek_block, over_time, quiz
  detail TEXT,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_user ON events(user_id, at);

CREATE TABLE IF NOT EXISTS login_fail (
  id TEXT PRIMARY KEY,
  n INTEGER NOT NULL,
  until INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  k TEXT PRIMARY KEY,                  -- teacher_pw: 현황판에서 바꾼 교사 비밀번호 {hash, salt, at}
  v TEXT NOT NULL
);
