# 11 · Cài đặt môi trường (Windows + PowerShell)

## 1. Công cụ trên máy
Chạy trong PowerShell:

```powershell
node -v          # cần Node 20 LTS trở lên
npm -v
git --version
npm install -g firebase-tools
firebase --version
```

Firebase Emulator cần **Java 21+** (firebase-tools 15). Không cần thêm vào PATH nếu đã có Temurin/Microsoft OpenJDK trong `Program Files` hoặc Android Studio: `tools/emu/run.ts` tự tìm.

## 2. Tạo project Firebase (làm trên web, khoảng 10 phút)
Tên các mục trong Firebase Console có thể thay đổi nhẹ theo thời gian; làm theo ý nghĩa của từng bước.

1. Vào https://console.firebase.google.com → **Create a project** → đặt tên (ví dụ `mat-tran-chung`) → có thể tắt Google Analytics.
2. **Build → Realtime Database → Create database** → chọn vị trí **Singapore (asia-southeast1)** → chọn **locked mode** (rules thật sẽ deploy ở bước 4).
3. **Build → Authentication → Get started → Sign-in method → Anonymous → Enable**.
4. **Project settings → Your apps → Web (`</>`)** → đăng ký app → copy khối `firebaseConfig` (có `databaseURL`) dán vào `src/net/firebaseConfig.ts`.
5. **Authentication → Settings → Authorized domains** → thêm `<github-username>.github.io` (`localhost` thường có sẵn).
6. Gói giữ nguyên **Spark (miễn phí)**. Không cần thẻ thanh toán.

## 3. Repo và chạy local
Trong thư mục dự án:

```powershell
npm install
npm run dev            # mở http://localhost:5173/  (người chơi) và /host.html (MC)
npm run check          # typecheck + lint + unit test
```

## 4. Deploy Security Rules
```powershell
firebase login
firebase use --add     # chọn project vừa tạo, alias: default
firebase deploy --only database
```

## 5. Emulator cho test
```powershell
npm run test:rules     # tự bật emulator (auth + database, project demo-mtc) rồi test Security Rules
npm run test:e2e       # tự bật emulator rồi chạy Playwright E2E
```
Mở thử bằng tay với emulator: `firebase emulators:start --only auth,database --project demo-mtc`, `npm run dev`, rồi mở `http://localhost:5173/host.html?emu=1` và `http://localhost:5173/?emu=1`. Không có `?emu=1` là chạy với project thật.

## 6. GitHub Pages
1. Tạo repo trống trên GitHub, `git remote add origin ...`, push nhánh `main`.
2. Repo → **Settings → Pages → Source: GitHub Actions**.
3. Workflow `.github/workflows/deploy.yml` (Claude Code tạo ở M0/M7) build và deploy mỗi lần push `main`.
4. Link chơi: `https://<github-username>.github.io/<repo>/`; trang MC: `.../host.html`.
5. Tạo link ngắn (ví dụ bit.ly) trỏ tới link chơi; nhập vào ô "Link ngắn" trên màn MC.

## 7. Load test
```powershell
npm run loadtest -- --room 1234 --bots 40 --minutes 8
```
Mở `host.html` trên trình duyệt thật, tạo phòng, rồi chạy lệnh với đúng mã phòng. Script xuất `tools/loadtest/report.md`.
