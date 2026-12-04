// Cấu hình web Firebase: là định danh công khai, được commit. Bảo mật nằm ở firebase/database.rules.json.
// Lấy từ Firebase Console → Project settings → Your apps → Web (docs/11-setup.md mục 2).
export const firebaseConfig = {
  apiKey: 'AIzaSyBnUMXQArhSX2SZO5YmmoycPRkLxj9_7ow',
  authDomain: 'mat-tran-chung.firebaseapp.com',
  databaseURL: 'https://mat-tran-chung-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'mat-tran-chung',
  storageBucket: 'mat-tran-chung.firebasestorage.app',
  messagingSenderId: '449088215620',
  appId: '1:449088215620:web:379b51763f986c8e893a11',
} as const;
