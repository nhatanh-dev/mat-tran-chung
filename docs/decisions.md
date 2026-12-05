# Quyết định kỹ thuật (ADR)

Các ADR-1 đến ADR-8 nằm ở `docs/05-architecture.md` mục 1. Quyết định mới phát sinh khi triển khai ghi tiếp bên dưới theo mẫu.

## ADR-9 · Vite `base: './'` thay cho `/{tên-repo}/`
- **Bối cảnh:** `05` mục 9 đặt `base` = `/{tên-repo}/`, nhưng tên repo GitHub chưa chốt.
- **Quyết định:** dùng đường dẫn tương đối `./`. Hai trang `index.html`, `host.html` nằm cùng cấp nên tài nguyên luôn đúng.
- **Hệ quả:** chạy được ở mọi đường dẫn (GitHub Pages, `vite preview`, thư mục local) mà không cần sửa cấu hình khi đổi tên repo.

## ADR-10 · Tự đăng ký `FontFace` thay vì import CSS của fontsource
- **Bối cảnh:** `06` mục 3 yêu cầu `font-display: block`; CSS của `@fontsource/be-vietnam-pro` dùng `swap`.
- **Quyết định:** `src/ui/common/fonts.ts` import 6 file woff2 (latin + vietnamese × 400/600/800) và tạo `FontFace` với `display: 'block'`, gọi `load()` rồi chờ `document.fonts.ready`. `<body>` ẩn tới khi có lớp `fonts-ready`.
- **Hệ quả:** tổng font 112 KB (< 150 KB). Khi nâng phiên bản fontsource phải chép lại `unicode-range` từ CSS của gói. Ký tự `→` (U+2192) không có trong font nên rơi về font hệ thống; ở M2 thay bằng biểu tượng SVG.

## ADR-11 · `tsx` cho script Node (`sim`, `loadtest`)
- **Bối cảnh:** engine import JSON và dùng import không đuôi file (kiểu bundler), Node thuần không chạy trực tiếp được.
- **Quyết định:** chạy `tools/*` bằng `tsx`.
- **Hệ quả:** bot và load test dùng chung code engine mà không cần bước build riêng.

## ADR-12 · Giới hạn tên: 16 ký tự hiển thị ở client/host, 32 đơn vị UTF-16 ở Security Rules
- **Bối cảnh:** rules kiểm `name.length <= 32` (đơn vị UTF-16), còn luật game là 16 ký tự hiển thị (grapheme). Rules không đếm được grapheme.
- **Quyết định:** `normalizeName` trong `src/engine/text.ts` (dùng chung): chuẩn hóa NFC, bỏ khoảng trắng hai đầu, cắt ở `roles.nameMaxGraphemes` (16) và không vượt `roles.nameMaxCodeUnits` (32, khóa mới trong `balance.json`, khớp rules). Client gọi khi gõ; host gọi lại khi nhận roster và dùng kết quả. Security Rules giữ `<= 32` làm lưới an toàn. `docs/08` mục 3 sửa cho khớp.
- **Hệ quả:** tên tiếng Việt 16 ký tự (NFC, mỗi ký tự 1 đơn vị) luôn qua rules; tên toàn emoji ghép có thể bị cắt dưới 16 ký tự để không bị rules từ chối. Nếu đổi 32 ở rules thì đổi cả `nameMaxCodeUnits`.

## ADR-13 · Reducer cập nhật trạng thái do bên gọi sở hữu

- Bối cảnh: máy MC xử lý vị trí liên tục và bộ bot chạy 2.250 ván trên cùng lõi luật.
- Quyết định: `hostReduce` sửa trực tiếp state của bên gọi và trả các sự kiện mới. Thời gian và cấu hình được truyền vào; engine không đọc đồng hồ hay tài nguyên ngoài.
- Hệ quả: tránh sao chép toàn bộ ván trên mỗi input. Bên gọi phải tạo state riêng cho từng ván và sao chép khi cần giữ snapshot.

## ADR-14 · Render: Three.js, nhân vật dựng bằng InstancedMesh theo bộ phận

- Bối cảnh: 30–40 nhân vật chibi hoạt ảnh trên laptop GPU tích hợp; docs/05 mục 8 yêu cầu ≤ 600 tam giác mỗi nhân vật và dùng chung geometry/material.
- Quyết định: `three` 0.187. Mỗi bộ phận (chân, mình, tay, bàn tay, đầu, mắt, 4 kiểu tóc, 4 huy hiệu, sợi chỉ, bóng) là một `InstancedMesh` dùng chung cho mọi nhân vật; màu vai/da/tóc qua `instanceColor`; hoạt ảnh tính ma trận bộ phận mỗi khung hình bằng ma trận tạm dùng lại (không skeleton, không tạo object trong vòng lặp). Bảng tên là sprite `sizeAttenuation: false` (cao 22 px cố định), texture canvas cache theo tên. Huy hiệu vai định nghĩa một lần bằng đa giác (`ui/common/icons.ts`) cho cả SVG trên HUD và hình 3D. Chế độ nhẹ = `lowModeDpr` + ẩn cây đá trang trí; tự bật khi fps < `lowFpsThreshold` suốt `lowFpsWindowSec`.
- Hệ quả: khoảng 20 draw call cho cả đám đông, 546 tam giác mỗi nhân vật. Kích thước hình (trụ 100% cao 7 m, nhân vật cao ~1,4 m) là hằng số trong `render/`, không phải số luật nên không nằm trong `balance.json`. Three.js chỉ nạp khi vào cảnh (import động), bundle cảnh ≈ 189 KB gzip.

## ADR-15 · Gói vị trí mang thêm vai (`r`)

- Bối cảnh: máy người chơi phải tô màu áo theo vai cho người khác, nhưng `docs/05` không có nhánh công khai nào cho biết vai từng người (`pstate/{uid}` chỉ chủ nhân đọc được).
- Quyết định: thêm trường tùy chọn `r` (mã vai) vào `pos/{uid}`. Chỉ dùng để hiển thị; máy MC không đọc, vai thật vẫn do máy MC gán trong `pstate`. `docs/05` mục 3 cập nhật.
- Người dùng đồng ý (2026-12-05) với điều kiện: máy MC chỉ dùng vai trong `pstate` (do máy MC gán) cho mọi tính toán. Test `ADR-15 …` trong `tests/loopback.test.ts` khai `r` sai rồi giao vào trụ của vai giả: vai, trụ và số thành viên không đổi.
- Hệ quả: thêm khoảng 15 byte mỗi gói vị trí. Người sửa code để gửi sai `r` chỉ đổi màu áo của mình trên máy người khác, không đổi điểm. Security Rules ở M3 phải cho phép trường này (chỉ nhận 4 mã vai).

## ADR-16 · Máy người chơi: `PlayerApp` không phụ thuộc kiểu mạng, hiển thị lạc quan, kích hoạt theo cạnh

- Bối cảnh: M2 chạy với mạng giả trong bộ nhớ, M3 thay bằng Firebase; độ trễ mạng không được làm thẻ câu hỏi hay sợi chỉ "giật".
- Quyết định: `src/ui/player/app.ts` chỉ biết interface `ClientTransport` (`src/net/types.ts`); `Loopback` và (M3) Firebase cùng cài. Trạng thái cầm chỉ hiển thị lạc quan tới khi `pstate.lastSeq` bắt kịp `seq` đã gửi, rồi theo máy MC. Đèn và giao sợi chỉ kích hoạt khi **bước vào** vùng (không lặp mỗi khung hình); đứng lại trong đèn sau khi trả lời thì hết khóa sẽ tự mở câu mới, còn bấm Esc thì phải bước ra rồi vào lại. Gửi vị trí ngay trước mỗi hành động để máy MC kiểm khoảng cách đúng. Người khác được nội suy giữa hai gói ở thời điểm `serverNow − interpolationDelayMs`. Bot cục bộ (`src/net/localBots.ts`) là client thật của mạng giả, chỉ thấy những gì máy người chơi thấy.
- Hệ quả: `?dev=1` chạy trọn ván 1 người + 29 bot trên một trang; `window.__mtc` (chỉ ở `?dev=1`) cho test tua giờ máy chủ, mở thẻ, dịch chuyển. Thứ tự nhận vị trí và hành động ở máy MC giữ đúng docs/05 mục 5 (vị trí trước, rồi hành động theo `(uid, seq)`).
