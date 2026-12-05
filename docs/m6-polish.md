# Danh sách sửa hình để làm ở M6

> **Trạng thái sau M5-6 (2026-12-05):** đã làm A–E và mục 1–5 (riêng mục 5 chỉ phần viền nhấp nháy + tô trong suốt). **Bỏ** theo người dùng chốt: mây đen (mục 5), mục 6 (atlas bảng tên), mục 7 (4 ô mã phòng, nền 3D màn vào phòng), chi tiết mặt nhân vật.

Ghi từ review ảnh M2b và buổi chơi thử nội bộ của người dùng (2026-12-05). Chưa làm ở M2–M4.

## Ưu tiên cao nhất (sau chơi thử nội bộ; spec ở `docs/06` mục 4.7)

A. **Dẫn đường khi báo động:** cột sáng tím ở trụ mục tiêu thấy từ mọi nơi; mũi tên mép màn hình + khoảng cách khi trụ ngoài khung nhìn; vệt sáng trên đất từ nhân vật tới vòng; trụ mục tiêu nhấp nháy tím trên bản đồ nhỏ. Trong vòng thì tắt hết, hiện "Bạn đang bảo vệ". Máy chiếu: mũi tên lớn vào trụ mục tiêu + số người còn thiếu.
B. **Dự báo mục tiêu:** 20 s trước `warnAt` của đợt `lowest`, hiện "Trụ {X} đang thấp nhất · đợt tới sẽ nhắm vào đây" (chỉ hiển thị).
C. **Chạm trần:** máy chiếu "Trụ Dân tộc cần lên!"; laptop vai Dân tộc banner Quan trọng.
D. **Thông báo 3 cấp:** Khẩn (chữ lớn giữa màn 1,5 s + âm thanh + viền nhấp nháy → thu thành banner), Quan trọng (banner màu + icon, giữ tới hết tình huống), Gợi ý (thanh dưới to hơn, có icon).
E. **Sợi chỉ:** cầm thì to ~2 lần, lơ lửng trên đầu, phát sáng màu vai, vệt sáng khi chạy; giao thì bay xoắn vào trụ + chớp + trụ nảy; rõ trên máy chiếu.

## Sửa hình từ review M2b

Mục nào đổi chữ thì thêm vào `strings.vi.ts` và bảng `docs/06` mục 7 khi làm.

1. **Đèn lồng.** Thân đèn sáng màu kem/vàng ấm (vật liệu tự phát sáng, không ăn bóng), cột sáng ngắn còn khoảng 1/2 và mờ hơn, thêm vòng sáng nhấp nháy dưới chân. Hiện thân đèn tối, nhìn như cái búa hoặc biển báo.
2. **Thẻ vai.** Thêm nhãn ngắn dưới 3 icon luật: "Trả lời → sợi chỉ", "Trần nội lực", "Vòng tay" (khóa mới trong `strings.vi.ts` + bảng `docs/06` mục 7; `→` hiển thị bằng icon như các chuỗi khác).
3. **Màn luật.** Nới thẻ thành `clamp(760px, 55vw, 920px)` để mỗi luật nằm trên một dòng ở 1366×768 (hiện `rules.3` xuống 2 dòng).
4. **Màu trụ Thế giới.** Trụ Thế giới trông nhạt và xám hơn 3 trụ kia. Đây không phải chủ ý: cả 4 trụ dùng cùng cách tô (vòng màu vai xen vòng pha 22% trắng, vật liệu Lambert), nhưng ánh sáng ấm (bầu trời `#FFF6E2`, mặt đất `#B89466`, nắng `#FFE9C7`) làm giảm kênh xanh dương, nên riêng màu xanh `#2F7FD8` bị kéo về xám. Cách sửa dự kiến: bù độ bão hòa/độ sáng cho màu xanh trong 3D (hoặc thêm một chút tự phát sáng màu vai cho thân trụ) để 4 trụ cân nhau dưới cùng ánh sáng; kiểm bằng ảnh toàn cảnh.
5. **Vùng báo động.** Viền ngoài nhấp nháy, phần tô bên trong trong suốt hơn (hiện giống bóng râm). **Mây đen** (docs/06 mục 2) chưa làm: phải xuất hiện khi bắt đầu cửa sổ cảnh báo và trôi từ rìa bản đồ tới trụ mục tiêu trong 15 s; thêm ảnh kiểm ở đầu, giữa và cuối cửa sổ.
6. **Hiệu năng** (từ đo M2b): gộp 30 bảng tên vào một texture atlas (hiện mỗi bảng một texture, một draw call), xem lại quầng đèn cộng sáng; đo lại bằng `npm run perf`.
7. **Màn vào phòng** (docs/06 mục 4.1): tách ô mã thành 4 ô số lớn (M3 dùng một ô chữ giãn cách), nền cảnh 3D quảng trường mờ phía sau.
