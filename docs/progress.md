# Tiến độ

| Mốc | Trạng thái | Ghi chú |
|---|---|---|
| Đặc tả | xong | Bộ khởi tạo: concept, luật, luồng, trường hợp, kiến trúc, giao diện, nội dung, kiểm thử |
| M0 · Khung dự án | xong (2026-12-05) | Vite + TS strict + ESLint + Prettier + Vitest + Playwright; font đóng gói; nạp balance/questions có zod |
| M1 · Lõi luật | chưa bắt đầu | |
| M2 · Bản một máy với bot | chưa bắt đầu | |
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
- **Còn lại / để ý:**
  - S09, S11 có `hypothetical: true` nhưng câu không bắt đầu bằng "Giả định:" (`07` mục 3 quy tắc 1). Chưa sửa nội dung, chờ nhóm quyết; schema hiện chỉ kiểm chiều "có tiền tố ⇒ hypothetical".
  - Ký tự `→` trong `rules.1`, `rules.3`, `wave.banner` không có trong Be Vietnam Pro → M2 thay bằng biểu tượng.
  - M3: rules kiểm `name.length <= 32` (đơn vị UTF-16) trong khi `08` mục 3 ghi "name > 16 ký tự bị từ chối". Cần thống nhất trước khi viết test rules.
  - `test:rules` thêm ở M3; workflow GitHub Pages thêm ở M7.
- **Quyết định mới:** ADR-9 (`base: './'`), ADR-10 (FontFace `display: block`), ADR-11 (`tsx`).
