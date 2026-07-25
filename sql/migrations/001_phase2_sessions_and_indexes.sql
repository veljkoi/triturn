-- Phase 2 additive schema for the Node.js migration.
-- Apply after the legacy schema/data has been loaded.

CREATE TABLE IF NOT EXISTS sessions (
  id CHAR(43) PRIMARY KEY,
  player_id INT UNSIGNED NULL,
  game_state TEXT NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL
);

CREATE INDEX idx_sessions_player_id ON sessions (player_id);
CREATE INDEX idx_sessions_expires_at ON sessions (expires_at);

CREATE INDEX idx_played_player_start_time ON played (player_id, start_time);
CREATE INDEX idx_played_player_game ON played (player_id, game_id);
CREATE INDEX idx_games_level ON games (level);
CREATE INDEX idx_players_username ON players (username);
CREATE INDEX idx_players_fb_id ON players (fb_id);
CREATE INDEX idx_started_player_game ON started (player_id, game_id);
CREATE INDEX idx_started_start_time_utc ON started (start_time_utc);
