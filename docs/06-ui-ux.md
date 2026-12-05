# 06 · Giao diện, hình ảnh, âm thanh

## 1. Nguyên tắc
1. **Hình và chuyển động mang thông tin; chữ chỉ ở thẻ vai, thẻ câu hỏi, màn tổng kết.**
2. Người chơi hiểu cần làm gì trong 3 giây nhìn màn hình: mũi tên, màu, vòng sáng.
3. Máy chiếu đọc được từ cuối lớp; laptop đọc được ở khoảng cách 60 cm.
4. Không bao giờ để chữ tràn, bị cắt, hoặc đổi font giữa chừng.

## 2. Phong cách hình ảnh
- **3D low-poly kiểu đồ chơi**, ánh sáng ban ngày ấm, flat shading, không texture ảnh. Camera nghiêng cố định.
- **Bản đồ:** nền đất cát ấm, quảng trường lát gạch tròn ở giữa, 3 con đường tỏa ra 3 trụ quốc tế, cây và đá low-poly rải viền ngoài (chỉ trang trí, không cản đường).
- **Trụ mặt trận:** cột tròn ghép từ các vòng sợi chỉ xếp chồng (mỗi vòng ≈ 5%), màu vai, đỉnh có huy hiệu vai phát sáng nhẹ. Độ cao 3D tỉ lệ với `h`.
- **Vạch trần nội lực:** vòng vàng mờ nổi quanh mỗi trụ quốc tế ở độ cao `cap`; khi trụ chạm trần, vòng sáng lên và rung nhẹ.
- **Sợi chỉ:** dải sáng cong màu vai bay lơ lửng trên tay nhân vật; khi giao, bay thành vòng xoắn vào trụ.
- **Mây đen (đòn):** khối mây low-poly tím than, có tia sét tím, trôi từ rìa bản đồ tới trụ mục tiêu trong 20 giây cảnh báo.
- **Vòng tay:** người trong vòng tự xoay mặt vào trụ, giơ tay nối với người bên cạnh (nếu khoảng cách ≤ 2,2); khi `shield ≥ required`, vòng phát sáng vàng liền mạch.
- **Nhân vật:** chibi tỉ lệ đầu 1:1,6 thân; đầu khối đa diện, tóc 4 kiểu, 4 tông da ngẫu nhiên; áo màu vai; huy hiệu trên ngực; bảng tên trên đầu. Hoạt ảnh: đứng nhún, chạy vung tay chân, trả lời (giơ tay lên cằm), cầm chỉ, nắm tay, vẫy mừng.

### 2.1 Chỉnh sửa sau duyệt M2a (áp dụng từ M2b)
- **Nhân vật của mình:** vòng sáng màu vai dưới chân (nhịp nhẹ); bảng tên viền màu vai, luôn vẽ trên mọi thứ (không bị che, không bị ẩn khi xếp bảng tên).
- **Bảng tên:** xếp trong không gian màn hình để không chồng nhau, ưu tiên: mình > cùng vai trong bán kính 10 > đang cầm chỉ > còn lại (cùng mức thì gần camera trước); bảng bị thân trụ che thì ẩn.
- **Đèn câu hỏi = đèn lồng** (cột, thân phát sáng, mái) có quầng sáng và cột sáng mờ. Trạng thái: *dùng được* (sáng, nhấp nháy nhẹ, có cột sáng); *khóa* (mờ, vòng đếm ngược thời gian khóa quanh chân đèn; cũng dùng khi đang cầm chỉ, không có vòng); *đèn vai khác* (mờ hẳn); *tắt* (LOBBY, RULES, tạm dừng, đã trả lời hết). Đèn chung màu vàng trắng `#FFF1BF`.
- **Huy hiệu đỉnh trụ:** đĩa tròn billboard luôn quay về camera, lơ lửng trên đỉnh trụ.
- **Vòng tay:** bình thường chỉ viền mảnh màu vai; khi báo động, trụ bị nhắm có vành khuyên tím than nhấp nháy (vùng `ringInner`–`ringOuter`); khép kín thì vành vàng.
- **Bản đồ:** lối đi sáng có viền tối để tách khỏi nền; vài mảng nền khác màu; **camera toàn cảnh** (người xem muộn, ảnh duyệt) kéo gần để 4 trụ chiếm phần lớn khung.
- **Mặt nhân vật:** thêm miệng nhỏ.

## 3. Màu và chữ

| Token | Giá trị | Dùng cho |
|---|---|---|
| `role.dan_toc` | `#E5483B` | Dân tộc (đỏ) |
| `role.dong_duong` | `#2FAE66` | Đông Dương (xanh lá) |
| `role.a_phi` | `#F08A24` | Á – Phi (cam) |
| `role.the_gioi` | `#2F7FD8` | Thế giới (xanh dương) |
| `accent.gold` | `#FFC94D` | trần nội lực, vòng tay khép kín, sao |
| `enemy` | `#3B2D5C` | mây đen, viền cảnh báo |
| `ui.panel` | `#14121A` @ 88% | nền thẻ, HUD |
| `ui.text` | `#F7F1E6` | chữ trên nền tối |
| `ui.muted` | `#B9AFA0` | chữ phụ |
| `ok` / `bad` | `#3CCB7F` / `#FF5A4E` | đúng / sai |

- Phân biệt vai bằng **màu + hình huy hiệu** (ngôi sao, dãy núi, mặt trời, địa cầu). Ba lực lượng trong câu hỏi dùng **biểu tượng** (bánh răng, xiềng gãy, bồ câu) trên nền trung tính, không dùng màu vai.
- Font duy nhất: **Be Vietnam Pro** (400, 600, 800), file woff2 đóng gói qua gói npm `@fontsource/be-vietnam-pro` (subset latin + vietnamese), `font-display: block` và chờ `document.fonts.ready` trước khi hiện màn đầu.
- `line-height` ≥ 1,3 cho mọi khối chữ tiếng Việt; không `letter-spacing` dương với chữ in hoa; không `text-transform: uppercase` cho câu dài.

| Cỡ chữ | Laptop người chơi | Máy chiếu |
|---|---|---|
| Đồng hồ | 28 px | 72 px |
| Câu hỏi | 26 px (tối đa 3 dòng) | — |
| Nút đáp án | 20 px, cao ≥ 64 px | — |
| Nhãn HUD | 16 px | 30 px |
| Bảng tên | 14 px | 22 px (ẩn khi MC bật "Ẩn tên") |
| Chữ nhỏ nhất | 14 px | 24 px |

## 4. Màn hình người chơi (thiết kế 1366×768, co giãn tới 1920×1080, tối thiểu 1280×720)

### 4.1 Vào phòng
Giữa màn: logo chữ "Mặt Trận Chung", ô **Mã phòng** (một ô chữ lớn giãn cách), ô **Tên của bạn**, nút **Vào chơi**. Nền tối đơn sắc. (4 ô số và nền 3D đã bỏ ở M5-6, người dùng chốt 2026-12-05.)

### 4.2 Thẻ vai (4 giây, rồi thu về góc trên trái)
Huy hiệu lớn + tên trụ + một câu nhiệm vụ + 3 biểu tượng luật:

| Vai | Câu nhiệm vụ |
|---|---|
| Dân tộc | "Bạn xây nền nội lực. Trụ của bạn cao thì các trụ quốc tế mới cao được." |
| Đông Dương | "Bạn dựng tình đoàn kết Việt – Lào – Campuchia." |
| Á – Phi | "Bạn nối các dân tộc cùng cảnh ngộ Á – Phi." |
| Thế giới | "Bạn tranh thủ nhân dân tiến bộ toàn thế giới." |

### 4.3 HUD khi chơi
- **Góc trên trái:** huy hiệu vai + tên + biểu tượng "đang cầm sợi chỉ" (sáng/tắt).
- **Giữa trên:** đồng hồ.
- **Góc trên phải:** 4 thanh trụ nhỏ (màu vai, vạch trần vàng), trụ của mình có viền trắng.
- **Góc dưới phải:** bản đồ nhỏ tròn (chấm mình, trụ, đèn sáng).
- **Gợi ý ngữ cảnh** (một dòng, giữa dưới, tự ẩn 3 s): xem bảng copy mục 7.
- **Mũi tên chỉ hướng** dưới chân nhân vật: tới đèn gần nhất khi tay không; tới trụ mình khi đang cầm chỉ; tới trụ bị nhắm khi có báo động. Màu: trắng (tới đèn), màu vai (cầm chỉ), tím than (báo động).
- **Biểu tượng "đang cầm sợi chỉ"** là ống chỉ: chỉ viền khi tay không; tô màu vai và phát sáng khi đang cầm.

### 4.4 Thẻ câu hỏi
Khung tối ở nửa dưới màn hình, rộng `clamp(760px, 50vw, 960px)`, nền ~96% đục, câu hỏi và đáp án `text-wrap: balance`: nhãn loại câu nhỏ ("Tình huống", "Khái niệm", "Mốc sự kiện"; câu giả định thêm nhãn "Giả định"), câu hỏi, 2–3 nút đáp án ngang hàng có số phím; nếu đáp án dài nhất > 24 ký tự thì xếp dọc thành các hàng rộng. Câu `forces` hiện 3 nút có biểu tượng lực lượng + tên ngắn (`forceShort`), rê chuột hiện tên đầy đủ. Sau khi chọn: nút đúng xanh, nút sai đỏ, dòng `explain` hiện dưới.

### 4.5 Báo động
Viền màn hình tím than mờ nhấp nháy chậm; banner trên: dòng nhỏ "Đợt {n}: {tên đợt} → trụ {X}" + đồng hồ đếm 20 s; dưới là khối trạng thái trụ bị nhắm gần nhất (bớt chữ, M5-6): huy hiệu trụ (thay tên trụ), dòng chính lớn "Cần thêm {k} người" (đủ thì "Vòng tay khép kín!"), thanh tiến độ lá chắn {s}/{r}, dòng nhỏ "{x} người · +{t} chi viện" (`x` = người được tính vào lá chắn, `t` = sợi chỉ chi viện trong đợt). Không rớt dòng ở 1366×768. Mũi tên chỉ đường đổi sang tím. Khi đứng trong vòng: chữ "Bạn đang bảo vệ" + nhân vật tự nắm tay.

### 4.7 Dẫn đường, dự báo, thông báo (sau chơi thử nội bộ 2026-12-05; làm ở M6, ưu tiên cao nhất)
- **Dẫn đường khi báo động** (laptop): cột sáng tím ở trụ mục tiêu, cao, thấy từ mọi nơi trên bản đồ; khi trụ mục tiêu nằm ngoài khung nhìn: mũi tên ở mép màn hình chỉ về trụ + khoảng cách (`guide.distance`); vệt sáng trên mặt đất từ nhân vật tới vòng; trên bản đồ nhỏ, trụ mục tiêu nhấp nháy tím. Đã đứng trong vòng thì tắt mọi chỉ dẫn trên, chỉ hiện "Bạn đang bảo vệ".
- **Dự báo mục tiêu:** 20 s trước `warnAt` của đợt nhắm trụ thấp nhất (`target = "lowest"`), mọi laptop và máy chiếu hiện `forecast.lowest` ("Trụ {X} đang thấp nhất · đợt tới sẽ nhắm vào đây") với `X` = trụ thấp nhất hiện tại, cập nhật theo độ cao. Chỉ để hiển thị: mục tiêu thật vẫn chốt tại `warnAt` (`02` mục 4.2).
- **Trụ quốc tế chạm trần:** máy chiếu hiện `cap.needDanToc` ("Trụ Dân tộc cần lên!"); laptop vai Dân tộc hiện banner cấp Quan trọng cùng chữ.
- **Thông báo 3 cấp:**
  - *Khẩn* (bắt đầu báo động, kết quả đòn): chữ lớn giữa màn 1,5 s + âm thanh + viền màn hình nhấp nháy, rồi thu thành banner trên.
  - *Quan trọng* (trụ mình bị nhắm, chạm trần, dự báo): banner màu + icon, giữ tới khi hết tình huống.
  - *Gợi ý* (các `hint.*`): thanh dưới, chữ to hơn hiện nay, có icon.
- **Sợi chỉ:** khi cầm, to gấp khoảng 2 lần hiện nay, lơ lửng trên đầu, phát sáng màu vai, có vệt sáng khi chạy; khi giao, bay xoắn vào trụ + chớp sáng + trụ nảy nhẹ; phải nhìn rõ trên máy chiếu.

### 4.8 Nhận diện đòn, luật riêng, kết quả đòn, cảnh kết (M7)
- **Mỗi đòn một icon, màu, âm báo** (`WAVE_COLOR` trong `src/render/waveFx.ts`, `--wave-*` trong `base.css`, `audio.waveAlarm`): đợt 1 "Chia để trị" tím `#7B4FD0`, icon mũi đâm + vòng vỡ 4 mảnh, âm đâm rít hai nhịp; đợt 2 "Gieo thù hằn" xám `#77737F`, icon đám khói, âm khói rít + hai nốt nghịch; đợt 3 "Tổng tấn công" đỏ thẫm `#C0263F`, icon vụ nổ, còi + trống dồn + tiếng trầm. Viền báo động máy chiếu theo màu đòn.
- **Thẻ đòn** (`wave.card` + `wave.tag.{rule}`, ≤ 8 từ): nền đặc màu đòn (đợt 2 xám xanh đậm), chữ trắng, nằm trên mọi HUD, ở dải dưới màn (≈ 65–85% chiều cao). Máy chiếu dải ngang cả màn `timing.waveCardSec` (2,5 s), icon lớn + tên + một dòng, camera lướt tới trụ mục tiêu (đợt 1–2) và lệch khung để trụ nằm nửa trên, rồi thu thẻ về bảng báo động; laptop thẻ `timing.waveCardLaptopSec` (2 s) rồi thu về banner. Thẻ thay cho chữ khẩn lúc bắt đầu báo động.
- **Hiệu ứng 3D:** đợt 1 mũi đâm đỏ tím hạ từ trời xuống trên trụ mục tiêu, vòng bảo vệ nứt thành 4 mảnh màu vai (mảnh sáng và khép lại khi vai đó đủ 50%); đợt 2 khói xám phủ vòng, sợi chỉ nối các trụ chuyển xám, sợi chỉ đỏ nối từng cặp khác vai đứng ≤ 3 m (khói tan quanh họ); đợt 3 trời chuyển đỏ thẫm, 4 mũi đâm trên 4 trụ, mũi trên trụ bị dồn đòn to và nhấp nháy, vòng đỏ nhấp nháy trên mặt đất quanh trụ bị dồn; máy chiếu ẩn chip chữ trên mọi trụ ở đợt 3, trụ bị dồn giữ mũi tên kể cả khi đủ lá chắn, đòn đánh rung màn hình.
- **Banner theo luật:** đợt 1 thêm 4 ô màu vai `{trong vòng}/{cần}` (sáng khi đạt, ô chưa đạt nền tối, viền vàng nhấp nháy và dấu !; đủ người mà thiếu vai thì dòng chính "Cần đủ mọi vai"; trúng một phần thì nhãn 3D "−{dmg} · thiếu" + huy hiệu vai thiếu); mọi đợt dùng dòng nhỏ `wave.mix`, thanh lá chắn tách phần người vàng đặc và chi viện vàng sọc chéo; đợt 2 máy chiếu zoom sát vòng mục tiêu suốt báo động, sợi chỉ giữa các cặp dày, có quầng sáng; đợt 3 sau khi dồn: `wave.surge` ("Dồn đòn: {X} — chi viện!") là thông báo Quan trọng có mũi tên (laptop) / banner đỏ (máy chiếu), khối của trụ bị dồn nhấp nháy đỏ, mũi tên dẫn đường chỉ về trụ đó (người chưa đứng vòng nào).
- **Kết quả đòn:** mũi đâm cắm xuống 0,25 s; chặn được → vòm khiên vàng dội lên, tia vàng, mũi đâm bật ngược, chữ khẩn `wave.blockedName` ("Chặn được {tên đòn}!"); bị trúng → mảnh trụ văng rơi, trụ tụt, số "−{dmg}" nổi trên trụ, chữ khẩn `wave.hit`.
- **Cảnh kết** (`timing.endSceneSec` = 8 s sau đòn 3, vẫn là PLAY): camera kéo lên cao, sợi chỉ đỏ nối các trụ rực sáng, chữ `end.stand` ("Mặt trận đứng vững!"), cảnh tối dần theo số trụ bị trúng ở đòn cuối; không có màn thua. Đồng hồ đếm tới đòn cuối và ẩn trong cảnh kết. Hết cảnh kết tự sang RESULTS.

### 4.6 Tổng kết cá nhân
Số sao chung + câu thông báo; 4 ô số (sợi chỉ xây, sợi chỉ chi viện, lần bảo vệ, đúng/tổng); danh sách câu mình sai (câu, đáp án đúng, giải thích), cuộn được.

## 5. Máy chiếu (thiết kế 1920×1080, kiểm thêm 1366×768)

| Pha | Bố cục |
|---|---|
| LOBBY | Trái 40%: **link ngắn** (56 px, ví dụ `bit.ly/mattranchung`) + **mã phòng** 120 px; QR nhỏ hơn bên dưới (cho ai muốn quét để lấy link). Laptop thường không quét QR, nên link ngắn và mã là kênh chính. Phải 60%: cảnh 3D quảng trường; dưới là 4 cột tên theo vai (màu + huy hiệu + số người). MC nhập link ngắn một lần trong ô cài đặt, lưu `localStorage`. |
| RULES | 3 luật lớn kèm hình minh họa; dòng nhỏ "Quy ước mô phỏng: trụ quốc tế cao hơn trụ Dân tộc tối đa 10%."; đồng hồ gợi ý nhỏ cho MC (`rulesSec`, không tự chuyển); sau khi MC bấm "Bắt đầu": đếm ngược 3-2-1 toàn màn. |
| PLAY | Cảnh 3D toàn bản đồ; góc trên trái: đồng hồ 72 px; cạnh phải: 4 thanh trụ lớn có vạch trần và số %; dải sự kiện dưới cùng (tối đa 3 dòng, mỗi dòng ≤ 6 s): "Lan → Á – Phi", "Minh chi viện Đông Dương". Khi báo động: khung màu đòn, cột sáng tím ở trụ mục tiêu + bảng báo động (mỗi trụ bị nhắm một khối như laptop mục 4.5; đợt 3 xếp 2×2, bỏ dòng nhỏ và số trên thanh cho gọn) + mũi tên lớn trên trụ mục tiêu kèm "Cần thêm {k} người" (luôn hiện; chạm vùng bảng báo động / bảng trụ thì dời xuống dưới chân trụ, mũi tên chỉ lên); bảng báo động rộng cố định 540 px, nền đặc, dòng đầu "Đợt … · Va chạm sau {s} s" (không có số đếm ngược riêng); bảng trụ nền đặc; khi báo động, tên người đứng trong vòng mục tiêu mờ đi; dự báo mục tiêu, `wave.surge` và `cap.needDanToc` hiện thành banner dưới bảng báo động (mục 4.7). Bắt đầu báo động: thẻ đòn dải ngang (mục 4.8); kết quả đòn: chữ lớn giữa màn 1,5 s. |
| RESULTS | 4 bước (xem mục 6). |
| DEBRIEF | 4 dòng chốt bài + 2 câu hỏi thảo luận + số sao nhỏ ở góc. |

## 6. Màn tổng kết (máy chiếu; MC bấm "Tiếp" sang từng bước, thời lượng dưới đây là gợi ý, tổng `resultsSec` = 90 s)

| Bước | Thời lượng | Nội dung |
|---|---|---|
| 1 | 0–20 s | Mọi nhân vật chạy về nắm tay quanh 4 trụ; số sao + câu thông báo + trụ thấp nhất và độ cao |
| 2 | 20–45 s | Tiêu đề + biểu đồ phản thực 3 đường (Thực tế / Mỗi trụ tự lo / Bỏ bê trụ Dân tộc) + nhãn nhỏ "Giả định" trên biểu đồ + chú thích 3 đường kèm sao + **một** câu nhận xét `cf.k1.*` (≤ 12 chữ). Nội dung giả định và nhận xét về trụ Dân tộc do MC nói (`09`) |
| 3 | 45–70 s | 3 câu cả lớp sai nhiều nhất: câu, tỉ lệ sai, đáp án đúng (MC tự giải thích) |
| 4 | 70–90 s | 3 danh hiệu, mỗi danh hiệu một thẻ: tên người, vai, một dòng lý do |

## 7. Bảng chữ (copy) chuẩn

| Khóa | Chữ |
|---|---|
| `join.title` | Mặt Trận Chung |
| `join.code` | Mã phòng |
| `join.name` | Tên của bạn |
| `join.go` | Vào chơi |
| `join.err.room` | Không tìm thấy phòng {code} |
| `join.err.full` | Phòng đã đủ người |
| `join.err.name` | Hãy chọn tên khác |
| `role.assigning` | Đang xếp vai… |
| `role.{vai}` | Dân tộc · Đông Dương · Á – Phi · Thế giới |
| `mission.{vai}` | câu nhiệm vụ ở mục 4.2 |
| `card.kind.{kind}` | Tình huống · Khái niệm · Mốc sự kiện |
| `card.hypothetical` | Giả định |
| `card.true` / `card.false` | Đúng / Sai |
| `card.correct` | Đúng! |
| `rules.1` | Trả lời đúng → nhận sợi chỉ, mang về trụ của bạn |
| `rules.2` | Trụ quốc tế chỉ cao hơn trụ Dân tộc tối đa 10% |
| `rules.3` | Có báo động → chạy tới trụ bị nhắm, đứng thành vòng tay |
| `rules.note` | Quy ước mô phỏng: trần nội lực thể hiện "đại đoàn kết dân tộc là cơ sở của đoàn kết quốc tế". |
| `hint.carryFirst` | Giao sợi chỉ trước đã |
| `hint.locked` | Đợi {s} giây rồi thử câu mới |
| `hint.otherLamp` | Đèn của trụ {X} |
| `hint.atCap` | Trụ đã chạm trần · sợi chỉ sẽ chờ nối |
| `hint.full` | Trụ đã đầy · sợi chỉ thành dự trữ |
| `hint.pendingFull` | Hàng chờ đã đầy · hãy ra bảo vệ |
| `hint.onlyDanToc` | Chỉ trụ Dân tộc tự xây được trụ này |
| `hint.wrongPillar` | Giao về trụ của bạn, hoặc chi viện trụ đang bị nhắm |
| `hint.closer` | Lại gần trụ hơn |
| `hint.allDone` | Bạn đã trả lời đúng hết! Hãy ra bảo vệ các trụ. |
| `hint.review` | Ôn lại câu bạn từng sai |
| `wave.banner` | Đợt {n}: {name} → trụ {X} |
| `wave.bannerAll` | Đợt 3: Tổng tấn công → cả 4 trụ |
| `wave.need` | Cần thêm {k} người (dòng chính banner báo động) |
| `wave.shield` | {s}/{r} (chữ trên thanh lá chắn) |
| `wave.shieldFull` | {r}/{r} ✓ (lá chắn ≥ cần: không hiện số vượt mẫu, kể cả khi chi viện đưa lá chắn quá `required`) |
| `wave.impactIn` | Va chạm sau {s} s (bảng báo động máy chiếu, thay số đếm ngược) |
| `wave.missing` | thiếu (nhãn 3D "−{dmg} · thiếu" + huy hiệu vai thiếu khi đợt 1 trúng một phần) |
| `wave.mix` | {x} người · +{t} chi viện (`x` = người được tính vào lá chắn; `t` = sợi chỉ chi viện đã giao cho trụ trong đợt này) |
| `wave.mine` | Trụ của bạn đang bị nhắm! (thông báo Quan trọng) |
| `wave.closed.divide` | Đủ 4 vai! (đạt, đợt 1) |
| `wave.closed.pairs` | Vòng tay khép kín! (đạt, đợt 2) |
| `wave.closed.surge` | Đã giữ! (đạt, đợt 3) |
| `wave.blocked` | Đã chặn đứng đòn đánh! |
| `wave.hit` | Trụ {X} bị đánh tụt {d}% |
| `wave.defending` | Bạn đang bảo vệ |
| `wave.card` | Đòn {n} · {name} (thẻ đòn, mục 4.8) |
| `wave.tag.divide` | Đủ mọi vai mới khép được vòng |
| `wave.tag.pairs` | Đứng cạnh người vai khác mới được tính |
| `wave.tag.surge` | Đánh cả bốn trụ, rồi dồn trụ yếu |
| `wave.needRoles` | Cần đủ mọi vai (đợt 1: đủ người, thiếu vai) |
| `wave.surge` | Dồn đòn: {X} — chi viện! (đợt 3, một dòng) |
| `wave.blockedName` | Chặn được {name}! |
| `end.stand` | Mặt trận đứng vững! (cảnh kết) |
| `cf.assume` | Giả định (nhãn nhỏ trên biểu đồ phản thực, tổng kết bước 2) |
| `forecast.lowest` | Trụ {X} đang thấp nhất · đợt tới sẽ nhắm vào đây (mục 4.7; `timing.forecastSec` trước `warnAt`) |
| `cap.needDanToc` | Trụ Dân tộc cần lên! (mục 4.7) |
| `guide.distance` | {d} m (mục 4.7: khoảng cách cạnh mũi tên mép màn hình) |
| `rules.icon.1` / `.2` / `.3` | Trả lời → sợi chỉ / Trần nội lực / Vòng tay (nhãn dưới 3 icon thẻ vai) |
| `sound.mute` / `sound.unmute` | Tắt âm (M) / Bật âm (M) |
| `mc.showcase` | Chế độ trình diễn (không mạng) |
| `host.waiting` | Đang chờ máy MC kết nối lại… |
| `host.hidden` | Tab MC đang bị ẩn: hãy để tab này ở phía trước |
| `tab.other` | Game đang mở ở tab khác |
| `mc.create` | Tạo phòng |
| `mc.resumeRoom` | Tiếp tục phòng {code} |
| `mc.start` | Hiện luật |
| `mc.needPlayers` | Cần ít nhất {n} người (tooltip khi nút "Hiện luật" mờ) |
| `mc.play` | Bắt đầu |
| `mc.pause` / `mc.resume` | Tạm dừng / Tiếp tục |
| `mc.next` / `mc.prev` | Tiếp / Xem lại bước trước |
| `mc.newRound` | Ván mới |
| `mc.close` | Kết thúc phiên |
| `mc.players` | {n} người |
| `mc.hideNames` / `mc.showNames` | Ẩn tên / Hiện tên |
| `mc.endEarly` / `mc.endConfirm` | Kết thúc sớm / Bấm lần nữa để kết thúc |
| `mc.rename` / `mc.renamed` / `mc.cancel` | Đổi thành Người chơi {n} / Người chơi {n} / Hủy |
| `mc.empty` / `mc.move` | Trụ {X} không còn người chơi / Chuyển 1 người sang trụ {X} |
| `mc.suggest` | Gợi ý {a} / {b} (đồng hồ gợi ý ở RULES và từng bước RESULTS) |
| `mc.link` / `mc.linkEdit` / `mc.code` | Vào chơi tại / Nhập link ngắn của lớp / Mã phòng |
| `mc.step` | Bước {n}/{m} |
| `ticker.build` / `ticker.support` / `ticker.move` | {name} → {X} / {name} chi viện {X} / {name} chuyển sang trụ {X} |
| `net.sending` | Đang gửi… (hành động chưa được máy MC xác nhận sau 2 s) |
| `cf.real` | Thực tế |
| `cf.assume` | Giả định: "Mỗi trụ tự lo" = … ; "Bỏ bê trụ Dân tộc" = … (nguyên văn trong `strings.vi.ts`) |
| `wrong.rate` | Sai {p}% |
| `titles.title` | Danh hiệu của ván |
| `debrief.discuss` | Cùng thảo luận |
| `late.watch` | Ván sắp kết thúc, bạn xem cùng lớp nhé |
| `end.3` | Mặt trận hoàn chỉnh |
| `end.2` | Mặt trận vững chắc |
| `end.1` | Mặt trận còn lỗ hổng ở trụ {X} |
| `end.0` | Mặt trận chưa thành hình |
| `end.sub` | Trụ thấp nhất: {X} ({h}%) |
| `cf.title` | Nếu lớp mình chơi khác đi? |
| `cf.k1` | Mỗi trụ tự lo |
| `cf.k2` | Bỏ bê trụ Dân tộc |
| `cf.sim` | Mô phỏng từ dữ liệu ván này |
| `wrong.title` | Câu cả lớp hay sai |
| `wrong.none` | Không có câu nào bị sai nhiều. Tuyệt! |
| `cf.k1.better` | Nhờ chi viện, mặt trận cao hơn {d} điểm. |
| `cf.k1.tie` | Ván này chi viện và tự lo gần như ngang nhau. |
| `cf.k1.worse` | Ván này chi viện đến muộn hoặc thừa lá chắn. |
| `cf.k2.better` | Khi bỏ bê trụ Dân tộc, trần nội lực giữ các trụ quốc tế ở mức thấp. (không chiếu; MC nói, `09`) |
| `cf.k2.tie` | Ván này trụ Dân tộc chưa phải điểm nghẽn. (không chiếu) |
| `cf.reason.blocked` | các đợt đều chặn được (engine vẫn trả về, không chiếu) |
| `cf.reason.fewDefenders` | ít người ra bảo vệ (engine vẫn trả về, không chiếu) |
| `end.early` | Kết thúc sớm |
| `summary.builds` | Sợi chỉ xây |
| `summary.supports` | Sợi chỉ chi viện |
| `summary.defenses` | Lần bảo vệ |
| `summary.accuracy` | Đúng / tổng |
| `summary.carrying` | 1 sợi chỉ chưa kịp giao |
| `summary.wrong` | Câu bạn trả lời sai |
| `summary.answer` | Đáp án đúng: {a} |
| `debrief.look` | Nhìn lên máy chiếu |
| `pause.title` | Tạm dừng |
| `nogl.title` | Máy này không chạy được 3D |
| `nogl.tip` | Hãy mở bằng Chrome hoặc Edge bản mới. Bạn vẫn trả lời được bằng các nút bên dưới. |
| `nogl.lamp` | Mở câu hỏi |
| `nogl.deliver` | Giao sợi chỉ cho trụ {X} |
| `title.builder` | Người kiến tạo |
| `title.builder.why` | Nối nhiều sợi chỉ nhất cho trụ của mình |
| `title.guard` | Người bảo vệ |
| `title.guard.why` | Có mặt trong vòng tay ở nhiều đợt nhất |
| `title.ally` | Chiến sĩ đoàn kết |
| `title.ally.why` | Chi viện các trụ khác nhiều nhất |
| `debrief.1` | 3 lực lượng = đoàn kết với ai |
| `debrief.2` | 4 tầng = tổ chức thế nào, cùng tồn tại |
| `debrief.3` | Đại đoàn kết dân tộc là cơ sở |
| `debrief.4` | Nhân dân nước khác ≠ thế lực xâm lược |
| `debrief.q1` | Lúc báo động, vì sao có trụ bị bỏ lại? |
| `debrief.q2` | Vì sao trụ quốc tế không vượt được trụ Dân tộc? |

Mọi chữ hiển thị nằm trong `src/ui/common/strings.vi.ts`; không viết chữ trực tiếp trong component.

**Ký tự `→` và `≠`** (`→` trong `rules.1`, `rules.3`, `wave.banner`, `wave.bannerAll`; `≠` trong `debrief.4`) không có trong Be Vietnam Pro. Từ M2, giao diện hiển thị chúng bằng **icon SVG** (mũi tên, dấu khác) cùng màu chữ, cao bằng chữ (không để trình duyệt rơi về font hệ thống); chuỗi trong `strings.vi.ts` giữ nguyên ký tự làm điểm đánh dấu chỗ đặt icon.

## 8. Âm thanh
Tổng hợp bằng WebAudio (`src/ui/common/audio.ts`, dựa trên `reference/audio.js`), không file âm thanh ngoài. Trình duyệt mở khóa âm ở lần bấm đầu tiên (máy chiếu: nút MC đầu tiên; laptop: "Vào chơi").

| Sự kiện | Máy chiếu (bật mặc định, ~60%) | Laptop (bật sẵn ~30%, nút tắt + phím M) |
|---|---|---|
| LOBBY, PLAY | nhạc nền nhẹ lặp (dừng khi tạm dừng) | — |
| Đếm ngược 3-2-1 | bíp + trống mỗi số, tiếng cao + trống khi vào PLAY | như máy chiếu |
| Báo động bắt đầu (`waveAlarm`, riêng từng đòn, mục 4.8) | đợt 1 đâm rít + trống; đợt 2 khói rít + nốt nghịch; đợt 3 còi + trống dồn + trầm | như máy chiếu, nhỏ hơn |
| 5 s cuối cửa sổ cảnh báo | tích tắc dồn dần | tích tắc nhỏ |
| Chặn được | hợp âm sáng | hợp âm sáng |
| Bị đánh trúng | nổ trầm + nứt | nổ trầm + nứt |
| Trả lời đúng / sai | — | chuông ngắn / âm trầm ngắn |
| Giao sợi chỉ | — | chuông cao dần theo số lần giao liên tiếp (trả lời sai thì về đầu) |
| Tổng kết bước 1 | mỗi sao một tiếng, cuối là fanfare (≥ 2★) hoặc giai điệu nhẹ | — |

Trạng thái tắt âm lưu `localStorage` (`mtc_mute`).

## 9. Điều khiển
- WASD / phím mũi tên để chạy; **bấm chuột trái lên mặt đất** để tự đi tới; giữ chuột phải kéo để xoay camera ±30°.
- `1` `2` `3` chọn đáp án; `Esc` đóng thẻ; `M` bật/tắt âm.
- Chạm đèn/trụ là tự động (không cần phím).

## 10. Kiểm tra giao diện bắt buộc (tự động)
- Chụp màn hình mọi màn ở 1280×720, 1366×768, 1536×864, 1920×1080.
- Script dò tràn chữ: mọi phần tử chữ có `scrollWidth > clientWidth` hoặc `scrollHeight > clientHeight` → lỗi.
- Script dò đè nhau: bounding box của nút, thẻ, HUD không giao nhau (trừ lớp phủ có chủ đích).
- `document.fonts.check('16px "Be Vietnam Pro"')` phải đúng trước khi chụp.
- Thử với tên dài nhất (16 ký tự có dấu: "Huỳnh Thị Phượng") và câu hỏi dài nhất trong kho.

Chữ bổ sung cho tổng duyệt (2026-12-05): `mc.botName` = “Bot {n}” (tên bot online trong roster và bảng tên).
