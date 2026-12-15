[← Quay lại Master Plan](../IMPLEMENTATION_PLAN.md) | [← Giai đoạn 1: Design System & UI Shell](./phase-01-design-system-and-ui-shell.md) | [Giai đoạn 3: Bảng công việc & Chi tiết Task →](./phase-03-board-views-and-task-detail.md)

# Giai đoạn 2: Backend Prereqs, Xác thực, Onboarding & Hộp thư Triage (`M-003`, `M-004`, `M-005`, `M-006`)

> **Trọng tâm:** Hoàn thiện các API backend bắt buộc cho mobile (`M-003` trên repo `DevFlow`), triển khai trọn bộ luồng Xác thực & Onboarding (`PG-03`: `SCR-01..08`, 11 biến thể trạng thái, `MOD-01..03`) và hoàn chỉnh Tab 1 **Hộp thư Triage ("Cho bạn")** cùng Trung tâm Thông báo realtime & Cài đặt Push/Giờ im lặng (`PG-04`: `SCR-09..11`, `MOD-04..06`).

---

## 1. Mục tiêu giai đoạn & Điều kiện tiên quyết

### 1.1 Mục tiêu giai đoạn
1. **Đóng kín mọi khoảng trống Backend cho Mobile (`M-003` — Repo `DevFlow`):** Bổ sung GitHub OAuth PKCE native (`devflow://`), đăng ký device token Push (Expo Push/FCM/APNs) + lưu Quiet Hours/DND + xóa/tắt tiếng thông báo, các API hồ sơ/đổi mật khẩu/đăng xuất/phiên thiết bị (gắn `T-072`), xác nhận tương thích STOMP `/ws` cho native origin và mobile Turnstile.
2. **Hoàn thiện vòng đời Xác thực & Onboarding (`M-004`, `M-005` — `PG-03`):** Xây dựng đầy đủ 8 màn hình chính (`SCR-01..08`), đủ 11 biến thể trạng thái lỗi/xác minh và 3 modal/sheet (`MOD-01..03`), bảo mật bằng `expo-secure-store`, Biometric Lock (Face ID / Touch ID / Fingerprint) và token lời mời chỉ lưu in-memory.
3. **Hoàn thiện Tab 1 Hộp thư "Cho bạn" & Thông báo (`M-006` — `PG-04`):** Ra mắt trải nghiệm developer digest di động (AI Deadline Risk, CI Failure Clusters, PR Reviews, @mentions), Notification Center có vuốt thao tác (`Đọc` / `Tạm ẩn` / `Xoá`), nhận thông báo realtime qua STOMP `/user/queue/notifications` và cài đặt Push/DND.

### 1.2 Đối chiếu Baseline hiện có vs. Phần cần xây dựng

| Hạng mục | Đã có sẵn trong baseline (`DevFlow` & `DevFlow-mobile`) | Cần xây dựng mới / nâng cấp trong Giai đoạn 2 |
|---|---|---|
| **Auth trên Mobile (`DevFlow-mobile`)** | `src/app/(tabs)/account.tsx` có form đăng nhập email + password sơ khai; `src/stores/auth-store.ts` có `hydrate()`, `signIn()`, `signOut()`; `src/lib/token-storage.ts` lưu JWT trong `SecureStore`; `api-client.ts` có `login`, `getCurrentUser`, `getWorkspaces`, `getProviders`, `checkHealth`. | Thay thế form tạm bằng luồng Auth hoàn chỉnh trong `src/app/(auth)/*`: `SCR-01` Biometric Lock, `SCR-02..08` + 11 state variants + `MOD-01..03`, Turnstile WebView (`MOD-02`), GitHub OAuth PKCE (`expo-web-browser` + `expo-crypto`), deep link xác minh email / đặt lại mật khẩu / nhận lời mời nhóm. |
| **GitHub OAuth trên Backend (`DevFlow`)** | `GitHubOAuthController` đã có `/oauth/github/authorize`, `/callback`, `/exchange` cho web SPA (dùng cookie `HttpOnly` `devflow_oauth_binding` + `SameSite=Strict` `devflow_oauth_handoff`, hard-redirect về `FRONTEND_BASE_URL`). | Bổ sung luồng **Mobile PKCE** (`M-003`) dùng `code_challenge`/`code_verifier` (S256), allowlist redirect `devflow://oauth/github/callback`, endpoint `POST /api/v1/auth/oauth/mobile/exchange` không phụ thuộc cookie trình duyệt SPA. |
| **Profile, Password & Sessions (`DevFlow`)** | `AuthController` có `GET /me`, `DELETE /me`, `POST /register`, `/verify-email`, `/resend-verification`, `/forgot-password`, `/reset-password`, `/login`, `/refresh`; chưa có `PATCH /me`, `POST /change-password`, `POST /logout`, `/me/sessions`. | Xây dựng trong `M-003` (align `T-072`): `PATCH /api/v1/auth/me`, `POST /api/v1/auth/change-password`, `POST /api/v1/auth/logout`, `GET/DELETE /api/v1/auth/me/sessions[/{sessionId}]`. |
| **Notifications & Push (`DevFlow`)** | `NotificationController` & `NotificationSettingsController` đã có `GET /api/v1/notifications`, `GET /unread-count`, `PATCH /{id}/read`, `POST /read-all`, `GET/PUT /preferences` (5 categories: `ASSIGNMENT`, `COMMENT`, `MENTION`, `CI_FAILURE`, `DEADLINE_RISK`), `GET/POST /mute` (chỉ `BOARD\|TASK`), `GET /digest/preview`, và STOMP `/user/queue/notifications`. | Bổ sung trong `M-003`: đăng ký/gỡ Push Device Tokens (`/api/v1/notifications/devices`), lưu cấu hình Quiet Hours (`quietHoursEnabled`, `quietHoursStart`, `quietHoursEnd`, `criticalBypassEnabled`) + push toggle + cân nhắc category thứ 6 trên `/preferences`, thêm `DELETE /api/v1/notifications/{id}`, mở rộng `/mute` hỗ trợ `WORKSPACE` và chốt hợp đồng dữ liệu Triage Inbox `SCR-09`. |
| **STOMP Origin & Bot Protection (`DevFlow`)** | `WebSocketConfig` yêu cầu `allowedOrigins` là `http`/`https` tường minh (cấm `*`); `RegisterRequest` và `ForgotPasswordRequest` nhận `turnstileToken` (tối đa 2048 ký tự); `/login` KHÔNG yêu cầu Turnstile. | Xác minh kết nối native WebSocket tới `/ws` (không gửi `Origin` hoặc custom mobile origin an toàn), đảm bảo không giảm bảo mật CSWSH cho web; kiểm thử luồng Cloudflare Turnstile WebView cho mobile register/forgot-password. |

### 1.3 Điều kiện tiên quyết
- **Đối với `M-003` (Backend):** Không bị chặn bởi Phase 1 — **nên khởi chạy song song ngay cùng `M-001`/`M-002`** để không làm tắc nghẽn `M-005` và `M-006`.
- **Đối với `M-004`, `M-005`, `M-006` (Mobile):**
  - Hoàn tất Phase 1 Exit Gate (`M-001` Design Kit & Theme, `M-002` 4-Tab Shell, deep links `devflow://`, STOMP client, i18n, Jest/RNTL).
  - `M-005` (GitHub PKCE native) và `M-006` (Push device token, DND Quiet Hours, xóa thông báo, mute workspace) phụ thuộc vào việc merge `M-003` lên `develop` của repo `DevFlow` (UI-First vẫn có thể dựng trước với mock adapter trong lúc `M-003` đang review).

---

## 2. Bảng tổng quan Ticket

| Mã Ticket | Tên Ticket & Link Trello | Repo | Phạm vi Figma (Clickable Node IDs) | Priority | Effort | Owner | Dependencies |
|---|---|---|---|---|---|---|---|
| **M-003** | [M-003: [Backend Prereq] Mobile Auth PKCE, Push Device Tokens & Profile/Session APIs](https://trello.com/c/iOt0WEMg/101-m-003-backend-prereq-mobile-auth-pkce-push-device-tokens-profile-session-apis) | `DevFlow` *(Backend)* | Phục vụ `SCR-07` ([35-997](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-997)), `MOD-02` ([35-1213](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-1213)), `SCR-09..11` ([21-140](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-140), [21-324](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-324), [21-478](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-478)), `MOD-06` ([21-747](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-747)), `SCR-31`/`SCR-33`/`MOD-42` ([32-138](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-138), [32-380](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-380), [32-580](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-580)) | **P0** | **L** | `@xuanle2` *(phối hợp `@tienlam15`)* | `T-072` *(align; chạy song song Phase 1)* |
| **M-004** | [M-004: Auth Flow — Biometric Lock, Login, Register & Email Verification](https://trello.com/c/8bBqFKzA/102-m-004-auth-flow-biometric-lock-login-register-email-verification) | `DevFlow-mobile` | `PG-03` ([8-3](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=8-3)): `SCR-01` ([35-505](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-505)), `SCR-02` ([35-565](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-565), var [72-5386](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=72-5386), Daylight [77-1634](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1634)), `SCR-03` ([35-669](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-669), var [52-2227](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-2227)), `SCR-04` ([35-776](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-776), vars [52-518](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-518) / [52-562](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-562) / [52-606](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-606)), `MOD-01` ([35-1141](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-1141)), `MOD-02` ([35-1213](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-1213)) | **P0** | **M** | `@xuanle2` | `M-001`, `M-002`, `M-003` *(Turnstile)* |
| **M-005** | [M-005: Auth Recovery, GitHub OAuth PKCE & Workspace Invitation Deep-Links](https://trello.com/c/mxYuqiZs/103-m-005-auth-recovery-github-oauth-pkce-workspace-invitation-deep-links) | `DevFlow-mobile` | `PG-03` ([8-3](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=8-3)): `SCR-05` ([35-839](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-839)), `SCR-06` ([35-908](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-908), var [52-650](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-650)), `SCR-07` ([35-997](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-997), vars [52-711](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-711) / [52-748](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-748) / [52-785](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-785)), `SCR-08` ([35-1074](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-1074), vars [52-822](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-822) / [52-855](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-855)), `MOD-03` ([35-1250](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-1250)) | **P1** | **M** | `@xuanle2` | `M-003` *(PKCE)*, `M-004` |
| **M-006** | [M-006: Triage Inbox ("Cho bạn"), Notification Center & Push/DND Preferences](https://trello.com/c/ebtK4Nse/104-m-006-triage-inbox-cho-b%E1%BA%A1n-notification-center-push-dnd-preferences) | `DevFlow-mobile` | `PG-04` ([8-4](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=8-4)): `SCR-09` ([21-140](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-140), Daylight [77-1709](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1709)), `SCR-10` ([21-324](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-324)), `SCR-11` ([21-478](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-478)), `MOD-04` ([21-593](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-593)), `MOD-05` ([21-671](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-671)), `MOD-06` ([21-747](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-747)) | **P1** | **L** | `@xuanle2` | `M-001`, `M-002`, `M-003` *(Push/DND)* |

---

## 3. Checklist chi tiết từng Ticket

### Ticket `M-003`: `[Backend Prereq]` Mobile Auth PKCE, Push Device Tokens & Profile/Session APIs
- **Trello:** [M-003](https://trello.com/c/iOt0WEMg/101-m-003-backend-prereq-mobile-auth-pkce-push-device-tokens-profile-session-apis) | **Repo:** `DevFlow` (`D:\project-tren-truong\DevFlow`) | **Branch:** `feature/M-003-mobile-backend-prereqs` (từ `origin/develop`) | **OpenSpec:** `m-003-mobile-backend-prereqs`

#### A. Hợp đồng giao diện, Deep-Link & OpenSpec *(Backend Prereq — không chứa màn hình Mobile UI)*
- [ ] **OpenSpec Proposal & Delta Specs:** Tạo đề xuất `m-003-mobile-backend-prereqs` trong repo `DevFlow` định nghĩa rõ hợp đồng REST/STOMP và deep-link `devflow://` phục vụ trực tiếp các màn hình Figma `SCR-07` ([35-997](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-997)), `MOD-02` ([35-1213](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-1213)), `SCR-09..11` ([21-140](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-140), [21-324](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-324), [21-478](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-478)), `MOD-06` ([21-747](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-747)), `SCR-31`/`SCR-33`/`MOD-42` ([32-138](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-138), [32-380](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-380), [32-580](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-580)).
- [ ] **Định nghĩa Deep-Link OAuth Callback Contract:** Quy ước cấu trúc redirect chính xác về app native: thành công `devflow://oauth/github/callback?code=<one-time-handoff>&state=<state>` (hoặc fragment `#code=...`) và thất bại `devflow://oauth/github/callback?error=<OAuthFailureCode>&state=<state>` không rò rỉ token/email.
- [ ] **Thống nhất hợp đồng Triage Inbox (`SCR-09`) & Invitation Preview (`SCR-08`):** Chốt giữa (a) endpoint đọc tổng hợp `GET /api/v1/triage/inbox` hoặc (b) client fan-out từ các endpoint hiện hữu (`/notifications`, `/tasks/me`, `/gitci/failures/clusters`, `/gitci/.../pull-request`), đồng thời cân nhắc bổ sung `GET /api/v1/auth/invitations/preview?token=...` (chỉ trả tên workspace, vai trò, người mời, thời gian hết hạn — không kích hoạt lời mời và không rò rỉ email nếu chưa đăng nhập) để hiển thị card `SCR-08` khớp Figma.

#### B. State, API, Flyway Migration & Realtime (Modules `auth`, `notification`, `app`)
- [ ] **Flyway Migrations mới (kiểm tra `max` trên `origin/develop`, không sửa file cũ):**
  - `auth`: bảng `user_sessions` (quản lý refresh token hash, device name/OS, IP rút gọn/region, `last_active_at`, `revoked_at`) và mở rộng `oauth_flows` lưu `pkce_code_challenge`, `client_type` (`WEB \| MOBILE`), `mobile_redirect_uri`.
  - `notification`: bảng `notification_device_tokens` (`id`, `user_id`, `expo_push_token`/`fcm_apns_token`, `platform`, `device_name`, `created_at`, `last_seen_at`, `revoked_at`), cột `deleted_at` (hoặc hard-delete theo quyền chủ sở hữu) trên `notifications`, và mở rộng `notification_preferences` thêm `push_enabled`, `quiet_hours_enabled`, `quiet_hours_start`, `quiet_hours_end`, `critical_bypass_enabled`, `snooze_until` / mở rộng scope `WORKSPACE` cho bảng mute.
- [ ] **Native GitHub OAuth PKCE (`auth-api` & `auth-impl`):**
  - `POST /api/v1/auth/oauth/mobile/authorize` (nhận `codeChallenge` S256, `codeChallengeMethod=S256`, `redirectUri` trong allowlist `devflow://oauth/github/callback`, `state` client) → trả `authorizationUrl` mà **không phụ thuộc `HttpOnly` cookie SPA**.
  - Cập nhật `GET /api/v1/auth/oauth/github/callback` nhận diện `client_type=MOBILE` để redirect về `devflow://oauth/github/callback` kèm one-time handoff code (TTL ngắn 60s) hoặc mã lỗi chuẩn `OAuthFailure`.
  - `POST /api/v1/auth/oauth/mobile/exchange` (nhận `code` + `codeVerifier`) → kiểm tra SHA-256(`codeVerifier`) == `codeChallenge`, tiêu thụ single-use grant, trả `AuthResponse` (`accessToken`, `refreshToken`, `user`) và tạo bản ghi `user_sessions`.
- [ ] **Profile, Change Password, Logout & Active Sessions (`auth-api` & `auth-impl` — đồng bộ `T-072`):**
  - `PATCH /api/v1/auth/me`: cập nhật `fullName` (trimmed, sanitized, `@Size(min=1, max=255)`) và `avatarUrl` (allowlist `https://` hoặc presigned/controlled avatar URL).
  - `POST /api/v1/auth/change-password`: xác thực mật khẩu hiện tại, kiểm tra rule 8–72 ký tự & ≤72 UTF-8 bytes + chữ hoa/thường/số (`MaxUtf8Bytes`), cập nhật `password_hash`, tăng `token_version` / thu hồi các phiên khác.
  - `POST /api/v1/auth/logout`: thu hồi refresh token/phiên hiện tại trong `user_sessions` (idempotent `204 No Content`).
  - `GET /api/v1/auth/me/sessions`: liệt kê thiết bị đang đăng nhập (gắn cờ `current: true` cho phiên hiện tại).
  - `DELETE /api/v1/auth/me/sessions/{sessionId}` và `DELETE /api/v1/auth/me/sessions` (đăng xuất mọi thiết bị khác).
- [ ] **Push Device Tokens, Quiet Hours/DND & Notification Gaps (`notification-api` & `notification-impl`):**
  - `POST /api/v1/notifications/devices` (upsert push token theo `userId` + token, tối đa N thiết bị/user) & `DELETE /api/v1/notifications/devices/{deviceId}` (gỡ token khi đăng xuất).
  - Bổ sung Push Dispatcher (Expo Push API qua `RestClient`/`WebClient`) với Resilience4j timeout, exponential retry và circuit breaker; tự động đánh dấu thu hồi token khi Expo/FCM/APNs trả `DeviceNotRegistered`.
  - Tôn trọng Quiet Hours theo `zoneId` người dùng: chặn push thường trong khung giờ im lặng, **nhưng cho phép đi qua** khi `criticalBypassEnabled = true` và sự kiện thuộc `CI_FAILURE` hoặc `DEADLINE_RISK` mức cao.
  - Mở rộng `GET /api/v1/notifications/preferences` và `PUT /api/v1/notifications/preferences` (giữ tương thích ngược cho web SPA hoặc nâng cấp đồng bộ schema `channels` + trường `pushEnabled`, `quietHours`, `criticalBypass`).
  - Bổ sung `DELETE /api/v1/notifications/{id}` (kiểm tra ownership `userId`, trả `204`) phục vụ vuốt Xoá trên `SCR-10`.
  - Mở rộng `POST /api/v1/notifications/mute` & `GET /api/v1/notifications/mute` hỗ trợ thêm `scope = WORKSPACE` (bên cạnh `BOARD`, `TASK`) và danh sách `GET /api/v1/notifications/mutes` để `SCR-11` hiển thị mục `Đang tắt tiếng`.
- [ ] **WebSocket/STOMP Native Origin & Mobile Turnstile (`app` & `auth-impl`):**
  - Rà soát `WebSocketConfig.java` (`/ws`): đảm bảo native React Native WebSocket client (không có header `Origin`) vẫn handshake được mà trình duyệt web vẫn chịu kiểm tra `allowedOrigins` nghiêm ngặt (chống CSWSH).
  - Xác nhận `TurnstileVerifier` chấp nhận token từ Cloudflare Turnstile widget nhúng trong mobile WebView (hostname cấu hình qua env `DEVFLOW_MOBILE_TURNSTILE_HOSTNAME`) cho `/register` và `/forgot-password`.

#### C. Trạng thái biên, Bảo mật & Kiểm thử (Backend Gates)
- [ ] **Module Boundaries (Zero-Tolerance):** Giữ sạch 100% không có `impl -> impl`; mọi giao tiếp giữa `auth`, `notification`, `board`, `gitci` đi qua `-api` hoặc `DevFlowEvent`. Xác minh bằng `./gradlew :verifyModuleBoundaries`.
- [ ] **Security Hardening:**
  - Chặn open-redirect trên OAuth mobile callback bằng strict exact-match allowlist `devflow://oauth/github/callback`.
  - Bắt buộc PKCE `S256` (từ chối `plain`), single-use handoff code, rate-limit toàn bộ endpoint mới (`oauth/mobile/*`, `change-password`, `devices`, `DELETE /notifications/{id}`).
  - Bảo vệ chống IDOR trên `/me/sessions/{sessionId}`, `/notifications/{id}`, `/notifications/devices/{deviceId}`.
  - Không log plaintext token, `codeVerifier`, `pushToken` hay email; đính kèm MDC `correlationId` & `userId` và Micrometer counters cho push/OAuth mobile.
- [ ] **RFC 7807 `ProblemDetail`:** Trả mã lỗi nhất quán (`OAUTH_PKCE_INVALID`, `OAUTH_HANDOFF_INVALID`, `GITHUB_ACCOUNT_LINK_REQUIRED`, `RATE_LIMIT_EXCEEDED` kèm `retryAfterSeconds`, `INVALID_CURRENT_PASSWORD`).
- [ ] **Kiểm thử Backend (`./gradlew check`):**
  - Unit & integration tests (H2 / Testcontainers) cho toàn bộ luồng PKCE (happy path, sai `codeVerifier`, reuse code, redirectUri không hợp lệ, `GITHUB_ACCOUNT_LINK_REQUIRED`), Push device registration + Quiet Hours/critical bypass logic, `DELETE /notifications/{id}`, `PATCH /me`, `change-password`, session revocation và STOMP native handshake.

---

### Ticket `M-004`: Auth Flow — Biometric Lock, Login, Register & Email Verification
- **Trello:** [M-004](https://trello.com/c/8bBqFKzA/102-m-004-auth-flow-biometric-lock-login-register-email-verification) | **Repo:** `DevFlow-mobile` | **Branch:** `feature/M-004-auth-biometric-login-register` | **OpenSpec:** `m-004-auth-biometric-login-register`

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [ ] **`SCR-01` Splash & Biometric Lock ([35-505](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-505)) — `src/app/(auth)/biometric-lock.tsx`:**
  - Render `Artwork / DevFlow Dawn` ([60-3811](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=60-3811)), thẻ tài khoản gần nhất (`Avatar`, tên, email che bớt ký tự giữa), icon `ScanFace`, nút Primary mở khóa bằng Face ID / Touch ID / Vân tay, nút Secondary chuyển tài khoản / đăng nhập bằng mật khẩu, và trạng thái spinner `Đang kiểm tra phiên đăng nhập…`.
- [ ] **`SCR-02` Login Screen ([35-565](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-565), Daylight ref [77-1634](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1634)) — `src/app/(auth)/login.tsx`:**
  - Header Dawn artwork + Wordmark `BrandMark`; `InputField` Email (lowercase/trim, keyboard `email-address`) & Password (toggle hiện/ẩn); chỉ báo bảo mật `ShieldCheck` (`Đã xác minh`) + liên kết `Quên mật khẩu?` (`SCR-05`); nút Primary `Đăng nhập`; đường phân cách `hoặc`; nút GitHub OAuth (`SCR-07`, ẩn tự động khi `GET /providers` trả `github.enabled === false`); liên kết `Đăng ký` (`SCR-03`).
  - **Biến thể trạng thái `SCR-02 / Email chưa xác thực` ([72-5386](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=72-5386)):** Banner cảnh báo màu hổ phách hiển thị khi nhận `EMAIL_NOT_VERIFIED`, kèm nút `Gửi lại email xác nhận` mở `MOD-01` (điền sẵn email vừa nhập).
- [ ] **`SCR-03` Register Screen ([35-669](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-669)) — `src/app/(auth)/register.tsx`:**
  - `InputField` Họ tên (`fullName`), Email, Mật khẩu; component `src/components/auth/password-checklist.tsx` kiểm tra trực tiếp 3 quy tắc khớp backend `RegisterRequest`:
    1. `8–72 ký tự` (kiểm tra thêm giới hạn ≤72 UTF-8 bytes cho BCrypt đối với ký tự có dấu tiếng Việt).
    2. `Chữ hoa và chữ thường` (`(?=.*[a-z])(?=.*[A-Z])`).
    3. `Ít nhất một chữ số` (`(?=.*\d)`).
  - Chỉ báo hoàn tất kiểm tra bot (`Đã qua kiểm tra bảo mật` / kích hoạt `MOD-02` khi cần); nút Primary `Tạo tài khoản`; chuyển hướng sang `SCR-04` sau khi đăng ký thành công (`201 Created`).
  - **Biến thể trạng thái `SCR-03 / Email đã đăng ký` ([52-2227](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-2227)):** Banner inline khi gặp `EMAIL_ALREADY_EXISTS` kèm nút chuyển thẳng sang `SCR-02` Login (mang theo email).
- [ ] **`SCR-04` Verify Email & Inbox ([35-776](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-776)) — `src/app/(auth)/verify-email.tsx`:**
  - Trạng thái mặc định sau đăng ký: tranh minh họa `Dawn / Thư đã gửi` ([76-1646](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=76-1646)), hiển thị địa chỉ email đích, nút mở ứng dụng Mail (`Linking.openURL('mailto:')`) và nút `Gửi lại email xác nhận` (mở `MOD-01`).
  - **Biến thể 1 — `Đang kiểm tra` ([52-518](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-518)):** Spinner + trạng thái đang xác thực khi mở qua deep link `devflow://verify-email?token=...`.
  - **Biến thể 2 — `Đã xác minh` ([52-562](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-562)):** Biểu tượng thành công + nút Primary `Đăng nhập ngay` về `SCR-02`.
  - **Biến thể 3 — `Liên kết hết hạn` ([52-606](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-606)):** Thẻ cảnh báo liên kết hết hạn/đã dùng + nút `Yêu cầu liên kết mới` mở `MOD-01`.
- [ ] **`MOD-01` Resend Verification Sheet ([35-1141](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-1141)) — `src/components/auth/resend-verification-sheet.tsx`:**
  - Sử dụng `BottomSheetShell`: ô nhập email (prefill), trạng thái đếm ngược cooldown sau khi gửi, nút Primary `Gửi lại liên kết`.
- [ ] **`MOD-02` Bot Challenge Modal ([35-1213](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-1213)) — `src/components/auth/bot-challenge-modal.tsx`:**
  - Sử dụng `ModalDialogShell`: icon `ShieldCheck`, vùng WebView tải Cloudflare Turnstile widget (`react-native-webview`), trạng thái `Đã xác minh thiết bị`, nút `Tiếp tục` và nút tải lại khi challenge hết hạn.

#### B. State, API & Realtime
- [ ] **REST Endpoints tích hợp trong `src/lib/auth-api.ts`:**
  - `GET /api/v1/auth/providers` (public — kiểm tra bật/tắt nút GitHub).
  - `GET /api/v1/auth/me` (authenticated — kiểm tra phiên trên `SCR-01`).
  - `POST /api/v1/auth/login` (public, rate-limited, **KHÔNG** yêu cầu Turnstile).
  - `POST /api/v1/auth/register` (public, gửi `{ email, password, fullName, turnstileToken }`, trả `201`, tài khoản ở trạng thái `PENDING_VERIFICATION`).
  - `POST /api/v1/auth/verify-email` (public, gửi `{ token }`).
  - `POST /api/v1/auth/resend-verification` (public, gửi `{ email }`, luôn trả `202 Accepted` non-enumerating).
  - `POST /api/v1/auth/refresh` (single-flight tự động trong `api-client.ts`).
- [ ] **Zustand Stores & TanStack Query Keys:**
  - Mở rộng `src/stores/auth-store.ts`: thêm `biometricEnabled`, `isLocked`, `lastMaskedEmail`, `lockApp()`, `unlockWithBiometric()`, `hydrate()` kiểm tra `expo-local-authentication` trước khi cho vào `(tabs)` nếu người dùng đã bật khóa sinh trắc học.
  - Query keys: `['auth', 'providers']` (staleTime 10m), `['auth', 'me']`.
  - Xóa sạch `queryClient.clear()`, `workspaceStore.reset()`, ngắt STOMP client và xóa `SecureStore` khi chuyển tài khoản trên `SCR-01` hoặc đăng xuất.

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [ ] **Biometric Lock Security (`expo-local-authentication`):**
  - Xử lý đầy đủ các trường hợp: thiết bị không hỗ trợ sinh trắc học, chưa đăng ký Face ID/vân tay, người dùng bấm hủy hoặc thử sai nhiều lần → chuyển mượt sang fallback đăng nhập lại bằng mật khẩu trên `SCR-02`.
  - Không bao giờ lưu mật khẩu plaintext; Biometric chỉ mở khóa quyền sử dụng refresh/access token đã nằm trong `expo-secure-store`.
- [ ] **Bảo mật Input & Validation phía Client khớp Backend:**
  - Chuẩn hóa email (`trim().toLowerCase()`), tính đúng độ dài UTF-8 byte (`new TextEncoder().encode(pw).length <= 72`) trước khi gửi `/register`.
  - Không tự động đăng nhập sau `POST /register` (bắt buộc qua `SCR-04` xác minh email).
- [ ] **Xử lý lỗi RFC 7807:**
  - Nhánh theo `ApiError.code`: `EMAIL_NOT_VERIFIED` (`72-5386`), `EMAIL_ALREADY_EXISTS` (`52-2227`), `EMAIL_DOMAIN_UNDELIVERABLE`, `RATE_LIMIT_EXCEEDED` (429 mở `MOD-03` kèm đếm ngược `retryAfterSeconds`), lỗi validation từng field (`problem.errors`), lỗi mạng/offline (`status === 0`).
- [ ] **Unit & Component Tests (Jest + RNTL):**
  - Test `PasswordChecklist` (đủ 3 quy tắc + chuỗi có dấu tiếng Việt vượt 72 UTF-8 bytes dù <72 ký tự).
  - Test `SCR-02` Login: lỗi field validation, nhận `EMAIL_NOT_VERIFIED` hiển thị banner `72-5386` và mở `MOD-01`, ẩn nút GitHub khi `providers.github.enabled === false`.
  - Test `SCR-03` Register: nhận `EMAIL_ALREADY_EXISTS` hiển thị banner `52-2227`, chặn submit khi thiếu `turnstileToken` (khi bot protection bật).
  - Test `SCR-04` Verify Email: kiểm thử cả 3 trạng thái deep-link (`Đang kiểm tra`, `Đã xác minh`, `Liên kết hết hạn`).
  - Test `SCR-01` Biometric Lock: mở khóa thành công, hủy sinh trắc học, fallback chuyển tài khoản xóa sạch store/SecureStore.

---

### Ticket `M-005`: Auth Recovery, GitHub OAuth PKCE & Workspace Invitation Deep-Links
- **Trello:** [M-005](https://trello.com/c/mxYuqiZs/103-m-005-auth-recovery-github-oauth-pkce-workspace-invitation-deep-links) | **Repo:** `DevFlow-mobile` | **Branch:** `feature/M-005-auth-recovery-oauth-invites` | **OpenSpec:** `m-005-auth-recovery-oauth-invites`

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [ ] **`SCR-05` Forgot Password ([35-839](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-839)) — `src/app/(auth)/forgot-password.tsx`:**
  - Nút quay lại Login, biểu tượng `Lock` hero, `InputField` Email, chỉ báo Turnstile (`MOD-02`), nút Primary `Gửi liên kết đặt lại`.
  - Sau khi gửi thành công (`202 Accepted`): hiển thị hộp xác nhận không tiết lộ tồn tại tài khoản (`Đã nhận yêu cầu`, hiệu lực 30 phút, đếm ngược cooldown 58 giây trước khi cho phép gửi lại).
- [ ] **`SCR-06` Reset Password ([35-908](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-908)) — `src/app/(auth)/reset-password.tsx`:**
  - Mở từ deep link `devflow://reset-password?token=...`: biểu tượng `Key` hero, thông báo liên kết dùng 1 lần, 2 ô `Mật khẩu mới` & `Xác nhận mật khẩu mới`, `PasswordChecklist` 3 quy tắc trực tiếp, nút Primary `Đặt lại mật khẩu`.
  - **Biến thể trạng thái `SCR-06 / Liên kết không hợp lệ` ([52-650](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-650)):** Ẩn hoàn toàn form đặt mật khẩu khi thiếu token hoặc backend trả token hết hạn/đã sử dụng; hiển thị thẻ thông báo + nút quay lại `SCR-05`.
- [ ] **`SCR-07` GitHub OAuth PKCE ([35-997](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-997)) — `src/app/(auth)/oauth/github.tsx`:**
  - Trạng thái đang kết nối: animation `BrandMark` → `GitHub`, chấm tiến độ, nút `Hủy` / `Thử lại`.
  - **Biến thể lỗi 1 — `Liên kết tài khoản` ([52-711](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-711)):** Khi nhận `GITHUB_ACCOUNT_LINK_REQUIRED` — hướng dẫn đăng nhập bằng email/mật khẩu trước rồi liên kết GitHub trong mục Hồ sơ (`SCR-31`), kèm nút `Đăng nhập bằng mật khẩu`.
  - **Biến thể lỗi 2 — `Đã hủy` ([52-748](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-748)):** Khi người dùng đóng `ASWebAuthenticationSession`/Chrome Custom Tabs (`OAUTH_CANCELLED`) hoặc sai `state` (`OAUTH_STATE_INVALID`) + nút `Thử lại`.
  - **Biến thể lỗi 3 — `Dịch vụ gián đoạn` ([52-785](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-785)):** Khi nhận `OAUTH_PROVIDER_UNAVAILABLE` hoặc HTTP `503` + nút `Thử lại` / `Dùng mật khẩu`.
- [ ] **`SCR-08` Workspace Invitation ([35-1074](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-1074)) — `src/app/(auth)/invite.tsx`:**
  - Mở từ deep link `devflow://invite?token=...`: thẻ workspace phong cảnh Dawn (tên không gian làm việc, `Badge` vai trò `Member`/`Admin`, tên người mời, đếm ngược thời gian còn lại), nút Primary `Chấp nhận lời mời`.
  - **Biến thể 1 — `Cần đăng nhập` ([52-822](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-822)):** Khi chưa có phiên đăng nhập — giữ invite token trong bộ nhớ RAM (Zustand), hiển thị 2 nút `Đăng nhập` (`SCR-02`) và `Tạo tài khoản` (`SCR-03`) kèm gợi ý đăng nhập đúng địa chỉ email được mời; sau khi đăng nhập xong tự động quay lại hoàn tất nhận lời mời.
  - **Biến thể 2 — `Lời mời không hợp lệ` ([52-855](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-855)):** Hiển thị khi gặp `INVITATION_INVALID`, `INVITATION_EXPIRED`, hoặc `INVITATION_EMAIL_MISMATCH` (gợi ý đổi tài khoản đúng email được mời).
- [ ] **`MOD-03` Auth 429 / OAuth Alert ([35-1250](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=35-1250)) — `src/components/auth/auth-alert-modal.tsx`:**
  - Sử dụng `ModalDialogShell`: biểu tượng `Clock`, tiêu đề `Vui lòng đợi một chút`, mô tả `Bạn đã thử quá nhiều lần.` + bộ đếm ngược giây từ `retryAfterSeconds`, 2 nút (`Thử lại` chỉ bật khi đếm về 0 / `Đóng`); hỗ trợ chế độ cảnh báo `GITHUB_ACCOUNT_LINK_REQUIRED` gọi được từ cả `SCR-02` và `SCR-07`.

#### B. State, API & Realtime
- [ ] **REST Endpoints tích hợp trong `src/lib/auth-api.ts`:**
  - `POST /api/v1/auth/forgot-password` (public, `{ email, turnstileToken }`, `202 Accepted`).
  - `POST /api/v1/auth/reset-password` (public, `{ token, newPassword }`, `200 OK`, server tự động thu hồi mọi phiên cũ).
  - `POST /api/v1/auth/oauth/mobile/authorize` & `POST /api/v1/auth/oauth/mobile/exchange` (từ `M-003`; sử dụng `expo-crypto` sinh `codeVerifier` 43–128 ký tự + `codeChallenge` SHA-256 Base64URL + `state` ngẫu nhiên, mở phiên qua `WebBrowser.openAuthSessionAsync(authorizationUrl, 'devflow://oauth/github/callback')`).
  - `POST /api/v1/auth/invitations/accept` (authenticated, `{ token }` → trả `WorkspaceSummary`; sau khi thành công tự động set `activeWorkspaceId` và invalidate `['workspaces']`).
  - `GET /api/v1/auth/invitations/preview` *(nếu bổ sung trong `M-003`; fallback an toàn hiển thị thẻ xác nhận chung nếu backend chưa bật preview)*.
- [ ] **In-Memory Invite & OAuth Ephemeral Store (`src/stores/pending-auth-flow-store.ts`):**
  - Lưu tạm `pendingInviteToken` và PKCE `codeVerifier`/`state` **chỉ trong RAM (không persist ra đĩa/AsyncStorage)**; tự xóa ngay sau khi tiêu thụ thành công, khi hết hạn hoặc khi đăng xuất.
  - Sau khi hoàn tất OAuth PKCE hoặc Reset Password: cập nhật `auth-store`, nạp lại `['workspaces']` và khởi tạo lại kết nối STOMP `/ws`.

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [ ] **Bảo mật PKCE & OAuth State:**
  - Kiểm tra chặt chẽ `returnedState === expectedState` trước khi gọi `/oauth/mobile/exchange`; nếu lệch báo lỗi `OAUTH_STATE_INVALID` (`52-748`).
  - Không truyền `codeVerifier` hay `token` qua URL/route params kéo dài trong lịch sử điều hướng; xóa `token` khỏi URL ngay sau khi đọc vào memory state của `SCR-06`/`SCR-08`.
- [ ] **Non-Enumerating UX & Cooldown:**
  - `SCR-05` hiển thị cùng một hộp xác nhận `202` dù email tồn tại hay không; vô hiệu hóa nút gửi lại trong suốt 58 giây cooldown (và tôn trọng `retryAfterSeconds` khi gặp 429 mở `MOD-03`).
- [ ] **Reset Password Token Edge Cases:**
  - Khi `POST /reset-password` thành công, xóa sạch token cũ trong `SecureStore` (nếu thiết bị đang có phiên đăng nhập cũ) và yêu cầu đăng nhập lại trên `SCR-02`.
- [ ] **Unit & Component Tests (Jest + RNTL):**
  - Test hàm sinh PKCE S256 (`codeVerifier` độ dài chuẩn, `codeChallenge` đúng SHA-256 base64url, kiểm tra mismatch `state`).
  - Test `SCR-05` Forgot Password (cooldown 58s, mở `MOD-03` khi nhận 429 kèm `retryAfterSeconds`).
  - Test `SCR-06` Reset Password (mismatch confirm password, trạng thái `52-650` khi token không hợp lệ/hết hạn).
  - Test `SCR-07` GitHub PKCE cho cả 3 biến thể lỗi (`52-711`, `52-748`, `52-785`) và happy path exchange.
  - Test `SCR-08` Invitation: trạng thái `52-822` giữ token in-memory đi qua login rồi auto-accept, trạng thái `52-855` cho `INVITATION_EXPIRED` & `INVITATION_EMAIL_MISMATCH`.

---

### Ticket `M-006`: Triage Inbox ("Cho bạn"), Notification Center & Push/DND Preferences
- **Trello:** [M-006](https://trello.com/c/ebtK4Nse/104-m-006-triage-inbox-cho-b%E1%BA%A1n-notification-center-push-dnd-preferences) | **Repo:** `DevFlow-mobile` | **Branch:** `feature/M-006-triage-inbox-notifications` | **OpenSpec:** `m-006-triage-inbox-notifications`

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [ ] **`SCR-09` Triage Inbox ("Cho bạn") ([21-140](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-140), Daylight ref [77-1709](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1709)) — `src/app/(tabs)/inbox/index.tsx`:**
  - `TopAppBar` biến thể `triage` (tiêu đề `Cho bạn`, nút chuông kèm badge số thông báo chưa đọc mở `SCR-10`, pull-to-refresh).
  - **4-Metric KPI Strip** với thanh tỷ lệ trực quan: `Rủi ro`, `Kiểm thử lỗi`, `Chờ duyệt`, `Đề cập` (bấm từng ô cuộn/lọc nhanh tới nhóm tương ứng).
  - **Khối `Rủi ro tiến độ`:** Thẻ dạng ticket-perforation (mã thẻ `JetBrains Mono`, trạng thái quá hạn, CTA `Xem lý do` mở `MOD-04`, nút `Xem tất cả`).
  - **Khối `Kiểm thử thất bại`:** Thẻ CI failure (tên repo, thời điểm, tóm tắt 1 dòng do AI tạo, số lần thử lại, CTA `Tóm tắt lỗi` mở `MOD-05`).
  - **Khối `Chờ bạn duyệt`:** Thẻ PR review (mã thẻ liên kết, tác giả, hạn chót, bấm mở chi tiết thẻ/tab Git `SCR-20`).
- [ ] **`SCR-10` Notification Center & Swipe ([21-324](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-324)) — `src/app/(tabs)/inbox/notifications.tsx`:**
  - Thanh trạng thái Giờ im lặng (`Giờ im lặng đến <HH:mm>` đồng bộ động theo preference thật từ server — xử lý sai khác mock `08:00` vs `07:00` trên Figma), nút `Đọc tất cả`, biểu tượng bánh răng mở `SCR-11`.
  - 4 filter chips: `Tất cả`, `Chưa đọc`, `Đề cập`, `CI`.
  - Danh sách `NotificationCard` có thao tác vuốt ngang (`react-native-gesture-handler` `ReanimatedSwipeable`):
    - `Đọc` (đánh dấu đã đọc ngay với optimistic update).
    - `Tạm ẩn` (mở `MOD-06` Snooze & Mute).
    - `Xoá` (xóa thông báo + hiển thị `UndoToast`).
  - Phân biệt kiểu thông báo (`@mention`, CI fail, AI deadline risk, PR merged, comment), hiển thị thuần văn bản (không render HTML), nút `Tải thêm` / infinite pagination.
- [ ] **`SCR-11` Notification Prefs & DND ([21-478](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-478)) — `src/app/(tabs)/inbox/preferences.tsx`:**
  - *(Tái sử dụng component nội dung để cũng mở được từ Tab 4 `SCR-27` Workspace Hub.)*
  - Thẻ Master Push (`ToggleSwitch`: `Thông báo đẩy · Đã bật trên <Tên thiết bị>`) + banner xin quyền nếu OS đang tắt quyền thông báo (nút mở Cài đặt hệ thống).
  - Thẻ `Giờ im lặng` (DND): `ToggleSwitch`, bộ chọn khung giờ Bắt đầu – Kết thúc, nhãn múi giờ (`Giờ Việt Nam` / `zoneId` thiết bị), `ToggleSwitch` ngoại lệ khẩn cấp (`Vẫn báo lỗi CI và rủi ro cao`).
  - Danh sách 6 loại sự kiện có `ToggleSwitch` (Đề cập & bình luận, Giao việc & trạng thái, Thẻ đang theo dõi, Duyệt PR & lỗi CI, Cảnh báo rủi ro trễ hạn, Thẻ mới) + cấu hình chế độ Email (`Tắt` / `Ngay lập tức` / `Tóm tắt hằng ngày` + giờ digest & xem trước digest).
  - Mục `Đang tắt tiếng`: danh sách chip các thẻ / bảng / không gian đang bị mute kèm nút `X` bật lại tiếng.
- [ ] **`MOD-04` AI Risk Diagnosis Sheet ([21-593](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-593)) — `src/components/inbox/ai-risk-diagnosis-sheet.tsx`:**
  - `BottomSheetShell` tiêu đề `Vì sao trễ hạn?`: badge mức rủi ro + thời điểm tính toán, giải thích từ AI, 2 ô chỉ số (tiến độ sprint nhóm kèm thanh tiến độ; trạng thái cột hiện tại), nút Primary (mở thẻ `SCR-17`) và 2 nút phụ (Đổi hạn `MOD-23` / Tạm ẩn cảnh báo `MOD-06`).
- [ ] **`MOD-05` CI Failure AI Summary ([21-671](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-671)) — `src/components/inbox/ci-failure-summary-sheet.tsx`:**
  - `BottomSheetShell` tiêu đề `Lỗi kiểm thử`: check-run & status badges, khối `Sparkles` liệt kê `Nguyên nhân có thể gặp` (3 nguyên nhân đánh số), khung log đã làm sạch (`JetBrains Mono`), 2 nút (`Xem PR` tới `SCR-20` / `Mở GitHub Actions` kiểm tra allowlist `https://github.com/...`).
- [ ] **`MOD-06` Snooze & Mute Sheet ([21-747](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-747)) — `src/components/inbox/snooze-mute-sheet.tsx`:**
  - `BottomSheetShell` tiêu đề `Quản lý thông báo`: 3 nút preset `Nhắc lại sau` (`1 giờ`, `4 giờ`, `Sáng mai 08:00`); 2 dòng `Tắt thông báo` cho thẻ hiện tại (`Cho thẻ <KEY>`) hoặc bảng/không gian (`Cho <Tên workspace/board>`).

#### B. State, API & Realtime
- [ ] **REST Endpoints (Notifications, Preferences, Mute & Push):**
  - `GET /api/v1/notifications?page=<p>&size=20` (danh sách phân trang `NotificationPage`).
  - `GET /api/v1/notifications/unread-count` (badge cho Tab 1 `BottomTabBar` & icon chuông `SCR-09`).
  - `PATCH /api/v1/notifications/{id}/read` (đánh dấu đã đọc 1 mục).
  - `POST /api/v1/notifications/read-all` (đánh dấu đọc tất cả).
  - `DELETE /api/v1/notifications/{id}` *(Backend Gap — yêu cầu bổ sung trong `M-003`; nếu gọi trước khi `M-003` sẵn sàng, ẩn tạm cục bộ kèm cảnh báo rõ).*
  - `GET /api/v1/notifications/preferences` & `PUT /api/v1/notifications/preferences` (gửi đầy đủ `version`, `zoneId`, `digestTime`, `channels` theo hợp đồng `NotificationSettingsController` và các trường Push/Quiet Hours/Critical Bypass mở rộng từ `M-003`).
  - `GET /api/v1/notifications/mute?workspaceId&scope&targetId`, `POST /api/v1/notifications/mute` (`scope: BOARD | TASK`, mở rộng `WORKSPACE` trong `M-003`), và `GET /api/v1/notifications/mutes` (`M-003`).
  - `GET /api/v1/notifications/digest/preview` (xem trước email digest trong `SCR-11`).
  - `POST /api/v1/notifications/devices` & `DELETE /api/v1/notifications/devices/{deviceId}` (từ `M-003`, tích hợp `expo-notifications` lấy Expo Push Token / native device token).
- [ ] **REST Endpoints cho Triage Inbox (`SCR-09`, `MOD-04`, `MOD-05`):**
  - Ưu tiên dùng `GET /api/v1/triage/inbox?workspaceId=...` nếu chốt trong `M-003`; hoặc thực hiện client fan-out song song có cache qua `useQueries`:
    - `GET /api/v1/notifications?page=0&size=50` (lọc `DEADLINE_RISK`, `CI_FAILURE`, `MENTION`).
    - `GET /api/v1/tasks/me?workspaceId=...&sort=dueDate&direction=asc` (lấy thẻ quá hạn / sắp trễ).
    - `GET /api/v1/gitci/failures/clusters?workspaceId=...&repositoryId=...&page=0&size=10` (dữ liệu nhóm lỗi CI & tóm tắt AI cho `MOD-05`).
    - `GET /api/v1/gitci/workspaces/{wsId}/tasks/{taskId}/pull-request` (PR đang chờ duyệt).
- [ ] **STOMP Realtime (`/user/queue/notifications`):**
  - Subscribe `/user/queue/notifications` qua `stompClient` từ `M-002` ngay khi đăng nhập.
  - Khi có sự kiện đến: chèn idempotent (khử trùng theo `notification.id` / `eventId`) vào đầu cache `['notifications', 'list']`, tăng `['notifications', 'unreadCount']`, và nếu `type` là `CI_FAILURE` hoặc `DEADLINE_RISK` thì làm mới `['triage', 'inbox']`.
  - Khi nhấn vào Push Notification từ OS (`Notifications.addNotificationResponseReceivedListener`): điều hướng đúng deep link tới `/tasks/<referenceId>` hoặc `/(tabs)/inbox/notifications`.
- [ ] **TanStack Query Keys & Local Snooze Store:**
  - Query keys: `['triage', 'inbox', workspaceId]`, `['notifications', 'list', filter]`, `['notifications', 'unreadCount']`, `['notifications', 'preferences']`, `['notifications', 'mutes']`, `['gitci', 'failureClusters', workspaceId]`.
  - `src/stores/notification-snooze-store.ts`: lưu trạng thái snooze cục bộ (hoặc đồng bộ trường `snoozeUntil` từ `M-003`) để lọc ẩn thông báo đến đúng giờ nhắc lại.

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [ ] **Bảo mật Render & Open-Redirect Guard:**
  - Luôn render `NotificationResponse.title` và `content` dưới dạng `<Text>` thuần (tuyệt đối không parse HTML/Markdown thực thi link tùy ý, đúng theo hợp đồng backend).
  - Nút `Mở GitHub Actions` trong `MOD-05` chỉ cho phép mở URL thuộc allowlist `https://github.com/` (từ chối mọi scheme hoặc host lạ).
  - Gỡ bỏ push device token trên backend (`DELETE /api/v1/notifications/devices/{deviceId}`) trước khi xóa JWT khi đăng xuất để tránh lộ thông báo cho người dùng kế tiếp trên cùng thiết bị.
- [ ] **Trạng thái Loading, Empty, Offline & Xung đột Preferences:**
  - Skeleton shimmer cho 4 KPI tiles và danh sách thẻ trên `SCR-09`/`SCR-10`; trạng thái trống thân thiện ("Bạn đã xử lý xong mọi việc cần chú ý") khi không có rủi ro/CI lỗi/thông báo.
  - Xử lý optimistic rollback cho `Đọc`, `Đọc tất cả`, `Xoá`, và thay đổi toggle trên `SCR-11` khi gặp lỗi mạng hoặc `409`/`412` version conflict trên `NotificationPreferences.version` (tải lại preferences mới nhất và báo người dùng).
  - Hiển thị hướng dẫn rõ ràng khi người dùng từ chối quyền thông báo ở cấp iOS/Android.
- [ ] **Unit & Component Tests (Jest + RNTL):**
  - Test `SCR-09`: tính đúng 4 chỉ số KPI, mở `MOD-04` (AI Risk Diagnosis) và `MOD-05` (CI Failure AI Summary), chặn URL ngoài `github.com` trong `MOD-05`.
  - Test `SCR-10`: lọc theo 4 chip (`Tất cả`/`Chưa đọc`/`Đề cập`/`CI`), thao tác vuốt `Đọc` / `Tạm ẩn` (`MOD-06`) / `Xoá`, khử trùng khi nhận frame trùng lặp từ STOMP `/user/queue/notifications`.
  - Test `SCR-11`: cập nhật Quiet Hours + `criticalBypass`, xử lý rollback khi `PUT /preferences` trả lỗi RFC 7807, hủy mute từ danh sách `Đang tắt tiếng`.

---

## 4. Cổng nghiệm thu giai đoạn (Phase 2 Exit Gate)

Chỉ chuyển sang Giai đoạn 3 (`M-007`..`M-012` — Board Views & Task Detail) khi **toàn bộ** điều kiện dưới đây được xác nhận đạt chuẩn:

- [ ] **Backend Prereqs (`M-003`) đã merge vào `DevFlow/develop`:**
  - `./gradlew check` và `./gradlew :verifyModuleBoundaries` xanh 100%; zero `impl -> impl`.
  - Luồng GitHub OAuth PKCE native, Push Device Tokens, Quiet Hours/DND, `DELETE /notifications/{id}`, `PATCH /me`, `change-password`, `logout` và `/me/sessions` đã chạy pass integration tests.
- [ ] **Bao phủ 100% thiết kế `PG-03` & `PG-04` (Dark + Daylight Light):**
  - Đủ 8 màn hình Auth (`SCR-01..08`), đủ **11/11 biến thể trạng thái** (`72-5386`, `52-2227`, `52-518`, `52-562`, `52-606`, `52-650`, `52-711`, `52-748`, `52-785`, `52-822`, `52-855`) và 3 modal (`MOD-01..03`).
  - Đủ 3 màn hình Hộp thư/Thông báo (`SCR-09..11`) và 3 sheet (`MOD-04..06`).
- [ ] **Kiểm thử End-to-End thực tế trên Expo Go / Android Emulator với Backend cục bộ:**
  - Đăng ký (kèm Turnstile) → xác minh email qua deep link `devflow://verify-email` → đăng nhập → bật Biometric Lock → đăng xuất (gỡ push token & xóa sạch cache).
  - Đăng nhập GitHub OAuth PKCE native quay lại app thành công; nhận lời mời workspace qua deep link `devflow://invite` (kể cả khi đang chưa đăng nhập).
  - Nhận thông báo mới realtime qua STOMP `/user/queue/notifications` làm tăng badge Tab 1 tức thì, vuốt đọc/tạm ẩn/xóa và lưu Quiet Hours thành công.
- [ ] **Bảo mật & Cổng CI Mobile xanh:**
  - Kiểm tra không có JWT/token lời mời nào bị ghi ra `AsyncStorage` hoặc log; không có HTML injection trên nội dung thông báo; URL GitHub Actions được allowlist.
  - `npm run typecheck`, `npm run lint`, `npm test`, `npx expo export --platform android` và `--platform web` đều **0 lỗi**.

---

[← Quay lại Master Plan](../IMPLEMENTATION_PLAN.md) | [← Giai đoạn 1: Design System & UI Shell](./phase-01-design-system-and-ui-shell.md) | [Giai đoạn 3: Bảng công việc & Chi tiết Task →](./phase-03-board-views-and-task-detail.md)
