# 02 · Luật chơi chính xác (spec)

Mọi con số viết dạng `balance.x.y` lấy từ `config/balance.json`. Code **không** được hardcode số. Thời gian trong ván là **thời gian game** `t` (giây, tính từ lúc bắt đầu PLAY, đã trừ thời gian tạm dừng).

## 1. Khái niệm

| Thuật ngữ | Định nghĩa |
|---|---|
| Trụ (pillar) | 4 trụ: `dan_toc`, `dong_duong`, `a_phi`, `the_gioi`. Trụ quốc tế = 3 trụ trừ `dan_toc`. |
| Độ cao `h[p]` | Số thực 0–100 (phần trăm). Khởi đầu `balance.pillars.initial`. Không bao giờ dưới `balance.pillars.floor`. |
| Trần `cap[p]` | `dan_toc`: `balance.pillars.max`. Trụ quốc tế: `min(max, h[dan_toc] + ceilingMargin)`. |
| Sợi chỉ chờ `pending[p]` | Số sợi chỉ đã giao nhưng chưa cộng được vì trụ chạm trần hoặc đã đầy. Tối đa `pendingMax`. |
| Người chơi hoạt động | Có cập nhật vị trí/heartbeat trong `balance.network.playerStaleSec` giây gần nhất. |
| `N` | Số người chơi hoạt động (không tính máy MC/máy chiếu). |
| `M[p]` | Số người chơi hoạt động thuộc trụ `p`. |
| Vòng bảo vệ của trụ `p` | Vành khuyên quanh tâm trụ, khoảng cách `ringInner ≤ d ≤ ringOuter`. |
| Sợi chỉ xây (build) | Sợi chỉ giao cho **trụ của chính mình**. |
| Sợi chỉ chi viện (support) | Sợi chỉ giao cho **trụ đang bị nhắm, khác trụ mình**, trong cửa sổ cảnh báo. |

## 2. Phân vai

- Khi một người vào phòng, máy MC gán vai cho họ ngay và **không đổi** trong suốt ván (kể cả khi tải lại trang).
- Mục tiêu số người theo vai với tổng `n`: `target[dan_toc] = round(n × danTocShare)`, phần còn lại chia đều cho 3 trụ quốc tế (dư thì ưu tiên theo `roles.order`).
- Thuật toán khi có người mới: tính `n = số người hiện có + 1`, tính `target`, chọn trụ có `target[p] − current[p]` lớn nhất; hòa thì theo `roles.order`. `current` chỉ đếm người đang hoạt động.
- Người rời phòng khi còn ở LOBBY quá `playerGhostRemoveSec` bị xóa khỏi danh sách; chỗ trống được bù bởi người vào sau nhờ thuật toán trên. Không di chuyển người đã có vai.

## 3. Câu hỏi và sợi chỉ

### 3.1 Hàng đợi câu hỏi cá nhân
- Mỗi người có hàng đợi riêng, sinh bằng hạt giống `hash(roomCode + ':' + round + ':' + uid)` (máy MC và máy người chơi dùng cùng hàm trong `engine/questions.ts`):
  - Pool riêng = câu `pool == role`; pool chung = câu `pool == "shared"`.
  - Xáo trộn từng pool rồi xen kẽ: riêng, chung, riêng, chung… (hết pool nào thì nối phần còn lại của pool kia).
- **Ưu tiên theo đợt:** trong cửa sổ cảnh báo của một đợt có `topic` khác `mixed`, câu tiếp theo lấy câu **chưa trả lời** đầu tiên trong hàng đợi có `topic` trùng; không có thì lấy câu kế tiếp bình thường.
- Câu đã trả lời (đúng hoặc sai) đi ra khỏi hàng đợi. Khi hàng đợi rỗng: đưa lại các câu **đã trả lời sai** vào hàng đợi (chế độ "Ôn lại"). Khi cả câu sai cũng hết: lamp hiện "Bạn đã trả lời đúng hết! Hãy ra bảo vệ các trụ." và không phát câu nữa.
- Thứ tự đáp án: câu `single` được xáo đáp án theo hạt giống; câu `forces` **giữ cố định** 3 lực lượng (kèm biểu tượng); câu `truefalse` giữ "Đúng | Sai".

### 3.2 Đèn câu hỏi
- Đèn `shared`: mọi người dùng được. Đèn theo vai: chỉ người cùng vai dùng được; người khác thấy đèn mờ và tooltip "Đèn của trụ X".
- Mọi đèn đều phát câu **từ hàng đợi cá nhân** (cả chung lẫn riêng), nên người chơi không cần chọn đèn.
- Chạm đèn (khoảng cách ≤ `lampRadius`) khi **không cầm sợi chỉ** và **không bị khóa** → mở thẻ câu hỏi. Nhiều người dùng một đèn cùng lúc được.
- Đang cầm sợi chỉ mà chạm đèn → nhắc "Giao sợi chỉ trước đã".

### 3.3 Thẻ câu hỏi
- Thẻ mở thì nhân vật đứng yên. Trả lời bằng phím `1`/`2`/`3` hoặc chuột. `Esc` đóng thẻ, câu quay lại cuối hàng đợi, **không phạt**.
- Đúng: hiện "Đúng!" 0,6 giây, nhân vật cầm 1 sợi chỉ màu vai.
- Sai: tô đáp án đúng, hiện `explain` trong `wrongRevealMs`; đèn khóa riêng người đó `wrongLockMs`.
- **Chỉ lần trả lời đúng đầu tiên** của một người cho một câu mới tạo sợi chỉ (`threadOnlyOnFirstCorrectPerQuestion`). Câu ôn lại trả lời đúng vẫn tạo sợi chỉ nếu trước đó người đó chưa từng đúng câu này.
- Thẻ vẫn mở khi có báo động; banner báo động hiện trên thẻ.

### 3.4 Giao sợi chỉ (máy MC quyết định)
Người chơi chạm trụ `q` (khoảng cách ≤ `deliverRadius`) khi đang cầm sợi chỉ. Máy MC xử lý theo thứ tự:

```
if not carrying(player): bỏ qua
if dist(lastPos(player), pillar q) > deliverRadius + deliverDistanceTolerance: từ chối ("Lại gần trụ hơn")
if q == role(player):
    kind = BUILD
else if wave đang cảnh báo AND q thuộc mục tiêu của wave:
    kind = SUPPORT
else if q == dan_toc and role(player) != dan_toc:
    từ chối ("Chỉ trụ Dân tộc tự xây được trụ này")
else:
    từ chối ("Giao về trụ của bạn, hoặc chi viện trụ đang bị nhắm")
carrying(player) = false
ghi event deliver{kind, q}
```

- **BUILD:** `addToPillar(q, delta(q))` với `delta(q) = 100 / (threadsPerMemberToFill × max(minEffectiveMembers, M[q]))`.
- **SUPPORT:** cộng `supportThreadWeight` vào lá chắn của trụ `q` cho đợt hiện tại. **Không** làm trụ cao lên.

`addToPillar(q, d)`: nếu `h[q] + d ≤ cap[q]` thì `h[q] += d`; nếu không, phần dư đổi thành `pending[q] += 1` (tính tròn: mỗi sợi chỉ hoặc cộng đủ, hoặc vào hàng chờ trọn vẹn; nếu chỉ cộng được một phần thì cộng tới `cap` và phần còn lại không giữ). `pending` không vượt `pendingMax`.

**Áp hàng chờ:** mỗi khi `cap[q]` tăng hoặc `h[q]` giảm (do đòn), máy MC lần lượt lấy sợi chỉ từ `pending[q]` cộng vào `h[q]` theo `delta(q)` hiện tại cho tới khi chạm trần hoặc hết hàng chờ.

### 3.5 Khi trụ của mình đã đầy hoặc chạm trần
Người chơi luôn có việc có ích, không cần cơ chế mới:
1. **Tiếp tục trả lời và giao sợi chỉ:** sợi chỉ vào hàng chờ, tự cộng khi trần nâng lên hoặc khi trụ bị đánh tụt (đóng vai dự trữ).
2. **Ra bảo vệ** trụ đang bị nhắm khi có báo động.
3. Người vai Dân tộc: xây trụ Dân tộc để nâng trần cho cả ba trụ quốc tế.

Laptop hiện gợi ý ngắn đúng lúc: "Trụ đã chạm trần · sợi chỉ sẽ chờ nối" hoặc "Trụ đã đầy · sợi chỉ thành dự trữ".

## 4. Đợt báo động

### 4.1 Lịch
Ba đợt theo `balance.waves`. Mỗi đợt có `warnAt` (bắt đầu cảnh báo) và `impactAt` (đòn đánh), cửa sổ cảnh báo = `[warnAt, impactAt)`, và một luật riêng `rule` (mục 4.7). Lịch: 40/60, 105/125, 175/195. **Đòn 3 là sự kiện cuối:** `playSec = impactAt đòn cuối + endSceneSec` (195 + 8 = 203). Sau đòn cuối máy MC không nhận hành động (trả lời, giao chỉ); `endSceneSec` giây còn lại là cảnh kết (docs/06 mục 4.8), hết giờ thì sang RESULTS như cũ.

### 4.2 Chọn mục tiêu (tại thời điểm `warnAt`)
- `target = "lowest"`: trụ có `h` nhỏ nhất (kể cả `dan_toc`); hòa thì theo `targetTieBreakOrder`.
- `target = "all"`: cả 4 trụ.
- Mục tiêu **cố định** trong suốt cửa sổ cảnh báo, không đổi khi độ cao thay đổi.

### 4.3 Lá chắn và số người cần
- `required` (mỗi trụ mục tiêu, lúc `warnAt`) `= max(minRequired, ceil(requiredFrac × N_warn))`, với `N_warn` là `N` tại `warnAt`. Báo động **gom cả lớp**: `requiredFrac` = 0,8 ở đợt 1–2 (một trụ), 0,2 mỗi trụ ở đợt 3 (bốn trụ); `minRequired` = 1.
- **Trần tổng:** tổng `required` của mọi trụ mục tiêu trong một đợt ≤ `floor(maxTotalRequiredFrac × N_warn)` (`maxTotalRequiredFrac` = 0,9). Vượt trần thì chia đều: `required = max(1, floor(trần / số trụ mục tiêu))`. Ví dụ: N = 3, đợt 1 → 2; đợt 3 → 1 mỗi trụ. N = 30 → đợt 1: 24; đợt 3: 6 mỗi trụ.
- Lá chắn của trụ `p` tại thời điểm `impactAt`:
  `shield[p] = defenderWeight × (số người được tính trong vòng bảo vệ của p, mọi vai) + supportThreadWeight × (số sợi chỉ chi viện giao cho p trong cửa sổ)`. "Được tính" = mọi người hoạt động trong vòng, trừ đợt "Gieo thù hằn" (mục 4.7).
- Người đang mở thẻ câu hỏi vẫn được tính nếu đang đứng trong vòng (đèn không nằm trong vòng nên trường hợp này hiếm).
- Một người chỉ được tính cho **một** vòng (vòng gần tâm nhất nếu chồng lấn; với bản đồ chuẩn các vòng không chồng nhau).

### 4.4 Hiển thị trong cửa sổ cảnh báo (cập nhật `stateHz`)
Máy chiếu và mọi laptop hiện cho từng trụ mục tiêu: **"Đang bảo vệ: X người · Lá chắn S/R · Cần thêm K"** với `X` = người trong vòng, `S` = `shield` hiện tại, `R` = `required`, `K = max(0, R − S)`. Khi `S ≥ R` (và đợt 1: đủ mọi vai): đợt 1 "Đủ 4 vai!", đợt 2 "Vòng tay khép kín!", đợt 3 "Đã giữ!"; thanh lá chắn không hiện số vượt mẫu ("R/R ✓"). `X` và "người được tính" luôn là số **người** (mỗi người một lần), không phải số cặp.

### 4.5 Đòn đánh (tại `impactAt`)
```
for p in targets:
    ratio = min(1, shield[p] / required[p]) × unity[p]     # unity = 1 trừ đợt "Chia để trị"
    dmg = damage × (1 − ratio)
    h[p] = max(floor, h[p] − dmg)
    áp hàng chờ của p (mục 3.4)
    nếu p == dan_toc: cap các trụ quốc tế giảm theo; KHÔNG kéo h của trụ quốc tế xuống
ghi event impact{wave, p, shield, required, dmg, defenders: [uid được tính...], unity, missing: [vai thiếu, chỉ đợt 1]}
```
- `ratio = 1`: chặn hoàn toàn, hiệu ứng "vòng tay khép kín" vàng. Đây là phần "thưởng" của vòng tay; không có điểm cộng riêng.
- Trụ bị đánh trúng: hiệu ứng nứt + tụt; **không bao giờ dưới `floor`** (không có "sập").

### 4.6 Kiểm tra 20 giây có đủ để di chuyển
Cửa sổ cảnh báo 20 s (`warnAt` 40/105/175, `impactAt` 60/125/195). Đèn riêng đặt cách tâm trụ mình 12 m (đèn chung giữ trong quảng trường). Theo bản đồ chuẩn: tâm → trụ quốc tế 18 đơn vị (3,0 s), trụ quốc tế → trụ quốc tế khác 31,2 đơn vị (5,2 s), đèn xa nhất → mép ngoài vòng xa nhất 36,5 đơn vị (6,1 s), với `speed = 6`. Cửa sổ 20 giây đủ để: trả lời nốt một thẻ (≤ 10 s) rồi chạy xa nhất (6,1 s). Tiêu chí nghiệm thu trong `08-test-plan.md` (T-MOVE-01): bot từ đèn xa nhất tới vòng của trụ xa nhất ≤ 8 s; playtest thật ≥ 80% người được hỏi trả lời "kịp".

### 4.7 Luật riêng từng đợt (`waves[].rule`, tham số trong `waveRules`)
| Đợt | `rule` | Luật | Hiển thị |
|---|---|---|---|
| 1 "Chia để trị" | `divide` | Với mỗi vai **có người** (`M[r] > 0`), cần `ceil(divideRoleFrac × M[r])` người của vai đó đứng trong vòng trụ mục tiêu (`divideRoleFrac` = 0,5). `unity = số vai đạt / số vai có người`. Lá chắn chỉ khép kín khi `shield ≥ required` **và** mọi vai đạt. | Banner có 4 ô màu vai, ô sáng lên khi vai đó đạt. |
| 2 "Gieo thù hằn" | `pairs` | Chỉ tính người trong vòng có **ít nhất một** người vai khác **cùng vòng** đứng cách ≤ `pairDist` (3 m). Người đứng riêng một nhóm cùng vai không được tính. | Sợi chỉ đỏ nối từng cặp; khói tan quanh họ. |
| 3 "Tổng tấn công" | `surge` | Lúc `warnAt` mỗi trụ cần `requiredFrac` (0,2 × N) như mục 4.3. Tại `impactAt − surgeBeforeSec` (8 s trước đòn): trụ có tỉ lệ `shield / required` thấp nhất (hòa theo `targetTieBreakOrder`) thành trụ **dồn đòn**, cần `ceil(surgeFrac × N)` (0,35); các trụ khác cần `ceil(surgeRestFrac × N)` (0,15). Tối thiểu `minRequired` mỗi trụ; trụ dồn đòn bị cắt để tổng ≤ `floor(maxTotalRequiredFrac × N)` khi còn được. Ghi event `wave_surge{wave, focus, required}`. | Laptop: "Dồn đòn: {X} — chi viện!" kèm mũi tên. |

Mô phỏng phản thực (mục 7.3) tái lập cả ba luật từ log: đợt 1 tính `unity` theo vai người trong vòng; đợt 2 dùng danh sách người được tính đã ghi trong `wave_impact` (K1 không còn ai khác vai trong vòng nên không còn cặp); đợt 3 chọn lại trụ dồn đòn theo lá chắn của chính kịch bản tại `wave_surge`.

## 5. Cân bằng theo sĩ số và mất kết nối
- `delta(q)` dùng `M[q]` **tại thời điểm giao**, có sàn `minEffectiveMembers`: trụ ít người không bị chậm vô lý, trụ nhiều người không đầy quá nhanh.
- `required` dùng `N_warn`: lớp 20 người cần ít người bảo vệ hơn lớp 40 người.
- Người mất kết nối: không tính vào `N`, `M[p]`, vòng bảo vệ; nhân vật hiện mờ ("bóng") và biến mất sau `playerGhostRemoveSec`. Sợi chỉ đang cầm vẫn giữ trên máy MC; vào lại thì tiếp tục cầm.
- Một trụ có `M[p] = 0` quá 15 giây trong PLAY: máy chiếu hiện cảnh báo cho MC "Trụ X không còn người chơi" kèm nút **"Chuyển 1 người sang trụ X"** (chuyển người vào muộn nhất của trụ đông nhất). Không tự động chuyển.

## 6. Kết thúc và phân hạng

Tại `t = playSec` (đòn cuối + cảnh kết, mục 4.1): `avg = trung bình h của 4 trụ`, `low = min h`. Duyệt `balance.stars` từ trên xuống, lấy mức đầu tiên thỏa **cả** `avg ≥ minAvg` **và** `low ≥ minLowest`.

| Sao | Điều kiện ban đầu | Thông báo cho mọi máy |
|---|---|---|
| 3 | avg ≥ 85 và trụ thấp nhất ≥ 80 | "Mặt trận hoàn chỉnh" |
| 2 | avg ≥ 60 và trụ thấp nhất ≥ 45 | "Mặt trận vững chắc" |
| 1 | avg ≥ 40 và trụ thấp nhất ≥ 20 | "Mặt trận còn lỗ hổng ở trụ {tên trụ thấp nhất}" |
| 0 | còn lại | "Mặt trận chưa thành hình" |

Không có chữ "thua". Thông báo dòng phụ luôn nêu trụ thấp nhất và độ cao của nó.

## 7. Tổng kết

### 7.1 Event log (máy MC ghi, append-only)
Mỗi bản ghi `{seq, t, type, ...}`. Các loại bắt buộc:

| type | Trường |
|---|---|
| `join` / `leave` / `active` / `inactive` | uid, role |
| `answer` | uid, qid, choiceOriginalIndex, correct, firstCorrect |
| `deliver` | uid, role, pillar, kind (`build`/`support`), applied (`h`/`pending`/`none`) |
| `ring_enter` / `ring_exit` | uid, pillar (chỉ ghi trong cửa sổ cảnh báo) |
| `wave_warn` | wave, targets, required{p}, N |
| `wave_surge` | wave, focus, required{p} (đợt "Tổng tấn công") |
| `wave_impact` | wave, per pillar: shield, required, dmg, defenders[uid được tính], unity, missing[vai thiếu, đợt 1] |
| `pillars` | mẫu `h` và `pending` mỗi `counterfactualSampleEverySec` |
| `pause` / `resume` | lý do (`mc`, `host_offline`) |

### 7.2 Mô phỏng tái lập
- Hàm thuần `simulate(log, balance, transform) → timeline` chạy lại toàn bộ ván chỉ từ log.
- `transform = identity` phải cho ra **đúng** chuỗi `h` đã ghi (sai lệch ≤ 0,01). Có unit test bắt buộc.

### 7.3 Phản thực (hai kịch bản, giả định ghi rõ trên màn hình)

**K1 · "Mỗi trụ chỉ lo phần mình".** Giả định:
1. Mỗi sợi chỉ chi viện được giao như sợi chỉ xây cho **trụ của chính người đó**, cùng thời điểm.
2. Người đứng trong vòng của trụ **khác vai mình** không có mặt ở đó. Thời gian họ đã đứng trong vòng (từ `ring_enter`/`ring_exit` trong cửa sổ) được đổi thành sợi chỉ xây cho trụ của họ theo **tốc độ tạo sợi chỉ riêng của họ** trong ván (`số sợi chỉ / thời gian không đứng vòng`), làm tròn xuống, cộng tại thời điểm `impactAt`.
3. Người đứng trong vòng trụ của chính mình vẫn giữ nguyên.

**K2 · "Bỏ bê trụ Dân tộc".** Giả định:
1. Mỗi sợi chỉ xây của người vai Dân tộc được giao **lần lượt** cho 3 trụ quốc tế (vòng tròn: Đông Dương → Á – Phi → Thế giới), cùng thời điểm.
2. Mọi thứ khác giữ nguyên.

**Hiển thị:** biểu đồ đường `avg(h)` theo thời gian (mẫu mỗi 5 giây) cho Thực tế, K1, K2; kèm số sao của từng đường. Câu nhận xét chọn theo kết quả **thực**, không mặc định:

| So sánh (avg cuối) | Câu nhận xét |
|---|---|
| Thực tế − K1 ≥ `tieBand` | "Nhờ chi viện, mặt trận cao hơn {d} điểm so với khi mỗi trụ tự lo." |
| \|Thực tế − K1\| < `tieBand` | "Ván này chi viện và tự lo cho kết quả gần như nhau: {lý do}" với lý do = "các đợt đều chặn được" hoặc "ít người ra bảo vệ" tùy log. |
| K1 − Thực tế ≥ `tieBand` | "Ván này chi viện chưa hiệu quả: nhiều sợi chỉ chi viện tới khi lá chắn đã đủ hoặc đến muộn." |
| Thực tế − K2 ≥ `tieBand` | "Khi bỏ bê trụ Dân tộc, trần nội lực giữ các trụ quốc tế ở mức thấp." |
| \|Thực tế − K2\| < `tieBand` | "Ván này trụ Dân tộc chưa phải điểm nghẽn." |

### 7.4 Câu sai nhiều nhất
- Với mỗi `qid`: `attempts` = số lượt trả lời (mọi người, mọi lần), `wrong` = số lượt sai, `rate = wrong / attempts`.
- Lọc `attempts ≥ mostWrongMinAttempts`; sắp `rate` giảm dần, hòa thì `attempts` giảm dần, rồi `qid`. Lấy `mostWrongCount` câu đầu có `rate > 0`.
- Nếu không đủ câu: hạ ngưỡng xuống `mostWrongFallbackMinAttempts`. Vẫn không có: hiện "Không có câu nào bị sai nhiều. Tuyệt!".

### 7.5 Danh hiệu (chỉ hiện ở màn tổng kết)

| Danh hiệu | Điểm xét | Hòa thì |
|---|---|---|
| Người kiến tạo | số sợi chỉ BUILD (kể cả vào hàng chờ) | tỉ lệ đúng cao hơn → vào phòng sớm hơn |
| Người bảo vệ | số lần có mặt trong vòng của **trụ mục tiêu bất kỳ** tại `impactAt` | tổng giây trong vòng → vào phòng sớm hơn |
| Chiến sĩ đoàn kết | số sợi chỉ SUPPORT + số lần có mặt trong vòng của trụ **khác vai mình** tại `impactAt` | như trên |

- Xét theo thứ tự trên; một người tối đa **một** danh hiệu (đã có thì lấy người kế tiếp). Điểm xét cao nhất bằng 0 thì bỏ danh hiệu đó.
- Lý do cân bằng: ba danh hiệu thưởng ba hành vi khác nhau (xây, giữ, giúp) nên không ai chỉ chạy đi chi viện để lấy danh hiệu; tiêu chí không hiện trong lúc chơi.

### 7.6 Tổng kết cá nhân (laptop)
Số sao chung; số sợi chỉ xây; số sợi chỉ chi viện; số lần bảo vệ; đúng/tổng; danh sách câu mình sai kèm đáp án đúng và `explain`.
