# Triturn Legacy Application Analysis

## Overview

Triturn is a legacy PHP and jQuery browser puzzle game. The repository contains a single PHP web application under `src/`, a MySQL bootstrap dump under `sql/`, and Docker files for running PHP/Apache plus MySQL.

The game objective is to move five selected triangular pieces from the left white area of a triangular grid to the right white area while avoiding obstacle triangles. The player moves red pieces. The computer moves blue pieces in the opposite direction. The UI includes live play, a tutorial demo, standings, login/profile flows, and logged-in player history/replay.

The public README describes the product as:

- "Online puzzle game of higher skill and strategy."
- "Join 5 triangles into various geometric shapes and move them by turning them over their edges."
- A historical deployment URL: `https://triturn.000webhostapp.com/`.

## Runtime and Deployment

The Docker setup is defined by `Dockerfile` and `docker-compose.yml`.

- `Dockerfile` uses `php:8.0-apache`.
- The only PHP extension installed by the Dockerfile is `pdo_mysql`.
- `docker-compose.yml` defines two services: `db` and `www`.
- `db` uses `mysql:8.0`, exposes host port `3306`, creates database `triturn`, and initializes from `./sql:/docker-entrypoint-initdb.d`.
- `www` builds the local Dockerfile, depends on `db`, mounts `./src:/var/www/html/`, and exposes host port `8080` to container port `80`.
- The database volume is named `persistent`.
- The MySQL service uses `--default-authentication-plugin=mysql_native_password`.

The application expects the database host to be `db`, matching the compose service name.

## Repository Layout

Important paths:

- `src/index.php`: front controller for page rendering and all request actions.
- `src/table.php`: full HTML page template, including the SVG game board and forms.
- `src/classes/`: PHP classes for database access, player accounts, game state, utilities, and puzzle generation.
- `src/js/`: jQuery, application JavaScript modules, and a minified bundle-like `triturn.js`.
- `src/maps/`: PHP map definitions used by server-side move validation.
- `src/js/maps.js`: browser-side map definitions used for move suggestions.
- `sql/2016-01-31.sql`: schema plus seed/generated data.
- `src/phpmailer/`: bundled PHPMailer classes.
- `src/css/`: Normalize, Skeleton, custom Triturn CSS, and prettify CSS.
- `src/images/`: logo, favicon, cursor image, and related assets.

## Server-Side Architecture

### Front Controller

`src/index.php` is the central controller. It:

- Sets timezone to `UTC`.
- Registers a simple class autoloader that maps class names to `classes/class.{lowercase}.php`.
- Reads the request action with `Util::getHttpRequest('action')`.
- Includes `maps/map_1.php` through `maps/map_5.php` only for `move`, `save_game`, and `quit` actions.
- Starts the PHP session.
- Creates a `Player` object.
- Switches on `action` for login, game, profile, history, demo, and standings behavior.
- Falls through to normal page rendering on default requests.
- Calculates `$levels`, `$standings`, `$played`, and `$loggedIn`, then includes `table.php`.

The app uses `$_REQUEST` through `Util::getHttpRequest`, so most actions can accept either query string or form/body parameters unless the client code happens to use a specific method.

### Page Template

`src/table.php` renders:

- The full HTML document.
- Metadata and CSS includes.
- jQuery 1.11.3 from `src/js/jquery-1.11.3.min.js`.
- Google Code Prettify from an external Google Code SVN URL.
- The application scripts `js/maps.js` and `js/triturn.js`.
- Conditional Google reCAPTCHA script for anonymous users.
- Google Analytics.
- Facebook SDK bootstrap.
- Navigation links for Table, History when logged in, Standings, and Login/Profile.
- The SVG board as inline markup.
- UI sections for live game, demo/replay, history, standings, login, registration, password reset, and profile.

The SVG board is statically embedded in `table.php`. It uses triangular `<polygon>` elements with class `field` and numeric IDs. The grid is 12 columns by 5 rows, with four triangular fields per square-like cell, giving 240 triangular fields.

### Database Class

`src/classes/class.db.php` defines `Db`.

- `Db` is a singleton wrapper around PDO.
- It uses hardcoded constants for host, user, password, and database name.
- It creates a persistent PDO MySQL connection.
- PDO error mode is `PDO::ERRMODE_EXCEPTION`.
- Connection errors are dumped with `var_dump($e->getMessage())`.

### Player Class

`src/classes/class.player.php` defines `Player`.

Primary responsibilities:

- Session-backed player state via magic `__get` and `__set`.
- Auto-login by matching the PHP session cookie value against `players.session_id`.
- Login, logout, registration, profile update, password reset, account activation.
- Last-20-games rating calculation.
- History table rendering.
- Fetching replay data for a played game.
- Facebook login/registration.
- Email sending for password reset activation.
- Cleanup of unfinished started games for the current player.

Important constants:

- `PLAYED_NUMBER = 20`: last 20 played games are used for rating/history.
- `SESSION_LIFETIME = 2592000`: one-month session cookie lifetime.
- `SALT`: static password salt.
- reCAPTCHA URL, site key, and secret are hardcoded.

Authentication facts:

- Non-Facebook passwords are stored as `md5(SALT . password)`.
- Login requires username and password.
- Registration requires username, password, matching repeated password, and a valid reCAPTCHA response.
- Email is optional for normal registration but required for password reset.
- Password reset writes the new password immediately, marks the account inactive, stores an activation hash, and emails an activation URL.
- Account activation by hash re-enables the account and logs the player in.
- Facebook login uses `fb_id`; if no matching player exists, it creates one with a username derived from first and last name.

### Game Class

`src/classes/class.game.php` defines `Game`.

Primary responsibilities:

- Session-backed game state via magic `__get` and `__set`.
- Selecting a random unplayed game for a requested level.
- Storing live game state in `$_SESSION['game']`.
- Validating player moves server-side against map definitions.
- Returning the next computer move.
- Calculating and saving scores.
- Tracking started games for logged-in users.
- Cleaning game session state.

Important constants:

- `TIME_SELECTION = 60`: seconds allowed for initial selection.
- `TIME_MOVE = 30`: seconds allowed per move.
- `TIME_TOLERATE = 5`: server-side timing grace period.

Game selection:

- `getRandomGame($level, $timezoneOffset, $player)` selects a random row from `games` for the requested level.
- Logged-in players are not served games already present in their `played` rows.
- If no game exists for the level, a message is returned instead of obstacles.
- The method stores game state in session and returns obstacles, `min_moves`, level, and scoring step.

Move validation:

- Initial selection must contain fields that exist in `map1` and are in the left-side area (`field <= 3000`).
- Later moves compare the previous player state to the submitted player state.
- Differences are sorted and validated through `map1`, `map2`, `map3`, `map4`, or `map5`, depending on how many fields moved.
- The server updates session state only after validation passes.
- Move timing is checked against the selection/move limits plus tolerance.

Scoring:

- Maximum score is `3 * level`.
- The point value decreases when the player uses more moves than `min_moves`.
- For levels above 8, decay uses `(level / 2 - 2.5)`.
- For levels 8 and below, decay uses a step from `getStep(level)`: `0.5` for level 1, `1` for level 2, `1.5` for levels 3-4, and `2` for levels above 4.
- Scores are floored at zero.

Save behavior:

- Logged-in users get a row in `played` if `Game::allowSave` allows it.
- `allowSave` suppresses repeated zero-point saves when the last 20 played games already sum to zero.
- On successful save, the player's rating is recalculated.
- Anonymous users receive a score response but no persisted history.
- `quit` forces the move counter high enough to produce zero points, then saves.

### Util Class

`src/classes/class.util.php` defines `Util`.

Primary responsibilities:

- `getHttpRequest($param)` reads from `$_REQUEST`.
- `getStanding($rating)` counts active players with higher rating.
- `getDemo()` returns a random row from `demos`.
- `getStandings($player)` returns server-rendered HTML for the standings table.
- `processStarted()` turns stale started games older than 60 minutes into zero-point played rows.
- `clearPlayed()` deletes played rows beyond each player's latest 20 rows.

`processStarted()` and `clearPlayed()` are not called from `index.php` in the current code path. They appear intended for maintenance/cron usage.

### Generator Classes

`src/classes/class.generator.php` defines `GameGenerator`.

`src/classes/class.demo.php` defines `DemoGenerator`.

Both classes contain logic for generating obstacle layouts, searching move trees, preparing compact move representations, detecting impossible/failed tables, and saving generated rows. They are not invoked by `index.php` during normal web requests. They appear to be offline or development utilities for generating rows in `games`, `demos`, and `failed`.

The generator classes are large and similar. `class.generator.php` is 865 lines; `class.demo.php` is 882 lines.

## Client-Side Architecture

The client uses global JavaScript objects and jQuery. There is no module loader or build configuration in the repository.

The HTML page loads:

- `js/jquery-1.11.3.min.js`
- external Google Code Prettify
- `js/maps.js`
- `js/triturn.js`

Individual unminified files also exist:

- `demo.js`
- `game.js`
- `played.js`
- `player.js`
- `ratings.js`
- `standings.js`
- `util.js`

`triturn.js` is a minified combined script containing `Demo`, `Game`, `Played`, `Player`, `Standings`, and `Util`. It does not appear to include `Ratings`.

### Game JavaScript

`src/js/game.js` defines global `Game`.

Responsibilities:

- Live game lifecycle: `play`, `startGame`, `quit`, `saveGame`.
- SVG field click handling.
- Player/computer active state.
- Timers for initial selection and moves.
- Local move suggestions using `map1` through `map5`.
- Board coloring and point display.
- Calling server endpoints for `get_game`, `move`, `set_time`, `save_game`, and `quit`.
- Demo/replay support through `startDemo`.

Client-side colors:

- Table: `#EEEEEE`
- Outside/start/end area: `#FFFFFF`
- Obstacles: `#222222`
- Player A/red base: `#880000`
- Player B/blue base: `#000088`
- Active red: `#FF0000`
- Active blue: `#0000FF`
- Overlap/mixed: `#880088`
- Suggestions: `#FFFF99`
- Blink: `#FFCC00`

The client gives immediate visual suggestions, but the server still validates moves before advancing/saving the game.

### Demo JavaScript

`src/js/demo.js` defines global `Demo`.

Responsibilities:

- Tutorial demo playback.
- Replay of logged-in player history.
- Forward/back navigation through prepared move arrays.
- Display of explanatory demo messages.
- Pointer animation using `images/cursor.png`.
- Synchronous AJAX calls to `get_demo` and `get_played`.

Demo mode reuses `Game.startDemo` and triggers synthetic `demoClick` events on SVG fields.

### Played JavaScript

`src/js/played.js` defines global `Played`.

Responsibilities:

- Refreshing the History section.
- Fetching server-rendered played-game table HTML from `action=get_played_list`.
- Fetching a single replay payload from `action=get_played`.

`Played.get(id)` uses synchronous AJAX.

### Standings JavaScript

`src/js/standings.js` defines global `Standings`.

Responsibilities:

- Refreshing standings after a saved logged-in game.
- Fetching server-rendered standings table HTML from `action=get_standings`.

### Player JavaScript

`src/js/player.js` defines global `Player`.

Responsibilities:

- Client-side form validation for username, password, repeated password, and required reset email.
- Facebook SDK login callback.
- Posting Facebook user data to `index.php?action=fb_login`.
- Setting the `PHPSESSID` cookie from the server response and reloading the page.
- Facebook logout before normal form logout.

The Facebook login code calls `FB.api('/me')` and sends the returned response directly to the server.

### Util JavaScript

`src/js/util.js` defines global `Util`.

Responsibilities:

- SVG field coloring.
- Clearing the board.
- Showing/hiding slide boxes, messages, directions, buttons, and demo notes.
- Sticky nav scroll behavior.
- Smooth anchor scrolling.
- Text blink behavior.

### Ratings JavaScript

`src/js/ratings.js` defines global `Ratings`, but no matching `action=get_ratings` case exists in `src/index.php`. This script appears unused or stale.

## Request Actions

All actions are routed through `src/index.php` by the `action` parameter.

### Page/Form Actions

- `login`: reads `username` and `password`; calls `Player::login`; renders page with login anchor/message.
- `logout`: calls `Player::logout`; renders page at login anchor.
- `register`: reads username, password, repeated password, email, and `g-recaptcha-response`; calls `Player::register`; renders login or register anchor depending on result.
- `password_forgotten`: reads username, password, repeated password, and email; calls `Player::passwordForgotten`; renders reset-password anchor.
- `activate`: reads `hash`; calls `Player::activate`; renders login anchor.
- `profile`: reads username, password, repeated password, and email; calls `Player::profile`; renders login/profile area.

### JSON Actions

- `fb_login`: reads Facebook `id`, `first_name`, and `last_name`; returns JSON with `message` and possibly `session_id`.
- `get_game`: reads `level` and `timezoneOffset`; returns JSON with `level`, `obstacles`, `message`, and, when available, `min_moves` and `step`.
- `move`: reads `player` state array; returns JSON with `valid`, `message`, and `move`.
- `save_game`: reads `player` state and `validate`; returns JSON with `valid`, `error`, `saved`, `points`, and `message`.
- `quit`: returns the same kind of save response after forcing a quit/zero-point state.
- `get_played`: reads `id`; returns JSON with replay data, including decoded obstacles and move arrays.
- `get_demo`: returns JSON for a random demo, with decoded obstacles and moves.

### Non-JSON/Empty Actions

- `set_time`: updates the server game timer and exits with no body.
- `unset_game_session`: clears `$_SESSION['game']` and exits with no body.
- `get_played_list`: returns an HTML table fragment for the current player's history.
- `get_standings`: returns an HTML table fragment for standings.

## Data Model

The schema is in `sql/2016-01-31.sql`. All tables use MyISAM and default `latin1` unless otherwise specified. There are no declared foreign keys.

### `games`

Generated puzzle instances for live play.

Columns:

- `id`: unsigned int primary key.
- `obstacles`: JSON-like string of obstacle field IDs.
- `moves`: JSON-like compact move sequence used by the computer/opponent.
- `raw_moves`: JSON-like raw move states.
- `level`: integer game level.
- `hash`: generation hash.
- `time_usage`: generation time usage.
- `memory_usage`: generation memory usage.
- `created`: generation timestamp.
- `number_of_obstacles`: obstacle count.
- `min_moves`: minimum/solution move count.
- `new_level`: extra generated level value.

The dump includes thousands of seeded/generated rows and has `AUTO_INCREMENT=6955`.

### `demos`

Generated demo/tutorial puzzle instances.

Columns are similar to `games`, except there is no `new_level`.

The dump has `AUTO_INCREMENT=417`.

### `failed`

Generated obstacle layouts that failed puzzle generation.

Columns:

- `id`
- `obstacles`
- `time_usage`
- `memory_usage`
- `hash`
- `created`

The dump has `AUTO_INCREMENT=2057`.

### `played`

Logged-in player game history.

Columns:

- `id`: unsigned int primary key.
- `game_id`: references `games.id` by convention.
- `player_id`: references `players.id` by convention.
- `start_time`: client-adjusted start time.
- `moves`: compact player move sequence.
- `raw_moves`: raw player move states.
- `points`: earned points.
- `moves_counter`: move count.

The app joins `played` to `games` for history/replay and rating.

### `players`

Player accounts.

Columns:

- `id`: unsigned int primary key.
- `fb_id`: Facebook user ID.
- `username`: UTF-8 username column.
- `password`: MD5 hash for non-Facebook accounts.
- `email`
- `rating`
- `active`
- `hash`: password reset activation hash.
- `session_id`: persisted PHP session ID for auto-login.

The SQL dump includes seed user rows with emails, password hashes, ratings, and session IDs.

### `started`

Tracks logged-in games that were started but not completed.

Columns:

- `player_id`
- `game_id`
- `start_time_utc`
- `start_time`

`Game::saveStarted` inserts rows when a logged-in player starts a game. `Game::deleteStarted`, `Player::checkStarted`, and `Util::processStarted` remove or convert these rows.

## Game Board and Move Maps

The board uses numeric field IDs. From the SVG and JavaScript loops, IDs encode:

- Column-like value from 1 to 12.
- Row-like value from 1 to 5.
- Triangle suffixes `00`, `01`, `10`, or `11`.

The client and server both depend on precomputed move maps:

- `map1`: legal moves for one selected triangle.
- `map2`: legal moves for two selected connected triangles.
- `map3`: legal moves for three selected connected triangles.
- `map4`: legal moves for four selected connected triangles.
- `map5`: legal moves for five selected connected triangles.

Server maps live in `src/maps/map_1.php` through `src/maps/map_5.php` and are loaded only for move/save/quit validation. Browser maps live in `src/js/maps.js` and are used for client-side suggestions.

The move maps are generated data, not hand-authored algorithmic logic in the live request path.

## User-Facing Features

### Anonymous Users

Anonymous users can:

- Play games.
- See final score.
- Run tutorial demo.
- View standings.
- Register with username/password and reCAPTCHA.
- Log in or use password reset.

Anonymous game results are not stored.

### Logged-In Users

Logged-in users can:

- Play games and persist scores.
- See a History section.
- Replay their own played games.
- Update username, email, and optionally password.
- See their rating reflected in standings.
- Log out.

Logged-in players are not served games they have already played.

### Standings and Rating

Ratings are calculated as:

- Sum of points from the latest 20 played games ordered by `start_time DESC`.
- Divided by `20`.
- Rounded to two decimals.

Standings include active players with `rating > 0`, ordered by rating descending. The logged-in player row may be highlighted with class `red`.

## Third-Party Integrations

The app integrates with:

- Google Analytics using tracking ID `UA-65294826-1`.
- Google Fonts for Raleway.
- Google Code Prettify from `google-code-prettify.googlecode.com`.
- Google reCAPTCHA.
- Facebook JavaScript SDK v2.3 with a hardcoded app ID.
- PHPMailer using Gmail SMTP.

Sensitive credentials and API secrets are hardcoded in source files. This document intentionally does not repeat their values.

Credential locations:

- Database credentials: `src/classes/class.db.php`.
- reCAPTCHA site key and secret: `src/classes/class.player.php`.
- Gmail SMTP username/password: `src/classes/class.player.php`.
- Facebook app ID: `src/classes/class.util.php`, `src/table.php`, and Facebook client code.

## Security and Maintenance Risks

High-risk issues:

- Hardcoded database password, SMTP password, reCAPTCHA secret, and third-party IDs in repository source.
- SQL dump contains seed user emails, password hashes, and active session IDs.
- Password hashing uses MD5 with a static salt instead of a modern password hashing API.
- Session IDs are persisted in the `players` table and reused for auto-login.
- No CSRF protection is visible for state-changing actions.
- `Util::getHttpRequest` uses `$_REQUEST`, mixing GET, POST, and cookie sources.
- Several SQL statements interpolate values directly into SQL strings rather than consistently binding parameters.
- Server-rendered HTML fragments concatenate database values into markup, creating possible escaping/XSS risks.
- jQuery 1.11.3 and Facebook SDK v2.3 are old.
- PHPMailer is vendored manually and may be outdated.
- The app uses MyISAM tables without foreign keys or transaction support.
- Connection errors may be exposed with `var_dump`.

Compatibility and operational risks:

- The code relies heavily on PHP session magic getters/setters without checking missing keys.
- `triturn.js` is a minified generated bundle, but there is no build script showing how to regenerate it from unminified files.
- `ratings.js` references a missing `get_ratings` action.
- Google Code Prettify is loaded from an obsolete external Google Code SVN URL.
- Several AJAX calls are synchronous (`async: false`), which blocks the browser.
- `table.php` contains a very large static SVG board, making UI changes cumbersome.
- The same movement rules exist as PHP maps and JavaScript maps, so client and server map data must stay synchronized.
- The generated SQL dump is very large because it includes thousands of game/demo/failed rows.

## Notable Implementation Details

- `index.php` loads map PHP files only for actions that need server-side move validation or quitting/saving.
- `Player::__construct` calls `autoLogin` before `session_start` would be unsafe, but `index.php` starts the session before creating `Player`.
- `Player::logout` creates a `Game` object and clears game session state, then destroys the session.
- `Game::setData` adjusts `startTime` using the browser timezone offset sent by `get_game`.
- `Game::setTime` exists so the client can reset server timing after computer/system moves.
- `Game::prepareMoves` converts raw player state snapshots into a compact move representation for history replay.
- `Player::getPlayedList` and `Util::getStandings` return HTML, not JSON.
- `Player::getPlayed` and `Util::getDemo` decode JSON-like database strings before returning JSON to the browser.
- The app treats the computer's solution path as the generated `games.moves` sequence.

## File Size Snapshot

Approximate line counts from the repository:

- `src/index.php`: 162 lines.
- `src/table.php`: 611 lines.
- `src/classes/class.db.php`: 80 lines.
- `src/classes/class.game.php`: 479 lines.
- `src/classes/class.player.php`: 759 lines.
- `src/classes/class.util.php`: 209 lines.
- `src/classes/class.generator.php`: 865 lines.
- `src/classes/class.demo.php`: 882 lines.
- `src/js/game.js`: 767 lines.
- `src/js/demo.js`: 309 lines.
- `src/js/util.js`: 204 lines.
- `sql/2016-01-31.sql`: 9910 lines.

## Practical Modernization Notes

If this application is modernized, the first steps should be:

- Move all credentials and third-party keys into environment variables.
- Replace MD5 password hashing with `password_hash`/`password_verify` and plan a migration path.
- Remove committed session IDs and sensitive seed data.
- Add CSRF protection to state-changing form and AJAX actions.
- Make request methods explicit and stop using `$_REQUEST`.
- Escape all server-rendered HTML values.
- Add foreign keys or at least indexes for `played.game_id`, `played.player_id`, and `started` relationships if moving away from MyISAM.
- Decide whether `triturn.js` is generated or canonical; if generated, add a repeatable build step.
- Replace synchronous AJAX calls with asynchronous flows.
- Add tests around server-side move validation and scoring before refactoring game logic.
