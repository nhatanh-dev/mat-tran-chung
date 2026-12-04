@AGENTS.md

## Ghi chú riêng cho Claude Code
- Trả lời người dùng bằng tiếng Việt, ngắn gọn; giữ thuật ngữ kỹ thuật tiếng Anh khi rõ hơn.
- Bắt đầu mỗi phiên: đọc `docs/progress.md` để biết đang ở mốc nào, rồi đọc lại các tài liệu liên quan tới mốc đó.
- Dùng lệnh `/milestone M<n>` để bắt đầu một mốc và `/check` để chạy kiểm tra trước khi commit (xem `.claude/commands/`).
- Khi tài liệu chưa nói rõ một chi tiết nhỏ (khoảng cách, màu phụ, thời lượng hoạt ảnh), chọn phương án đơn giản nhất khớp concept và ghi vào `docs/decisions.md`. Khi chi tiết ảnh hưởng tới **luật, điểm, nội dung câu hỏi hoặc trải nghiệm người chơi**, hỏi người dùng trước.
- Sau mỗi mốc, báo cho người dùng: đã làm gì, vì sao, đánh đổi quan trọng, và người dùng cần tự kiểm gì (ví dụ mở `npm run dev` xem màn nào).
