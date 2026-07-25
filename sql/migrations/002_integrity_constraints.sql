-- Integrity hardening for atomic, idempotent Node game saves.
-- Existing NULL save_id values remain valid; only new Node saves use this key.

ALTER TABLE players ENGINE = InnoDB;
ALTER TABLE played ENGINE = InnoDB;
ALTER TABLE started ENGINE = InnoDB;

ALTER TABLE players
  DROP INDEX idx_players_username,
  ADD UNIQUE INDEX ux_players_username (username);

ALTER TABLE played
  ADD COLUMN save_id CHAR(36) NULL AFTER player_id,
  ADD UNIQUE INDEX ux_played_save_id (save_id);
