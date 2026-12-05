# AGENTS.md · Mặt Trận Chung

Hướng dẫn cho coding agent (Claude Code và các agent khác) khi làm việc trong repo này.

## 1. Dự án là gì
Minigame hợp tác nhiều người chơi, 3D low-poly, chạy trên laptop, dùng trong bài thuyết trình môn Tư tưởng Hồ Chí Minh (Chương V, đoàn kết quốc tế). 30–40 sinh viên vào cùng một phòng bằng mã 4 số, mỗi người điều khiển một nhân vật, cùng dựng 4 trụ mặt trận trong khoảng 3 phút 20 giây. Máy chiếu của MC là máy tính luật.

## 2. Đọc theo thứ tự trước khi viết code
1. `docs/01-concept.md`: concept đã chốt.
2. `docs/02-game-rules.md`: luật và công thức chính xác.
3. `docs/03-flows-and-states.md`: máy trạng thái, luồng người chơi và MC.
4. `docs/04-edge-cases.md`: mọi trường hợp phải xử lý (mỗi dòng là một test).
5. `docs/05-architecture.md`: kiến trúc, dữ liệu Firebase, đồng bộ, khôi phục.
6. `docs/06-ui-ux.md`: giao diện, bảng chữ, kiểm tra giao diện.
7. `docs/07-content.md` + `content/questions.json`: nội dung ôn tập.
8. `docs/08-test-plan.md`: tiêu chí bàn giao.
9. `docs/10-roadmap.md`: thứ tự triển khai M0 → M7.

**Thứ tự ưu tiên khi tài liệu mâu thuẫn:** `config/balance.json` > `docs/02` > `docs/04` > `docs/05` > `docs/06` > `docs/03` > `docs/01`. Gặp mâu thuẫn thì **dừng và hỏi người dùng**, không tự chọn.

## 3. Quy tắc không được vi phạm
- **Không mở rộng phạm vi.** Không thêm cơ chế gameplay, vai, loại câu hỏi, chế độ chơi ngoài tài liệu. Không hỗ trợ điện thoại.
- **Không đổi luật hoặc nội dung câu hỏi** khi chưa hỏi người dùng. Được phép đổi **giá trị** trong `config/balance.json` khi cân bằng bằng bot, và phải ghi lý do vào `tools/sim/report.md`.
- **Mọi con số từ `config/balance.json`.** Không hardcode thời gian, ngưỡng, sát thương, tốc độ.
- **Mọi chữ hiển thị từ `src/ui/common/strings.vi.ts`** theo bảng ở `docs/06` mục 7. Tiếng Việt có dấu đầy đủ.
- **Lõi luật `src/engine/` là hàm thuần:** không import DOM, Three.js, Firebase; không dùng `Date.now()` hay `Math.random()` (thời gian và RNG truyền vào).
- **Máy MC là nguồn sự thật.** Máy người chơi không bao giờ tự quyết định điểm, độ cao trụ, lá chắn.
- **Thời gian dùng giờ máy chủ Firebase** (`serverNow()`), không dùng `Date.now()` thô cho mốc game.
- **Hành động người chơi bất biến và có `seq`**; máy MC xử lý đúng một lần.
- **Không tải tài nguyên ngoài lúc chạy** (không Google Fonts, không CDN). Font Be Vietnam Pro đóng gói qua `@fontsource/be-vietnam-pro`.
- **Không nới Security Rules** để "cho chạy được". Sửa code cho đúng rules.
- **Không commit bí mật.** Cấu hình web Firebase là công khai, được commit; không bao giờ commit service account, token CI.

## 4. Cách làm việc
- Làm **một mốc** trong `docs/10-roadmap.md` mỗi lần. Đầu mốc: tóm tắt kế hoạch ngắn. Cuối mốc: `npm run check` xanh, cập nhật `docs/progress.md`, commit với message rõ ràng.
- Quyết định kỹ thuật mới (thư viện, cấu trúc) ghi vào `docs/decisions.md` dạng ADR ngắn: bối cảnh, quyết định, hệ quả.
- Viết test **trước hoặc cùng lúc** với logic engine; tên test mang ID trong `docs/04` (ví dụ `it('C05 trụ Dân tộc bị đánh tụt không kéo trụ quốc tế xuống', ...)`).
- Sau khi sửa giao diện: chạy kiểm tra giao diện (`npm run test:visual`) và xem ảnh chụp ở 1366×768 và 1920×1080.
- Lệnh chạy trên **Windows + PowerShell**: script npm phải chạy được trên Windows (không dùng cú pháp chỉ có ở bash; dùng `cross-env`, `rimraf` nếu cần).

## 5. Lệnh
| Lệnh | Việc |
|---|---|
| `npm run dev` | chạy local (`/` người chơi, `/host.html` MC) |
| `npm run check` | typecheck + lint + unit test |
| `npm run test` | Vitest |
| `npm run test:rules` | test Security Rules (cần emulator) |
| `npm run test:e2e` | Playwright E2E (cần emulator) |
| `npm run test:visual` | chụp màn hình 4 độ phân giải + dò tràn/đè |
| `npm run sim` | bot cân bằng → `tools/sim/report.md` |
| `npm run loadtest -- --room 1234 --bots 40` | load test Firebase thật |
| `npm run build` | build `dist/` cho GitHub Pages |

## 6. Quy ước code
- TypeScript `strict`, không `any` (dùng `unknown` + kiểm tra). Kiểm schema dữ liệu ngoài bằng `zod`.
- Tên biến/hàm tiếng Anh; chữ hiển thị tiếng Việt trong `strings.vi.ts`; comment ngắn, ưu tiên giải thích **vì sao**.
- Mã vai cố định: `dan_toc`, `dong_duong`, `a_phi`, `the_gioi`. Mã pha: `LOBBY`, `RULES`, `PLAY`, `RESULTS`, `DEBRIEF`.
- Module nhỏ, một trách nhiệm. Không tạo lớp trừu tượng khi chưa có hai chỗ dùng.
- Three.js: dùng chung geometry/material; giải phóng (`dispose`) khi xóa đối tượng; không tạo object mới trong vòng lặp khung hình.

## 7. Định nghĩa hoàn thành
Một mốc chỉ xong khi đạt mục "Xong khi" trong `docs/10-roadmap.md`. Bàn giao cuối chỉ khi mọi mục "Bắt buộc" trong `docs/08-test-plan.md` đạt và được ghi trong `docs/test-report.md`.
