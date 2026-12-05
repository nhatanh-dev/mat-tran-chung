import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase, type Database } from 'firebase/database';
import { serverClock } from './clock';
import { firebaseConfig } from './firebaseConfig';

/**
 * `?emu=1`: dùng Firebase Emulator (auth 9099, database 9000) với project "demo-mtc".
 * Project "demo-" không có thật nên test tự động không bao giờ ghi vào Firebase thật.
 */
// typeof location: module cũng được dùng trong Node (bot của tools/loadtest), ở đó không có location.
export const EMULATOR =
  typeof location !== 'undefined' && new URLSearchParams(location.search).get('emu') === '1';
export const EMULATOR_CONFIG = {
  apiKey: 'demo-key',
  projectId: 'demo-mtc',
  databaseURL: 'http://127.0.0.1:9000?ns=demo-mtc-default-rtdb',
};

export type Fb = { db: Database; uid: string; serverNow: () => number };

let pending: Promise<Fb> | null = null;

/** Khởi tạo một lần: đăng nhập ẩn danh (giữ cùng uid trong cùng trình duyệt) + đồng hồ máy chủ. */
export function connect(): Promise<Fb> {
  pending ??= (async () => {
    const app = initializeApp(EMULATOR ? EMULATOR_CONFIG : firebaseConfig);
    const auth = getAuth(app),
      db = getDatabase(app);
    if (EMULATOR) {
      connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
      connectDatabaseEmulator(db, '127.0.0.1', 9000);
    }
    await auth.authStateReady();
    const user = auth.currentUser ?? (await signInAnonymously(auth)).user;
    return { db, uid: user.uid, serverNow: await serverClock(db) };
  })();
  return pending;
}

/** Ghi lỗi Firebase ra console, không làm vỡ game (E08). */
export const logError = (where: string) => (e: unknown) => console.error(`[firebase] ${where}`, e);
