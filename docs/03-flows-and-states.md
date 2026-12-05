# 03 · Luồng chơi và máy trạng thái

## 1. Hai loại màn hình

| Trang | URL | Ai mở | Vai trò |
|---|---|---|---|
| Người chơi | `/` (index.html) | mỗi sinh viên | điều khiển 1 nhân vật, trả lời câu hỏi |
| MC (host) | `/host.html` | máy chiếu của nhóm | tạo phòng, **tính toàn bộ luật**, hiển thị toàn cảnh, điều khiển ván |

Máy MC là nguồn sự thật duy nhất (authoritative). Laptop người chơi chỉ gửi **vị trí** và **hành động**, và hiển thị trạng thái máy MC phát ra.

## 2. Máy trạng thái của phòng (máy MC điều khiển)

```
            MC tạo phòng
                 │
                 ▼
 ┌────────────► LOBBY ──── MC bấm "Hiện luật" (≥ minPlayersToStart người)
 │               │
 │               ▼
 │             RULES (không tự chuyển; MC dẫn, đồng hồ gợi ý rulesSec)
 │               │ MC bấm "Bắt đầu" → đếm ngược 3 s
 │               ▼
 │             PLAY (203 s: 3 đợt báo động, đòn 3 ở 195 là sự kiện cuối, rồi cảnh kết 8 s)
 │               │ hết giờ, hoặc MC bấm "Kết thúc sớm" (xác nhận 2 bước)
 │               ▼
 │             RESULTS (4 bước; MC bấm "Tiếp" sang từng bước, đồng hồ gợi ý resultsSec)
 │               │ MC bấm "Tiếp" ở bước 4
 │               ▼
 │             DEBRIEF (60 s, không tự kết thúc; MC dẫn)
 │               │ MC bấm "Ván mới"
 └───────────────┘ (cùng mã phòng, người chơi giữ tên, PHÂN VAI LẠI)

 Trạng thái phụ, chồng lên bất kỳ pha có đồng hồ:
   PAUSED (MC bấm "Tạm dừng", hoặc máy MC mất kết nối > hostStaleSec)
```

### Bảng chuyển trạng thái

| Từ | Sự kiện | Sang | Điều kiện / ghi chú |
|---|---|---|---|
| (không) | MC bấm "Tạo phòng" | LOBBY | sinh mã 4 số không trùng phòng đang mở |
| LOBBY | MC bấm "Hiện luật" | RULES | `N ≥ minPlayersToStart`; nếu ít hơn, nút mờ + tooltip. Chế độ thử (`?dev=1`) bỏ qua điều kiện |
| RULES | MC bấm "Bắt đầu" | RULES (đếm ngược) | đếm ngược `countdownSec` (3 s) trên máy chiếu và mọi laptop; không tự chuyển nếu MC chưa bấm (`rulesSec` chỉ là đồng hồ gợi ý cho MC) |
| RULES (đếm ngược) | hết `countdownSec` | PLAY | `t = 0`; mỗi máy người chơi tự đặt nhân vật tại điểm ngẫu nhiên (seeded theo uid) trong bán kính `spawnRadiusAroundOwnPillar` quanh trụ mình. Trong RULES nhân vật đứng yên |
| PLAY | `t ≥ playSec` | RESULTS | tính sao, phản thực, câu sai, danh hiệu **một lần** rồi ghi kết quả |
| PLAY | MC "Kết thúc sớm" | RESULTS | tính kết quả với `t` hiện tại; ghi chú "Kết thúc sớm" |
| RESULTS | MC "Tiếp" | RESULTS (bước kế) | 4 bước (`06` mục 6), không tự chuyển; `resultsSec` chỉ là đồng hồ gợi ý |
| RESULTS (bước 4) | MC "Tiếp" | DEBRIEF | |
| DEBRIEF | MC "Ván mới" | LOBBY | xóa log, độ cao, hàng đợi; giữ roster (tên) |
| RULES/PLAY/RESULTS | MC "Tạm dừng" | PAUSED | lưu thời điểm dừng |
| PAUSED | MC "Tiếp tục" | pha cũ | cộng thời gian dừng vào các mốc (xem 05) |
| PLAY | máy MC mất kết nối | PAUSED (ngầm) | người chơi thấy lớp phủ "Đang chờ máy MC…" |

## 3. Luồng người chơi

```
Mở link / quét QR
   │
   ├─ Có ?room=XXXX trong link → điền sẵn mã
   ▼
Màn "Vào phòng": [Mã phòng 4 số] [Tên (≤16 ký tự)] [Vào chơi]
   │  lỗi: mã sai / phòng đã đóng / phòng đầy / tên trống → báo ngay dưới ô
   ▼
Chờ máy MC gán vai (thường < 1 s; quá 5 s hiện "Đang xếp vai…")
   ▼
Thẻ vai (toàn màn hình 4 s, rồi thu nhỏ thành huy hiệu góc trên):
   huy hiệu + màu + tên trụ + 1 câu nhiệm vụ + 3 luật bằng biểu tượng
   ▼
LOBBY: chạy tự do trong quảng trường (đèn tắt, không có câu hỏi)
   ▼
RULES: màn 3 luật lớn (cùng nội dung máy chiếu) → MC bấm "Bắt đầu" → đếm ngược 3-2-1
   ▼
PLAY: vòng lặp ──► chạy tới đèn ──► thẻ câu hỏi ──► đúng: cầm sợi chỉ ──► chạm trụ mình ──► trụ cao lên
                       ▲                │ sai: xem đáp án, khóa 3 s                    │
                       └────────────────┴────────────────────────────────────────────────┘
          Báo động (20 s): banner + mũi tên tới trụ bị nhắm + "Đang bảo vệ: X người · … · Cần thêm K"
                → chạy tới vòng hoặc thả sợi chỉ chi viện → đòn đánh → kết quả đợt
   ▼
RESULTS: số sao chung + tổng kết cá nhân + câu mình sai
   ▼
DEBRIEF: màn "Nhìn lên máy chiếu" + 4 dòng chốt bài
```

### Người vào muộn
- Vào trong LOBBY/RULES: như bình thường.
- Vào trong PLAY khi `t < lateJoinCutoffSec`: được gán vai (thuật toán mục 2 của `02`), xuất hiện cạnh trụ mình, chơi ngay; thẻ vai hiện 2 s.
- Vào khi `t ≥ lateJoinCutoffSec` hoặc trong RESULTS/DEBRIEF: chế độ xem ("Ván sắp kết thúc, bạn xem cùng lớp nhé"), không gán vai.

## 4. Luồng MC (máy chiếu)

| Pha | Máy chiếu hiển thị | Nút của MC |
|---|---|---|
| Trước khi tạo | Tiêu đề + nút "Tạo phòng" + "Chế độ một máy" | Tạo phòng · Chế độ một máy |
| LOBBY | QR + mã to + link rút gọn; quảng trường 3D có nhân vật đang chạy; 4 cột tên theo vai + số người | Hiện luật · Ẩn tên · Đổi tên (bấm vào tên) · Âm thanh |
| RULES | 3 luật lớn + câu quy ước trần nội lực; đồng hồ gợi ý nhỏ (`rulesSec`) cho MC; sau "Bắt đầu": đếm ngược 3-2-1 | Bắt đầu |
| PLAY | Toàn cảnh 3D; 4 thanh trụ (HUD) có vạch trần; đồng hồ; dải sự kiện; khi báo động: khung cảnh báo + "Đang bảo vệ: X người · Lá chắn S/R · Cần thêm K" | Tạm dừng · Ẩn tên · Kết thúc sớm (2 bước) · Chuyển 1 người (khi có cảnh báo trụ trống) |
| RESULTS | 4 bước, MC bấm sang từng bước (xem `06`); đồng hồ gợi ý nhỏ (`resultsSec`) | Tiếp · Xem lại bước trước · Tạm dừng |
| DEBRIEF | 4 dòng chốt bài + 2 câu hỏi thảo luận + số sao | Ván mới · Kết thúc phiên |

## 5. Dòng thời gian PLAY (chuẩn, `t` tính bằng giây)

| t | Sự kiện |
|---|---|
| 0 | Bắt đầu; đèn sáng; nhạc nền |
| 20 | Dự báo mục tiêu đợt 1 (`forecastSec` trước `warnAt`) |
| 40 | Cảnh báo đợt 1 "Chia để trị" (mỗi vai ≥ 50% trong vòng), chọn trụ thấp nhất |
| 60 | Đòn đợt 1 |
| 105 | Cảnh báo đợt 2 "Gieo thù hằn" (chỉ tính người đứng cạnh vai khác), chọn trụ thấp nhất |
| 125 | Đòn đợt 2 |
| 175 | Cảnh báo đợt 3 "Tổng tấn công", cả 4 trụ (mỗi trụ 20%) |
| 185 | Đếm ngược 10 giây cuối (đồng hồ đếm tới đòn cuối) |
| 187 | Dồn đòn: trụ có lá chắn yếu nhất cần 35%, trụ khác 15% |
| 195 | Đòn đợt 3, hết nhận hành động; cảnh kết "Mặt trận đứng vững!" |
| 203 | Kết thúc → RESULTS |

## 6. Chế độ một máy (dự phòng khi Firebase hoặc Wi-Fi lỗi)

> **Đã thay (M5-6, người dùng chốt 2026-12-05):** không làm chế độ giơ tay/MC nhập số mô tả dưới đây. Dự phòng là nút "Chế độ trình diễn (không mạng)" trên `host.html`: máy chiếu chạy ván bot (`?local=1&bots=32`), MC điều khiển như thường và hỏi lớp miệng các câu tổng kết (`09` mục Xử lý sự cố). Bảng dưới giữ để tham khảo.

Bật bằng nút "Chế độ một máy" trên `host.html`, không cần mạng sau khi trang đã tải.

| Bước | Diễn biến |
|---|---|
| Thiết lập | MC nhập sĩ số ước lượng (mặc định 30). Máy chia 4 trụ theo tỉ lệ, chiếu bảng "Tổ 1–2 = Dân tộc…" để lớp tự chia nhóm theo dãy bàn |
| Chơi 210 s | Mỗi 15 s chiếu một câu hỏi cho **một trụ** (xoay vòng 4 trụ, câu theo pool của trụ đó xen kẽ câu chung). Cả lớp giơ tay chọn; MC bấm đáp án được giơ tay nhiều nhất. Đúng → trụ đó +`delta` (với `M[p]` = sĩ số trụ) theo cùng công thức |
| Báo động | Đúng mốc thời gian như bản mạng. Máy chiếu hỏi "Bao nhiêu bạn đứng dậy bảo vệ trụ X?"; MC nhập số người đứng (bàn phím số) trong 20 s → làm lá chắn |
| Kết thúc | Cùng công thức sao. Phản thực và danh hiệu **không** hiện (thiếu dữ liệu cá nhân); câu sai nhiều nhất tính theo lượt câu |
| Hình ảnh | Cảnh 3D giữ nguyên; nhân vật là bot tự chạy quanh trụ để minh họa, không điều khiển |
