---
description: Chạy toàn bộ kiểm tra trước khi commit
---

1. `npm run check` (typecheck + lint + unit test). Sửa mọi lỗi.
2. Nếu thay đổi chạm `src/engine/` hoặc `config/balance.json`: chạy `npm run sim` và so `tools/sim/report.md` với mục tiêu ở `docs/08-test-plan.md` mục 2.
3. Nếu thay đổi chạm `src/ui/` hoặc `src/render/`: chạy `npm run test:visual`, mở ảnh 1366×768 và 1920×1080 để xem.
4. Nếu thay đổi chạm `src/net/` hoặc `firebase/`: chạy `npm run test:rules` và `npm run test:e2e` (cần `firebase emulators:start --only auth,database`).
5. Kiểm nhanh: không có chữ hiển thị nào nằm ngoài `strings.vi.ts`; không có số cân bằng hardcode; không có `Date.now()`/`Math.random()` trong `src/engine/`.
6. Tóm tắt kết quả cho người dùng.
