import * as gameDataService from "../services/gameDataService.js";
import {
  PLAYED_HISTORY_LIMIT
} from "../models/playedModel.js";
import {
  STANDINGS_LIMIT
} from "../models/standingsModel.js";
import {
  boundedInteger
} from "../core/validation.js";
import {
  sendOk
} from "../http/response.js";
export async function standings(context) {
  const offset = boundedInteger(context.url.searchParams.get("offset"), {
  fallback: 0
});
const limit = boundedInteger(context.url.searchParams.get("limit"), {
  fallback: STANDINGS_LIMIT, min: 1, max: 100
});
const players = await gameDataService.listStandings(context.db, {
  currentPlayerId: context.session?.playerId ?? null, offset, limit
});
sendOk(context.res, {
  players
});
}
export async function history(context) {
  const limit = boundedInteger(context.url.searchParams.get("limit"), {
  fallback: PLAYED_HISTORY_LIMIT, min: 1, max: 100
});
const games = await gameDataService.listHistory(context.db, context.session?.playerId, limit);
sendOk(context.res, {
  games
});
}
export async function replay(context) {
  const replay = await gameDataService.getReplay(context.db, {
  id: Number(context.url.searchParams.get("id")), playerId: context.session?.playerId
});
sendOk(context.res, {
  replay
});
}
export async function randomDemo(context) {
  sendOk(context.res, {
  demo: await gameDataService.getRandomDemo(context.db)
});
}
