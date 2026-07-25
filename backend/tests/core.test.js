import assert from "node:assert/strict";
import test from "node:test";
import { appError, AppError } from "../src/core/errors.js";
import { boundedInteger, isValidEmail, toBoolean } from "../src/core/validation.js";
import { parseCookies, serializeCookie } from "../src/http/cookies.js";
import { signSessionId, verifySignedSessionId } from "../src/sessions/sessionStore.js";
import { getPoints, getQuitMoveCounter, getStep, isEnd } from "../src/game/scoring.js";
import { validateInitialSelection, validateMove } from "../src/game/validation.js";
import { lookupDestinations, moveDiff } from "../../shared/game/geometry.js";
import { GameView } from "../../frontend/js/gameView.js";
import { move as moveGame, timeout as timeoutGame } from "../src/services/gameService.js";
test("application errors retain the HTTP contract", () => { const error = appError(409, "CONFLICT", "Conflict."); assert.ok(error instanceof AppError); assert.equal(error.status, 409); assert.equal(error.code, "CONFLICT"); });
test("shared validation normalizes values consistently", () => { assert.equal(isValidEmail("a@b.test"), true); assert.equal(isValidEmail("invalid"), false); assert.equal(toBoolean("true"), true); assert.equal(toBoolean("0"), false); assert.equal(boundedInteger("12", { fallback: 3, min: 1, max: 20 }), 12); assert.equal(boundedInteger("99", { fallback: 3, min: 1, max: 20 }), 3); });
test("cookie helpers round trip signed sessions", () => { const signed = signSessionId("session-id", "secret"); assert.equal(verifySignedSessionId(signed, "secret"), "session-id"); assert.equal(verifySignedSessionId(signed, "other"), null); const cookie = serializeCookie("session", signed, { httpOnly: true, sameSite: "Lax", path: "/" }); assert.equal(parseCookies(cookie.split(";")[0]).session, signed); });
test("canonical geometry powers lookup and move differences", () => { assert.deepEqual(lookupDestinations([1100]), [[1111], [1110]]); assert.deepEqual(moveDiff([1100, 1200], [1200, 1111]), { removed: [1100], added: [1111] }); });
test("server validation preserves selection, move, and timeout rules", () => {
  const initial = [1101, 1111, 2100, 2101, 2111];
  assert.equal(validateInitialSelection(initial, { elapsedSeconds: 65 }), true);
  assert.equal(validateInitialSelection(initial.slice(0, 4), { elapsedSeconds: 65 }), false);
  assert.equal(validateInitialSelection([1101, 1101, 2100, 2101, 2111], { elapsedSeconds: 65 }), false);
  assert.equal(validateInitialSelection(initial, { elapsedSeconds: 66 }), false);
  assert.equal(validateMove(initial, initial, { elapsedSeconds: 35 }), false);
  assert.equal(validateMove([1100, 1200, 1300, 1400, 1500], [1111, 1200, 1300, 1400, 1500], { elapsedSeconds: 35 }), true);
  assert.equal(validateMove([1100, 1200, 1300, 1400, 1500], [1111, 1200, 1300, 1400, 1500], { elapsedSeconds: 36 }), false);
  assert.equal(validateMove(initial, [...initial, 999999], { elapsedSeconds: 0 }), false);
  assert.equal(validateMove(initial, [1101, 1111, 2100, 2101, 999999], { elapsedSeconds: 0 }), false);
});
test("computer animation grace is assigned by the server", () => {
  const initial = [1101, 1111, 2100, 2101, 2111];
  const session = { gameState: { level: 1, minMoves: 1, step: 0.5, time: Math.floor(Date.now() / 1000), player: [], userMoves: [], userMoveCounter: 0, moves: [initial], moveCounter: 0 } };
  const before = Math.floor(Date.now() / 1000);
  const result = moveGame(session, initial);
  assert.deepEqual(result.move, initial);
  assert.ok(session.gameState.time >= before + 3);
});
test("expired initial selection advances only through the timeout action", () => {
  const computerSelection = [11100, 11101, 11110, 11111, 11211];
  const session = { gameState: { level: 1, minMoves: 1, step: 0.5, time: Math.floor(Date.now() / 1000) - 60, player: [], userMoves: [], userMoveCounter: 0, moves: [computerSelection], moveCounter: 0 } };
  const result = timeoutGame(session);
  assert.deepEqual(result.move, computerSelection);
  assert.deepEqual(session.gameState.userMoves, [[]]);
  assert.equal(session.gameState.userMoveCounter, 1);
  assert.throws(() => timeoutGame({ gameState: { ...session.gameState, time: Math.floor(Date.now() / 1000) } }), /timer has not expired/i);
});
test("game view reset restores the initial panel and meters", () => {
  const node = (panel) => ({ dataset: panel ? { panel } : {}, classList: { values: new Set(), toggle(name, on) { on ? this.values.add(name) : this.values.delete(name); }, remove(name) { this.values.delete(name); } }, style: {}, textContent: "" });
  const play = node("play"); const game = node("game"); const demo = node("demo");
  const elements = { panels: [play, game, demo], submitButton: node(), quitButton: node(), playDemoLink: node(), timer: node(), gameInfo: node(), dirStart: node(), dirMove: node(), dirComp: node(), dirEnd: node(), playerMoves: node(), computerMoves: node(), points: node(), maxPoints: node() };
  const view = new GameView(elements); view.reset(); view.updateMeters({ playerMoves: 0, computerMoves: 0, points: 0, maxPoints: 0 });
  assert.equal(play.classList.values.has("hidden"), false); assert.equal(game.classList.values.has("hidden"), true); assert.equal(elements.timer.textContent, "60"); assert.equal(elements.points.textContent, "0");
});

test("server scoring preserves legacy boundaries", () => { assert.equal(getStep(1), 0.5); assert.equal(getStep(5), 2); assert.equal(getPoints({ level: 4, minMoves: 5, userMoveCounter: 8, step: 1.5 }), 9); assert.equal(isEnd({ level: 1, minMoves: 1, userMoveCounter: 20, step: 0.5 }), true); assert.ok(getQuitMoveCounter({ level: 10, minMoves: 8, step: 2 }) > 0); });
