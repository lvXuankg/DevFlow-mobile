# Giai đoạn 5 — Offline-First, Xử lý lỗi RFC 7807, QA Toàn diện & Phát hành EAS

[← Quay lại Master Plan](../IMPLEMENTATION_PLAN.md) | [← Giai đoạn 4: Agile, Tìm kiếm, AI, Workspace & Tài khoản](./phase-04-agile-ai-workspace-and-account.md)

---

## 1. Mục tiêu giai đoạn & Điều kiện tiên quyết

### Mục tiêu giai đoạn
Đưa **DevFlow Mobile** từ trạng thái đủ tính năng sang **chuẩn chất lượng Production SaaS sẵn sàng phát hành**, tập trung vào hai trụ cột cuối cùng (`PG-11` + Release Engineering):

1. **Khả năng chống chịu mất mạng & Chuẩn hóa xử lý lỗi (`PG-11` — `M-019`):**
   - Hoàn thiện lớp đọc ngoại tuyến (Offline Read Cache có kiểm soát bảo mật) và hàng đợi ghi ngoại tuyến (**Mutation Outbox Queue**) kèm `SyncBanner` xuyên suốt 4 tab chính.
   - Xử lý trọn vẹn xung đột đồng thời **HTTP 412 Precondition Failed (`ETag` / `If-Match`)** qua giao diện so sánh trực quan (`MOD-44`), cùng **bộ chuẩn 6 trạng thái lỗi RFC 7807 `ProblemDetail` (`SCR-35`)** (401, 429, 503, 413, Uncertain Mutation, 403/404 IDOR-safe Empty).
2. **Kiểm thử QA toàn diện, Kiểm toán bảo mật, CI/CD & Phát hành EAS (`M-020`):**
   - Kiểm tra đối chiếu trực quan toàn bộ **35 màn hình (`SCR-01..35`)** và **44 modal/sheet (`MOD-01..44`)** ở cả chế độ **Dark** và **Daylight Light** theo 12 màn hình tham chiếu `DS-02..04`.
   - Thiết lập pipeline **GitHub Actions CI** cho `DevFlow-mobile`, thực hiện kiểm toán bảo mật di động, chạy Smoke Test end-to-end với backend DevFlow thật, và cấu hình **EAS Build** (`development` / `preview` / `production`).

### Điều kiện tiên quyết (Prerequisites)
- Đã hoàn tất **Giai đoạn 1–4 (`M-001`..`M-018`)** và tất cả nhánh tính năng đã được merge vào `develop` với cổng `typecheck`, `lint`, `test` và `expo export` đều xanh.
- Đã có cơ chế **`If-Match` / `ETag`** trong `src/lib/api-client.ts` (từ `M-002`) và tích hợp trên Task Detail / Comments (từ `M-010`, `M-012`).
- Đã có tài khoản/dự án Expo EAS (cho bước build preview/production trong `M-020`) và môi trường backend DevFlow staging/local chạy ổn định để thực thi Smoke Test.

---

## 2. Bảng tổng quan Ticket (`M-019`, `M-020`)

| Mã | Tên Ticket & Link Trello | Figma Nodes (`PG-11` & `DS-01..04`) | Priority | Effort | Owner | Dependencies |
|---|---|---|---|---|---|---|
| **M-019** | [M-019: Offline Cache, Mutation Outbox Queue & RFC 7807 / 412 Conflict Handling](https://trello.com/c/1GbnKIxm/117-m-019-offline-cache-mutation-outbox-queue-rfc-7807-412-conflict-handling) | [PG-11](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=8-11): [SyncBanner](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-824), [Dawn / Mất kết nối](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=76-1703), [SCR-34](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=43-941) ([Light](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2460)), [SCR-35](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=43-1109), [MOD-44](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=43-1241) | P1 | L | `@xuanle2` | `M-002`, `M-007`, `M-010` |
| **M-020** | [M-020: Mobile QA, Dark/Light Parity, Security Audit, CI Pipeline & EAS Build](https://trello.com/c/XtMo8BgJ/118-m-020-mobile-qa-dark-light-parity-security-audit-ci-pipeline-eas-build) | [DS-01](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-855) ([Dark](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-903) / [Light](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-966)), [DS-02](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-1512), [DS-03](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1633), [DS-04](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=84-2051) | P1 | M | `@xuanle2` | `M-001`..`M-019` |

---

## 3. Checklist chi tiết từng Ticket

### M-019 — Offline Cache, Mutation Outbox Queue & RFC 7807 / 412 Conflict Handling
> **Trello:** [M-019](https://trello.com/c/1GbnKIxm/117-m-019-offline-cache-mutation-outbox-queue-rfc-7807-412-conflict-handling) | **Branch:** `feature/M-019-offline-outbox-rfc7807-conflict` | **OpenSpec:** `m-019-offline-outbox-rfc7807-conflict`

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [x] Tích hợp **`SyncBanner`** ([17-824](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-824)) toàn cục ngay dưới `TopAppBar` trên cả 4 tab chính (`src/components/offline/sync-banner.tsx`) với đủ 3 trạng thái:
  - `Online` (đồng bộ hoàn tất / tự ẩn sau khi hết hàng đợi).
  - `Offline` (hiển thị biểu tượng `WifiOff`, số thay đổi đang chờ, tap điều hướng tới `SCR-34`).
  - `Error` (cảnh báo xung đột 412 hoặc lỗi đồng bộ, tap mở thẳng `MOD-44`).
- [x] Dựng `SCR-34` **Offline Mode & Cache** ([43-941](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=43-941), đối chiếu Daylight Light [77-2460](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2460)) tại route `src/app/offline.tsx` (mở từ `SyncBanner` hoặc từ `SCR-16` biến thể mất kết nối):
  - `TopAppBar` + Offline `SyncBanner` + hình minh họa vector `Dawn / Mất kết nối` ([76-1703](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=76-1703)).
  - Thẻ **Dữ liệu đã lưu trên máy (Local Cache)**: liệt kê các bảng/danh sách đang sẵn sàng đọc offline (VD: `Backend API Core · 38 thẻ · 4 cột`, `Việc của tôi · 18 thẻ`) kèm mốc thời gian đồng bộ gần nhất (`cachedAt`) và nút dọn cache đọc thủ công.
  - Thẻ **Hàng đợi chưa đồng bộ (Pending Outbox)**: badge đếm số tác vụ, nút `Đồng bộ ngay` (`Sync Now`) và `Quản lý` (mở `MOD-44`), xem trước các thay đổi đang chờ (bình luận trên `T-104`, thêm mục checklist trên `T-112`, đánh dấu đã đọc tất cả thông báo).
  - Dòng trấn an bảo vệ phiên bản `ETag / HTTP 412` (khẳng định không ghi đè im lặng công việc của đồng đội).
- [x] Dựng `MOD-44` **Offline Queue & HTTP 412 ETag Conflict Resolution** ([43-1241](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=43-1241)):
  - Tiêu đề `Thay đổi chưa đồng bộ`.
  - **Thẻ xung đột HTTP 412 nổi bật:** hiển thị cặp phiên bản (`ETag "v7" != "v9"`), so sánh trực quan thay đổi trên máy so với bản mới nhất trên máy chủ (kèm tên người vừa sửa, VD `Xuan Le`), 2 nút giải quyết dứt điểm:
    - `Giữ bản trên máy (Keep Local)` — gửi lại mutation kèm `If-Match` bằng ETag mới nhất.
    - `Nhận bản máy chủ (Accept Server)` — hủy delta cục bộ và làm mới cache bằng dữ liệu máy chủ (có nút `Sao chép bản nháp` trước khi hủy).
  - Danh sách các mục trong hàng đợi outbox: badge trạng thái (`Đang chờ`, `Đang đồng bộ`, `Xung đột 412`, `Chưa rõ kết quả`, `Lỗi`), mô tả mục tiêu, nút thùng rác hủy từng mục.
  - Thanh hành động đáy: `Thử lại tất cả` (`Retry All`) và `Xóa hàng đợi` (`Clear Queue` có xác nhận).
- [x] Dựng `SCR-35` **RFC 7807 `ProblemDetail` Error Gallery** ([43-1109](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=43-1109)) gồm bộ component dùng chung toàn app (`src/components/error/problem-detail-card.tsx`) và màn hình showcase `__DEV__` tại `src/app/dev/error-gallery.tsx` cho đủ **6 trạng thái chuẩn**:
  1. **401 Unauthorized:** `Phiên đăng nhập đã hết hạn · Bản nháp vẫn còn trên máy` + CTA đăng nhập lại mà không làm mất bản nháp đang soạn.
  2. **429 Too Many Requests:** `Bạn đã thử quá nhiều lần` + đồng hồ đếm ngược live đọc từ `ApiError.retryAfterSeconds` (`Retry-After`).
  3. **503 Service Unavailable:** `Hệ thống đang bận` — giữ nguyên phiên đăng nhập & dữ liệu cache, cung cấp CTA thử lại.
  4. **413 Payload Too Large:** `Tệp quá lớn · Chọn tệp không quá 10 MB` — nhất quán với giới hạn upload backend.
  5. **Uncertain Mutation (Network Timeout / Drop mid-flight):** `Chưa rõ thay đổi đã lưu chưa` — nhắc kiểm tra dữ liệu mới nhất trước khi gửi lại nhằm chống tạo trùng.
  6. **403 / 404 IDOR-Safe Empty State:** `Chưa thấy thẻ nào` — không tiết lộ sự tồn tại của workspace/board/task không thuộc quyền truy cập + CTA quay về trang an toàn.

#### B. State, API & Offline Storage Architecture
- [x] Thiết lập **Persistent Read Cache** cho TanStack Query (`@tanstack/react-query-persist-client` với AsyncStorage hoặc MMKV dành riêng cho **dữ liệu đọc không nhạy cảm**):
  - Chỉ persist các query được allowlist: danh sách boards, board snapshot/columns/tasks, chi tiết task, danh sách `Việc của tôi` (TTL cấu hình hợp lý, tối đa 24h).
  - **Cấm tuyệt đối persist** các dữ liệu nhạy cảm / `Cache-Control: no-store`: tokens (`SecureStore` giữ độc quyền), PAT `dfp_*`, GitHub `whsec_*`, kết quả Global Search (`/tasks/search`), nội dung AI Chat.
- [x] Xây dựng Zustand store **`useOfflineOutboxStore`** (`src/stores/offline-outbox-store.ts`) lưu bền vững danh sách mutation đang chờ (giới hạn an toàn tối đa 100 mục):
  - Cấu trúc mỗi mục: `id`, `idempotencyKey`, `entityKey` (đảm bảo thứ tự FIFO theo từng task), `method`, `path`, `body`, `baseEtag`, `createdAt`, `attemptCount`, `status` (`PENDING | SYNCING | CONFLICT_412 | UNCERTAIN | FAILED`), `errorCode`, `serverSnapshot`.
  - **Whitelist các mutation được phép xếp hàng offline:**
    - Cập nhật task (`PATCH /api/v1/tasks/{taskId}` kèm `If-Match: <baseEtag>`).
    - Tạo / sửa bình luận (`POST /api/v1/tasks/{taskId}/comments`, `PATCH /api/v1/tasks/{taskId}/comments/{cid}` kèm `If-Match`).
    - Tick / thêm checklist item (`PATCH/POST /api/v1/tasks/{taskId}/checklist-items[...]`).
    - Đánh dấu đã đọc thông báo (`PATCH /api/v1/notifications/{id}/read`, `POST /api/v1/notifications/read-all`).
  - **Danh sách loại trừ (bắt buộc online):** mọi thao tác Auth, tạo/thu hồi PAT & Webhook Secret, xóa tài khoản GDPR, upload tệp S3, bulk actions, chuyển vòng đời Sprint.
- [x] Xây dựng **Outbox Replay Engine** (`src/lib/offline-sync-engine.ts`):
  - Tự động kích hoạt khi `NetInfo` chuyển sang `isConnected && isInternetReachable`, khi app trở lại foreground (`AppState === 'active'`), hoặc khi bấm `Đồng bộ ngay`.
  - Chạy tuần tự theo `entityKey` (FIFO); gặp `412 Precondition Failed` → tự động gọi `GET` tài nguyên mới nhất để lấy `ETag` và dữ liệu so sánh → chuyển mục sang `CONFLICT_412` để hiển thị trên `MOD-44`.
  - Gặp `429` → tạm dừng hàng đợi đúng `retryAfterSeconds`; gặp `401` → đợi single-flight refresh token hoặc tạm dừng chờ đăng nhập lại; gặp timeout / rớt mạng sau khi gửi request `POST` → chuyển sang `UNCERTAIN` (tuyệt đối không tự gửi lại mù quáng).
- [x] Gắn hook dọn dẹp vào `auth-store.ts`: khi đăng xuất, đổi tài khoản hoặc xóa tài khoản GDPR, **xóa trắng** toàn bộ persisted read cache và `useOfflineOutboxStore` để tránh rò rỉ dữ liệu liên tài khoản.

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [x] Khôi phục sau crash (App killed giữa lúc đang sync): khi hydrate store lúc mở app, mọi mục kẹt ở `SYNCING` được chuyển sang `UNCERTAIN` (đối với `POST`) hoặc `PENDING` (đối với `PUT`/`PATCH` có `If-Match`) để đảm bảo an toàn dữ liệu.
- [x] Kiểm tra hiển thị `correlationId` (từ `ApiError.correlationId`) ở chế độ rút gọn/copyable trong thẻ lỗi 503/412 giúp hỗ trợ kỹ thuật truy vết log backend mà không lộ stack trace.
- [x] Viết bộ unit/integration tests đầy đủ (Jest + RNTL):
  - Xếp hàng mutation offline → reconnect → replay đúng thứ tự FIFO & cập nhật `SyncBanner`.
  - Mô phỏng HTTP `412` → tải bản mới nhất → test cả 2 nhánh `Keep Local` (gửi lại với ETag mới) và `Accept Server`.
  - Mô phỏng `429` tạm dừng theo `Retry-After`, mô phỏng timeout `POST` chuyển thành `UNCERTAIN`, mô phỏng logout xóa trắng cache & outbox.
  - Render & snapshot tests cho đủ 6 thẻ RFC 7807 trong `SCR-35` ở cả Dark và Daylight Light.

---

### M-020 — Mobile QA, Dark/Light Parity, Security Audit, CI Pipeline & EAS Build
> **Trello:** [M-020](https://trello.com/c/XtMo8BgJ/118-m-020-mobile-qa-dark-light-parity-security-audit-ci-pipeline-eas-build) | **Branch:** `feature/M-020-mobile-qa-ci-eas-release` | **OpenSpec:** `m-020-mobile-qa-ci-eas-release`

#### A. QA Giao diện, Dark/Light Parity (`DS-01..04`) & Trải nghiệm di động
- [x] Thực hiện kiểm tra đối chiếu trực quan (**Visual Parity QA**) trên toàn bộ **12 màn hình tham chiếu Daylight Light** (`DS-02` [52-1512](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-1512), `DS-03` [77-1633](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1633), `DS-04` [84-2051](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=84-2051)):
  - Auth & Triage: `SCR-02` ([77-1634](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1634)), `SCR-09` ([77-1709](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1709)).
  - Board & Agile: `SCR-12` ([77-1798](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1798)), `SCR-15` ([77-1838](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1838)), `SCR-17` ([77-2148](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2148)), `SCR-22` ([77-2202](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2202)).
  - My Tasks, Search, Workspace, Account & Offline: `SCR-24` ([77-1999](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1999)), `SCR-25` ([77-2291](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2291)), `SCR-27` ([77-2065](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2065)), `SCR-28` ([77-2338](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2338)), `SCR-31` ([77-2400](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2400)), `SCR-34` ([77-2460](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2460)).
- [ ] Kiểm tra 20 semantic tokens của `DS-01` ([17-855](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-855)) cho cả chế độ Dark ([17-903](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-903)) và Light ([17-966](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-966)): độ tương phản WCAG AA (≥ 4.5:1 chữ thường, ≥ 3:1 thành phần UI), font `Plus Jakarta Sans` / `Inter` / `JetBrains Mono` hiển thị đúng dấu tiếng Việt.
- [ ] Kiểm tra đa kích thước màn hình (`360×780` Android nhỏ, `390×844` chuẩn Figma, `430×932` màn hình lớn), dynamic font scaling (tối đa `1.3x` không tràn/cắt nút), safe-area insets (tai thỏ, Dynamic Island, thanh điều hướng Android) và `KeyboardAvoidingView` trên toàn bộ form/bottom sheet/AI Chat.
- [ ] Nghiệm thu thống nhất toàn bộ 4 điểm sai khác thiết kế đã ghi nhận từ đầu dự án: vị trí đồng nhất của **Board Sub-Nav**, **emoji reactions** (PR #91) trên `SCR-19`, giới hạn tệp `10 MB / file · 20 files / task · 250 MiB quota`, và copy đồng nhất cho Quiet Hours (DND).

#### B. CI Pipeline, Hiệu năng & Cấu hình phát hành EAS
- [x] Tạo workflow GitHub Actions **`.github/workflows/ci.yml`** trong repo `DevFlow-mobile` (chạy trên mọi PR & push vào `develop`/`main`):
  - Cài đặt Node LTS + cache npm, xác nhận pin `lightningcss@1.30.1` trong `package-lock.json`.
  - Chạy tuần tự các cổng bắt buộc:
    1. `npm ci`
    2. `npm run typecheck` (`tsc --noEmit`)
    3. `npm run lint` (`expo lint`)
    4. `npm test -- --ci --coverage` (Jest + RNTL)
    5. `npx expo export --platform android --output-dir .expo/export-check`
    6. `npx expo export --platform web --output-dir .expo/export-check`
    7. `npx expo-doctor` (cảnh báo cấu hình/dependency lệch phiên bản Expo SDK 58).
- [ ] Tạo và kiểm chứng cấu hình **`eas.json`** cho 3 môi trường:
  - `development`: `developmentClient: true`, `distribution: "internal"`, hỗ trợ gỡ lỗi trên máy thật.
  - `preview`: build Android APK & iOS Ad-Hoc/Simulator nội bộ trỏ vào backend staging (`EXPO_PUBLIC_API_URL` qua EAS Environment Variables).
  - `production`: build Android AAB & iOS App Store, `autoIncrement: true`, tắt cleartext HTTP (`usesCleartextTraffic: false`), cấu hình production `EXPO_PUBLIC_API_URL`.
- [ ] Hoàn thiện cấu hình Deep Links & Universal/App Links trong `app.json` (`scheme: "devflow"`, `ios.associatedDomains`, `android.intentFilters` cho `/verify-email`, `/reset-password`, `/invite`, `/oauth/github/callback`) kèm checklist file `.well-known/apple-app-site-association` và `assetlinks.json` trên domain production.
- [ ] Đo đạc hiệu năng runtime trên Android Emulator & thiết bị thật: thời gian khởi động lạnh (cold start), độ mượt 60fps khi cuộn Kanban `88vw` peek & kéo-thả Backlog LexoRank, kiểm tra không rò rỉ bộ nhớ / không nhân bản subscription khi STOMP reconnect nhiều lần.

#### C. Kiểm toán bảo mật, Smoke Test E2E & Sẵn sàng phát hành
- [x] Thực hiện **Mobile Security Audit Checklist** (ghi biên bản trong `docs/qa/SECURITY_AUDIT.md`):
  - **Token & Secret Storage:** grep audit toàn repo khẳng định JWT & biometric key chỉ đi qua `src/lib/token-storage.ts` (`expo-secure-store`); bằng 0 lần lưu token/mật khẩu/PAT/`whsec_` vào `AsyncStorage` hoặc persist cache.
  - **Build Artifact & Env Hygiene:** khẳng định bằng 0 secrets trong `EXPO_PUBLIC_*`, `.env.example`, `app.json`, `eas.json` và không lộ chuỗi bí mật trong bundle xuất ra từ `npx expo export`.
  - **Deep-Link & Redirect Security:** kiểm tra xác thực tham số deep link (`SCR-04`, `SCR-06`, `SCR-07`, `SCR-08`), token lời mời chỉ giữ trong RAM (token-in-memory), allowlist domain ngoài cho PR check-run log (`MOD-27` chặn open redirect / `javascript:` / `file:`).
  - **Data & Export Safety:** xác minh thoát công thức CSV (`=`, `+`, `-`, `@` trong `MOD-20`), không ghi PII/JWT/PAT/`whsec_` ra `console.*`, xử lý 403/404 IDOR-safe không lộ thông tin tài nguyên ngoại lai.
- [ ] Thực thi **Kịch bản Smoke Test End-to-End** trên Android Emulator / Expo Go / bản dựng EAS `preview` kết nối backend DevFlow thực (lưu báo cáo kết quả tại `docs/qa/SMOKE_REPORT.md`):
  1. Auth & Biometric (`SCR-01..08`): đăng nhập, khóa sinh trắc học, OAuth PKCE, nhận lời mời workspace.
  2. Triage Inbox & Realtime (`SCR-09..11`): nhận thông báo STOMP, xem chẩn đoán AI Risk/CI, bật DND Quiet Hours.
  3. Board Views & Task Detail (`SCR-12..20`): chuyển 4 view, bulk 50, sửa task kèm `If-Match`, upload tệp S3, bình luận `@mention` + emoji reaction, xem PR/CI checks.
  4. Agile, Search, AI, Workspace & Account (`SCR-21..33`): sắp xếp Backlog, xem biểu đồ Reports, chạy Search `T-XXX`, chat AI streaming + tạo task đề xuất, xoay khóa GitHub webhook, tạo & thu hồi PAT `dfp_*`, kiểm tra owner-transfer blocker GDPR.
  5. Offline & Conflict (`SCR-34..35`, `MOD-44`): bật chế độ máy bay, chỉnh sửa task & bình luận, sửa cùng task từ web, bật mạng lại và giải quyết xung đột HTTP 412.
- [x] Hoàn thiện tài liệu phát hành & kế hoạch hoàn tác (`docs/RELEASE_RUNBOOK.md`): quy trình cắt tag, chạy EAS preview → smoke → EAS production, hướng dẫn rollback OTA (`eas update`) và tiêu chí tạm dừng phát hành nếu crash-free rate < 99.5%.

---

## 4. Cổng nghiệm thu giai đoạn & Phát hành (Final Release Exit Gate)

Dự án **DevFlow Mobile** đạt chuẩn phát hành (`Release Ready`) khi và chỉ khi toàn bộ tiêu chí sau đều được xác nhận:

- [ ] **Đủ 100% thiết kế DevFlow Dawn:** 35/35 màn hình (`SCR-01..35`), 14/14 biến thể trạng thái, 44/44 modal/sheet (`MOD-01..44`) và 12/12 màn hình tham chiếu Daylight Light (`DS-02..04`) đều đã qua Visual QA.
- [x] **Offline & Lỗi RFC 7807 vận hành tin cậy:** `SyncBanner`, `SCR-34`, `MOD-44` (HTTP 412 ETag conflict Keep Local / Accept Server) và 6 trạng thái `SCR-35` vượt qua đầy đủ kiểm thử tự động và kiểm thử thực tế trên thiết bị. *Trên máy đã chạy cả Keep Local và Accept Server (28/12).*
- [ ] **CI Pipeline xanh trên `develop` và `main`:** `.github/workflows/ci.yml` chạy thành công 100% (`typecheck`, `lint`, Jest/RNTL tests, `expo export` Android & Web, `expo-doctor`).
- [ ] **Kiểm toán bảo mật & Smoke Test không còn lỗi P0/P1:** `docs/qa/SECURITY_AUDIT.md` và `docs/qa/SMOKE_REPORT.md` đã được duyệt bởi cả `@xuanle2` và `@tienlam15`; không còn tồn đọng lỗi bảo mật hoặc crash.
- [ ] **Bản dựng EAS sẵn sàng:** `eas build --profile preview` chạy thành công, cài đặt & kiểm thử trơn tru trên thiết bị/emulator; `eas.json` profile `production` và `docs/RELEASE_RUNBOOK.md` đã hoàn chỉnh; cả 20 thẻ Trello `M-001`..`M-020` đều đã hoàn tất Acceptance Criteria & DoD.
