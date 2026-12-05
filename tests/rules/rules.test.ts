import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { get, ref, remove, set, update } from 'firebase/database';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

// docs/08 mục 3 · Firebase Rules (emulator). Chạy: npm run test:rules
const ROOM = 'rooms/1234';
let env: RulesTestEnvironment;
const db = (uid: string | null) =>
  (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).database();
const host = () => db('host'),
  alice = () => db('alice'),
  bob = () => db('bob');
const pos = { x: 1, z: 2, ry: 0, a: 1, ts: 1000 };
const roster = { name: 'Lan', joinedAt: 1000, session: 'tab-1' };
const action = { type: 'answer', round: 1, qid: 'S01', choice: 0, x: 1, z: 2, ts: 1000 };

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-mtc',
    database: { rules: readFileSync('firebase/database.rules.json', 'utf8'), host: '127.0.0.1', port: 9000 },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearDatabase();
  await assertSucceeds(set(ref(host(), `${ROOM}/meta`), { hostUid: 'host', createdAt: 1, version: 1 }));
});

describe('quyền đọc', () => {
  it('chưa đăng nhập thì không đọc được phòng', async () => {
    await assertFails(get(ref(db(null), ROOM)));
  });
  it('đã đăng nhập ẩn danh thì đọc được phòng', async () => {
    await assertSucceeds(get(ref(alice(), ROOM)));
  });
  it('không đọc được gốc ngoài rooms/{4 số}', async () => {
    await assertFails(get(ref(alice(), 'rooms')));
    await assertFails(get(ref(alice(), 'rooms/12345')));
  });
});

describe('người chơi không ghi được nhánh của máy MC', () => {
  for (const path of ['state', 'pstate/alice', 'log/000001', 'snapshot', 'results', 'names'])
    it(`không ghi ${path}`, async () => {
      await assertFails(set(ref(alice(), `${ROOM}/${path}`), { x: 1 }));
    });
  it('không ghi đè meta của phòng đã có (kể cả tự nhận là host)', async () => {
    await assertFails(set(ref(alice(), `${ROOM}/meta`), { hostUid: 'alice', createdAt: 2, version: 1 }));
    await assertFails(set(ref(alice(), `${ROOM}/meta/hostUid`), 'alice'));
  });
  it('không xóa được phòng', async () => {
    await assertFails(remove(ref(alice(), ROOM)));
  });
});

describe('người chơi chỉ ghi nhánh của chính mình', () => {
  it('ghi roster/pos/actions của mình', async () => {
    await assertSucceeds(set(ref(alice(), `${ROOM}/roster/alice`), roster));
    await assertSucceeds(set(ref(alice(), `${ROOM}/pos/alice`), { ...pos, r: 'a_phi' }));
    await assertSucceeds(set(ref(alice(), `${ROOM}/actions/alice/000000001`), action));
  });
  it('không ghi roster/pos/actions của uid khác', async () => {
    await assertFails(set(ref(alice(), `${ROOM}/roster/bob`), roster));
    await assertFails(set(ref(alice(), `${ROOM}/pos/bob`), pos));
    await assertFails(set(ref(alice(), `${ROOM}/actions/bob/000000001`), action));
  });
  it('không ghi đè actions/{uid}/{seq} đã tồn tại', async () => {
    const r = `${ROOM}/actions/alice/000000007`;
    await assertSucceeds(set(ref(alice(), r), action));
    await assertFails(set(ref(alice(), r), { ...action, choice: 1 }));
    await assertFails(remove(ref(alice(), r)));
  });
  it('seq phải đủ 9 chữ số', async () => {
    await assertFails(set(ref(alice(), `${ROOM}/actions/alice/7`), action));
  });
  it('hành động sai kiểu hoặc có trường lạ bị từ chối', async () => {
    await assertFails(set(ref(alice(), `${ROOM}/actions/alice/000000002`), { ...action, type: 'win' }));
    await assertFails(set(ref(alice(), `${ROOM}/actions/alice/000000003`), { ...action, points: 99 }));
    await assertFails(
      set(ref(alice(), `${ROOM}/actions/alice/000000004`), { type: 'deliver', round: 1, ts: 1, pillar: 'x' }),
    );
  });
  it('pos ngoài biên, a sai, r sai hoặc trường lạ bị từ chối', async () => {
    await assertFails(set(ref(alice(), `${ROOM}/pos/alice`), { ...pos, x: 99 }));
    await assertFails(set(ref(alice(), `${ROOM}/pos/alice`), { ...pos, a: 9 }));
    await assertFails(set(ref(alice(), `${ROOM}/pos/alice`), { ...pos, r: 'admin' }));
    await assertFails(set(ref(alice(), `${ROOM}/pos/alice`), { ...pos, h: 100 }));
  });
});

describe('tên trong roster', () => {
  it('32 đơn vị UTF-16 thì nhận, 33 thì từ chối (roles.nameMaxCodeUnits, ADR-12)', async () => {
    await assertSucceeds(set(ref(alice(), `${ROOM}/roster/alice`), { ...roster, name: 'a'.repeat(32) }));
    await assertFails(set(ref(bob(), `${ROOM}/roster/bob`), { ...roster, name: 'a'.repeat(33) }));
  });
  it('tên rỗng bị từ chối', async () => {
    await assertFails(set(ref(alice(), `${ROOM}/roster/alice`), { ...roster, name: '' }));
  });
});

describe('máy MC (đúng hostUid)', () => {
  it('MC phát vị trí bot, người chơi đọc được nhưng không sửa được bot', async () => {
    await assertSucceeds(update(ref(host(), ROOM), { 'pos/bot01': { ...pos, r: 'a_phi' } }));
    await assertSucceeds(get(ref(alice(), `${ROOM}/pos/bot01`)));
    await assertFails(set(ref(alice(), `${ROOM}/pos/bot01`), pos));
  });
  it('ghi được state, pstate, log, snapshot, results, names trong một update nhiều đường dẫn', async () => {
    await assertSucceeds(
      update(ref(host(), ROOM), {
        state: { phase: 'LOBBY', round: 1 },
        'pstate/alice': { role: 'a_phi', carrying: false, lastSeq: 3 },
        'log/000001': '{"type":"join"}',
        snapshot: { json: '{}', savedAt: 1, logLen: 1 },
        results: { json: '{}' },
        names: { alice: 'An' },
      }),
    );
  });
  it('xóa được cả phòng (Kết thúc phiên)', async () => {
    await assertSucceeds(remove(ref(host(), ROOM)));
  });
  it('tạo phòng mới khi mã chưa có; không tạo được với hostUid của người khác', async () => {
    await assertSucceeds(
      set(ref(alice(), 'rooms/5678/meta'), { hostUid: 'alice', createdAt: 1, version: 1 }),
    );
    await assertFails(set(ref(alice(), 'rooms/9999/meta'), { hostUid: 'bob', createdAt: 1, version: 1 }));
  });
  it('máy MC của phòng khác không ghi được phòng này', async () => {
    await assertSucceeds(
      set(ref(alice(), 'rooms/5678/meta'), { hostUid: 'alice', createdAt: 1, version: 1 }),
    );
    await assertFails(set(ref(alice(), `${ROOM}/state`), { phase: 'PLAY' }));
  });
});
