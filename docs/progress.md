# Tiến độ

| Mốc | Trạng thái | Ghi chú |
|---|---|---|
| Đặc tả | xong | Bộ khởi tạo: concept, luật, luồng, trường hợp, kiến trúc, giao diện, nội dung, kiểm thử |
| M0 · Khung dự án | xong (2026-12-05) | Vite + TS strict + ESLint + Prettier + Vitest + Playwright; font đóng gói; nạp balance/questions có zod |
| M1 · Lõi luật | xong (2026-12-05) | engine thuần + bot cân bằng; coverage 98,8%; bot đạt mọi mục tiêu |
| M2 · Bản một máy với bot | đang làm: M2a xong (2026-12-05), chờ duyệt hình | M2a: cảnh, nhân vật, điều khiển, HUD, thẻ câu hỏi, `?dev=1`; M2b: vòng chơi đầy đủ |
| M3 · Mạng Firebase | chưa bắt đầu | cần `firebaseConfig` từ nhóm |
| M4 · Màn MC | chưa bắt đầu | |
| M5 · Chế độ một máy | chưa bắt đầu | |
| M6 · Hình ảnh, âm thanh, hiệu năng | chưa bắt đầu | |
| M7 · Kiểm thử thật, bàn giao | chưa bắt đầu | cần nhóm tham gia playtest |

## Nhật ký
- (agent ghi mỗi mốc: ngày, đã làm, còn lại, quyết định mới)

### 2026-12-05 · M0
- **Đã làm:** khung Vite 8 + TypeScript strict (`noUncheckedIndexedAccess`) + ESLint (flat, typescript-eslint, luật riêng cấm DOM/Three/Firebase/`Date.now`/`Math.random` trong `src/engine/`) + Prettier + Vitest + Playwright. Hai entry `index.html`, `host.html` (trang tạm: tiêu đề + 3 luật). `src/engine/balance.ts`, `src/engine/questions.ts` nạp và kiểm schema bằng zod (độ dài đếm theo grapheme). `src/ui/common/strings.vi.ts` đủ bảng chữ `06` mục 7. Font Be Vietnam Pro 400/600/800 (latin + vietnamese) đóng gói, 112 KB. Scripts: `dev`, `build`, `preview`, `typecheck`, `lint`, `format`, `test`, `check`, `test:e2e`, `test:visual`, `sim` (stub → M1), `loadtest` (stub → M7).
- **Kiểm tra:** `npm run check` xanh (7 test, gồm `tests/content.test.ts`); `npm run test:visual` 8/8 (2 trang × 4 độ phân giải: font đã nạp, không tràn chữ, không gọi tài nguyên ngoài, không lỗi console); ảnh ở `tests/visual/__screens__/` (không commit).
- **Còn lại / để ý:** `test:rules` thêm ở M3; workflow GitHub Pages thêm ở M7.
- **Người dùng chốt sau M0 (cùng ngày):** S09 đổi `hypothetical: false` (thực tiễn Việt Nam); S11 thêm tiền tố "Giả định: "; test kiểm hai chiều tiền tố ⇔ `hypothetical`. Tên người chơi theo ADR-12 (`normalizeName`, `tests/names.test.ts`, `docs/08` mục 3). Ký tự `→` thay bằng icon SVG ở M2 (ghi ở `docs/06` mục 7).
- **Quyết định mới:** ADR-9 (`base: './'`), ADR-10 (FontFace `display: block`), ADR-11 (`tsx`), ADR-12 (giới hạn tên).

### 2026-12-05 · M1
- **Đã làm:** thiết kế và phân tích điểm khó ở `docs/m1-design.md` (Claude); Codex (`gpt-6.2-astra`) triển khai theo đó, Claude rà soát và sửa. `src/engine/`: `questions` (hàng đợi seeded, xáo đáp án), `pillars`, `waves`, `reducer` (máy trạng thái phòng, tạm dừng, hiện diện, hành động có dedupe `seq`, báo động, log), `simulate` (identity, K1, K2), `results` (sao, câu sai nhiều nhất, danh hiệu, tổng kết cá nhân, câu nhận xét), `client` (luật đèn, phím thẻ). `tools/sim` (5 chiến lược, `report.md`).
- **Kiểm tra:** `npm run check` xanh, 73 test (mọi ID nhóm B, C, D, F; A04–A07, A09, A10, A14–A16; E09; phân vai n = 1…60; F01 trên 20 ván bot; T-MOVE-01), coverage dòng `src/engine` 98,8% (ngưỡng 90% chạy trong `npm run test`). `npm run sim`: 2 250 ván, 0 lỗi, mọi mục tiêu `botTargets` đạt ở N = 20/30/40, report tái lập được.
- **Chỉnh `balance.json`:** `threadsPerMemberToFill` 14 → 15 (selfish đúng 50% ở N = 20 có 88% ván ≤ 1 sao, cần 90%). Các lần thử trung gian ghi ở `tools/sim/report.md`.
- **Sửa khi rà soát:** máy MC bỏ hành động đến lúc đang tạm dừng nhưng vẫn tiêu `seq` → mất sợi chỉ của người trả lời ngay trước khi dừng. Nay xử lý tại thời gian game đã đóng băng; khóa thẻ lúc tạm dừng là việc của máy người chơi (test D10 sửa theo).
- **Cách hiểu đã chốt:** `docs/m1-design.md` mục 5 (F02; xử lý nhiều mốc trong một tick; giao đúng `impactAt` nằm ngoài cửa sổ chi viện; cách tính mục tiêu bot). Người dùng chốt: K2 cao hơn thực tế cũng dùng câu `cf.k2.tie`.
- **Review M1 của người dùng (cùng ngày):** `stars` 3 sao `minLowest` 70 → 80, 1 sao 25 → 20 (`docs/02` mục 6 cập nhật). selfish đúng 80% đạt 3 sao giảm từ 42–46% còn 8–16% ván; balanced đúng 65% đạt 3 sao 60–66%, vẫn luôn ≥ 2 sao. `tools/sim/report.md` thêm nhịp độ (p10/trung vị/p90 thời điểm trung bình chạm 85), T-MOVE-01, F01, coverage và bảng ID test B/C/D/F, tự sinh khi chạy `npm run sim` (coverage đọc từ `coverage/coverage-summary.json`).
- **Để ý cho playtest (M7):** balanced đúng 80% chạm trung bình 85 ở giây ~145 trên 210; balanced đúng 65% ở giây ~185. Nếu lớp thật chậm hơn bot (đi lại, đọc câu), 3 sao có thể khó; xem lại khi playtest.
- **Quyết định mới:** ADR-13 (reducer sửa state do bên gọi sở hữu).

### 2026-12-05 · M2a (chờ người dùng duyệt hình)
- **Phạm vi:** người dùng chia M2 làm 2 lượt; M2a chỉ phần hình, chưa luật và mạng.
- **Đã làm:** `src/render/` (`scene` camera nghiêng cố định + chất lượng tự động, `world` bản đồ đúng tọa độ `balance.json`, trụ xếp vòng 5% theo `h` + vạch trần vàng theo `cap()` của engine, đèn chung/riêng, cây đá viền ngoài; `character` chibi InstancedMesh, 4 kiểu tóc, 4 tông da, áo màu vai, huy hiệu ngực, hoạt ảnh đứng/chạy/trả lời/cầm chỉ/nắm tay/vẫy; `nameplates`; `effects` mũi tên chỉ hướng). `src/ui/player/` (`controls` WASD/mũi tên, bấm chuột đi tới, chuột phải xoay ±30°; `hud`; `card`; `devPreview`). `ui/common/icons.ts`: huy hiệu vai, biểu tượng 3 lực lượng, icon mũi tên thay `→` (áp cho mọi `data-str` qua `setText`).
- **Xem thử:** `index.html?dev=1` (29 bot hình chạy quanh); `view=overview|closeup`, `card=1` (câu dài nhất) hoặc `q=<id>`, `hint=<khóa>`, `low=1`.
- **Kiểm tra:** `npm run check` xanh (engine không đổi); `npm run test:visual` 32/32 (thêm `tests/visual/scene.spec.ts`: 6 màn × 4 độ phân giải, dò tràn chữ, dò HUD/thẻ đè nhau hoặc ra ngoài màn, câu hỏi ≤ 3 dòng, nút ≥ 64 px, không lỗi console, không tải ngoài). `npm run perf` (Iris Xe, dpr 1,25, bỏ vsync): 1366×768 thường 419 fps / nhẹ 598; 1920×1080 thường 225 / nhẹ 329; toàn cảnh 1920×1080 thường 204 / nhẹ 332. 546 tam giác mỗi nhân vật.
- **Chi tiết nhỏ tự chọn:** góc trên trái HUD hiện tên trụ (đậm) + tên người chơi (nhỏ); gợi ý ẩn khi thẻ câu hỏi mở (cùng vùng giữa dưới); bảng tên cao 22 px, chữ 14 px; chữ mới (tên trụ, câu nhiệm vụ, nhãn thẻ, Đúng/Sai) lấy nguyên văn từ `docs/01`, `docs/06` mục 4.2/4.4, `docs/07` và thêm vào bảng `docs/06` mục 7.
- **Quyết định mới:** ADR-14 (render).
