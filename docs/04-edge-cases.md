# 04 · Các trường hợp (edge cases)

Mỗi dòng là một yêu cầu phải có **test** (unit, bot hoặc thủ công) trước khi bàn giao. Cột "Test" trỏ tới `08-test-plan.md`.

## A. Vào phòng và phân vai

| ID | Tình huống | Hành vi đúng | Test |
|---|---|---|---|
| A01 | Nhập mã phòng không tồn tại | "Không tìm thấy phòng {mã}" dưới ô mã; không vào | unit + thủ công |
| A02 | Phòng ở RESULTS/DEBRIEF | Vào chế độ xem, không gán vai | thủ công |
| A03 | Phòng đủ `roles.maxPlayers` người (mặc định 60; giới hạn cứng Firebase Spark là 100 kết nối) | "Phòng đã đủ người"; không gán vai | load |
| A04 | Tên trống, chỉ có khoảng trắng | Nút "Vào chơi" mờ | unit |
| A05 | Tên > 16 ký tự | Cắt ở 16 khi gõ; đếm theo ký tự hiển thị (grapheme), không cắt giữa dấu tiếng Việt | unit |
| A06 | Tên trùng người đã có | Tự thêm hậu tố " 2", " 3"… | unit |
| A07 | Tên trong danh sách chặn (`config/blocked-names.txt`) | Báo "Hãy chọn tên khác" | unit |
| A08 | MC muốn ẩn một tên không phù hợp | MC bấm tên → "Đổi thành Người chơi {n}"; người chơi thấy tên mới | unit (`reducer.test.ts`) + runbook |
| A09 | Hai người vào cùng lúc | Phân vai tuần tự trên máy MC theo thứ tự nhận; không lệch quá 1 so với mục tiêu | unit (thuật toán) + load |
| A10 | Người rời phòng trong LOBBY | Xóa khỏi roster sau `playerGhostRemoveSec`; người vào sau bù chỗ | unit |
| A11 | Người tải lại trang trong LOBBY | Giữ tên và vai (cùng uid ẩn danh trong trình duyệt) | thủ công + e2e |
| A12 | Mở game ở 2 tab cùng trình duyệt | Tab mới thắng; tab cũ hiện "Game đang mở ở tab khác" và ngừng gửi dữ liệu | e2e |
| A13 | Mở game ở chế độ ẩn danh/trình duyệt khác | Là người chơi mới (uid mới) | thủ công |
| A14 | Ít hơn `minPlayersToStart` người | Nút "Hiện luật" mờ, tooltip "Cần ít nhất 4 người" | unit |
| A15 | Vào muộn trong PLAY trước `lateJoinCutoffSec` | Gán vai theo thiếu hụt; xuất hiện cạnh trụ; chơi ngay | bot |
| A16 | Vào muộn sau `lateJoinCutoffSec` | Chế độ xem | bot |

## B. Câu hỏi và sợi chỉ

| ID | Tình huống | Hành vi đúng | Test |
|---|---|---|---|
| B01 | Chạm đèn khi đang cầm sợi chỉ | "Giao sợi chỉ trước đã"; không mở thẻ | unit |
| B02 | Chạm đèn trong thời gian khóa sau câu sai | Đèn hiện vòng đếm ngược; không mở thẻ | unit |
| B03 | Chạm đèn của vai khác | Đèn mờ, tooltip "Đèn của trụ X" | unit |
| B04 | Hết câu mới | Phát lại câu đã sai ("Ôn lại") | unit |
| B05 | Đã đúng hết mọi câu | Đèn hiện "Bạn đã trả lời đúng hết! Hãy ra bảo vệ các trụ." | unit |
| B06 | Trả lời đúng một câu đã từng đúng (không thể xảy ra theo hàng đợi, nhưng phải chặn ở máy MC) | Ghi `answer` nhưng không tạo sợi chỉ | unit |
| B07 | Bấm `Esc` khi đang mở thẻ | Đóng thẻ, câu về cuối hàng đợi, không phạt | unit |
| B08 | Bấm phím số khi không mở thẻ | Bỏ qua | unit |
| B09 | Gửi trả lời 2 lần (double click, mạng chậm) | Chỉ xử lý 1 lần (dedupe theo `seq`) | unit |
| B10 | Báo động bắt đầu khi đang mở thẻ | Thẻ giữ nguyên, banner báo động hiện trên thẻ; câu kế tiếp ưu tiên chủ đề đợt | unit |
| B11 | Mất mạng ngay sau khi bấm trả lời | Hành động nằm trong hàng đợi gửi; có mạng lại thì gửi; máy MC xử lý đúng 1 lần | e2e |
| B12 | PLAY kết thúc khi đang mở thẻ | Thẻ đóng; câu không được tính | unit |
| B13 | Đang cầm sợi chỉ khi PLAY kết thúc | Sợi chỉ không được tính; tổng kết cá nhân ghi "1 sợi chỉ chưa kịp giao" | unit |

## C. Giao sợi chỉ, trần, hàng chờ

| ID | Tình huống | Hành vi đúng | Test |
|---|---|---|---|
| C01 | Giao cho trụ mình, còn dư chỗ | `h += delta` | unit |
| C02 | Giao cho trụ quốc tế đang chạm trần | `pending += 1`; laptop: "Trụ đã chạm trần · sợi chỉ sẽ chờ nối" | unit |
| C03 | `h` cách trần ít hơn `delta` | `h = cap`, sợi chỉ coi như đã dùng | unit |
| C04 | Trụ Dân tộc cao lên | `cap` quốc tế tăng; áp hàng chờ ngay, có hiệu ứng nối | unit |
| C05 | Trụ Dân tộc bị đánh tụt dưới trụ quốc tế | Trụ quốc tế **giữ nguyên** độ cao, chỉ không tăng thêm được | unit |
| C06 | Trụ đã 100% | Sợi chỉ vào hàng chờ (dự trữ); bị đánh tụt thì tự bù | unit |
| C07 | Hàng chờ đạt `pendingMax` | Sợi chỉ vẫn được giao (người chơi không bị chặn), nhưng không cộng thêm; laptop: "Hàng chờ đã đầy · hãy ra bảo vệ" | unit |
| C08 | Người vai quốc tế giao cho trụ Dân tộc ngoài báo động | Từ chối: "Chỉ trụ Dân tộc tự xây được trụ này"; vẫn cầm sợi chỉ | unit |
| C09 | Giao cho trụ quốc tế khác ngoài báo động | Từ chối: "Giao về trụ của bạn, hoặc chi viện trụ đang bị nhắm"; vẫn cầm | unit |
| C10 | Giao chi viện cho trụ đang bị nhắm | Cộng vào lá chắn đợt hiện tại; trụ không cao lên | unit |
| C11 | Người cùng vai giao cho trụ mình khi trụ mình bị nhắm | Tính là BUILD (không phải chi viện); họ góp lá chắn bằng cách **đứng** trong vòng | unit |
| C12 | Vị trí trên máy MC lệch xa so với máy người chơi (lag) | Chấp nhận nếu `dist ≤ deliverRadius + deliverDistanceTolerance`; nếu không, từ chối "Lại gần trụ hơn", vẫn cầm | unit |
| C13 | Trụ có `M[p]` = 1 hoặc 2 | `delta` dùng `minEffectiveMembers` (=3) | unit |

## D. Báo động và lá chắn

| ID | Tình huống | Hành vi đúng | Test |
|---|---|---|---|
| D01 | Hai trụ cùng thấp nhất | Chọn theo `targetTieBreakOrder` | unit |
| D02 | Trụ Dân tộc là thấp nhất | Trụ Dân tộc bị nhắm; mọi vai được chi viện bằng sợi chỉ và đứng vòng | unit |
| D03 | Độ cao thay đổi trong cửa sổ cảnh báo | Mục tiêu **không đổi** | unit |
| D04 | Người đứng ở mép vòng (`d` đúng bằng `ringOuter`) | Tính là trong vòng (bao gồm biên) | unit |
| D05 | Người mất kết nối khi đang đứng trong vòng | Không tính tại `impactAt` | unit |
| D06 | Lá chắn vượt `required` | Thiệt hại 0; hiệu ứng "vòng tay khép kín"; phần dư không cộng gì | unit |
| D07 | `N_warn` nhỏ (ví dụ 3, 5, 6) | `required = max(minRequired, ceil(frac × N))`, tổng các trụ ≤ `floor(0,9 × N)`, tối thiểu 1 mỗi trụ (N = 3: đợt 1 = 2, đợt 3 = 1 mỗi trụ; N = 6: đợt 1 = 5) | unit |
| D08 | Đợt 3: một người đứng giữa hai vòng | Chỉ tính cho một vòng (gần tâm trụ nhất) | unit |
| D09 | Đòn đánh khi máy MC đang mất kết nối | Đồng hồ game dừng (PAUSED); đòn chỉ xảy ra khi máy MC hoạt động lại và `t` tới `impactAt` | e2e |
| D10 | MC bấm "Tạm dừng" trong cửa sổ cảnh báo | Mọi mốc dời đúng bằng thời gian dừng; nhân vật đứng yên; thẻ câu hỏi khóa | unit + e2e |
| D11 | Đợt 1 "Chia để trị": đủ người nhưng một vai < 50% thành viên trong vòng; vai 0 người | Chưa khép kín; `ratio` nhân `unity` = số vai đạt / số vai có người; vai 0 người bỏ qua | unit |
| D12 | Đợt 2 "Gieo thù hằn": người đứng riêng nhóm cùng vai; cặp khác vai ở hai vòng khác nhau; cách đúng `pairDist` | Không tính / không tính / tính | unit |
| D13 | Đợt 3 "Tổng tấn công": `surgeBeforeSec` trước đòn | Trụ có tỉ lệ lá chắn thấp nhất cần 35% N, trụ khác 15% N; hòa theo `targetTieBreakOrder`; tối thiểu 1 mỗi trụ | unit |
| D14 | Hành động gửi sau đòn cuối (trong cảnh kết) | Bỏ qua; RESULTS lúc `playSec` = đòn cuối + `endSceneSec` | unit |

## E. Mạng, đồng bộ, khôi phục

| ID | Tình huống | Hành vi đúng | Test |
|---|---|---|---|
| E01 | Người chơi tải lại trang trong PLAY | Vào lại đúng vai, đúng vị trí gần nhất, đúng trạng thái cầm sợi chỉ; `seq` tiếp tục từ giá trị lớn nhất đã gửi | e2e |
| E02 | Người chơi mất Wi-Fi 10 s rồi có lại | Hành động xếp hàng được gửi bù; nhân vật trên máy khác hiện "bóng" rồi sáng lại; không cộng trùng | e2e |
| E03 | Máy MC tải lại trang trong PLAY | Khôi phục từ snapshot; người chơi thấy lớp phủ "Đang chờ máy MC…" ≤ vài giây; game tiếp tục đúng `t`; không mất/không trùng sợi chỉ | e2e (bắt buộc) |
| E04 | Máy MC mất mạng 20 s | Như E03 nhưng không tải lại trang: máy MC tự nối lại, xử lý hàng đợi hành động theo thứ tự `seq`, dời mốc thời gian | e2e |
| E05 | Máy MC đóng tab hẳn | Mở lại `host.html` trên **cùng trình duyệt** → nút "Tiếp tục phòng {mã}" | thủ công |
| E06 | Máy MC hỏng, phải dùng máy khác | Ngoài phạm vi bản 1: chạy "Chế độ một máy" trên máy khác | thủ công |
| E07 | Đồng hồ máy người chơi lệch giờ thật | Mọi mốc dùng giờ máy chủ Firebase (`serverTimeOffset`), không dùng `Date.now()` thô | unit |
| E08 | Firebase từ chối ghi (rules) | Log lỗi ra console, hiện thông báo nhỏ; không vỡ game | unit (emulator) |
| E09 | Một người gửi hành động giả (sửa code) | Máy MC kiểm: qid thuộc pool của vai, đáp án đúng theo kho của máy MC, đang cầm sợi chỉ, khoảng cách hợp lệ | unit |
| E10 | Cập nhật vị trí đến trễ/không theo thứ tự | Bỏ bản cũ hơn theo `ts` | unit |
| E11 | Laptop yếu (< 30 fps trong 3 s) | Tự chuyển chế độ nhẹ; có nút bật/tắt | thủ công |
| E12 | Trình duyệt không có WebGL | Màn "Máy này không chạy được 3D" + gợi ý dùng Chrome/Edge mới; người chơi vẫn trả lời được ở **chế độ thẻ** (không nhân vật, đèn thành nút bấm, giao sợi chỉ bằng nút) | thủ công |

## F. Kết quả

| ID | Tình huống | Hành vi đúng | Test |
|---|---|---|---|
| F01 | `simulate(log, identity)` | Trùng độ cao thực tế (≤ 0,01) | unit (bắt buộc) |
| F02 | Không ai chi viện cả ván | K1 trùng thực tế; câu nhận xét nhánh "gần như nhau" | unit |
| F03 | Chi viện thừa (lá chắn đã đủ) | K1 có thể cao hơn thực tế; câu nhận xét nhánh "chưa hiệu quả" | unit |
| F04 | Không câu nào đạt ngưỡng lượt | Hạ ngưỡng; vẫn không có thì hiện câu "Không có câu nào bị sai nhiều" | unit |
| F05 | Một người đứng đầu hai danh hiệu | Nhận danh hiệu xét trước; danh hiệu sau trao người kế tiếp | unit |
| F06 | Điểm xét danh hiệu cao nhất = 0 | Ẩn danh hiệu đó | unit |
| F07 | Kết thúc sớm | Kết quả theo `t` hiện tại; nhãn "Kết thúc sớm"; phản thực cắt ở `t` đó | unit |
| F08 | Người vào muộn | Tổng kết cá nhân tính từ lúc vào; tỉ lệ đúng không bị phạt vì vào muộn | unit |
