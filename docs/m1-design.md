# M1 · Thiết kế lõi luật và phân tích điểm khó

Tài liệu làm việc cho mốc M1 (`docs/10-roadmap.md`). Nguồn luật: `docs/02`, trường hợp: `docs/04`, kiểm thử: `docs/08` mục 1–2. Khi mâu thuẫn, thứ tự ưu tiên ở `AGENTS.md` mục 2.

## 0. Đã có sẵn (đừng viết lại)
- `src/engine/types.ts`: `ROLES`, `INTERNATIONAL`, `Phase`, `Vec`, `Pillars`, `Applied`, `HintKey`, `Action`, `Input`, `GameEvent` (log), `ImpactHit`. Được sửa/bổ sung nếu cần.
- `src/engine/rng.ts`: `hashString` (FNV-1a), `mulberry32`, `rngFrom(seedStr)`, `shuffle`.
- `src/engine/roles.ts`: `roleTargets(n, b)`, `pickRole(current, b)`.
- `src/engine/text.ts`: `graphemes`, `graphemeLength`, `normalizeName`, `foldName`, `isBlockedName`, `parseBlockedNames`, `dedupeName`.
- `src/engine/balance.ts` (zod, `balance`), `src/engine/questions.ts` (zod, `questionBank`).
- `@vitest/coverage-v8` đã cài.

## 1. Module cần viết

| File | Nội dung |
|---|---|
| `src/engine/questions.ts` (bổ sung) | hàng đợi cá nhân: `createQueue(bank, role, seed, answered?)`, `nextQuestion(queue, bank, topic\|null)`, `onAnswered(queue, qid, correct)`, `onClosed(queue, qid)`, `optionOrder(q, seed)`; `queueSeed(room, round, uid)` = `` `${room}:${round}:${uid}` `` |
| `src/engine/pillars.ts` | `initialPillars`, `cap`, `delta`, `addToPillar`, `applyPending`, `build` |
| `src/engine/waves.ts` | `selectTargets`, `requiredFor`, `shieldValue`, `ringOf`, `applyImpact` |
| `src/engine/reducer.ts` | `createGame(roomCode, now)`, `hostReduce(state, input, ctx) → GameEvent[]`, `gameTime(state, now)`, `membersByRole(state)` |
| `src/engine/simulate.ts` | `simulate(log, b, transform: 'identity'\|'k1'\|'k2') → { samples, final }` |
| `src/engine/results.ts` | `computeStars`, `mostWrong`, `awardTitles`, `personalSummary`, `counterfactualComments`, `computeResults` |
| `src/engine/client.ts` | luật phía máy người chơi, thuần: `lampCheck(...)`, `cardKey(...)` |
| `tools/sim/run.ts` | bot cân bằng, xuất `tools/sim/report.md` |

`ctx = { b: Balance; bank: QuestionBank; blocked: readonly string[] }`.

## 2. Điểm khó và cách xử lý

### 2.1 F01: `simulate(log, identity)` phải khớp tuyệt đối (≤ 0,01)
- **Một nguồn công thức:** reducer và simulate **cùng gọi** `pillars.build`, `waves.selectTargets`, `waves.requiredFor`, `waves.applyImpact`. Không viết lại công thức ở simulate.
- **Simulate chạy theo thứ tự log**, không theo đồng hồ. `wave_warn` và `wave_impact` trong log là **điểm kích hoạt**; simulate **tự tính lại** mục tiêu (`selectTargets` trên trụ mô phỏng) và lá chắn (từ trạng thái vòng mô phỏng), vì ở K1/K2 trụ thấp nhất có thể khác thực tế. `required` dùng `N` ghi trong `wave_warn` (sĩ số giống nhau ở mọi kịch bản).
- **`M[q]` tái dựng từ log:** reducer phải ghi đủ `join` (kèm role) cho **mọi** người có vai lúc bắt đầu PLAY và lúc vào muộn, và `active`/`inactive` mỗi khi trạng thái hoạt động đổi trong PLAY. Simulate đếm `members[role]` = số người active của vai đó.
- **Vòng bảo vệ:** trong cửa sổ cảnh báo, reducer ghi `ring_enter`/`ring_exit` cho vòng của **mọi trụ** (không chỉ trụ mục tiêu), để K1/K2 tính được lá chắn của trụ mục tiêu khác. Khi người chơi thành inactive, ghi `ring_exit` trước (D05). Sau `wave_impact`, ghi `ring_exit` cho tất cả và xóa trạng thái vòng.
- **Mẫu `pillars`:** ghi tại `t = 0`, mỗi `counterfactualSampleEverySec`, và **một mẫu cuối** lúc kết thúc (kể cả kết thúc sớm). Test F01 so mọi mẫu của simulate với mẫu trong log.
- Test F01 chạy trên **20 ván bot ngẫu nhiên** (`docs/08` mục 1), dùng chung bộ lái bot với `tools/sim` (tách phần bot thành module import được, ví dụ `tools/sim/bots.ts`).

### 2.2 Số thực
- `ceil(0.1 × 30)` ra 4 do `0.1 × 30 = 3.0000000000000004` → `requiredFor` dùng `Math.ceil(frac × N − 1e-9)`.
- So `h` với `cap` có dung sai `EPS = 1e-9` để không "tiêu" sợi chỉ chỉ để cộng 1e-15.

### 2.3 `addToPillar` (C01, C02, C03, C06, C07)
```
c = cap(q)
if h < c − EPS:  h = min(c, h + d); return 'h'        # C01; C03: cộng tới cap, phần dư bỏ
elif pending < pendingMax: pending += 1; return 'pending'   # C02, C06
else: return 'none'                                  # C07 (người chơi vẫn mất sợi chỉ, không bị chặn)
```
- `cap(dan_toc) = max`; `cap(intl) = min(max, h[dan_toc] + ceilingMargin)`.
- `delta(M) = 100 / (threadsPerMemberToFill × max(minEffectiveMembers, M))`.
- `applyPending(q, d)`: lặp `while pending > 0 && h < cap − EPS: pending −= 1; h = min(cap, h + d)`.
- **Khi nào áp hàng chờ:** (a) sau khi sợi chỉ BUILD làm `h[dan_toc]` tăng → áp cho cả 3 trụ quốc tế với `delta(M[r])` hiện tại (C04); (b) sau khi trụ `p` bị đánh tụt → áp cho `p`. C05: trụ Dân tộc tụt thì trụ quốc tế **giữ nguyên** `h` (có thể > cap), chỉ không tăng thêm.
- Đòn đợt "all": xử lý mục tiêu theo `roles.order` (Dân tộc trước), cùng thứ tự ở reducer và simulate.
- `dmg` ghi trong log = độ tụt thực tế (`h_trước − h_sau`, trước khi áp hàng chờ), dùng cho chữ "bị đánh tụt {d}%".

### 2.4 Thời gian, pha, tạm dừng (D09, D10)
- Mọi `Input` mang `now` (giờ máy chủ, ms). State: `phaseStartAt`, `pausedAt|null`, `pausedTotal` (ms trong pha hiện tại).
- `gameTime = max(0, ((pausedAt ?? now) − phaseStartAt − pausedTotal) / 1000)`. Khi tạm dừng, `t` đứng yên nên mọi mốc (đợt, kết thúc) tự dời đúng bằng thời gian dừng.
- Pha: `startRules` (LOBBY→RULES, cần ≥ `minPlayersToStart` người active có vai, hoặc `force` cho `?dev=1`), `tick` tự chuyển RULES→PLAY sau `rulesSec` (đặt `phaseStartAt` của PLAY = mốc lý thuyết, không phải `now`, để không trôi), PLAY→RESULTS khi `t ≥ playSec`, RESULTS→DEBRIEF sau `resultsSec` hoặc `next`; `endEarly` (PLAY→RESULTS, đánh dấu `endedEarly`); `newRound` (DEBRIEF→LOBBY: `round++`, xóa người inactive, **phân vai lại** theo `joinOrder` cho người còn lại, kể cả người xem); `pause{reason}`/`resume` hợp lệ ở RULES/PLAY/RESULTS, trong PLAY ghi event `pause`/`resume`.
- `tick` có thể nhảy qua nhiều mốc (bot dùng bước lớn): xử lý đợt bằng vòng lặp theo thứ tự thời gian (warn rồi impact rồi đợt sau).
- Thứ tự trong một `tick` ở PLAY: hiện diện → cập nhật vòng (nếu đang cảnh báo) → các mốc đợt → mẫu `pillars` → kết thúc.

### 2.5 Hiện diện, `N`, `M[p]` (A10, D05)
- `pos` cập nhật `lastSeenAt = max(lastSeenAt, ts)`; bỏ gói có `ts ≤ posTs` đã có (E10). `join` của uid đã có = vào lại: giữ vai, giữ cầm chỉ (A11, E01).
- Trong `tick`: `active = now − lastSeenAt ≤ playerStaleSec × 1000`. Đổi trạng thái trong PLAY → ghi `active`/`inactive`. Ở LOBBY: inactive quá `playerGhostRemoveSec` → xóa khỏi roster (A10).
- `N` = số người active có vai; người xem (role `null`) không tính.

### 2.6 Vào phòng (A03–A07, A09, A15, A16)
- `join`: đủ `maxPlayers` → từ chối `full`; `normalizeName` rỗng hoặc `isBlockedName` → từ chối `name`; trùng → `dedupeName`. Lỗi ghi vào `state.rejected[uid]` để lớp mạng (M3) báo lại.
- Gán vai ngay bằng `pickRole(đếm người active theo vai)` nếu pha LOBBY/RULES, hoặc PLAY với `t < lateJoinCutoffSec` (vào muộn trong PLAY: ghi `join` vào log). Ngược lại là người xem (`role: null`).

### 2.7 Hành động (B06, B09, B12, B13, C08–C12, E09)
- Dedupe: `seq ≤ lastSeq` → bỏ (B09); luôn cập nhật `lastSeq` kể cả khi hành động bị từ chối hoặc sai `round`.
- Chỉ xử lý khi pha PLAY, người có vai, `round` khớp, `t < playSec` (B12: trả lời sau giờ không tính).
- `answer` (E09): câu phải tồn tại và thuộc pool `shared` hoặc pool của vai; `choice` là **chỉ số gốc** (máy người chơi tự đổi từ thứ tự hiển thị); `correct = choice === q.answer`; `firstCorrect = correct && answered[qid] !== 1`; tạo sợi chỉ khi `firstCorrect` (hoặc `correct` nếu `threadOnlyOnFirstCorrectPerQuestion = false`) **và chưa cầm** (B06). Sai → `lockUntil = t + wrongLockMs/1000`. Ghi `answered[qid] = 1` nếu đúng, giữ 1 nếu đã từng đúng, ngược lại 0. Máy MC **không** giữ hàng đợi câu hỏi (hàng đợi ở máy người chơi và bot) và không ép khóa (chống gian lận không phải mục tiêu, ADR-3).
- `deliver`: đúng thứ tự giả mã `docs/02` mục 3.4, khoảng cách dùng `pos` máy MC đang biết (`null` → "Lại gần trụ hơn"). Bị từ chối thì **vẫn cầm** và đặt `toast`. BUILD thành công: toast theo `applied` (`pending`: `hint.full` nếu `h ≥ max − EPS`, ngược lại `hint.atCap`; `none`: `hint.pendingFull`). SUPPORT: `wave.support[q] += 1`, event `deliver{kind:'support', applied:'none'}`.
- `close_card`: không đổi gì ở máy MC (chỉ tiêu `seq`).
- `toast` trong state người chơi: `{ key: HintKey; n: number }`, `n` tăng mỗi lần để máy người chơi biết có toast mới.
- B13: khi PLAY kết thúc, sợi chỉ đang cầm không tính; tổng kết cá nhân có `carryingAtEnd: true`.

### 2.8 Báo động (D01–D08)
- `selectTargets`: `all` → cả 4 trụ (theo `roles.order`); `lowest` → `h` nhỏ nhất, hòa thì theo `targetTieBreakOrder` (D01). Mục tiêu cố định suốt cửa sổ (D03).
- `requiredFor(N) = max(minRequired, ceil(requiredFrac × N − 1e-9))` với `N` tại `warnAt` (D07).
- `ringOf(pos)`: trụ có `ringInner ≤ d ≤ ringOuter` (bao gồm biên, D04); nhiều vòng thì lấy tâm gần nhất (D08).
- Tại `impactAt`: lá chắn = `defenderWeight × (số người active trong vòng p) + supportThreadWeight × support[p]`; `ratio = min(1, shield/required)`; `dmg = damage × (1 − ratio)`; không dưới `floor`; áp hàng chờ của p. Lá chắn dư không cộng gì (D06).
- State công khai cần hiện "Đang bảo vệ X · Lá chắn S/R · Cần thêm K": cung cấp hàm `waveStatus(state, b)` trả `{ target, inRing, shield, required, need }` cho từng trụ mục tiêu.

### 2.9 Hàng đợi câu hỏi (B04, B05, B07, B10; `docs/02` mục 3.1)
- `createQueue`: xáo pool riêng và pool chung bằng `rngFrom(seed)`, xen kẽ riêng, chung, riêng, chung…, hết pool nào thì nối phần còn lại. Câu đã có trong `answered` (khi vào lại) bị loại; câu `answered = 0` vào danh sách sai.
- `nextQuestion(queue, bank, topic)`: nếu `topic` khác `null`/`mixed` → câu **đầu tiên trong `order`** có topic trùng; không có thì câu đầu `order`. Trả `null` khi cả `order` và danh sách sai đều rỗng (B05: "Bạn đã trả lời đúng hết!").
- `onAnswered`: bỏ câu khỏi `order`; sai thì đưa vào danh sách sai; khi `order` rỗng thì nạp lại danh sách sai vào `order`, bật cờ `review` (B04: "Ôn lại").
- `onClosed` (Esc, B07): đưa câu về cuối `order`, không phạt.
- `optionOrder(q, seed)`: câu `single` xáo đáp án bằng `rngFrom(seed + ':' + qid)`; `forces`, `truefalse` giữ nguyên.
- Test: cùng `room + round + uid` cho cùng thứ tự (máy MC và máy người chơi), `docs/08` mục 1.

### 2.10 Phản thực K1, K2 (`docs/02` mục 7.3)
- **Bước quét trước** trên log để có, cho mỗi uid: `t` lúc vào, số sợi chỉ đã tạo (`answer` có `firstCorrect`), tổng giây đứng trong vòng. `rate = threads / max(1e-9, (endT − joinT) − ringSec)`.
- **K1:** sợi chỉ SUPPORT → BUILD cho trụ của người giao, cùng thời điểm. Người đứng trong vòng trụ **khác vai** không tính vào lá chắn; tổng giây họ đứng vòng khác vai **trong cửa sổ đợt đó** đổi thành `floor(rate × giây)` sợi chỉ BUILD cho trụ của họ, cộng **ngay trước** khi tính đòn tại `impactAt` (quy ước: sợi chỉ làm trong cửa sổ đã kịp tới trước đòn). Vòng còn mở lúc `impactAt` tính tới `impactAt`.
- **K2:** mỗi sợi chỉ BUILD của người vai Dân tộc lần lượt giao cho Đông Dương → Á – Phi → Thế giới (vòng tròn, một bộ đếm cho cả ván), cùng thời điểm.
- **Câu nhận xét** (engine trả khóa chữ + tham số, chữ nằm ở `strings.vi.ts`):
  - K1: `real − k1 ≥ tieBand` → `cf.k1.better {d}`; `k1 − real ≥ tieBand` → `cf.k1.worse`; còn lại → `cf.k1.tie {reason}`, với `reason` = `cf.reason.blocked` nếu mọi `wave_impact` có `dmg = 0` ở mọi trụ, ngược lại `cf.reason.fewDefenders`.
  - K2: `real − k2 ≥ tieBand` → `cf.k2.better`; **mọi trường hợp còn lại** (kể cả K2 cao hơn thực tế) → `cf.k2.tie` (người dùng chốt 2026-12-05).
- Mỗi đường có số sao riêng (`computeStars` trên mẫu cuối). `d` làm tròn số nguyên.

### 2.11 Kết quả (F04–F08, `docs/02` mục 6, 7.4–7.6)
- `computeStars(h)`: duyệt `balance.stars` từ trên xuống, lấy mức đầu thỏa cả `avg ≥ minAvg` và `low ≥ minLowest`; trả `{ stars, avg, lowest: Role, lowestH }`, trụ thấp nhất hòa thì theo `targetTieBreakOrder`. Engine trả khóa `end.{stars}`.
- `mostWrong`: đúng thuật toán mục 7.4, ngưỡng dự phòng khi số câu < `mostWrongCount`; rỗng → `wrong.none` (F04).
- `awardTitles`: thứ tự Người kiến tạo → Người bảo vệ → Chiến sĩ đoàn kết, mỗi người tối đa một danh hiệu (F05), điểm cao nhất 0 thì bỏ (F06), phá hòa như bảng mục 7.5 (`joinOrder` nhỏ hơn = vào sớm hơn).
- `personalSummary(uid)`: số sao chung; số sợi chỉ xây; số sợi chỉ chi viện; số lần bảo vệ (có trong `defenders` của một trụ mục tiêu); đúng/tổng; danh sách qid đã từng sai; `carryingAtEnd` (B13). Người vào muộn (F08) chỉ tính từ lúc vào, tỉ lệ đúng = đúng/tổng lượt của chính họ.
- Kết thúc sớm (F07): kết quả theo `t` lúc đó, `endedEarly: true`, phản thực cắt ở `t` đó (log dừng tại đó).
- `computeResults` chạy **một lần** khi PLAY kết thúc, lưu vào `state.results`.

### 2.12 Luật phía máy người chơi (`client.ts`)
- `lampCheck({ role, carrying, lockUntil, allDone }, lamp, t)` → `'open' | 'carryFirst' | 'locked' | 'otherLamp' | 'allDone'` (B01, B02, B03, B05). Thứ tự kiểm: đèn vai khác → `otherLamp`; đang cầm → `carryFirst`; đang khóa → `locked`; hết câu → `allDone`.
- `cardKey(cardOpen, key, optionCount)` → `{ type: 'choose', index } | { type: 'close' } | null`: phím `1`/`2`/`3` (trong số đáp án), `Escape` → đóng; thẻ không mở → `null` (B08).

### 2.13 Hiệu năng và tính thuần
- Bot chạy 5 chiến lược × 3 N × 3 độ chính xác × 50 ván ≈ 2 250 ván. **Reducer sửa trực tiếp `state` được truyền vào** (state do bên gọi sở hữu) thay vì sao chép mỗi input; vẫn thuần theo nghĩa của AGENTS.md (không DOM/Firebase/Three, không `Date.now`/`Math.random`, cùng input → cùng kết quả). Ghi ADR-13.
- Không tạo object mới không cần thiết trong vòng `tick`.

## 3. Bot cân bằng (`tools/sim`)
- Thời gian giả lập: bước `dt = 0,2 s` (khớp `posHz` 6 xấp xỉ). Mỗi bước: bot di chuyển với `movement.speed` theo đường thẳng tới đích, gửi `pos` (ts = now), gửi hành động, rồi `tick`.
- Mô hình người (`botTargets.humanModel`): thời gian trả lời đều trong `[answerSecMin, answerSecMax]`; mỗi chu kỳ có xác suất `idleChancePerCycle` đứng yên `idleSec` giây. Trả lời đúng với xác suất bằng độ chính xác; sai thì chọn một đáp án sai, chờ `wrongLockMs` rồi trả câu tiếp ở cùng đèn.
- Bot dùng hàng đợi `questions.ts` như người thật, đèn gần nhất hợp lệ (chung hoặc của vai), giao sợi chỉ khi trong `deliverRadius` của trụ.
- Chiến lược (`docs/08` mục 2): `selfish`, `balanced` (khi cảnh báo: khoảng `required` bot gần nhất mỗi trụ mục tiêu ra vòng tới hết đòn; bot đang cầm chỉ mà trụ mục tiêu gần hơn trụ mình thì thả chi viện), `allSupport` (mọi bot ra vòng gần nhất ở mọi đợt, bot đang cầm chỉ thả chi viện trước), `noDanToc` (bot vai Dân tộc không xây trụ Dân tộc, chỉ chi viện trong cửa sổ, ngoài cửa sổ giữ chỉ và chờ), `random`.
- Sĩ số N ∈ {20, 30, 40} × độ chính xác {0,5; 0,65; 0,8} × 50 ván, hạt giống cố định → report tái lập được.
- `tools/sim/report.md`: bảng mỗi tổ hợp (phân bố 0–3 sao, avg trung bình, trụ thấp nhất trung bình), bảng đối chiếu mục tiêu `balance.botTargets` (đạt/không), số lỗi (phải 0), và **nhật ký chỉnh `balance.json`** (giá trị cũ → mới, lý do). Chỉ chỉnh theo thứ tự ưu tiên `docs/08` mục 2: `threadsPerMemberToFill`, `damage`, `requiredFrac`, ngưỡng sao.
- **T-MOVE-01:** test tính khoảng cách từ đèn xa nhất tới mép ngoài vòng của trụ xa nhất, chia `speed`, phải ≤ 8 s.

## 4. Test (Vitest, tên theo ID)
- Một `it('<ID> …')` cho **mỗi dòng** nhóm B, C, D, F của `docs/04`, kể cả dòng ghi "e2e" nếu phần lõi kiểm được bằng unit (D09: tạm dừng ngầm khi máy MC vắng = `pause{host_offline}`; B11: hành động đến muộn xử lý đúng một lần). Nhóm A: A04–A07, A09, A10, A14–A16 phần thuật toán.
- Phân vai: n = 1…60 vào lần lượt, mọi lúc lệch ≤ 1 so với `roleTargets(n)`.
- F01 trên 20 ván bot ngẫu nhiên.
- Test mọi khóa chữ engine trả về (`HintKey`, `cf.*`, `end.*`, `wrong.none`, …) có trong `STRINGS`. Thêm khóa thiếu vào `src/ui/common/strings.vi.ts`, chữ lấy nguyên văn từ `docs/02` mục 7.3 và `docs/06` mục 7: `cf.k1.better`, `cf.k1.tie`, `cf.k1.worse`, `cf.k2.better`, `cf.k2.tie`, `cf.reason.blocked`, `cf.reason.fewDefenders`, `end.early` ("Kết thúc sớm"), `summary.carrying` ("1 sợi chỉ chưa kịp giao").
- Coverage: `vitest run --coverage` trong `npm run test`, ngưỡng ≥ 90% dòng cho `src/engine/**` (cấu hình `test.coverage` trong `vite.config.ts`).

## 5. Cách hiểu đã chốt khi triển khai
- **F02 "Không ai chi viện cả ván"** = không có sợi chỉ SUPPORT **và** không ai đứng trong vòng của trụ khác vai mình trong cửa sổ cảnh báo. Đây là hai hành vi mà K1 thay đổi (`docs/02` mục 7.3), nên chỉ khi cả hai vắng mặt thì K1 mới trùng thực tế.
- Khi một tick vượt nhiều mốc, xử lý từng mốc theo thời gian game; tại cùng thời điểm xử lý đòn trước mẫu trụ. Hành động ở đúng impactAt thuộc ngoài cửa sổ chi viện.
- Đánh giá từng mục tiêu bot riêng cho mỗi sĩ số; giới hạn 0 sao của balanced áp riêng cho từng độ chính xác.
- Bot bắt đầu chu kỳ câu hỏi mới sau khi giao chỉ hoặc hết khóa câu sai. Nếu rơi vào lượt lơ đãng, bot đợi thêm idleSec trước khi tìm câu tiếp theo.
