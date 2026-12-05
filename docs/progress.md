# Tiến độ

| Mốc | Trạng thái | Ghi chú |
|---|---|---|
| Đặc tả | xong | Bộ khởi tạo: concept, luật, luồng, trường hợp, kiến trúc, giao diện, nội dung, kiểm thử |
| M0 · Khung dự án | xong (2026-12-05) | Vite + TS strict + ESLint + Prettier + Vitest + Playwright; font đóng gói; nạp balance/questions có zod |
| M1 · Lõi luật | xong (2026-12-05) | engine thuần + bot cân bằng; coverage 98,8%; bot đạt mọi mục tiêu |
| M2 · Bản một máy với bot | xong (2026-12-05) | `?dev=1`: 1 người + 29 bot qua mạng giả, chơi trọn ván |
| M3 · Mạng Firebase | xong (2026-12-05) | rules 23/23, E2E-01..07 đạt, smoke test project thật đạt |
| M4 · Màn MC | xong (2026-12-05) | máy chiếu đủ pha, điều khiển MC, E2E-01..08, kịch bản docs/09 tự động (`test:runbook`) |
| M5-6 · Dự phòng tối giản + hoàn thiện rút gọn | xong (2026-12-05) | gộp M5 + M6 (người dùng chốt); chế độ trình diễn, âm thanh, bớt chữ, dẫn đường/thông báo, sửa hình |
| M7 · Đòn 3 là kết, nhận diện đòn, mỗi đòn một luật | xong (2026-12-05) | lịch 40/60, 105/125, 175/195 + cảnh kết 8 s; 3 luật đòn; thẻ đòn, hiệu ứng, âm riêng; sim đạt |
| M8 · Kiểm thử thật, bàn giao | chưa bắt đầu | cần nhóm tham gia playtest |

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
- **Người dùng duyệt M2a (cùng ngày):** phong cách đạt; 10 điểm sửa hình làm trong M2b.

### 2026-12-05 · M2b
- **Sửa theo duyệt M2a (ghi ở `docs/06` mục 2.1, 4.3, 4.4):** nhân vật mình có vòng sáng chân + bảng tên viền màu vai vẽ trên cùng; đèn thành đèn lồng có quầng + cột sáng với 4 trạng thái (dùng được, khóa + vòng đếm ngược, vai khác, tắt), đèn chung vàng trắng; bảng tên xếp tránh chồng theo ưu tiên, ẩn khi bị trụ che (`src/render/labels.ts`); thẻ câu hỏi rộng `clamp(760px, 50vw, 960px)`, nền 96%, `text-wrap: balance`, xếp dọc khi đáp án dài nhất > 24 ký tự; huy hiệu đỉnh trụ billboard; icon ống chỉ (viền / tô màu vai + phát sáng); lối đi viền tối, mảng nền khác màu, camera toàn cảnh kéo gần; vòng tay viền mảnh, báo động có vành khuyên tím than nhấp nháy; mũi tên trắng / màu vai / tím than; miệng nhân vật.
- **Vòng chơi:** `src/net/` (`types` interface mạng, `loopback` mạng giả, `hostLoop` vòng máy MC 20 Hz, `localBots` bot là client thật); `src/ui/player/app.ts` (máy người chơi, ADR-16), `overlays.ts` (thẻ vai, màn luật + đếm ngược, tổng kết cá nhân, debrief, chế độ thẻ), `dev.ts` (thay `devPreview.ts`). Gợi ý ngữ cảnh (đèn, khóa, toast từ máy MC, ôn câu sai, kết quả đòn đánh), banner báo động + viền màn hình + "Bạn đang bảo vệ" + tư thế nắm tay, tạm dừng/mất máy MC khóa thẻ và đứng yên (D10), người vào muộn xem toàn cảnh, chế độ thẻ khi không có WebGL hoặc `?nogl=1` (E12). Ký tự `≠` thay bằng icon như `→`.
- **Xem:** `npm run dev` → `http://localhost:5173/?dev=1` (tự bắt đầu sau thẻ vai; `auto=0` để tự điều khiển qua `window.__mtc`, `bots=`, `acc=`, `nogl=1`, `low=1`).
- **Kiểm tra:** `npm run check` xanh (84 test, thêm `tests/loopback.test.ts`, `tests/labels.test.ts`); `npm run test:e2e` (`tests/e2e/play.spec.ts`: trọn ván LOBBY → DEBRIEF, trả lời, giao chỉ, D10, không lỗi console); `npm run test:visual` 52/52 (11 màn × 4 độ phân giải). `npm run perf` (Iris Xe, dpr 1,25, bỏ vsync, giữa ván 30 người): 1366×768 chơi 130 / nhẹ 154, toàn cảnh 174 / 150; 1920×1080 chơi 106 / nhẹ 115, toàn cảnh 91 / 106. Giảm so với M2a (cảnh tĩnh hơn) do ~100 draw call; nút thắt là GPU (30 bảng tên riêng texture, quầng đèn cộng sáng), để tối ưu ở M6 (gộp atlas bảng tên).
- **Chi tiết nhỏ tự chọn:** thẻ vai 4 s (vào muộn 2 s) rồi thu về góc; "Đúng!" hiện 0,6 s; khi báo động mũi tên chỉ trụ bị nhắm gần nhất; banner dùng trạng thái của trụ bị nhắm gần nhất; gợi ý đòn đánh lấy trụ bị tụt nhiều nhất; ưu tiên bảng tên "cùng vai gần" = trong 10 m; bot dừng quanh đèn với độ lệch riêng để không chồng hình; mây đen và vết nứt để M6.
- **Quyết định mới:** ADR-15 (`r` trong gói vị trí), ADR-16 (máy người chơi).
- **Còn lại cho M3:** nối `ClientTransport`/`HostTransport` với Firebase, Security Rules cho `r`.

### 2026-12-05 · Review ảnh M2b
- **Sửa ngay:** dòng 2 banner báo động theo `docs/02` mục 4: "Đang bảo vệ: {x} người · Lá chắn {s}/{r} · Cần thêm {k}", `x` = số người trong vòng (trước đó hiện tên trụ). Hàm dùng chung `src/ui/common/wave.ts` (máy chiếu M4 dùng lại), test `tests/wave-text.test.ts`; sửa `wave.status`, `docs/06`, `docs/03`.
- **ADR-15 được duyệt có điều kiện**, thêm test máy MC bỏ qua `r`.
- **Để M6:** `docs/m6-polish.md` (đèn lồng, nhãn thẻ vai, độ rộng màn luật, màu trụ Thế giới, vùng báo động + mây đen, hiệu năng bảng tên).

### 2026-12-05 · M3
- **Đã làm:** `src/net/firebase.ts` (khởi tạo, đăng nhập ẩn danh, `?emu=1`), `clock.ts` (`serverNow` từ `.info/serverTimeOffset`), `schema.ts` (zod cho mọi dữ liệu đọc từ Firebase), `roomHost.ts` (tạo phòng bằng transaction trên `meta`, tiếp tục phòng, nghe roster/pos/actions, ghi một `update()` mỗi bước, kết thúc phiên), `roomClient.ts` (vào phòng, pos, hành động khóa 9 số, nghe state/pstate/results/pos + roster, phát hiện tab khác). `hostLoop.ts`: lô ghi `HostBatch`, snapshot/khôi phục (`snapshotOf`, `restoreState`, `recoverFrom`), mất/nối mạng (`offline`/`online`). Máy người chơi: `seq` lưu `localStorage`, tiếp từ `max(local, lastSeq)`; phân biệt MC tạm dừng (đứng yên, khóa thẻ) với máy MC vắng (đi được, đèn tắt, "Đang chờ máy MC…"); tab cũ dừng (A12). Màn vào phòng `src/ui/player/join.ts` (A01, A03, A04, tên cấm, "Đang xếp vai…" sau 5 s, tự vào lại). Trang MC tối thiểu `src/ui/host/host.ts` (Tạo phòng / Tiếp tục phòng, mã, số người, Chốt luật mờ khi thiếu người, Tạm dừng/Tiếp tục, Tiếp, Ván mới, Kết thúc phiên); màn máy chiếu đầy đủ để M4. `firebase/database.rules.json` viết lại theo docs/05 mục 3.
- **Kiểm tra:** `npm run check` xanh; `npm run test:rules` 23/23 (`tests/rules/rules.test.ts`); `npm run test:e2e` 8/8 (`tests/e2e/net.spec.ts` E2E-01..07 trên emulator + `play.spec.ts`), chạy lặp 2 lần: 16/16; `npm run test:visual` (trang vào phòng + MC mới).
- **Hoàn tất (cùng ngày):** người dùng deploy rules (`firebase deploy --only database --project mat-tran-chung`). Smoke test project thật `npx tsx tools/smoke/real.ts` (cần `npm run dev`): MC `host.html?dev=1` (chế độ thử bỏ điều kiện số người, docs/03) + 2 người chơi, nhận vai, RULES → PLAY, không lỗi console, "Kết thúc phiên" xóa phòng (người mới vào thấy "Không tìm thấy phòng"). 7/7 bước đạt. docs/05 mục 3, 5, 6 cập nhật theo code (dạng `state`, chuỗi JSON, `pstate.name`/`rejected`).
- **Để M4 (người dùng chốt):** "Đang gửi…" sau 2 s; tên người khác hiển thị theo tên đã khử trùng.
- **Lệch docs/05:** ghi trong báo cáo M3 cho người dùng (dạng `state`, chuỗi JSON, `ctrl` để M4, "Đang gửi…").
- **Quyết định mới:** ADR-17 (lưu dữ liệu), ADR-18 (emulator), ADR-19 (màn vào phòng).

### 2026-12-05 · Điều chỉnh sau chơi thử nội bộ (trước M4)
- **Luật (người dùng chốt):** báo động gom cả lớp: `requiredFrac` đợt 1–2 = 0,8, đợt 3 = 0,2 mỗi trụ; `minRequired` = 1; trần tổng `floor(maxTotalRequiredFrac × N)` với `maxTotalRequiredFrac` = 0,9, vượt thì chia đều, tối thiểu 1 mỗi trụ (`waves.requiredFor` nhận thêm số trụ mục tiêu). Cửa sổ cảnh báo 20 s (`impactAt` 60/120/180). Đèn riêng cách tâm trụ 12 m (đèn chung giữ trong quảng trường); T-MOVE-01 6,09 s. Test D07 cho N = 3, 5, 20, 30, 40 ở đợt 1 và 3.
- **Bot:** `balanced`/`noDanToc` (sim) và bot cục bộ `?dev=1`: khoảng 85% ra vòng (`humanModel.alarmGuardShare`), chia theo `required` (`waves.pickGuardTarget`), đang mở thẻ thì trả lời xong mới đi. `npm run sim`: `threadsPerMemberToFill` 15 → 14, mọi `botTargets` đạt, 0 lỗi; nhật ký ở `tools/sim/report.md`.
- **Docs:** `02` mục 4.3/4.6, `03` (máy trạng thái MC mới: "Hiện luật", "Bắt đầu" + đếm ngược, "Tiếp" từng bước RESULTS; dòng thời gian), `04` D07/A14, `06` (mục 4.7 dẫn đường, dự báo, thông báo 3 cấp, sợi chỉ; 3 chữ mới cho M6), `09`, `01`, `08`; `m6-polish.md` thêm mục ưu tiên cao nhất A–E. Luồng MC mới triển khai ở M4.

### 2026-12-05 · M4
- **Phần 0:** "Đang gửi…" khi hành động chưa được máy MC xác nhận sau 2 s (`hud.setSending`); tên người khác lấy từ nhánh `names` do máy MC ghi (tên đã khử trùng/đổi), không từ `roster` (ADR-21).
- **Phần 1:** chạy lại `npm run sim` sau các thay đổi luồng (`startPlay`, đếm ngược): kết quả không đổi so với lần trước M4 (`threadsPerMemberToFill` = 14, mọi `botTargets` đạt).
- **Phần 2 · Engine:** `startPlay` + đếm ngược trong RULES (`countdownT`, dừng được), RESULTS 4 bước (`step`, `next`/`prev`, `timing.resultsStepSec`), `rename` (A08), `hideNames` (giữ qua Ván mới), `moveOne` (MC chuyển người mới vào nhất của trụ đông nhất sang trụ trống; event `move`, `simulate` phát lại đúng). `balance.json` thêm `resultsStepSec`, `emptyPillarWarnSec`, `tickerLineSec`, `endConfirmSec`.
- **Máy chiếu** (`src/ui/host/projector.ts`, `scene3d.ts`, ADR-20): LOBBY (link ngắn MC nhập, mã, QR, số người, 4 cột tên, bấm tên để đổi), RULES (luật + đếm ngược + đồng hồ gợi ý), PLAY (đồng hồ, cột trụ có vạch trần, bảng báo động, dải sự kiện, cảnh báo trụ trống + "Chuyển 1 người", lớp phủ tạm dừng), RESULTS 4 bước (sao + vòng tay; biểu đồ phản thực + giả định; câu hay sai; danh hiệu), DEBRIEF. Nút MC theo pha; "Kết thúc sớm" bấm 2 lần trong `endConfirmSec`; cảnh báo tab ẩn. `?local=1&bots=N` xem thử không Firebase; `?nogl=1` cho E2E.
- **Kiểm tra:** `npm run check` xanh (99 test); `test:rules` 23/23 (nhánh `ctrl` → `names`); `test:e2e` 9/9 chạy 2 lần liền (thêm E2E-08: tạm dừng dời mốc, kết thúc sớm 2 bước); `test:visual` 88/88 (máy chiếu 9 màn × 4 độ phân giải, dò tràn/đè); `test:runbook` đạt: trọn docs/09 với 4 người chơi trình duyệt + 24 bot Node trên emulator (ADR-22).
- **Review Codex (đã sửa):** chỗ nhân vật máy chiếu của người rời phòng được ẩn và dùng lại; người bị chuyển trụ đang mở thẻ thì thẻ đóng; tên chính thức đổi cập nhật bảng tên ngay (không chờ gói pos mới); snapshot của bản cũ thiếu `countdownT/step/hideNames` được bổ sung (test E03); bấm "Ẩn tên" xóa ngay dải sự kiện đang có tên.
- **Test ổn định:** E2E-02 dịch người chơi ra xa trụ trước khi nhận sợi chỉ (điểm xuất hiện có thể nằm trong bán kính giao); E2E-04 so giờ game với snapshot đã được máy chủ xác nhận và với giờ thật kể từ lúc bấm "Tiếp tục phòng" (ADR-23).
- **Còn lại:** smoke test project thật với script mới (`tools/smoke/real.ts`) chờ người dùng đồng ý chạy. Ghi chú hình ảnh cho M6 ở `docs/m6-polish.md`.
- **Quyết định mới:** ADR-20..23.

### 2026-12-05 · M5-6 (gộp M5 tối giản + M6 rút gọn, người dùng chốt)
- **Kế hoạch:** docs/10 gộp M5 + M6 thành M5-6; docs/08 mục 6 (load test) bỏ, thay bằng tổng duyệt mục 8; mục 7 thành "Dự phòng không mạng"; docs/03 mục 6 đánh dấu đã thay.
- **Dự phòng:** nút "Chế độ trình diễn (không mạng)" trên `host.html` (ADR-25); docs/09 mục Xử lý sự cố + giả định phản thực chuyển sang lời MC.
- **Âm thanh** (ADR-24): bảng ở docs/06 mục 8.
- **Bớt chữ:** banner báo động mới (laptop + máy chiếu, ADR-26); RESULTS bước 2 chỉ tiêu đề + biểu đồ + chú thích + sao + một câu `cf.k1.*` (rút còn ≤ 12 chữ); bước 3 bỏ dòng giải thích.
- **Hình:** dẫn đường khi báo động (cột sáng tím, vệt trên đất, mũi tên mép màn hình + khoảng cách, bản đồ nhỏ nhấp nháy; máy chiếu: mũi tên lớn + "Cần thêm {k} người"), dự báo mục tiêu, "Trụ Dân tộc cần lên!", thông báo 3 cấp, sợi chỉ to + lơ lửng trên đầu + quầng + vệt khi chạy, bay xoắn vào trụ + chớp + trụ nảy, đèn lồng thân kem sáng + cột sáng ngắn + vòng chân nhấp nháy, nhãn dưới 3 icon thẻ vai, màn luật rộng 920 px không rớt dòng, trụ Thế giới bù tự phát sáng, vùng báo động tô trong suốt + viền nhấp nháy.
- **Bỏ:** atlas bảng tên, chi tiết mặt, 4 ô mã phòng, nền 3D màn vào phòng, mây đen, script load test 40 bot.
- **Test mới:** `tests/notices.test.ts`, `wave-text.test.ts` viết lại, E2E chế độ trình diễn chặn request ngoài; ảnh `scene-carry`, `scene-alarm-guide`, `projector-alarm-all`.

### 2026-12-05 · M7 (người dùng thêm: đòn 3 là kết, nhận diện đòn, mỗi đòn một luật)
- **C · Lịch + cảnh kết:** `waves` 40/60, 105/125, 175/195; `timing.endSceneSec` = 8, `playSec` 210 → 203 (schema bắt buộc `playSec = impactAt đòn cuối + endSceneSec`, các đợt không chồng nhau); máy MC bỏ qua hành động từ đòn cuối (`lastImpactAt`). Đồng hồ laptop + máy chiếu đếm tới đòn cuối; cảnh kết "Mặt trận đứng vững!", camera kéo lên, sợi chỉ đỏ nối các trụ rực sáng, tối theo số trụ bị trúng.
- **B · Luật** (`02` mục 4.7, ADR-27): `waves[].rule` = `divide` / `pairs` / `surge`, tham số `waveRules`. Engine: `divideCheck` (hệ số `unity`), `pairLinks`, `surgeNeed` + event `wave_surge`; `required` theo từng trụ; `ImpactHit.unity`; `simulate` tái lập cả ba luật (F01 chạy thêm bot balanced). State công khai: `wave.focus`, `status[].{counted, required, closed, roles}` (docs/05).
- **Bot:** balanced/noDanToc chọn người ra vòng theo từng vai (`pickGuards`, round(0,85 × vai)), xếp chỗ xen kẽ vai quanh vòng (`interleaveSlots`), người thừa chạy sang trụ bị dồn (`shiftToFocus`); selfish không ra vòng. Sim: `threadsPerMemberToFill` 14 → 13, mọi `botTargets` đạt (`tools/sim/report.md`).
- **A · Nhận diện đòn** (`06` mục 4.8, ADR-28/29): icon + màu + `audio.waveAlarm` riêng; `WaveCard` (máy chiếu dải ngang `waveCardSec` 2,5 s + camera lướt tới trụ; laptop `waveCardLaptopSec` 2 s); `src/render/waveFx.ts`: mũi đâm, vòng nứt 4 mảnh màu vai, khói + sợi chỉ cặp, trời đỏ (`Stage.setMood`), rung màn (`Stage.shake`), khiên vàng + tia (chặn được), mảnh vỡ + "−{dmg}" (bị trúng). Banner: 4 ô vai (đợt 1), "{c}/{x} người đứng cạnh vai khác" (đợt 2), "Đòn dồn vào trụ {X} — chi viện!" + mũi tên (đợt 3).
- **Tồn đã làm:** nhãn "Giả định" trên biểu đồ RESULTS bước 2; mũi tên trên trụ máy chiếu luôn hiện, bảng báo động hẹp 540 px, đợt 3 bỏ dòng nhỏ. S09/S11 và docs/05 đã đúng từ trước (docs/05 cập nhật thêm `wave`). Laptop chỉ báo kết quả đòn vừa xảy ra (< 2 s), không báo lại đòn cũ khi vào lại.
- **Test mới:** D11–D14 (`mechanics`, `reducer`), `wave-text` (thiếu vai); ảnh 1366×768: `projector-card-1/2/3`, `-blocked`, `-hit`, `-pairs`, `-surge`, `-end`; `scene-wave-card`, `-pairs`, `-surge`, `-end`.
- **Quyết định mới:** ADR-27..29. Lộ trình: mốc kiểm thử thật đổi thành M8.
