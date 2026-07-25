# Triturn Migration Plan: PHP/jQuery to Node.js and Modern JavaScript

## Goals

Rewrite Triturn from the legacy PHP/jQuery application into a simple Node.js and browser JavaScript application while preserving game behavior.

Primary goals:

- Replace PHP with Node.js using the built-in `http` module.
- Use only one backend runtime dependency: `mysql2`.
- Replace jQuery with pure browser JavaScript.
- Keep code simple, explicit, and easy to inspect.
- Preserve the existing game rules, scoring, history, standings, demo, and account behavior where still desired.
- Improve security and maintainability where the legacy behavior is clearly risky.

Non-goals for the first migration:

- Do not introduce Express, frontend frameworks, bundlers, TypeScript, ORMs, or template engines.
- Do not redesign the game rules.
- Do not hand-roll a new puzzle generation algorithm before the live game/replay behavior is migrated.

## Recommended Target Structure

Use the proposed structure with small adjustments:

```text
triturn/
├── backend/
│   ├── src/
│   │   ├── config/
│   │   │   └── db.js
│   │   ├── controllers/
│   │   │   ├── authController.js
│   │   │   ├── playerController.js
│   │   │   ├── gameController.js
│   │   │   ├── playedController.js
│   │   │   ├── standingsController.js
│   │   │   ├── demoController.js
│   │   │   └── generationController.js
│   │   ├── http/
│   │   │   ├── body.js
│   │   │   ├── cookies.js
│   │   │   ├── response.js
│   │   │   └── static.js
│   │   ├── routes/
│   │   │   └── router.js
│   │   ├── services/
│   │   │   ├── authService.js
│   │   │   ├── playerService.js
│   │   │   ├── gameService.js
│   │   │   ├── playedService.js
│   │   │   ├── standingsService.js
│   │   │   ├── demoService.js
│   │   │   └── generationService.js
│   │   ├── models/
│   │   │   ├── playerModel.js
│   │   │   ├── gameModel.js
│   │   │   ├── playedModel.js
│   │   │   ├── demoModel.js
│   │   │   └── startedModel.js
│   │   ├── game/
│   │   │   ├── maps.js
│   │   │   ├── scoring.js
│   │   │   ├── validation.js
│   │   │   └── moves.js
│   │   ├── sessions/
│   │   │   └── sessionStore.js
│   │   └── server.js
│   ├── .env
│   └── package.json
├── frontend/
│   ├── index.html
│   ├── css/
│   ├── images/
│   └── js/
│       ├── api.js
│       ├── app.js
│       ├── board.js
│       ├── demo.js
│       ├── game.js
│       ├── player.js
│       ├── played.js
│       ├── standings.js
│       ├── ui.js
│       └── maps.js
├── sql/
└── docs/
```

Changes from the proposed structure:

- Use `backend/`, not `backend/t`.
- Split auth from player profile concerns: login/session/password reset code belongs in `authService`, while profile/rating/levels belong in `playerService`.
- Use one `generationController`/`generationService` pair instead of separate game/demo generation controllers until generation is actually exposed. The legacy generator code is offline-oriented and should not become public API by accident.
- Add small backend `http/` helpers. With no framework, parsing bodies, cookies, static files, and responses must be explicit and shared.
- Add backend `game/` modules for rules, maps, scoring, and move preparation. These should be pure JavaScript and heavily tested.
- Add `sessions/sessionStore.js` because PHP sessions must be replaced deliberately.

## Backend Design

### Server

`backend/src/server.js` should:

- Load environment variables from `.env` using a tiny local parser, not `dotenv`.
- Create the MySQL pool.
- Create the session store.
- Create the HTTP server with `http.createServer`.
- Delegate every request to `router.handle(req, res)`.
- Serve `frontend/` static files for browser assets.
- Return consistent `404`, `405`, and `500` responses.

Use built-in Node modules only except `mysql2/promise`:

- `http`
- `url`
- `fs`
- `path`
- `crypto`
- `querystring` or `URLSearchParams`

### Configuration

Move all hardcoded secrets to `.env`:

```text
PORT=8080
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=triturn
DB_USER=triturn
DB_PASSWORD=change-me
SESSION_SECRET=change-me
RECAPTCHA_SITE_KEY=
RECAPTCHA_SECRET=
FACEBOOK_APP_ID=
SMTP_HOST=
SMTP_PORT=
SMTP_USER=
SMTP_PASSWORD=
```

Only `mysql2` should be listed in `backend/package.json` dependencies.

### Routing

Replace `index.php?action=...` with method-specific routes.

Initial API routes:

```text
GET  /api/session
POST /api/auth/login
POST /api/auth/logout
POST /api/auth/register
POST /api/auth/password-reset
GET  /api/auth/activate?hash=...
POST /api/auth/facebook

GET  /api/player/levels
GET  /api/player/profile
PUT  /api/player/profile

POST /api/games
POST /api/games/current/move
POST /api/games/current/time
POST /api/games/current/save
POST /api/games/current/quit
DELETE /api/games/current

GET  /api/played
GET  /api/played/:id

GET  /api/demos/random
GET  /api/standings
```

Compatibility option:

- During migration, optionally support `POST /index.php?action=...` as a temporary adapter that forwards to the new services.
- Remove the adapter after the frontend is fully migrated.

### Request and Response Format

Use JSON for all new API responses. Do not return server-rendered HTML fragments.

Examples:

```json
{
  "ok": true,
  "data": {}
}
```

```json
{
  "ok": false,
  "error": {
    "code": "INVALID_MOVE",
    "message": "Invalid move. The game is over."
  }
}
```

Recommended status codes:

- `200`: successful read/update.
- `201`: created game/session/resource.
- `204`: logout or delete with no body.
- `400`: invalid input.
- `401`: not logged in.
- `403`: logged in but not allowed.
- `404`: missing resource.
- `409`: conflict, such as duplicate username.
- `422`: valid JSON but failed domain validation.
- `500`: unexpected error.

### Sessions

Replace PHP sessions with signed cookie session IDs and a server-side session table or store.

Recommended first implementation:

- Create a random session ID with `crypto.randomBytes(32).toString('base64url')`.
- Set it in an `HttpOnly`, `SameSite=Lax` cookie.
- Store session data server-side in MySQL or in a simple in-memory map for development.
- Use MySQL for production so sessions survive process restarts.

Recommended schema:

```sql
CREATE TABLE sessions (
  id CHAR(43) PRIMARY KEY,
  player_id INT UNSIGNED NULL,
  game_state JSON NULL,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  expires_at DATETIME NOT NULL
);
```

If MySQL JSON support is not desired, use `TEXT` and JSON encode/decode in Node.

Do not store raw PHP session IDs in `players.session_id` for new sessions. Keep the legacy column only for migration compatibility, then remove it later.

### Models

Models should contain only parameterized SQL and simple row mapping.

Rules:

- No HTTP objects in models.
- No response formatting in models.
- No string interpolation for user-controlled SQL values.
- Return plain objects, arrays, booleans, or `null`.

Example model responsibilities:

- `playerModel`: find by username, find by ID, create player, update profile, update rating, set activation hash, activate by hash, find/create Facebook player.
- `gameModel`: count/find random game by level, find unplayed levels, find game by ID.
- `playedModel`: insert played row, list player history, find replay by ID, sum latest points.
- `demoModel`: count demos, find random demo.
- `startedModel`: insert started row, delete started row, list stale rows, convert unfinished rows.

### Services

Services should contain business rules and be framework-independent.

Key service behavior:

- `authService`: registration validation, login, logout, password reset, activation, Facebook login, password hashing verification.
- `playerService`: profile updates, available levels, rating calculation.
- `gameService`: new game selection, session game state, move validation, scoring, saving, quitting.
- `playedService`: history list and replay payloads.
- `standingsService`: standings list and current-player highlight metadata.
- `demoService`: random demo payload.
- `generationService`: migrated generator logic, initially not exposed to public UI.

### Game Rules Modules

The `backend/src/game/` directory should be the most carefully migrated part.

Modules:

- `maps.js`: exports `map1` through `map5`.
- `validation.js`: validates initial selections and moves.
- `scoring.js`: calculates max points, step, point decay, and quit move count.
- `moves.js`: prepares compact move arrays from raw move states.

These modules should have no database, HTTP, or session dependencies.

Map migration recommendation:

- Convert `src/js/maps.js` into a canonical JavaScript data module.
- Use the same canonical map module on backend and frontend if possible.
- If browser import sharing is inconvenient, generate frontend and backend map files from one source file.
- Do not maintain separate PHP-converted and browser map data by hand.

## Frontend Design

### HTML and Assets

Replace `table.php` with `frontend/index.html`.

Initial approach:

- Keep the current visual structure, board, forms, and sections to reduce migration risk.
- Move all dynamic data loading to `fetch` calls.
- Remove inline PHP conditions by rendering states in JavaScript.
- Keep existing CSS initially, then simplify later.
- Serve images from `frontend/images/`.

Board recommendation:

- For v1, keep the existing inline SVG board or move it into `frontend/board.svg`.
- Later, generate the board in JavaScript from a 12x5 grid definition to remove 600 lines of static markup.

### JavaScript Modules

Use plain browser JavaScript with native ES modules.

Recommended responsibilities:

- `api.js`: small `fetchJson` helper, error handling, endpoint functions.
- `app.js`: bootstraps page, loads session, initializes modules.
- `board.js`: SVG field lookup, colors, click binding, field state rendering.
- `game.js`: live game state machine and timer behavior.
- `demo.js`: tutorial and replay navigation.
- `player.js`: login/register/profile/reset forms and client validation.
- `played.js`: history table rendering and replay loading.
- `standings.js`: standings table rendering.
- `ui.js`: messages, nav, section toggles, button visibility.
- `maps.js`: legal move maps for client-side suggestions.

Avoid global objects. Export functions or small classes from modules.

### Replacing jQuery

Common replacements:

- `$(selector)` -> `document.querySelector(selector)`.
- `$('.field')` -> `document.querySelectorAll('.field')`.
- `.on('click', handler)` -> `addEventListener('click', handler)`.
- `.off('click', handler)` -> `removeEventListener('click', handler)`.
- `.show()` / `.hide()` -> `element.hidden` or class toggles.
- `.html(value)` -> `innerHTML` only for trusted static templates; otherwise use `textContent`.
- `$.ajax` -> `fetch`.
- `$.post` -> `fetch` with `method: 'POST'`.
- `$.offset()` pointer positioning -> `getBoundingClientRect()` plus `window.scrollX/Y`.

Use DOM creation functions for standings/history rows instead of injecting HTML strings from the server.

## Database Migration

### Keep Existing Data First

The first Node version should read the existing tables:

- `games`
- `demos`
- `failed`
- `played`
- `players`
- `started`

This lowers risk because generated game data is expensive and the old generator is complex.

### Additive Schema Changes

Recommended additive changes:

- Add `sessions` table for Node sessions.
- Add indexes:
  - `played(player_id, start_time)`
  - `played(player_id, game_id)`
  - `games(level)`
  - `players(username)`
  - `players(fb_id)`
  - `started(player_id, game_id)`
  - `started(start_time_utc)`
- Optionally add `created_at`/`updated_at` columns in future migrations.

Do not convert MyISAM to InnoDB in the same change as the application rewrite unless there is a dedicated backup/restore plan. That is a useful follow-up migration.

### Password Migration

Do not keep MD5 as the long-term password format.

Recommended transition:

- Add `password_version` or detect legacy MD5 hash shape.
- On login:
  - If the stored password is legacy MD5, verify with the old salt.
  - If valid, immediately replace it with `crypto.scrypt` or `crypto.pbkdf2` output.
- For new passwords, use Node `crypto.scrypt` with per-password random salt.

This avoids adding a password library while still improving security.

## Endpoint Migration Mapping

Legacy to new mapping:

| Legacy action | New endpoint | Notes |
| --- | --- | --- |
| `login` | `POST /api/auth/login` | JSON body; returns session/player. |
| `logout` | `POST /api/auth/logout` | Clears session cookie/server session. |
| `register` | `POST /api/auth/register` | Keep reCAPTCHA optional by environment for local dev. |
| `password_forgotten` | `POST /api/auth/password-reset` | Rename for clarity. |
| `activate` | `GET /api/auth/activate?hash=...` | Can redirect to frontend with status message. |
| `profile` | `PUT /api/player/profile` | Requires login. |
| `fb_login` | `POST /api/auth/facebook` | Validate token/server-side if Facebook is retained. |
| `get_game` | `POST /api/games` | Starts a session game. |
| `move` | `POST /api/games/current/move` | Validates and returns next computer move. |
| `set_time` | `POST /api/games/current/time` | Resets server timer. |
| `save_game` | `POST /api/games/current/save` | Saves score and clears game session. |
| `quit` | `POST /api/games/current/quit` | Forces quit score and saves. |
| `unset_game_session` | `DELETE /api/games/current` | Clears current game state. |
| `get_played` | `GET /api/played/:id` | Returns replay JSON. |
| `get_played_list` | `GET /api/played` | Returns JSON list, frontend renders table. |
| `get_demo` | `GET /api/demos/random` | Returns demo JSON. |
| `get_standings` | `GET /api/standings` | Returns JSON list, frontend renders table. |
| `get_ratings` | none | Remove stale unused route unless a real ratings page is added. |

## Security Improvements

Implement during the rewrite:

- Move secrets to environment variables.
- Use `HttpOnly`, `Secure` in production, and `SameSite=Lax` cookies.
- Add CSRF protection for cookie-authenticated state-changing requests.
- Replace MD5 password storage with Node `crypto.scrypt` migration.
- Validate all input at controller/service boundaries.
- Return JSON errors, not raw stack traces.
- Escape rendered frontend text with `textContent`.
- Remove committed session IDs and sensitive seed data from development fixtures.
- Stop storing new sessions in `players.session_id`.
- Bind all SQL parameters with `mysql2`.
- Add request body size limits.

Recommendations:

- Drop Facebook login unless it is still a product requirement. It adds external complexity and the legacy integration is obsolete.
- Make reCAPTCHA configurable. Use it in production registration but allow local development without external calls.
- Replace Gmail SMTP password usage with a proper mail provider or disable password reset until mail configuration is safe.

## Migration Phases

### Phase 1: Foundations

- Create `backend/package.json` with only `mysql2`.
- Create `backend/src/server.js`, router, response helpers, body parser, cookie parser, static file server, and DB pool.
- Create `.env.example` with all required config names and no secrets.
- Serve a static `frontend/index.html`.
- Add `GET /api/health` for basic readiness.

Acceptance:

- `node backend/src/server.js` serves frontend assets.
- `/api/health` returns JSON.
- Database pool can connect using environment config.

### Phase 2: Data Access

- Implement models for players, games, played, demos, and started.
- Add parameterized SQL only.
- Add migration SQL for `sessions` and recommended indexes.
- Create basic scripts or manual docs for applying schema additions.

Acceptance:

- Model functions can fetch available levels, a random game by level, a random demo, standings rows, and player history.
- No user-controlled values are interpolated into SQL strings.

### Phase 3: Sessions and Auth

- Implement session store and cookie lifecycle.
- Implement login/logout/session status.
- Implement registration and profile update.
- Implement legacy MD5 password verification plus upgrade to `scrypt`.
- Decide whether to keep or remove Facebook login and password reset email in v1. - Facebook stuff is not needed.

Acceptance:

- A user can register, log in, remain logged in across refreshes, update profile, and log out.
- Legacy users can log in once and get upgraded password hashes.

### Phase 4: Game Rules

- Convert move maps into canonical JavaScript data.
- Implement pure scoring, validation, and move preparation modules.
- Port `Game::getStep`, `Game::getPoints`, `Game::isEnd`, `Game::validate`, `Game::prepareMoves`, and quit scoring.
- Add tests using Node's built-in `node:test` module.

Acceptance:

- Known legacy scenarios produce the same validation and scoring results.
- Invalid moves and timeout cases are rejected.
- The same maps power server validation and frontend suggestions.

### Phase 5: Game API

- Implement start game, move, set time, save, quit, and clear-current-game endpoints.
- Store active game state in the Node session store.
- Persist started rows and played rows for logged-in users.
- Recalculate rating after saves.

Acceptance:

- Anonymous user can play and receive score.
- Logged-in user can play, save score, update rating, and avoid already-played games.
- Quit behavior matches legacy zero-point behavior.

### Phase 6: Frontend Rewrite

- Create `frontend/index.html` and pure ES modules.
- Replace jQuery calls with DOM APIs.
- Render board, messages, game boxes, standings, history, and forms in browser JavaScript.
- Replace all `$.ajax` calls with `fetch`.
- Replace server-rendered HTML fragments with JSON-driven DOM rendering.
- Preserve current game UX before redesigning visuals.

Acceptance:

- Live play works without jQuery.
- Tutorial demo works.
- Logged-in history replay works.
- Standings refresh after saved games.
- Forms validate client-side and server-side.

### Phase 7: Generator Migration

- Port generation code after live play is stable.
- Keep generation endpoints disabled by default.
- Prefer CLI scripts for generation rather than public HTTP endpoints.
- Store generated game/demo/failed rows with the existing schema unless a separate schema migration is planned.

Acceptance:

- Existing generated data remains usable.
- New generation can be run manually without exposing it to players.

### Phase 8: Cleanup and Cutover

- Remove PHP runtime from Docker.
- Replace old `src/` serving path with `backend` plus `frontend`.
- Remove jQuery and old minified `triturn.js`.
- Remove obsolete `ratings.js` behavior.
- Remove compatibility `index.php?action=...` adapter if added.
- Update README with Node setup and migration notes.

Acceptance:

- App runs from Node only.
- No PHP files are required for runtime.
- No jQuery dependency remains.
- Documentation matches the new architecture.

## Testing Plan

Use built-in Node testing where possible:

- `node:test` for pure game logic and services.
- Integration tests can use built-in `http` client helpers or simple `fetch` in current Node.
- Manual browser smoke tests for SVG interaction and replay.

Minimum test cases:

- Password verification: legacy MD5 success/failure and upgraded `scrypt` success/failure.
- Scoring for levels 1, 2, 4, 5, 8, 9, and a high level.
- Initial selection validation rejects wrong side, unknown fields, and timeout.
- Move validation accepts legal map moves and rejects illegal diffs.
- Save game persists played row and recalculates rating.
- Zero-point save suppression matches `allowSave`.
- Logged-in game selection excludes already played games.
- Demo and played replay payloads decode JSON fields.
- Standings order and tied ratings match legacy behavior.

## Product and Technical Recommendations

- Keep the first release visually close to the legacy app. Rewrite risk is already high because rules, session state, and UI are tightly coupled.
- Convert server HTML fragments to JSON and frontend rendering. This is a clean improvement that reduces XSS risk and simplifies Node controllers.
- Remove `get_ratings`/`ratings.js` unless a real ratings view is reintroduced.
- Disable or defer Facebook login unless actively used.
- Defer generator rewrite until after live game parity. Generated data already exists and is enough to validate the new runtime.
- Add a canonical rule/map source so backend validation and frontend suggestions cannot diverge.
- Prefer small functions over class hierarchies in the Node rewrite. The legacy PHP classes mix persistence, session state, and rendering; the new code should keep those concerns separate.
- Preserve database schema initially, then do schema hardening in a later migration.
