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

## ADR-17 · Lưu dữ liệu Firebase: log, kết quả, snapshot dạng chuỗi JSON; đọc qua zod có mặc định

- Bối cảnh: Realtime Database bỏ mất khóa có giá trị `null`, `{}` và `[]`, và đổi mảng thành đối tượng. Trạng thái engine có nhiều trường như vậy (`pausedAt: null`, `answered: {}`, `support` toàn 0…).
- Quyết định: `state` và `pstate` lưu dạng đối tượng (máy khách nghe từng nhánh), đọc bằng schema zod có mặc định cho trường có thể bị bỏ (`src/net/schema.ts`). `log/{seq6}`, `results.json`, `snapshot.json` lưu chuỗi JSON (máy khách không cần đọc từng trường bên trong). Mỗi bước máy MC ghi **một** `update()` nhiều đường dẫn; snapshot luôn đi kèm khi `pstate` đổi (docs/05 mục 6.5). `pstate` có thêm `name` (tên sau khi khử trùng) và `rejected: 'full' | 'name'` để màn vào phòng báo lỗi A03/tên cấm.
- Hệ quả: một bản ghi log ~150 byte thay vì cây con; Security Rules không kiểm nội dung các nhánh chỉ MC ghi. Đọc dữ liệu ngoài luôn qua zod (AGENTS.md mục 6).

## ADR-18 · Test mạng bằng Firebase Emulator, project `demo-mtc`

- Bối cảnh: người dùng yêu cầu test rules và E2E không bao giờ ghi vào project thật.
- Quyết định: `?emu=1` cho trang dùng emulator (auth 9099, database 9000) với project `demo-mtc` (tiền tố `demo-` = project không có thật, mọi gọi ra dịch vụ thật đều lỗi). `npm run test:rules` và `npm run test:e2e` tự bật emulator qua `tools/emu/run.ts` (`firebase emulators:exec`), tự tìm Java (PATH → `JAVA_HOME` → JBR của Android Studio → thư mục Adoptium/Java/Microsoft). Móc test `window.__host`, `window.__player` chỉ gắn khi `?emu=1`. Trang không kết nối Firebase tới khi người dùng bấm nút (hoặc có phòng/tên đã lưu), nên `npm run test:visual` không chạm mạng.
- Hệ quả: cần Java 21+ cho firebase-tools 15. Test E2E tua giờ bằng `__host.advance(sec)` (dời `phaseStartAt`), nên khi tua xa phải chờ một nhịp `snapshotEverySec` trước khi tải lại máy MC.

## ADR-19 · Màn vào phòng nhớ mã + tên, tự vào lại

- Bối cảnh: A11, E01 yêu cầu tải lại trang thì vào lại đúng vai; bắt người chơi gõ lại tên giữa ván làm mất thời gian.
- Quyết định: lưu `{code, name}` của lần vào thành công ở `localStorage` (`mtc_player`); mở trang mà `roster/{uid}` của phòng đã lưu còn tồn tại thì tự vào lại. Tên cấm kiểm ngay ở máy người chơi bằng cùng danh sách `config/blocked-names.txt` (máy MC vẫn kiểm lại). Ô mã phòng là một ô 4 số chữ lớn (docs/06 mục 4.1 ghi "4 ô số"; tách 4 ô và nền cảnh 3D mờ để M6, `docs/m6-polish.md`).
- Hệ quả: mở link `?room=` khác mã đã lưu thì không tự vào. Đổi tên sau khi bị từ chối ghi lại `roster` cùng uid; máy MC xét lại.

## ADR-20 · Màn máy chiếu: khung DOM 1920×1080 co giãn + cảnh 3D riêng

- Bối cảnh: máy chiếu của lớp có thể là 1280×720 đến 1920×1080; chữ phải đọc được từ cuối lớp và không được đè nhau (docs/06 mục 5, 10).
- Quyết định: `src/ui/host/projector.ts` vẽ khung DOM thiết kế ở 1920×1080, co giãn bằng biến CSS `--k`; cảnh 3D (`scene3d.ts`, dùng chung mô hình nhân vật/trụ của máy người chơi) nằm sau khung, đọc vị trí từ `HostLoop.seen`. DOM chỉ dựng lại khi đổi `ván:pha:bước`; mỗi khung hình chỉ gán chữ khi chữ đổi. Cờ URL: `?local=1&bots=N` (máy MC + bot trên mạng giả, không Firebase, để chụp ảnh duyệt và `test:visual`), `?nogl=1` (bỏ 3D, cho E2E nhẹ máy). QR vẽ bằng `uqr` (SVG, ~6 KB, không tải ngoài). Link ngắn MC nhập một lần, lưu `localStorage` `mtc_short_link`.
- Hệ quả: mọi kích thước màn có cùng bố cục; `tests/visual/projector.spec.ts` chụp 9 màn × 4 độ phân giải và dò tràn/đè.

## ADR-21 · Nhánh `names` thay cho `ctrl`

- Bối cảnh: M4 Phần 0 mục 6: người chơi phải thấy tên đã khử trùng (và tên MC đổi, A08), không phải tên tự gõ trong `roster`. docs/05 cũ dự kiến `ctrl {hideNames, renamed}`.
- Quyết định: `hideNames` nằm trong `state` (máy người chơi cần cùng lúc với pha); máy MC ghi `names: {uid: name}` khi danh sách tên đổi (so chuỗi JSON). `RoomClient` ưu tiên tên trong `names`; người chưa có trong `names` mới lấy tên `roster`. Không đổi Security Rules (máy MC đã có quyền ghi mọi nhánh của phòng).
- Hệ quả: tên đổi tới máy khác trong ≤ 1 nhịp `heartbeatSec`. Test rules đổi `ctrl` → `names`.

## ADR-22 · Kịch bản MC tự động (`npm run test:runbook`) với bot Node

- Bối cảnh: M4 "Xong khi" yêu cầu chạy trọn docs/09 với 4 người chơi + bot; bot trong trình duyệt tốn tài nguyên.
- Quyết định: `tools/loadtest/clients.ts` tạo mỗi bot một Firebase app + đăng nhập ẩn danh riêng trong Node, dùng lại `RoomClient` + `LocalBots`. Project Playwright `runbook` (`tests/runbook/`) chạy trên emulator, máy chiếu có 3D, tua giờ game bằng `advance`. Engine import JSON bằng `with { type: 'json' }` để chạy được dưới Node ESM. `RoomHost` có cờ `closed` để không ghi sau "Kết thúc phiên" (tránh PERMISSION_DENIED khi phòng đã xóa).
- Hệ quả: `test:runbook` mất ~3 phút; ảnh ở `tests/runbook/__screens__/` (không commit). `tools/loadtest/clients.ts` dùng lại cho load test M5.

## ADR-23 · Khôi phục máy MC: dựng màn máy chiếu trước khi tính thời gian vắng

- Bối cảnh: E2E-04 cho thấy dựng WebGL (~1 s) sau `recoverFrom` làm giờ game nhảy; dưới tải song song, bản ghi chưa được máy chủ xác nhận bị mất khi tải lại.
- Quyết định: `host.ts` dựng `Projector` trước `recoverFrom(savedAt)`. Test E2E-04 so với giờ game trong snapshot đã được xác nhận (`RoomHost.acked`), không với giờ đọc lúc trước khi tải lại.
- Hệ quả: lệch giờ sau khôi phục chỉ còn khoảng thời gian thật mất mạng; test không còn phụ thuộc độ trễ ghi.

## ADR-24 · Âm thanh tổng hợp WebAudio, mở khóa ở thao tác đầu tiên

- Bối cảnh: docs/06 mục 8 cần âm cho máy chiếu và laptop, không tải file ngoài; trình duyệt chặn phát âm trước thao tác của người dùng.
- Quyết định: `src/ui/common/audio.ts` (port `reference/audio.js`) tạo `AudioContext` ở `pointerdown`/`keydown` đầu tiên (`armAudio`); máy chiếu âm lượng 0,6, laptop 0,3; tắt âm lưu `localStorage` `mtc_mute`, phím M (cả hai) + nút trên HUD laptop. Âm phát theo thay đổi trạng thái (đếm ngược, đợt báo động, giây còn lại, `wave_impact`, bước tổng kết), không phát lại sự kiện cũ khi mở lại trang (lọc theo `t`).
- Hệ quả: không có âm trước lần bấm đầu tiên (máy chiếu: "Tạo phòng"; laptop: "Vào chơi"). Nhạc nền chỉ ở máy chiếu.

## ADR-25 · Dự phòng không mạng = chế độ trình diễn trong trang

- Bối cảnh: người dùng chốt bỏ chế độ một máy giơ tay (docs/03 mục 6) để tiết kiệm (M5-6).
- Quyết định: nút "Chế độ trình diễn (không mạng)" ở màn đầu `host.html` gọi thẳng `startLocal(32)` (máy MC + 32 bot trên `Loopback`), **không tải lại trang**: Wi-Fi hỏng sau khi trang đã tải vẫn chạy. Kiểm tra phòng cũ (`RoomHost.resumable`) lỗi mạng thì bỏ qua. E2E chặn mọi request ngoài `localhost`.
- Hệ quả: lớp chỉ xem ván bot; MC hỏi miệng các câu tổng kết (docs/09).

## ADR-26 · Banner báo động và thông báo dùng chung laptop + máy chiếu

- Bối cảnh: bớt chữ banner báo động; dự báo mục tiêu và "Trụ Dân tộc cần lên!" hiện ở cả hai màn.
- Quyết định: `src/ui/common/wave.ts` (`WaveMeter`: huy hiệu + "Cần thêm {k} người" + thanh lá chắn + "{x} người đang bảo vệ", CSS ở `base.css`) và `src/ui/common/notices.ts` (`forecastTarget` dùng `selectTargets` của engine, `capReached`). Thời gian dự báo `timing.forecastSec` = 20 trong `balance.json`. Thông báo 3 cấp trên laptop: Khẩn (`hud.urgent`, 1,5 s), Quan trọng (`hud.setImportant`, ưu tiên trụ mình bị nhắm > dự báo > Dân tộc cần lên), Gợi ý (`showHint`, có icon).
- Hệ quả: máy chiếu ẩn mũi tên của trụ nằm sau bảng báo động (bảng đã có số người còn thiếu).

## ADR-27 · Luật riêng từng đợt nằm trong engine, tham số trong `balance.json`

- Bối cảnh: M7, người dùng chốt mỗi đòn một luật (chia để trị / gieo thù hằn / tổng tấn công).
- Quyết định: `waves[].rule` + `waveRules` (`divideRoleFrac`, `pairDist`, `surgeBeforeSec`, `surgeFrac`, `surgeRestFrac`). Thiếu vai ở đợt 1 không làm lá chắn về 0 mà nhân hệ số `unity` = số vai đạt / số vai có người (vẫn có phần thưởng cho lớp gần đạt). Đợt 2 chỉ đếm người có cặp khác vai cùng vòng ≤ 3 m; log ghi danh sách người được tính để mô phỏng phản thực tái lập (log không có vị trí). Đợt 3 ghi event `wave_surge`; mô phỏng chọn lại trụ dồn đòn theo lá chắn của chính kịch bản. `required` lưu theo từng trụ. Trụ dồn đòn ở N nhỏ bị cắt để tổng ≤ 0,9 N (N = 10: 3 thay vì 4).
- Hệ quả: `PublicState.wave` thêm `focus`, mỗi hàng thêm `counted/required/closed/roles`; client tính lại cặp từ vị trí đang thấy chỉ để vẽ, máy MC vẫn quyết lá chắn.

## ADR-28 · Hiệu ứng đòn là module riêng `src/render/waveFx.ts`

- Bối cảnh: hiệu ứng 3D theo đòn dùng chung laptop + máy chiếu.
- Quyết định: `WaveFx` (một `Group` thêm vào cảnh cạnh `World`) nhận `FxView` mỗi khung từ `src/ui/common/waveView.ts` (luật, mục tiêu, ô vai, cặp, tiến độ cảnh kết, độ đỏ/tối trời) và `impact(rule, dmg)` khi có đòn. Không nhập vào `World` để tránh vòng import. Trời đỏ / tối và rung màn ở `Stage` (`setMood`, `shake`); rung dùng `Math.random` (chỉ hình ảnh). Pool cố định (mũi đâm, 160 sợi chỉ cặp, 22 khói, 48 tia, 40 mảnh vỡ, 4 nhãn số).
- Hệ quả: máy chiếu nhận đòn từ log máy MC, laptop từ `lastImpact` (chỉ khi đòn vừa xảy ra < 2 s).

## ADR-29 · Thẻ đòn thay chữ khẩn lúc bắt đầu báo động

- Bối cảnh: mỗi đòn cần nhận diện rõ trong 2–3 s đầu.
- Quyết định: `WaveCard` dùng chung (icon, "Đòn {n} · {tên}", một dòng ≤ 8 từ), thời lượng `timing.waveCardSec` (máy chiếu, 2,5) và `waveCardLaptopSec` (laptop, 2), hoạt ảnh CSS thu về phía banner. Máy chiếu lướt camera tới trụ mục tiêu trong lúc hiện thẻ (đợt 3 nhắm cả 4 trụ thì giữ khung rộng), rồi lướt về khung chuẩn và đặt cứng lại (ảnh duyệt ổn định).
- Hệ quả: bảng báo động máy chiếu hẹp lại 540 px để mũi tên trên trụ luôn hiện; đợt 3 bỏ dòng nhỏ và số trên thanh cho gọn.

## ADR-30 · Sửa HUD + hiển thị đòn sau M7

- Bối cảnh: người dùng báo bảng đợt tràn, thẻ đòn che trụ mục tiêu, số lá chắn "43/26" ở đợt 2.
- Quyết định: engine đã đếm đúng **người** (mỗi người một lần, test D12 qua reducer); 43 = 28 người + 15 sợi chỉ chi viện theo `02` mục 4.4, giữ luật, chỉ hiển thị chặn ở "{r}/{r} ✓" (`shieldText`). `ImpactHit.missing` (vai thiếu, đợt 1) → `lastImpact.miss` → nhãn 3D "−{dmg} · thiếu" + huy hiệu vai. Thẻ đòn nền đặc ở dải dưới (top 75%), camera máy chiếu dời `CARD_SHIFT` = 9 m về phía người xem để trụ lên nửa trên. Bảng báo động máy chiếu rộng cố định 540 px, bỏ số đếm ngược riêng ("Va chạm sau {s} s" trong bảng); chip trên đầu trụ đo vùng `.p-top`/`.p-bars` mỗi khung, chạm thì dời xuống dưới chân trụ. Đợt 2 máy chiếu zoom sát vòng mục tiêu suốt báo động; sợi chỉ cặp lõi 0,13 m + quầng pha trộn thường (không cộng màu để nhiều cặp chồng nhau không cháy trắng). Tên người trong vòng mục tiêu mờ 30% (`PlateItem.dim`).
- Hệ quả: bot balanced cầm chỉ chi viện trụ bị dồn đòn trước (localBots + sim, sim vẫn đạt).


## ADR-31 · Bot online dùng vòng MC và quyền ghi vị trí sẵn có

- Bối cảnh: tổng duyệt nhóm nhỏ cần bot balanced chơi cùng laptop thật, không thêm Firebase Auth hoặc nới rules.
- Quyết định: `HostBots` ghép `Loopback` của `LocalBots` với `RoomHost`; join/pos/action đi qua cùng HostLoop/reducer như người thật. HostBatch mang vị trí bot vào `pos/{uid}` bằng quyền host đã có ở cấp phòng. Laptop dùng nguyên listener vị trí và tên chính thức. Tên lấy từ `mc.botName`; `bots=N` mặc định 0, giới hạn theo maxPlayers; reducer quyết định phòng đầy và vai khi vào muộn. Khi khôi phục, LocalBots tiếp seq từ pstate.lastSeq.
- Hệ quả: không đổi Security Rules, không thêm kết nối Auth cho bot; bot chiếm chỗ người chơi và góp vào kết quả. MC giữ tham số bots khi tiếp tục phòng. Giữ cơ chế xáo đáp án single đã có; forces và đúng/sai giữ thứ tự cố định, bổ sung test ánh xạ và answerText.
