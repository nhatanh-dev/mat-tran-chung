# 08 · Kế hoạch kiểm thử và tiêu chí bàn giao

Bàn giao chỉ khi **mọi mục "Bắt buộc"** đạt. Kết quả ghi vào `docs/test-report.md` (Claude Code tạo khi chạy).

## 1. Unit test (Vitest) · Bắt buộc
- Toàn bộ `src/engine/` ≥ 90% dòng lệnh.
- Một test cho **mỗi dòng** trong `04-edge-cases.md` nhóm B, C, D, F (đặt tên test theo ID, ví dụ `it('C05 ...')`).
- F01: `simulate(log, identity)` khớp độ cao thực tế (≤ 0,01) trên 20 ván bot ngẫu nhiên.
- Thuật toán phân vai: với n = 1…60 người vào lần lượt, lệch so với mục tiêu ≤ 1 ở mọi trụ.
- Hàng đợi câu hỏi: cùng `roomCode + uid` cho cùng thứ tự trên máy MC và máy người chơi.
- `tests/content.test.ts` theo `07-content.md`.

## 2. Bot mô phỏng cân bằng (`tools/sim`) · Bắt buộc
Chạy engine trực tiếp (không mạng), mô hình di chuyển theo bản đồ thật, thời gian trả lời và thời gian lơ đãng theo `balance.botTargets.humanModel` (mô phỏng người thật chậm hơn máy).

| Chiến lược bot | Mô tả |
|---|---|
| `selfish` | chỉ xây trụ mình, không bao giờ ra vòng hay chi viện |
| `balanced` | xây trụ mình; khi báo động, người gần nhất (≈ `required`) ra vòng, người đang cầm chỉ thả chi viện |
| `allSupport` | **mọi người** bỏ việc ra bảo vệ ở mọi đợt (thừa người), ngoài đợt thì xây bình thường |
| `noDanToc` | người vai Dân tộc không xây trụ Dân tộc (đi chi viện thay) |
| `random` | chọn ngẫu nhiên giữa các hành động hợp lệ |

Chạy mỗi tổ hợp `N ∈ {20, 30, 40}` × độ chính xác `{0,5; 0,65; 0,8}` × 50 ván. Xuất `tools/sim/report.md` (bảng phân bố số sao, avg, trụ thấp nhất).

**Mục tiêu cân bằng** (khớp `balance.botTargets`):

| Chiến lược / chính xác | Kỳ vọng |
|---|---|
| selfish / 0,5 | ≤ 1 sao ở ≥ 90% ván |
| balanced / 0,65 | ≥ 2 sao ở ≥ 80% ván |
| balanced / 0,8 | 3 sao ở ≥ 60% ván |
| allSupport / 0,65 | không đặt ngưỡng; ghi lại để thấy cái giá của việc bảo vệ thừa người (mất thời gian xây) |
| noDanToc / 0,8 | ≤ 1 sao ở ≥ 80% ván |
| mọi chiến lược | 0 sao ở ≤ 10% ván với balanced; game không bao giờ lỗi |

Nếu không đạt: chỉnh **chỉ** `config/balance.json` (thứ tự ưu tiên: `threadsPerMemberToFill`, `damage`, `requiredFrac`, ngưỡng sao), chạy lại, ghi thay đổi vào report.

**T-MOVE-01:** bot từ đèn xa nhất tới vòng của trụ xa nhất ≤ 8 s với `speed` hiện tại.

## 3. Firebase Rules (emulator, `@firebase/rules-unit-testing`) · Bắt buộc
- Người chơi không ghi được `state`, `pstate`, `log`, `snapshot`, `results`, `names`, `meta` của phòng đã có.
- Người chơi không ghi được `roster`/`pos`/`actions` của uid khác.
- Không ghi đè `actions/{uid}/{seq}` đã tồn tại.
- `name` > 32 đơn vị UTF-16 (`roles.nameMaxCodeUnits`) bị từ chối. Đây là lưới an toàn; giới hạn 16 ký tự hiển thị (`roles.nameMaxGraphemes`, chuẩn hóa NFC) do client cắt khi gõ và host kiểm lại, kiểm bằng unit test (`tests/names.test.ts`, ADR-12).
- Máy MC (đúng `hostUid`) ghi được các nhánh của mình.

## 4. E2E (Playwright, Chromium) · Bắt buộc
Dùng Firebase Emulator (`demo-mtc`); kiểm thử tự động không ghi vào project Firebase thật.

| ID | Kịch bản | Đạt khi |
|---|---|---|
| E2E-01 | 1 host + 4 player: chơi trọn LOBBY → DEBRIEF | không lỗi console; kết quả hiện đủ 4 bước |
| E2E-02 | Player tải lại trang lúc đang cầm sợi chỉ (E01) | vào lại đúng vai, vẫn cầm, giao được, không cộng trùng |
| E2E-03 | Player offline 10 s rồi online (E02) | hành động gửi bù đúng 1 lần |
| E2E-04 | Host tải lại trang giữa cửa sổ báo động (E03) | game tiếp tục; mốc thời gian dời đúng; lá chắn tính đúng |
| E2E-05 | Host offline 20 s (E04) | như trên, không cần tải lại |
| E2E-06 | 2 tab cùng player (A12) | tab cũ dừng, hiện thông báo |
| E2E-07 | Vào muộn trước và sau `lateJoinCutoffSec` (A15, A16) | đúng hành vi |
| E2E-08 | MC tạm dừng/tiếp tục, kết thúc sớm | mốc đúng, kết quả có nhãn "Kết thúc sớm" |

## 5. Kiểm tra giao diện · Bắt buộc
Theo `06-ui-ux.md` mục 10, mọi màn ở 4 độ phân giải, 0 lỗi tràn/đè. Lưu ảnh vào `tests/visual/__screens__/` để nhóm xem.

## 6. Load test 30–40 kết nối thật (`tools/loadtest`) · **Bỏ** (người dùng chốt 2026-12-05)
Không viết script 40 bot. Tải thật được kiểm ở tổng duyệt (mục 8, vòng 2) với ≥ 15 laptop thật; ghi lại độ trễ cảm nhận, fps máy chiếu, lỗi console. Bảng dưới giữ làm tham khảo khi tổng duyệt.

- Node script tạo 40 client Firebase độc lập (mỗi client một app instance + anonymous auth riêng), mô phỏng di chuyển 6 Hz và hành động như bot `balanced`, chạy trọn 1 ván với một host thật mở trên trình duyệt.
- Đo và ghi report:

| Chỉ số | Ngưỡng đạt |
|---|---|
| Độ trễ hành động → `pstate` xác nhận (p95) | < 500 ms |
| Độ trễ `pos` giữa hai client (p95) | < 400 ms |
| fps máy host (40 nhân vật, 1920×1080) | ≥ 45 trung bình |
| Số lần cộng trùng / mất hành động | 0 |
| Dung lượng tải xuống toàn phòng / ván | ghi lại; cảnh báo nếu > 300 MB |
| Lỗi Firebase (permission, disconnect) | 0 ngoài các lần ngắt mạng chủ động |

- Thêm một lượt với 40 client trong đó 5 client ngắt/nối lại ngẫu nhiên mỗi 30 s.

## 7. Dự phòng không mạng · Bắt buộc
- Ngắt mạng hoàn toàn máy MC sau khi trang `host.html` đã tải; bấm "Chế độ trình diễn (không mạng)"; MC chạy trọn LOBBY → DEBRIEF với ván bot. Đạt khi không cần mạng, không lỗi console, tổng kết hiện đúng. Kiểm tự động: `tests/e2e/play.spec.ts` (chế độ trình diễn chặn mọi request ra ngoài).

## 8. Playtest người thật · Bắt buộc trước bàn giao
1. **Vòng 1 (≥ 8 người thật, có thể thêm bot Node `tools/loadtest/clients.ts`):** nhóm tự chơi 2 ván. Ghi lại: có ai không hiểu phải làm gì sau thẻ vai không; 20 s báo động có kịp không, có gom được cả lớp không; chữ có đọc được không.
2. **Vòng 2 (tổng duyệt tại phòng học thật hoặc Wi-Fi trường):** máy chiếu thật, ≥ 15 laptop thật. Chạy đúng kịch bản MC 7:30.

Phiếu hỏi nhanh sau mỗi vòng (1–5 điểm): hiểu luật trong 30 s đầu; điều khiển dễ; báo động kịp chạy; chữ dễ đọc; muốn chơi lại. **Đạt khi** trung bình mỗi mục ≥ 4 và không có lỗi chặn ván.

## 9. Danh sách kiểm tra trước giờ thuyết trình (nhóm tự làm)
- [ ] Mở link GitHub Pages trên Wi-Fi của phòng học, vào được Firebase (thử 1 phòng).
- [ ] Máy chiếu: Chrome/Edge mới, tắt chế độ tiết kiệm pin, tab MC ở phía trước, âm lượng bật.
- [ ] Link ngắn (ví dụ bit.ly) trỏ đúng GitHub Pages; chữ link và mã phòng đọc được từ cuối lớp.
- [ ] Mở sẵn tab `host.html` dự phòng (nút "Chế độ trình diễn (không mạng)").
- [ ] Kiểm `config/balance.json` là bản đã chốt sau playtest.

## 10. Tổng duyệt nhóm 5 người (2026-12-05)

- Mở MC bằng `host.html?bots=24` để thêm 24 bot online cùng người thật; mặc định 0 bot. Tên `Bot {n}`, chiến lược balanced của LocalBots, tính vào `roles.maxPlayers` và tuân thủ luật vào muộn. Chọn N để còn đủ chỗ cho người thật. Giữ tham số khi tải lại và bấm “Tiếp tục phòng”. `?local=1&bots=N` vẫn là trình diễn không mạng.
- Hai tab cùng origin/profile dùng chung uid Firebase Anonymous Auth: `getAuth()` dùng persistence LOCAL mặc định của SDK (ưu tiên IndexedDB, rồi localStorage; session là fallback), không chủ động đặt session/inMemory. `auth.currentUser` được dùng lại, `RoomClient.uid = fb.uid`. Session ngẫu nhiên chỉ nhận diện tab; tab mới thắng, tab cũ dừng (A12 / E2E-06). Mở thêm tab không tạo thêm người chơi độc lập khi bộ nhớ LOCAL hoạt động bình thường.
- Trên một máy: mỗi người dùng một profile Chrome/Edge riêng hoặc trình duyệt khác. Có thể dùng một phiên thường và một phiên ẩn danh; nhiều cửa sổ ẩn danh của cùng trình duyệt thường chia sẻ phiên, không tính mỗi cửa sổ là một người. Muốn 5 uid, dùng 5 profile tách biệt; MC nên dùng profile riêng. Giữ tab MC ở phía trước hoặc trên máy riêng.
- Đáp án `single` đã xáo bằng `optionOrder`: seed `room:round:uid:qid`, ổn định trong ván và thay theo ván/người/câu. Thẻ đổi chỉ số hiển thị về chỉ số gốc trước khi gửi `choice`; host so với `answer` gốc. `forces` giữ thứ tự biểu tượng nhất quán; đúng/sai giữ thứ tự cố định. Câu hay sai và tổng kết cá nhân đều dùng `answerText` từ đáp án gốc.
