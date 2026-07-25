import * as playerService from '../services/playerService.js';
import { sendOk } from '../http/response.js';

export async function getLevels(context) {
  const levels = await playerService.getAvailableLevels(context.db, context.session?.playerId ?? null);
  sendOk(context.res, { levels });
}

export async function getProfile(context) {
  const player = await playerService.getProfile(context.db, context.session?.playerId ?? null);
  sendOk(context.res, { player });
}

export async function updateProfile(context) {
  const player = await playerService.updateProfile(
    context.db,
    context.session?.playerId ?? null,
    context.body
  );

  sendOk(context.res, { player });
}
