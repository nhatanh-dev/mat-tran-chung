---
description: Bắt đầu một mốc trong docs/10-roadmap.md (ví dụ /milestone M1)
argument-hint: M0..M7
---

Thực hiện mốc **$ARGUMENTS** theo `docs/10-roadmap.md`.

1. Đọc `docs/progress.md`, mục của $ARGUMENTS trong `docs/10-roadmap.md`, và mọi tài liệu mục đó trỏ tới.
2. Viết kế hoạch ngắn (danh sách file sẽ tạo/sửa, test sẽ viết, rủi ro) rồi bắt đầu làm ngay, trừ khi có mâu thuẫn trong tài liệu: khi đó dừng và hỏi.
3. Viết test cùng lúc với code. Test engine đặt tên theo ID trong `docs/04-edge-cases.md`.
4. Chạy `npm run check` tới khi xanh. Với mốc có giao diện, chạy thêm `npm run test:visual` và xem ảnh.
5. Đối chiếu từng gạch đầu dòng "Xong khi" của mốc; mục nào chưa đạt thì làm tiếp hoặc ghi rõ lý do.
6. Cập nhật `docs/progress.md` (đã xong, còn lại, quyết định mới) và `docs/decisions.md` nếu có ADR mới.
7. Commit với message `M<n>: <tóm tắt>`.
8. Báo người dùng: đã làm gì, đánh đổi, cần tự kiểm gì.
