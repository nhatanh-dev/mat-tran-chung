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

## M5-6 · Dự phòng tối giản + hoàn thiện rút gọn (gộp M5 và M6 để tiết kiệm, người dùng chốt 2026-12-05)
- **Dự phòng (M5 tối giản):** không làm chế độ giơ tay / MC nhập số (`03` mục 6). Dự phòng = chế độ trình diễn `host.html?local=1&bots=32` (máy MC + bot trên mạng giả, không cần mạng), mở bằng nút "Chế độ trình diễn (không mạng)" ở màn đầu `host.html`. `09` mục Xử lý sự cố: Wi-Fi hỏng thì chiếu ván bot, hỏi lớp miệng các câu tổng kết.
- **Âm thanh** (WebAudio, không file ngoài) theo `06` mục 8.
- **Bớt chữ:** banner báo động (máy chiếu + laptop) "Cần thêm {k} người" + thanh lá chắn + "{x} người đang bảo vệ"; RESULTS bước 2 chỉ còn tiêu đề, biểu đồ, chú thích 3 đường + sao, một câu nhận xét ≤ 12 chữ (giả định chuyển vào `09` cho MC nói); RESULTS bước 3 bỏ dòng giải thích.
- **Hình ảnh** (từ `docs/m6-polish.md`, chỉ các mục sau): dẫn đường khi báo động, dự báo mục tiêu, "Trụ Dân tộc cần lên!", thông báo 3 cấp, sợi chỉ rõ hơn (A–E); đèn lồng sáng + cột sáng ngắn (1), nhãn icon thẻ vai (2), màn luật không rớt dòng (3), màu trụ Thế giới (4), viền vùng báo động nhấp nháy (5).
- **Bỏ:** tối ưu bảng tên (atlas), chi tiết mặt nhân vật, ô mã phòng 4 ô, nền 3D màn vào phòng, mây đen, load test script 40 bot (thay bằng tổng duyệt thật, `08` mục 8).
- **Xong khi:** `npm run check`, `test:e2e`, `test:visual` xanh (chạy đủ một lần ở cuối mốc); ảnh 1366×768 các màn đã sửa.

## M7 · Đòn 3 là kết + nhận diện đòn + mỗi đòn một luật (người dùng thêm 2026-12-05, làm theo thứ tự C → A → B)
- **C:** lịch 40/60, 105/125, 175/195; PLAY = đòn 3 + cảnh kết `endSceneSec` 8 s ("Mặt trận đứng vững!", camera kéo lên, sợi chỉ đỏ nối các trụ, tối theo số trụ bị trúng); chạy lại sim, chỉnh `threadsPerMemberToFill`/`damage` tới khi đạt `botTargets`.
- **A:** mỗi đòn icon, màu, âm báo; thẻ đòn (máy chiếu dải ngang 2–3 s + camera lướt tới trụ; laptop giữa màn 2 s); hiệu ứng 3D riêng từng đòn; kết quả đòn chặn được / bị trúng.
- **B:** luật riêng (`02` mục 4.7): "Chia để trị" mỗi vai ≥ 50%, "Gieo thù hằn" chỉ tính người đứng cạnh vai khác, "Tổng tấn công" dồn đòn 8 s trước đòn; bot balanced đứng xen kẽ vai và chi viện trụ bị dồn.
- **Tồn:** nhãn "Giả định" trên biểu đồ RESULTS bước 2; mũi tên trên trụ máy chiếu luôn hiện (bảng báo động hẹp lại).
- **Xong khi:** `npm run check`, `test:e2e`, `test:visual` xanh (một lần cuối mốc); mọi `botTargets` đạt; ảnh 1366×768 thẻ đòn 1/2/3 (máy chiếu), thẻ đòn laptop, chặn được, bị trúng, đợt 2 có sợi chỉ, đợt 3 dồn đòn, cảnh kết.

## M8 · Kiểm thử thật và bàn giao
- Playtest vòng 1 và 2 (`08` mục 8, vòng 2 là tổng duyệt thay load test), chốt `balance.json`.
- Deploy GitHub Pages; viết `docs/test-report.md` (kết quả mọi mục bắt buộc, ảnh chụp, số đo).
- **Xong khi:** mọi mục "Bắt buộc" của `08` đạt và được ghi trong report.
