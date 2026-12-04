# Mặt Trận Chung

Minigame hợp tác nhiều người chơi, 3D low-poly, chạy trên laptop, cho bài thuyết trình môn Tư tưởng Hồ Chí Minh (HCM202), Chương V: đoàn kết quốc tế. Cả lớp (30–40 người) vào một phòng bằng mã 4 số, mỗi người điều khiển một nhân vật thuộc một trong bốn tầng mặt trận, cùng trả lời câu hỏi, nối sợi chỉ và đứng thành vòng tay để dựng đủ bốn trụ mặt trận.

> Repo này hiện là **bộ khởi tạo**: tài liệu đặc tả, nội dung câu hỏi, cấu hình cân bằng, Security Rules và hướng dẫn cho coding agent. Mã nguồn được viết dần theo `docs/10-roadmap.md`.

## Bắt đầu với Claude Code

```powershell
cd mat-tran-chung
git init
claude
```

Trong Claude Code, gõ:

```
Đọc AGENTS.md và toàn bộ docs/ rồi bắt đầu /milestone M0
```

Trước M3 cần có project Firebase: làm theo `docs/11-setup.md` mục 2 và dán `firebaseConfig` vào `src/net/firebaseConfig.ts`.

## Cấu trúc bộ khởi tạo

| Đường dẫn | Nội dung |
|---|---|
| `AGENTS.md`, `CLAUDE.md` | quy tắc làm việc cho coding agent |
| `.claude/commands/` | lệnh `/milestone`, `/check` cho Claude Code |
| `docs/01-concept.md` | concept đã chốt |
| `docs/02-game-rules.md` | luật, công thức, phân hạng, phản thực, danh hiệu |
| `docs/03-flows-and-states.md` | máy trạng thái, luồng người chơi/MC, chế độ một máy |
| `docs/04-edge-cases.md` | toàn bộ trường hợp phải xử lý, mỗi dòng một test |
| `docs/05-architecture.md` | kiến trúc, dữ liệu Firebase, đồng bộ, khôi phục, hiệu năng |
| `docs/06-ui-ux.md` | hình ảnh, bố cục, bảng chữ, âm thanh, kiểm tra giao diện |
| `docs/07-content.md` | quy tắc và nguồn của nội dung ôn tập |
| `docs/08-test-plan.md` | kiểm thử và tiêu chí bàn giao |
| `docs/09-mc-runbook.md` | kịch bản MC 7 phút 30 giây |
| `docs/10-roadmap.md` | lộ trình M0 → M7 |
| `docs/11-setup.md` | cài đặt Firebase, GitHub Pages, emulator, load test |
| `config/balance.json` | mọi con số cân bằng (nguồn sự thật duy nhất) |
| `config/blocked-names.txt` | danh sách tên bị chặn (nhóm tự bổ sung) |
| `content/questions.json` | kho 48 câu hỏi |
| `firebase/database.rules.json`, `firebase.json` | Security Rules và cấu hình emulator |
| `reference/audio.js` | âm thanh WebAudio tổng hợp từ bản thử nghiệm trước, dùng làm tham khảo |

## Việc nhóm cần làm (không giao cho agent)
1. Tạo project Firebase và repo GitHub (`docs/11-setup.md`).
2. Duyệt 6 câu có `review: "team"` trong `content/questions.json` với giáo trình đang học.
3. Bổ sung `config/blocked-names.txt`.
4. Tham gia playtest vòng 1 và tổng duyệt vòng 2 (`docs/08-test-plan.md` mục 8).

## Nguồn nội dung
Bộ Giáo dục và Đào tạo (2021), *Giáo trình Tư tưởng Hồ Chí Minh*, Chương V; các nguồn đối chiếu liệt kê ở `docs/07-content.md`. Điểm số, các đợt báo động và vị trí trên bản đồ là mô phỏng, không tái hiện sự kiện lịch sử.
