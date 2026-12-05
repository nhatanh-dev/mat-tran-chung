# 01 · Concept (bản chốt)

> Tài liệu này là **concept đã chốt**. Mọi chi tiết luật, con số, luồng và trường hợp nằm ở `02`–`06`. Khi có mâu thuẫn: `config/balance.json` > `02-game-rules.md` > tài liệu này.

## Một câu

**Mặt Trận Chung** là minigame hợp tác nhiều người chơi, 3D low-poly, chạy trên laptop. Cả lớp cùng **dựng đủ 4 trụ mặt trận** trong khoảng 3 phút 20 giây: trả lời câu hỏi để nhận sợi chỉ, mang sợi chỉ về trụ, và cùng nhau đứng thành **vòng tay** để chặn các đợt "chia để trị".

## Bối cảnh sử dụng

| Mục | Giá trị |
|---|---|
| Môn, nội dung | Tư tưởng Hồ Chí Minh (HCM202), Chương V, mục II: đoàn kết quốc tế (lực lượng, hình thức tổ chức, nguyên tắc) |
| Người chơi | 30–40 sinh viên, mỗi người một laptop, cùng phòng học |
| Người tổ chức | Nhóm thuyết trình (MC) điều khiển từ máy chiếu |
| Tổng thời lượng | 7 phút 30 giây |
| Vào game | Mã phòng 4 số hoặc QR, nhập tên, không cần tài khoản |
| Điện thoại | Không hỗ trợ (ngoài phạm vi) |

## Thông điệp học tập và luật chơi thể hiện

| Ý trong giáo trình | Luật chơi |
|---|---|
| Đoàn kết quốc tế kết hợp sức mạnh dân tộc với sức mạnh thời đại | Sợi chỉ của mọi trụ cùng dựng một mặt trận; chi viện đúng lúc chặn được đòn |
| Không đoàn kết thì bị cô lập, bị chia để trị | Đối thủ luôn nhắm **trụ thấp nhất**; trụ không ai bảo vệ sẽ nứt và tụt |
| Đại đoàn kết dân tộc là cơ sở | **Trần nội lực**: trụ quốc tế chỉ cao hơn trụ Dân tộc tối đa 10 điểm phần trăm (quy ước mô phỏng) |
| Độc lập, tự chủ, tự lực tự cường | Chỉ người vai Dân tộc xây được trụ Dân tộc; quốc tế chỉ che chắn khi trụ đó bị nhắm |
| 4 tầng mặt trận cùng tồn tại | 4 trụ xây song song từ giây đầu |
| 3 lực lượng không gắn cứng với tầng | Câu hỏi về lực lượng xuất hiện ở mọi trụ |
| Phân biệt nhân dân với thế lực xâm lược | Đợt 2 "Gieo thù hằn" và nhóm câu hỏi đi kèm |

**Về trần nội lực.** Luật hiển thị cho người chơi và công thức là **một**: *trụ quốc tế cao tối đa bằng trụ Dân tộc + 10 điểm phần trăm*. Biên 10 điểm là **quy ước mô phỏng** để trụ quốc tế không bị kẹt hoàn toàn trong lúc trụ Dân tộc đang xây; ý học thuật vẫn là "sức mạnh quốc tế phát huy trên nền nội lực". Câu này được ghi rõ trên màn luật và màn tổng kết.

**Đối thủ** là "thế lực xâm lược" khái quát, không đóng vai một quốc gia cụ thể. Ba đợt báo động là **mô phỏng**, không tái hiện sự kiện lịch sử.

## Vai và nhân vật

| Trụ | Màu | Huy hiệu | Tỉ lệ người chơi |
|---|---|---|---|
| Dân tộc | đỏ | ngôi sao | 30% (làm tròn) |
| Đông Dương | xanh lá | dãy núi | phần còn lại chia đều |
| Á – Phi | cam | mặt trời | phần còn lại chia đều |
| Thế giới | xanh dương | địa cầu | phần còn lại chia đều |

- Vai **phân biệt bằng màu và hình huy hiệu**. Ba lực lượng trong câu hỏi dùng biểu tượng riêng (bánh răng, xiềng gãy, bồ câu), không dùng màu vai.
- Nhân vật chibi low-poly dựng bằng code, áo màu vai, huy hiệu trên ngực, bảng tên trên đầu; tóc và màu da ngẫu nhiên. Không vẽ người nước ngoài theo khuôn mẫu dân tộc: 4 vai là 4 tầng mặt trận, không phải 4 quốc gia.

## Vòng chơi của một người

1. Chạy tới **đèn câu hỏi** (đèn chung ở quảng trường, đèn riêng quanh trụ mình).
2. Chạm đèn → **thẻ câu hỏi**. Trả lời đúng → cầm **1 sợi chỉ**.
3. Mang sợi chỉ **về trụ mình** để trụ cao lên.
4. Khi có **báo động**: chạy tới trụ bị nhắm, **đứng trong vòng** (tự nắm tay người bên cạnh) hoặc **thả sợi chỉ chi viện**.

Ba câu luật người chơi cần nhớ:
1. Trả lời đúng → nhận sợi chỉ, mang về trụ của bạn.
2. Trụ quốc tế chỉ cao hơn trụ Dân tộc tối đa 10%.
3. Có báo động → chạy tới trụ bị nhắm, đứng thành vòng tay.

## Thời lượng (7:30)

| Giai đoạn | Thời gian |
|---|---|
| Vào phòng và làm quen điều khiển | 75 giây (MC bấm chuyển khi sẵn sàng) |
| Hiện luật, MC bấm "Bắt đầu" (đếm ngược 3 giây) | ~15 giây (MC quyết) |
| Chơi (3 đợt báo động, đòn 3 là sự kiện cuối + cảnh kết 8 s) | 203 giây |
| Tổng kết (MC bấm qua 4 bước) | ~90 giây |
| MC tương tác, liên hệ bài học | 60 giây |

## Kết thúc

- Thông báo kết thúc **phản ánh đúng thành tích**, gửi tới mọi máy cùng lúc: ★★★ Mặt trận hoàn chỉnh · ★★ Mặt trận vững chắc · ★ Mặt trận còn lỗ hổng · không sao: Mặt trận chưa thành hình. Số sao tính theo **cả độ cao trung bình lẫn trụ thấp nhất**.
- **Phản thực** tính lại từ event log thật, nêu rõ giả định, và **không mặc định** đoàn kết luôn tốt hơn.
- **3 câu cả lớp sai nhiều nhất** theo tỉ lệ sai, có ngưỡng số lượt trả lời tối thiểu.
- **3 danh hiệu**: Người kiến tạo, Người bảo vệ, Chiến sĩ đoàn kết. Không có bảng xếp hạng điểm, không hiện danh hiệu trong lúc chơi.

## Kỹ thuật (tóm tắt)

Three.js + TypeScript + Vite; Firebase Realtime Database + Anonymous Auth; GitHub Pages. Máy MC là nơi duy nhất tính luật. Mục tiêu ổn định **30–40 người chơi đồng thời**. Có chế độ một máy khi mạng lỗi. Chi tiết: `05-architecture.md`.

## Ngoài phạm vi

Điện thoại; chat; tài khoản; lưu lịch sử nhiều ván; thi đấu giữa nhóm; chuyển quyền MC sang thiết bị khác (để dành cho phiên bản sau); thêm cơ chế gameplay mới ngoài concept này.
