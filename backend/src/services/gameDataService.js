import * as demoModel from "../models/demoModel.js";
import * as playedModel from "../models/playedModel.js";
import * as standingsModel from "../models/standingsModel.js";
import { appError } from "../core/errors.js";
export const listStandings = (db, options) => standingsModel.listStandings(db, options);
export const listHistory = (db, playerId, limit) => playedModel.listPlayerHistory(db, requirePlayerId(playerId), limit);
export async function getReplay(db, { id, playerId }) {
  requirePlayerId(playerId);
  if (!Number.isInteger(id) || id < 1) throw appError(400, "INVALID_REPLAY_ID", "A valid replay id is required.");
  const replay = await playedModel.findReplayById(db, { id, playerId });
  if (!replay) throw appError(404, "REPLAY_NOT_FOUND", "Replay was not found.");
  return replay;
}
export async function getRandomDemo(db) {
  const demo = await demoModel.findRandomDemo(db);
  if (!demo) throw appError(404, "DEMO_NOT_FOUND", "No tutorial demo is available.");
  return demo;
}
function requirePlayerId(playerId) {
  if (!playerId) throw appError(401, "NOT_LOGGED_IN", "You are not logged in.");
  return playerId;
}
