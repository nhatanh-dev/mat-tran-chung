import { onValue, ref, type Database } from 'firebase/database';

/**
 * Giờ máy chủ Firebase (docs/05 mục 4, E07): serverNow() = Date.now() + .info/serverTimeOffset.
 * Mọi mốc game dùng hàm này, không dùng Date.now() thô. Chờ giá trị offset đầu tiên.
 */
export function serverClock(db: Database): Promise<() => number> {
  return new Promise((resolve) => {
    let offset = 0,
      first = true;
    onValue(ref(db, '.info/serverTimeOffset'), (snap) => {
      offset = Number(snap.val()) || 0;
      if (first) {
        first = false;
        resolve(() => Date.now() + offset);
      }
    });
  });
}
