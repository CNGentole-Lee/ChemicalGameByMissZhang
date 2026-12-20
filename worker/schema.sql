-- 离子方程式·拆解消消乐 —— D1 数据库结构
-- 使用方法见 README：npx wrangler d1 execute ion-match-db --remote --file=schema.sql

-- 用户表
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE,
  pass_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

-- 对战战绩：每局一条
CREATE TABLE IF NOT EXISTS matches (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  room_code TEXT,
  player_a INTEGER NOT NULL,
  player_b INTEGER NOT NULL,
  score_a INTEGER NOT NULL,
  score_b INTEGER NOT NULL,
  winner INTEGER NOT NULL,            -- 0=A胜 1=B胜 -1=平局
  played_at INTEGER NOT NULL
);

-- 单人闯关最高分：每个用户每关一条，只保留最高分
CREATE TABLE IF NOT EXISTS solo_scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  level INTEGER NOT NULL,
  score INTEGER NOT NULL,
  stars INTEGER NOT NULL,
  achieved_at INTEGER NOT NULL,
  UNIQUE(user_id, level)
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_matches_played ON matches(played_at DESC);
CREATE INDEX IF NOT EXISTS idx_matches_a ON matches(player_a);
CREATE INDEX IF NOT EXISTS idx_matches_b ON matches(player_b);
CREATE INDEX IF NOT EXISTS idx_solo_user ON solo_scores(user_id);
CREATE INDEX IF NOT EXISTS idx_solo_score ON solo_scores(score DESC);
