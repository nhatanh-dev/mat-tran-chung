# 10 · Lộ trình triển khai (cho Claude Code)

Làm **tuần tự** từng mốc. Mỗi mốc kết thúc bằng: chạy `npm run check` (typecheck + lint + test), cập nhật `docs/progress.md` (đã làm gì, còn gì, quyết định mới), commit. Không chuyển mốc khi "Xong khi" chưa đạt.

## M0 · Khung dự án
- Vite + TypeScript (strict) + ESLint + Prettier + Vitest + Playwright; hai entry `index.html`, `host.html`.
- `src/engine/balance.ts` nạp `config/balance.json` có kiểm schema (zod); `src/engine/questions.ts` nạp `content/questions.json` có kiểm schema.
- Font Be Vietnam Pro (400/600/800) từ gói npm `@fontsource/be-vietnam-pro`, import các subset `latin` + `vietnamese` để Vite đóng gói woff2 vào `dist/` (không gọi Google Fonts).
- Scripts: `dev`, `build`, `preview`, `test`, `test:e2e`, `sim`, `loadtest`, `check`.
- **Xong khi:** `npm run check` xanh; `tests/content.test.ts` đạt; hai trang mở được với chữ tiếng Việt đúng font.

## M1 · Lõi luật (engine thuần)
- `types`, `rng`, `roles`, `questions` (hàng đợi seeded), `pillars`, `waves`, `reducer`, `results`, `simulate` theo `02-game-rules.md`.
- Unit test cho mọi ID nhóm B, C, D, F trong `04-edge-cases.md` + thuật toán phân vai + F01.
- `tools/sim`: 5 chiến lược bot, xuất `tools/sim/report.md`; chỉnh `balance.json` tới khi đạt mục tiêu `08` mục 2.
- **Xong khi:** coverage engine ≥ 90%; report bot đạt mục tiêu; T-MOVE-01 đạt.

## M2 · Bản chơi một máy với bot (chưa mạng)
- `net/loopback.ts`: mạng giả trong bộ nhớ, cùng interface với Firebase adapter.
- Render: cảnh, bản đồ, trụ (độ cao theo `h`), vạch trần, đèn, nhân vật + hoạt ảnh, điều khiển WASD/chuột, camera.
- UI người chơi: thẻ vai, HUD, thẻ câu hỏi, gợi ý, báo động, tổng kết cá nhân.
- Chơi được trọn ván trên `index.html?dev=1` với 1 người thật + 29 bot cục bộ.
- **Xong khi:** chơi trọn ván không lỗi console; ảnh chụp 4 độ phân giải không tràn/đè.

## M3 · Mạng Firebase
- `net/firebase.ts`, `roomHost.ts`, `roomClient.ts`, `clock.ts` theo `05-architecture.md` (schema, rules, dedupe `seq`, snapshot, khôi phục host, nhiều tab, offline).
- `firebase/database.rules.json` + test rules bằng emulator.
- **Xong khi:** test rules đạt; E2E-01 đến E2E-07 đạt với emulator.

## M4 · Màn MC và vòng đời phòng
- LOBBY (link ngắn, mã, QR, danh sách tên 4 cột), RULES, HUD máy chiếu, báo động, RESULTS 4 bước, DEBRIEF, "Ván mới".
- Điều khiển MC: chốt luật, tạm dừng/tiếp tục, ẩn tên, đổi tên, kết thúc sớm 2 bước, chuyển 1 người, cảnh báo tab ẩn.
- **Xong khi:** E2E-08 đạt; chạy trọn kịch bản `09-mc-runbook.md` với 4 player + bot.

## M5 · Chế độ một máy (dự phòng)
- Theo `03-flows-and-states.md` mục 6, dùng `loopback` + engine.
- **Xong khi:** mục 7 của `08-test-plan.md` đạt (không mạng).

## M6 · Hoàn thiện hình ảnh, âm thanh, hiệu năng
- Hiệu ứng sợi chỉ, mây đen, nứt, vòng tay khép kín, pháo sáng kết thúc; âm thanh theo `06` mục 8.
- Chế độ nhẹ tự động; ngân sách hiệu năng `05` mục 8.
- Màn không WebGL (chế độ thẻ, E12).
- **Xong khi:** fps đạt ngưỡng trên laptop GPU tích hợp; kiểm tra giao diện bắt buộc đạt.

## M7 · Kiểm thử thật và bàn giao
- Load test 40 kết nối (`08` mục 6), playtest vòng 1 và 2 (`08` mục 8), chốt `balance.json`.
- Deploy GitHub Pages; viết `docs/test-report.md` (kết quả mọi mục bắt buộc, ảnh chụp, số đo).
- **Xong khi:** mọi mục "Bắt buộc" của `08` đạt và được ghi trong report.
