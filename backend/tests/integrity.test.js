import assert from 'node:assert/strict';
import test from 'node:test';
import { register } from '../src/services/authService.js';
import { saveGame } from '../src/services/gameService.js';

test('game save commits one idempotent history write and clears session state', async () => {
  const calls = [];
  const transaction = { began: false, committed: false, rolledBack: false, released: false };
  const connection = {
    async beginTransaction() { transaction.began = true; },
    async commit() { transaction.committed = true; },
    async rollback() { transaction.rolledBack = true; },
    release() { transaction.released = true; },
    async execute(sql, params = []) {
      calls.push({ sql, params });
      if (sql.includes('FOR UPDATE')) return [[{ id: 7 }]];
      if (sql.includes('INSERT INTO played')) return [{ insertId: 12 }];
      if (sql.includes('AS rating')) return [[{ rating: 3 }]];
      return [{ affectedRows: 1 }];
    }
  };
  const db = { async getConnection() { return connection; } };
  const session = {
    id: 'session-1',
    playerId: 7,
    gameState: {
      id: 42,
      level: 1,
      minMoves: 1,
      step: 0.5,
      startTime: '2026-07-25 12:00:00',
      saveId: 'stable-save-id',
      userMoves: [[1101, 1111, 2100, 2101, 2111]],
      userMoveCounter: 1
    }
  };

  const result = await saveGame(db, session);
  const insert = calls.find(({ sql }) => sql.includes('INSERT INTO played'));
  assert.equal(result.saved, true);
  assert.equal(session.gameState, null);
  assert.deepEqual(transaction, { began: true, committed: true, rolledBack: false, released: true });
  assert.match(insert.sql, /ON DUPLICATE KEY UPDATE/);
  assert.equal(insert.params[2], 'stable-save-id');
});

test('duplicate username races return the public conflict error', async () => {
  const db = {
    async execute(sql) {
      if (sql.includes('COUNT(id)')) return [[{ count: 0 }]];
      const error = new Error('Duplicate entry');
      error.code = 'ER_DUP_ENTRY';
      throw error;
    }
  };

  await assert.rejects(
    register(db, { username: 'racer', password: 'secret', repeatPassword: 'secret' }),
    (error) => error.status === 409 && error.code === 'USERNAME_TAKEN'
  );
});
