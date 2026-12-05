import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, signInAnonymously } from 'firebase/auth';
import { connectDatabaseEmulator, getDatabase } from 'firebase/database';
import { serverClock } from '../../src/net/clock';
import { EMULATOR_CONFIG, type Fb } from '../../src/net/firebase';
import { firebaseConfig } from '../../src/net/firebaseConfig';

/**
 * Một client Firebase độc lập trong Node (app riêng + đăng nhập ẩn danh riêng = uid riêng), dùng cho
 * bot chạy qua mạng thật: kịch bản MC (tests/runbook) và load test (docs/08 mục 6).
 */
export async function botClient(name: string, emulator: boolean): Promise<Fb> {
  const app = initializeApp(emulator ? EMULATOR_CONFIG : firebaseConfig, name);
  const auth = getAuth(app),
    db = getDatabase(app);
  if (emulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectDatabaseEmulator(db, '127.0.0.1', 9000);
  }
  const user = (await signInAnonymously(auth)).user;
  return { db, uid: user.uid, serverNow: await serverClock(db) };
}
