# 05 · Kiến trúc kỹ thuật

## 1. Quyết định chính

| # | Quyết định | Lý do |
|---|---|---|
| ADR-1 | **Máy MC là nguồn sự thật**: chỉ máy MC tính luật và ghi trạng thái chung | Không cần server riêng; tránh tranh chấp giữa các máy |
| ADR-2 | **Firebase Realtime Database + Anonymous Auth** (gói Spark) | Đồng bộ thời gian thực, miễn phí; 30–40 người nằm xa giới hạn 100 kết nối đồng thời |
| ADR-3 | **Vị trí do máy người chơi tự gửi** (client-authoritative); hành động do máy MC kiểm | Di chuyển mượt; gian lận không quan trọng trong lớp học, nhưng điểm vẫn được kiểm |
| ADR-4 | **Lõi luật là hàm thuần** trong `src/engine/` (không DOM, không Three.js, không Firebase) | Test được bằng Vitest; dùng chung cho bot, chế độ một máy, phản thực |
| ADR-5 | **TypeScript + Vite + Three.js**, hai entry `index.html` (người chơi) và `host.html` (MC) | Đóng gói nhẹ, tách quyền rõ |
| ADR-6 | **GitHub Pages** qua GitHub Actions | Miễn phí; artifact claude.ai chặn kết nối ra ngoài nên không dùng được |
| ADR-7 | **Font đóng gói sẵn** (Be Vietnam Pro qua `@fontsource/be-vietnam-pro`, subset latin + vietnamese, woff2) | Không phụ thuộc Google Fonts khi mạng trường chặn |
| ADR-8 | Cấu hình Firebase web **được commit** (`src/net/firebaseConfig.ts`) | Đây là định danh công khai; bảo mật nằm ở Security Rules |

## 2. Cấu trúc thư mục đích

```
src/
  engine/            # luật thuần, không phụ thuộc trình duyệt
    types.ts         # Role, Phase, Pillar, Action, Event, State...
    balance.ts       # nạp + kiểm schema config/balance.json
    questions.ts     # nạp + kiểm content/questions.json, hàng đợi cá nhân (seeded)
    roles.ts         # thuật toán phân vai
    pillars.ts       # delta, cap, addToPillar, applyPending
    waves.ts         # chọn mục tiêu, required, shield, impact
    reducer.ts       # hostReduce(state, input, now) -> {state, events}
    results.ts       # stars, mostWrong, titles, personal summary
    simulate.ts      # simulate(log, balance, transform), K1, K2
    rng.ts           # PRNG có hạt giống (mulberry32) + hash chuỗi
  net/
    firebaseConfig.ts
    firebase.ts      # init app/auth/db, serverTimeOffset
    roomHost.ts      # máy MC: tạo phòng, nghe roster/pos/actions, ghi state/pstate/log/snapshot
    roomClient.ts    # người chơi: join, gửi pos/actions, nghe state/pstate/pos
    loopback.ts      # mạng giả trong bộ nhớ: bot + chế độ một máy + test
    clock.ts         # serverNow(), gameTime từ state
  render/
    scene.ts         # renderer, camera, ánh sáng, chất lượng tự động
    world.ts         # mặt đất, quảng trường, lối đi, trụ, đèn, vạch trần
    character.ts     # nhân vật chibi low-poly + hoạt ảnh
    effects.ts       # sợi chỉ bay, mây đen, nứt, vòng tay, pháo sáng
    nameplates.ts    # bảng tên (canvas texture, có cache)
  ui/
    player/          # màn vào phòng, thẻ vai, HUD, thẻ câu hỏi, tổng kết
    host/            # lobby/QR, HUD máy chiếu, bảng kết quả, điều khiển MC
    common/          # nút, toast, overlay, i18n (strings.vi.ts)
  audio/sfx.ts       # WebAudio tổng hợp (xem reference/audio.js)
  player.ts          # entry người chơi
  host.ts            # entry MC
tools/
  sim/               # bot mô phỏng cân bằng (Node, dùng engine trực tiếp)
  loadtest/          # 30–40 client thật kết nối Firebase (Node)
tests/               # Vitest unit + Playwright e2e/visual
```

## 3. Mô hình dữ liệu Firebase

Gốc: `/rooms/{code}` (`code` = 4 chữ số). Ai đã đăng nhập ẩn danh đều đọc được phòng; quyền ghi tách theo nhánh.

| Đường dẫn | Ai ghi | Nội dung | Tần suất |
|---|---|---|---|
| `meta` | MC (tạo một lần) | `{hostUid, createdAt, version}` | 1 lần |
| `roster/{uid}` | chính người chơi | `{name, joinedAt, session}` | khi vào / đổi tab |
| `pos/{uid}` | chính người chơi | `{x, z, ry, a, ts, r?}`: tọa độ làm tròn `posQuantize`, góc quay, `a` = hoạt ảnh (0 đứng, 1 chạy, 2 trả lời, 3 cầm chỉ), `ts` = giờ máy chủ, `r` = vai (chỉ để máy khác tô màu áo; máy MC không tin trường này, ADR-15) | ≤ `posHz` khi có di chuyển, 1/`heartbeatSec` khi đứng yên |
| `actions/{uid}/{seq}` | chính người chơi, **chỉ tạo mới** | `{type: "answer"|"deliver"|"close_card", round, qid?, choice?, pillar?, x, z, ts}`. `seq` là số nguyên tăng dần, **khóa viết đủ 9 chữ số có số 0 đứng đầu** (`000000042`) để sắp xếp đúng. `seq` tăng xuyên suốt các ván; máy MC bỏ hành động có `round` khác ván hiện tại | theo hành động |
| `pstate/{uid}` | MC | `{name, role, carrying, answered: {qid: 0|1}, lockUntil, lastSeq, toast?, rejected?}`: `name` = tên sau khi khử trùng; `rejected: "full"|"name"` khi máy MC từ chối vào phòng (A03, tên cấm) | khi đổi |
| `state` | MC | trạng thái công khai (bảng dưới) | `stateHz` |
| `log/{seq}` | MC | event log (`02` mục 7.1); khóa 6 chữ số, giá trị là **chuỗi JSON** của sự kiện (ADR-17) | theo sự kiện |
| `snapshot` | MC | `{json, savedAt, logLen}`: `json` = chuỗi JSON toàn bộ trạng thái nội bộ trừ log; `logLen` = số sự kiện log đã có lúc lưu | mỗi `snapshotEverySec`, và luôn kèm khi `pstate` đổi |
| `results` | MC | `{json}`: chuỗi JSON kết quả cuối ván (sao, phản thực, câu sai, danh hiệu, tổng kết cá nhân) | 1 lần mỗi ván |
| `names` | MC | `{uid: name}`: tên đã khử trùng (và tên MC đổi, A08) của mọi người; máy người chơi dùng để vẽ bảng tên người khác thay cho tên trong `roster` | khi đổi |

`state` gồm: `phase`, `round` (số ván), `phaseStartAt` (giờ máy chủ), `pausedAt|null`, `pauseReason: "mc"|"host_offline"|null`, `pausedTotal` (ms đã dừng trong pha), `hostBeat` (giờ máy chủ, ghi cùng nhịp `stateHz`), `pillars: {p: {h, pending, cap, members}}`, `wave: {index, targets, focus, status: [{target, inRing, counted, support, shield, required, need, closed, roles}]} | null` (chỉ có trong cửa sổ cảnh báo; mốc cảnh báo, đòn đánh và luật đợt lấy từ `balance.json` theo `index`; `focus` = trụ bị dồn đòn ở đợt "Tổng tấn công", null trước lúc dồn; `required` theo từng trụ vì đợt 3 đổi lúc dồn; `counted` = người được tính vào lá chắn; `support` = số sợi chỉ chi viện đã giao cho trụ trong đợt này (schema mặc định 0); `closed` = chặn hoàn toàn nếu đòn tới lúc này; `roles` = `{vai: [trong vòng, cần]}` ở đợt "Chia để trị", null ở đợt khác), `lastImpact: {wave, t, dmg: {p: số}, miss: {p: [vai]}} | null` (kết quả đòn gần nhất, để máy khách hiện gợi ý; `miss` = vai thiếu ở trụ trúng đợt "Chia để trị"), `N`, `endedEarly`, `countdownT: số | null` (giờ game RULES lúc MC bấm "Bắt đầu"; PLAY bắt đầu sau `countdownSec`), `step` (bước RESULTS đang chiếu, 0–3), `hideNames` (MC ẩn tên trên máy chiếu và bảng tên). Không có `phaseEndAt`: máy khách tính `t` từ `phaseStartAt`, `pausedAt`, `pausedTotal` và thời lượng pha trong `balance.json`.

Realtime Database bỏ khóa có giá trị `null`, `{}`, `[]`: máy khách đọc `state`, `pstate` qua schema zod có giá trị mặc định (`src/net/schema.ts`); `log`, `snapshot`, `results` lưu chuỗi JSON nên giữ nguyên kiểu (ADR-17).

### Security Rules (bản đầy đủ ở `firebase/database.rules.json`)
- Mọi đường dẫn yêu cầu `auth != null`.
- `meta`: chỉ ghi khi chưa tồn tại và `newData.hostUid == auth.uid`.
- `state`, `pstate`, `log`, `snapshot`, `results`, `names`: chỉ `auth.uid == meta.hostUid` (luật ghi chung ở `rooms/$code`).
- `roster/{uid}`, `pos/{uid}`: chỉ `auth.uid == $uid`; kiểm kiểu và độ dài (`name` ≤ 16 ký tự).
- `actions/{uid}/{seq}`: chỉ `auth.uid == $uid` **và** `!data.exists()` (không ghi đè, chống gửi lại cùng `seq`).
- Không cho xóa phòng từ client người chơi. Phòng cũ dọn bằng nút "Kết thúc phiên" của MC.

## 4. Đồng bộ thời gian
- Mỗi máy đọc `.info/serverTimeOffset`; `serverNow() = Date.now() + offset`. **Mọi** mốc (`phaseEndAt`, cửa sổ báo động, khóa câu sai) dùng `serverNow()`.
- Thời gian game `t` = `serverNow() − phaseStartAt − tổng thời gian dừng` (máy MC tính; máy khách tính lại từ `state` để vẽ đồng hồ mượt).
- Khi `pausedAt != null`: máy khách đóng băng đồng hồ ở `pausedAt`.

## 5. Vòng lặp máy MC
Chạy mỗi 50 ms (20 Hz) bằng `setInterval` (không phụ thuộc khung hình):
1. Đọc vị trí mới nhất của mọi người (đã nghe qua `onValue(pos)`), đánh dấu hoạt động/không hoạt động theo `ts`.
2. Lấy hành động mới từ hàng đợi (nghe `onChildAdded(actions/{uid})`), sắp theo `(uid, seq)`, bỏ `seq ≤ lastSeq[uid]`.
3. `hostReduce(state, inputs, t)` → trạng thái mới + sự kiện mới.
4. Ghi **một** `update()` nhiều đường dẫn: `log` (sự kiện mới), `pstate` (người có thay đổi), `state` kèm `hostBeat` (tối đa `stateHz`, và ngay khi đổi pha hoặc đợt báo động), `snapshot` (mỗi `snapshotEverySec` và mỗi khi `pstate` đổi).
5. Render cảnh máy chiếu chạy riêng bằng `requestAnimationFrame` (`src/ui/host/projector.ts` + `scene3d.ts`), đọc vị trí từ `HostLoop.seen`; DOM chỉ dựng lại khi đổi `ván:pha:bước`.

**Quan trọng:** tab máy MC phải luôn ở phía trước (trình duyệt làm chậm `setInterval` của tab ẩn). Màn MC hiện cảnh báo đỏ nếu `document.hidden`.

## 6. Khôi phục máy MC (refresh hoặc mất mạng)
1. Khi tạo phòng, máy MC lưu `{roomCode}` vào `localStorage` (`mtc_host_room`). Firebase Anonymous Auth giữ **cùng uid** trong cùng trình duyệt nên Security Rules vẫn nhận là host.
2. Mở lại `host.html`: nếu có `mtc_host_room` và `meta.hostUid == uid hiện tại` → nút "Tiếp tục phòng {mã}".
3. Khôi phục: đọc `snapshot` (`json` gồm `lastSeq` theo từng người, `h`, `pending`, hàng đợi, thống kê; `logLen`; `savedAt`) và `log` (bỏ sự kiện sau `logLen`), rồi:
   - Nếu pha có đồng hồ: `outage = serverNow() − savedAt`; cộng `outage` vào tổng thời gian dừng (game coi như đã tạm dừng trong lúc mất máy MC). Ghi event `pause{host_offline}` + `resume`.
   - Đọc lại mọi `actions` có `seq > lastSeq[uid]` và xử lý theo thứ tự.
   - Màn máy chiếu (WebGL, có thể mất ~1 s) được dựng **trước** khi tính `outage`, để thời gian dựng không bị tính vào giờ game.
4. Người chơi nhận biết máy MC vắng khi `serverNow() − hostBeat > hostStaleSec`: hiện lớp phủ "Đang chờ máy MC kết nối lại…", **vẫn di chuyển được**, đèn không phát câu mới; hành động đã gửi nằm chờ trong `actions`.
5. Không mất/không trùng điểm vì: hành động bất biến (`!data.exists()`), xử lý theo `lastSeq`, và `snapshot` + log được ghi trước khi xác nhận `lastSeq` mới (ghi nguyên tử bằng `update()` nhiều đường dẫn).

## 7. Máy người chơi
- **Dự đoán cục bộ:** nhân vật của mình di chuyển ngay theo phím/chuột; gửi `pos` theo `posHz`.
- **Nội suy** nhân vật người khác với độ trễ `interpolationDelayMs`; bỏ gói `pos` có `ts` cũ hơn gói đã có.
- **Hành động:** `seq` tăng dần, lưu `localStorage` (`mtc_seq_{room}_{uid}`); khi vào lại, `seq = max(local, lastSeq từ pstate) + 1`.
- **Thẻ câu hỏi:** máy người chơi chọn câu từ hàng đợi seeded (bản sao cùng thuật toán với máy MC, `engine/questions.ts`), dùng `pstate.answered` để bỏ câu đã trả lời. Phản hồi Đúng/Sai hiện **ngay** (máy người chơi có đáp án trong kho), nhân vật cầm sợi chỉ ngay (lạc quan). Máy MC xác nhận qua `pstate.lastSeq` + `pstate.carrying` (thường < 300 ms). Nếu máy MC từ chối (ví dụ câu đã từng đúng), máy người chơi bỏ sợi chỉ và hiện toast lý do. Quá 2 s chưa xác nhận thì hiện "Đang gửi…". **Mọi tính điểm chỉ dựa trên máy MC.**
- **Nhiều tab:** `roster/{uid}.session` = id ngẫu nhiên mỗi tab; tab thấy `session` khác của mình thì ngừng.

## 8. Ngân sách hiệu năng

| Hạng mục | Mục tiêu |
|---|---|
| Laptop người chơi tầm trung (GPU tích hợp) | ≥ 50 fps ở 1366×768; ≥ 30 fps ở chế độ nhẹ |
| Máy chiếu (40 nhân vật) | ≥ 45 fps ở 1920×1080 |
| Tam giác mỗi nhân vật | ≤ 600; dùng chung geometry/material, đổi màu bằng uniform hoặc `InstancedMesh` theo bộ phận |
| Bóng | Không dùng shadow map; dùng đĩa bóng mờ dưới chân |
| `devicePixelRatio` | ≤ `maxDpr`; chế độ nhẹ = `lowModeDpr` |
| Kích thước bundle | ≤ 1,5 MB JS gzip (Three.js chiếm phần lớn); font ≤ 150 KB |
| Băng thông | ≈ 40 B mỗi gói `pos`; 40 người × 6 Hz ≈ 10 KB/s lên; mỗi máy nhận ≈ 10 KB/s |
| Dung lượng Firebase mỗi ván 7,5 phút | ước 150–250 MB tải xuống toàn phòng; gói Spark 10 GB/tháng |

Tối ưu bắt buộc: chỉ gửi `pos` khi di chuyển ≥ `posMinMove`; làm tròn tọa độ; máy người chơi **không** nghe `log`, `snapshot`, `pstate` của người khác.

## 9. Triển khai
- `npm run build` → `dist/` gồm `index.html`, `host.html`, assets, font.
- GitHub Actions (`.github/workflows/deploy.yml`): build trên `main` → deploy GitHub Pages. `vite.config.ts` đặt `base` = `/{tên-repo}/`.
- Link chơi: `https://{user}.github.io/{repo}/?room=1234` (QR trên máy chiếu chứa sẵn mã phòng).
- Authorized domains của Firebase Auth phải có `{user}.github.io` và `localhost`.
