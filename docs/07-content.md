# 07 · Nội dung ôn tập

## 1. Phạm vi
Giáo trình Tư tưởng Hồ Chí Minh (Bộ GD&ĐT, 2021), **Chương V, mục II: Tư tưởng Hồ Chí Minh về đoàn kết quốc tế**, gồm: vai trò; lực lượng và hình thức tổ chức (trọng tâm); nguyên tắc. Một số câu liên hệ thực tiễn hôm nay.

## 2. Kho câu hỏi
- File: `content/questions.json`, 48 câu: 16 câu `shared` + 8 câu cho mỗi vai.
- Tỉ lệ hiện tại: tình huống/vận dụng 23 câu, khái niệm 19 câu, mốc sự kiện 6 câu. **Ưu tiên tình huống**; không thêm câu mốc thời gian mới nếu không thay câu mốc cũ.

### Schema mỗi câu

| Trường | Kiểu | Bắt buộc | Ghi chú |
|---|---|---|---|
| `id` | string | có | `S..` chung, `D..` Dân tộc, `E..` Đông Dương, `A..` Á – Phi, `T..` Thế giới |
| `pool` | `shared` \| `dan_toc` \| `dong_duong` \| `a_phi` \| `the_gioi` | có | |
| `kind` | `tinh_huong` \| `khai_niem` \| `moc_su_kien` | có | |
| `topic` | `forces` \| `people_vs_aggressor` \| `tiers` \| `principle` \| `history` \| `today` | có | dùng cho ưu tiên theo đợt |
| `type` | `forces` \| `single` \| `truefalse` | có | `forces` dùng `forceOptions` chung, không có `options` |
| `hypothetical` | boolean | có | `true` → hiện nhãn "Giả định" |
| `prompt` | string | có | ≤ 160 ký tự; ≤ 3 dòng ở 26 px trong khung 760 px |
| `options` | string[] | với `single` | 2–3 đáp án, mỗi đáp án ≤ 48 ký tự |
| `answer` | number | có | chỉ số trong mảng gốc (`truefalse`: 0 = Đúng, 1 = Sai) |
| `explain` | string | có | ≤ 110 ký tự, một câu |
| `source` | string | có | giáo trình hoặc trang đã đối chiếu |
| `review` | `verified` \| `team` | có | `team` = nhóm cần duyệt câu chữ trước khi dùng |

Test bắt buộc (`tests/content.test.ts`): schema đúng; `id` không trùng; đủ 16/8/8/8/8; độ dài trong giới hạn; `answer` hợp lệ; mỗi đợt có ít nhất 3 câu `topic` tương ứng trong pool `shared`.

## 3. Quy tắc viết câu
1. Câu tình huống giả định **phải** bắt đầu bằng "Giả định:" và đặt `hypothetical: true`. Không trình bày tình huống giả định như sự kiện có thật.
2. Không có câu "bẫy chữ", không có đáp án gần đúng gây tranh cãi. Với `forces`, chỉ dùng tình huống mà lực lượng là rõ ràng.
3. Không gắn cứng lực lượng với tầng: tránh câu dạng "Lực lượng X thuộc tầng nào".
4. Câu liên hệ hôm nay chỉ dùng sự kiện có nguồn báo chính thống, ghi rõ là liên hệ.
5. Không nêu tên quốc gia hiện nay như đối thủ; dùng "thế lực xâm lược", "nước X".
6. Câu chữ tiếng Việt có dấu đầy đủ, dùng "–" (gạch ngang dài có khoảng trắng) trong "Việt – Lào", "Á – Phi".

## 4. Nguồn đã đối chiếu (12/2026)

| Nội dung | Nguồn |
|---|---|
| 3 lực lượng: phong trào cộng sản và công nhân quốc tế; phong trào giải phóng dân tộc; phong trào hòa bình, dân chủ thế giới | Giáo trình 2021, Ch.V, II; tóm tắt tại loigiaihay.com ("Tư tưởng Hồ Chí Minh về đoàn kết quốc tế") |
| Đại đoàn kết dân tộc là cơ sở của đoàn kết quốc tế; kết hợp sức mạnh dân tộc với sức mạnh thời đại | Giáo trình 2021, Ch.V, II.1; loigiaihay.com ("Vai trò của đoàn kết quốc tế") |
| Ngọn cờ độc lập, tự do, bình đẳng (với các dân tộc); hòa bình trong công lý (với lực lượng tiến bộ); mặt trận nhân dân thế giới có cả nhân dân Pháp, Mỹ | loigiaihay.com ("Nguyên tắc đoàn kết quốc tế") |
| "Muốn người ta giúp cho, thì trước mình phải tự giúp lấy mình đã" | Tạp chí Giáo chức (vjol.info.vn), 3/2026, dẫn Hồ Chí Minh |
| "Đem sức ta mà giải phóng cho ta" (8/1945); "một dân tộc không tự lực cánh sinh…" | vcci.com.vn, bài "Tự lực, tự cường: từ tư tưởng Hồ Chí Minh…" |
| "Giúp bạn là tự giúp mình" (quan hệ Việt – Lào) | daibieunhandan.vn; tcnnld.vn |
| Việt Minh thành lập 19/5/1941 | Tư liệu lịch sử Mặt trận |
| 11/3/1951 Tuyên Quang: hội nghị các mặt trận Liên Việt, Neo Lào Itxala, Khơme Itxarắc | Bảo tàng Lịch sử Quốc gia (baotanglichsu.vn) |
| Việt Nam tham gia gìn giữ hòa bình Liên Hợp Quốc từ 2014, hai sĩ quan đầu tiên tới Nam Sudan | vietnamplus.vn; news.un.org |
| Diễn đàn quốc tế Á – Phi lần thứ nhất, Hà Nội, 9/9/2025, dịp 70 năm Hội nghị Bandung | baoquocte.vn |

S07, D02, D07, E02, A02, T01 đã được nhóm đối chiếu giáo trình và duyệt ngày 2026-12-05 (`review: "verified"`); giữ nguyên `source`. S07 nhận diện lực lượng tiến bộ, yêu chuộng hòa bình và phân biệt nhân dân tiến bộ ở nước xâm lược với chính quyền gây chiến.
