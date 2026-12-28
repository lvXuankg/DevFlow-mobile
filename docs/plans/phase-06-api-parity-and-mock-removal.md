# Giai đoạn 6 — Đối xứng API với backend & xóa mock

[← Quay lại Master Plan](../IMPLEMENTATION_PLAN.md) | [← Giai đoạn 5: Offline, QA & Phát hành](./phase-05-offline-resilience-qa-and-release.md)

> Ngày audit: 2026-12-25. Mobile `main` @ `778d1e5`, backend `origin/develop` @ `d8a87f4`.
> Audit bằng cách **đọc code hai phía**, chưa chạy app với backend thật (xem Đợt 5).

---

## 1. Kết luận

Phần lớn lời gọi API đúng đường dẫn, đúng trường và đúng kiểu dữ liệu. Có 5 lỗi P0 phải sửa trước khi phát hành, một số chức năng trông như thật nhưng chưa gọi server, và khoảng 3.000 dòng màn hình mẫu không còn dùng.

**Backend chuẩn để đối chiếu là `origin/develop`.** Các API riêng cho mobile (M-003) và multi-assignee chưa có trong `main` của backend. Bản checkout local `docs/closed-loop-workspace-intelligence` cũng chưa có, nên chạy backend từ đó thì OAuth mobile, push và phiên đăng nhập sẽ lỗi.

### Phần đã đối chiếu và khớp

Đăng ký/xác minh email/đặt lại mật khẩu, PAT, lời mời, cài đặt workspace, board/column/label/preset/template, checklist, comment/reaction/mention, tệp đính kèm, sprint/report, automation/recurring, PR/checks/CI cluster, AI chat + breakdown + project-query, topic STOMP, notification/preferences/mute/device.

Chưa đối chiếu sâu: body PATCH của column, board, estimation, schedule → làm ở 5.1.

---

## 2. Danh sách phát hiện

### P0 — chặn phát hành

| Mã | Vấn đề | Bằng chứng | Hậu quả |
|---|---|---|---|
| **F-01** | CI trên `main` đỏ ở bước `npm ci` | `~/.npmrc` của máy dev có `legacy-peer-deps=true`, repo thì không. Lockfile sinh ra thiếu peer dependency mà CI yêu cầu | Typecheck, lint, test, export chưa từng chạy trên CI |
| **F-02** | Lưu task làm mất người được giao | `PUT /tasks/{id}` thay toàn bộ danh sách. Mobile chỉ gửi `assigneeId`: `task-overview-tab.tsx:511`, `board-workspace-screen.tsx:819`, `offline-mutations.ts` | Task có 3 người, sửa mỗi tiêu đề trên mobile → còn 1 người |
| **F-03** | Đăng nhập không gửi Turnstile | `AuthController.login` gọi `turnstile.verify(...)`. `login.tsx:54` ghi chú sai là không cần | Khi `TURNSTILE_ENABLED=true` (mặc định của backend), **không ai đăng nhập được bằng mật khẩu** |
| **F-04** | Không xử lý MFA | `/auth/login` và `/auth/oauth/mobile/exchange` có thể trả 202 `{code:"MFA_REQUIRED", challenge, expiresAt}`. Mobile coi đó là token | Tài khoản bật MFA không vào được app |
| **F-05** | Đổi mật khẩu bỏ qua token mới | Backend thu hồi mọi phiên + PAT rồi trả `AuthResponse` mới. `account-api.ts` khai báo `Promise<void>` | Nếu chỉ bật cờ, người dùng bị đăng xuất ngay sau khi đổi. Phải sửa cùng F-06 |

### P1 — sai hoặc giả

| Mã | Vấn đề | Vị trí | Hướng xử lý |
|---|---|---|---|
| **F-06** | Sửa hồ sơ, đổi mật khẩu bị khóa bằng cờ dù backend đã có API | `account-api.ts:22-23`, `edit-profile-modal.tsx` | Bỏ cờ, gọi API thật |
| **F-07** | Nút "Tóm tắt lỗi" chỉ ghép chuỗi tại máy, không gọi AI | `task-gitci-tab.tsx:279` | Gọi `POST /ai/tasks/{id}/suggested-fix` |
| **F-08** | Thẻ rủi ro trong Triage bịa `TODO`, `HIGH`, "quá hạn", mã `TASK` | `triage-inbox-screen.tsx` ~390-410 | Lấy task thật bằng `GET /tasks/{id}` |
| **F-09** | Liên kết GitHub và xác thực lại qua GitHub không chạy trên mobile | `account-api.ts:77,84`. Backend ràng buộc bằng cookie mà trình duyệt hệ thống không có | Cần backend BE-1 |
| **F-10** | Xóa tài khoản bắt người dùng tự dán `reauthToken` | `delete-account-modal.tsx` | Thay bằng luồng F-09. Tài khoản chỉ có GitHub hiện không xóa được |
| **F-11** | Nhiều mã lỗi chỉ hiện thông báo chung theo HTTP status | `error-messages.ts` có ~52 mã | Bổ sung theo Phụ lục A |
| **F-12** | 10 file hiện thẳng `error.message` tiếng Anh từ server | `board-calendar-view`, `board-timeline-view`, `bulk-action-sheet` và 7 file trong `task-detail/` | Dùng `getErrorMessage()` |

### P2 — dọn dẹp và nhất quán

| Mã | Vấn đề | Hướng xử lý |
|---|---|---|
| **F-13** | ~3.000 dòng màn hình mẫu trong `components/shell/` | Xóa (mục 3) |
| **F-14** | Nút test/ngắt kết nối webhook GitHub luôn bị khóa, backend không có API | Ẩn nút, chờ BE-2 |
| **F-15** | Lọc "bị chặn" ở Việc của tôi chỉ lọc trên trang đã tải | Ẩn bộ lọc, chờ BE-3 |
| **F-16** | Tạm ẩn từng thông báo chỉ nằm trong RAM, mở lại app là mất | Lưu cục bộ theo user kèm hạn; xóa khi đăng xuất |
| **F-17** | Cờ và nhánh dự phòng 404 đã lỗi thời: `WORKSPACE_SETTINGS_T064_ENABLED`, `SESSIONS_API_ENABLED` | Xóa cả cờ lẫn nhánh |
| **F-18** | `notification-api.ts` chép lại API của gitci/discovery | Dùng chung `gitci-api.ts`, `discovery-api.ts` |
| **F-19** | Tạo task từ đề xuất AI: mục checklist lỗi bị bỏ qua im lặng | Báo "đã tạo task, x/y mục checklist lỗi" + nút thử lại |
| **F-20** | Chuỗi viết cứng theo `locale === 'en'` rải ở hơn 10 file | Chuyển vào `vi.ts` / `en.ts` |
| **F-21** | Trường thừa: `projectId` trong AI chat, `email`/`githubLogin` của member summary | Xóa khỏi type và payload |
| **F-22** | "Sắp có" trong `board-workspace-screen.tsx:1099,1192` | Xóa nhánh nếu route thật luôn được truyền vào, nếu không thì điều hướng thật |

---

## 3. Xử lý mock

| Đối tượng | Quyết định |
|---|---|
| `shell/board-screen`, `inbox-screens`, `my-tasks-screen`, `task-detail-screen`, `workspace-screen`, `auth-screens` | **Xóa.** Không route nào dùng, màn thật đã có |
| `shell/deep-link-navigation`, `localized-bottom-tab-bar`, `root-hosts`, `theme-locale-controls` | **Giữ.** Đang chạy thật (`theme-locale-controls` rút gọn còn `locale-selector`) |
| `dev-kit.tsx`, `dev-kit-preview.tsx`, `dev/error-gallery.tsx` | **Giữ nhưng chặn bằng `__DEV__` ngay ở route** (deep link vẫn mở được ở bản production nếu chỉ ẩn nút) |
| Sửa hồ sơ, đổi mật khẩu, tóm tắt lỗi CI, thẻ rủi ro Triage | **Chuyển thành API thật** (F-05 đến F-08) |
| Mock trong `__tests__/`, `LABEL_PALETTE_SAMPLES` | **Giữ.** Là test double và bảng màu thiết kế |

`__tests__/nav-shell.test.tsx` đang render `BoardShellScreen`, `TaskDetailShellScreen`, `VerifyEmailShellScreen`, `WorkspaceShellScreen`. Phải chuyển các ca đó sang màn thật **trước khi** xóa, để không mất độ phủ.

---

## 4. Các đợt thực hiện

Mỗi đợt là một hoặc vài PR nhỏ. Ticket đã có trên Trello (board Nhóm 25, cột Backlog):

| Ticket | Nội dung | Phạm vi | Ưu tiên |
|---|---|---|---|
| [`M-021`](https://trello.com/c/9Um9yvk8) | Sửa lỗi P0/P1 và thay toàn bộ mock bằng API thật (mobile) | Đợt 0–3 | P0 |
| [`M-022`](https://trello.com/c/JqsjZfZJ) | Bù tính năng còn thiếu (backend + mobile) và kiểm chứng với backend thật | Đợt 4–5 | P1 |

### Đợt 0 — CI xanh (`M-021`) · F-01

- [x] Thêm `.npmrc` trong repo với `legacy-peer-deps=false`, để máy dev và CI giải dependency giống nhau.
- [x] Sinh lại lockfile: `npm install --package-lock-only --ignore-scripts --legacy-peer-deps=false`.
- [x] Chạy `npm ci` trong thư mục sạch, rồi typecheck, lint, jest, export.
- [x] Sửa các lỗi mà CI lần đầu lộ ra (nếu có).

Đã thử trong thư mục tạm: `npm ci --dry-run` hết lỗi; thêm 38 và bớt 22 mục, **không gói nào đổi phiên bản**, `lightningcss` vẫn là 1.30.1.

**Xong khi:** Mobile CI xanh cả hai job.

### Đợt 1 — Mất dữ liệu và đăng nhập (`M-021`)

#### 1A. Multi-assignee · F-02

- [x] Thêm `assigneeIds: string[]` vào type task, list item, backlog, schedule, create, update, bulk (`types/task.ts`, `board.ts`, `agile.ts`).
- [x] Viết `src/lib/assignees.ts`: `readAssigneeIds(task)` lấy `assigneeIds`, nếu không có thì `[assigneeId]`. Mọi nơi đọc qua hàm này.
- [x] Mọi lệnh `PUT /tasks/{id}` gửi đủ `assigneeIds`. "Giao cho tôi" **thêm** mình vào danh sách, không thay thế.
- [x] Outbox: thao tác cũ đã lưu mà không có `assigneeIds` thì đọc task mới nhất và ghép danh sách trước khi gửi lại.
- [x] `assignee-picker-sheet` cho chọn nhiều, kèm giới hạn của backend.
- [x] Hiển thị nhóm avatar + "+n" ở kanban, list, calendar, timeline, backlog, task detail.
- [x] Bộ lọc người phụ trách so với toàn bộ `assigneeIds` (`board-filters.ts:194-203`).
- [x] Bulk, quick capture: gửi `assigneeIds`. Automation và recurring giữ một `assigneeId` (đúng backend).

**Test:** task 3 người, sửa tiêu đề → request có đủ 3 id; replay outbox bản cũ không mất người; lọc theo người thứ hai vẫn ra task.

#### 1B. Đăng nhập: Turnstile + MFA · F-03, F-04

- [x] `login.tsx`: dùng `BotChallengeModal` như màn đăng ký, gửi `turnstileToken`, xóa ghi chú sai. Token chỉ dùng một lần nên phải xin lại sau mỗi lần thất bại.
- [x] Khai báo `SignInResponse = AuthResponse | MfaRequiredResponse`, phân nhánh theo `code === 'MFA_REQUIRED'`.
- [x] Màn `(auth)/mfa.tsx`: mã TOTP 6 số hoặc mã khôi phục, đếm ngược `expiresAt`, gọi `POST /auth/mfa/challenge/verify {challenge, factor, code}`.
- [x] Nối vào cả đăng nhập mật khẩu và GitHub. `challenge` chỉ giữ trong RAM, không ghi log, không đưa vào URL.
- [x] Xử lý `INVALID_MFA_CODE`, `MFA_CHALLENGE_INVALID` (quay lại đăng nhập), 429.

**Test:** 202 không ghi gì vào SecureStore; mã đúng → vào app; hết hạn → về đăng nhập; có site key mà chưa xác minh → không gửi request.

**Cấu hình vận hành:** `EXPO_PUBLIC_TURNSTILE_SITE_KEY` ở mobile, `DEVFLOW_MOBILE_TURNSTILE_HOSTNAME` ở backend.

### Đợt 2 — Chức năng giả thành thật (`M-021`)

#### 2A. Tài khoản · F-05, F-06

- [x] Xóa hai cờ `*_API_ENABLED`. Sửa hồ sơ gọi `PATCH /auth/me` (`fullName` ≤ 255, `avatarUrl` https ≤ 512), cập nhật auth store.
- [x] `changePassword` trả `AuthResponse` → lưu token mới → kết nối lại STOMP → tải lại danh sách phiên và PAT.
- [x] Cảnh báo trước khi đổi: mọi thiết bị khác bị đăng xuất, mọi PAT bị thu hồi.
- [x] Tài khoản chỉ có GitHub (`PASSWORD_NOT_SET`): hướng dẫn đặt mật khẩu qua "Quên mật khẩu".

**Test:** sau khi đổi mật khẩu, request kế tiếp dùng token mới và người dùng không bị đăng xuất.

#### 2B. AI và Triage · F-07, F-08, F-19

- [x] "Tóm tắt lỗi" → `POST /ai/tasks/{taskId}/suggested-fix` (body `{pipelineId?}`). Hiện `summary`, `steps`, `confidence`, `caveats`, `diff` (chữ thường, không thực thi).
- [x] Có trạng thái đang chạy, hủy, 429, AI không khả dụng. Không có lần CI lỗi thì ẩn nút.
- [x] Triage: có `referenceId` thì tải task thật. Không tải được thì chỉ hiện nội dung thông báo, không gán trạng thái, ưu tiên hay quá hạn. Bỏ dùng `notif.id` làm `taskId`.
- [x] Báo rõ khi tạo checklist từ đề xuất AI lỗi một phần.

#### 2C. Thông báo lỗi · F-11, F-12, F-20

- [x] Thêm các mã ở Phụ lục A, đủ tiếng Việt và tiếng Anh.
- [x] Thay `error.message` trong 10 file bằng `getErrorMessage(error, locale)`.
- [x] Chuyển chuỗi `locale === 'en' ? … : …` vào i18n.
- [x] Test so khớp key `vi.ts` và `en.ts`.

Các chỗ còn lại dùng `locale === 'en'` chỉ để định dạng ngày hoặc chọn bộ copy, nên giữ nguyên.

### Đợt 3 — Xóa mock và code thừa (`M-021`) · F-13 đến F-18, F-21, F-22

- [x] Chuyển các ca trong `nav-shell.test.tsx` sang màn thật, sau đó xóa 6 file shell và export tương ứng.
- [x] Route dev trả `<Redirect href="/" />` khi không phải `__DEV__`.
- [x] Xóa cờ lỗi thời, nhánh 404, API trùng, trường thừa.
- [x] Ẩn nút webhook test/ngắt kết nối và bộ lọc "bị chặn" cho tới khi có BE-2, BE-3.
- [x] Lưu cục bộ việc tạm ẩn từng thông báo.
- [x] Xóa hàm API không ai gọi sau khi xác nhận từng hàm: `removeSprintTasks`, `getColumn`, `getMuteStatus`, `getWorkspaceSettings`, `exportBoard`.
- [x] Đưa nút đổi ngôn ngữ (Việt/Anh) vào màn Hồ sơ. Trước đó nút này chỉ có ở các màn mẫu đã xóa.

**Xong khi:** không còn `_ENABLED = false`, `_SUPPORTED = false`, hay dữ liệu mẫu trong `src/` ngoài route dev.

### Đợt 4 — Bù tính năng (`M-022`)

#### 4A. Backend (repo DevFlow, nhánh từ `develop`)

| Mã | Việc | Mở khóa |
|---|---|---|
| **BE-1** | OAuth mobile cho mục đích `LINK` và `REAUTH`: thêm `purpose` vào `/auth/oauth/mobile/authorize`, yêu cầu đăng nhập, PKCE thay cookie | F-09, F-10 |
| **BE-2** | Test và ngắt kết nối webhook của repository GitHub (chỉ OWNER) | F-14 |
| **BE-3** | `GET /tasks/me?blocked=true` và trường `blocked` trong `MyTaskItem` | F-15 |
| **BE-4** | Đưa `develop` vào `main` để có API mobile trên bản phát hành | Toàn bộ mobile |

- [x] Sau BE-1: thay ô dán token bằng luồng GitHub thật ở màn hồ sơ và xóa tài khoản.

#### 4B. Tính năng backend đã có, mobile chưa có

| Ưu tiên | Tính năng | API |
|---|---|---|
| 1 | Bật MFA, đổi mã khôi phục (backend chưa có API tắt MFA; tài khoản chỉ có GitHub phải bật trên web) | `/auth/me/mfa`: `GET`, `POST /enrollment`, `/enrollment/confirm`, `/recovery-codes/replace` |
| 2 | AI tóm tắt task | `POST /ai/tasks/{id}/summary` |
| 3 | AI gợi ý checklist | `POST /ai/tasks/{id}/checklist` (tối đa 10 mục, người dùng duyệt trước khi lưu) |
| 4 | AI tạo board | `POST /ai/board-drafts` → `POST /workspaces/{id}/boards/from-draft` + `Idempotency-Key` |
| 5 | Nhật ký workspace | `GET /audit-logs`, `GET /audit-logs/export` |
| 6 | Webhook chat | `/workspaces/{id}/webhooks` + `/{id}/test` |

Không làm trên mobile: `/gitci/webhooks/git` và `/ci` (backend trả 501), `POST /gitci/failures/cluster` (thao tác vận hành).

### Đợt 5 — Kiểm chứng với backend thật (`M-022`)

- [x] **5.1** Viết contract test từ OpenAPI của backend `develop`, gồm cả các body PATCH chưa đối chiếu sâu. Backend không xuất OpenAPI nên contract được đọc từ mã controller.
- [x] **5.2** Chạy backend từ `develop` với **database riêng**. Volume `devflow_pgdata` hiện lỗi checksum migration V43 (theo `SMOKE_REPORT.md`), không xóa nếu chưa hỏi chủ dữ liệu.
- [x] **5.3** Smoke test hai tài khoản: đăng nhập, MFA, tạo/sửa/kéo task 3 người, xung đột 412, bình luận + mention realtime, tệp S3, offline → replay, đổi mật khẩu, AI chat. *Đạt 94/94 ngày 28/12; thẻ 3 người phụ trách đã thử trên máy thật.*
- [x] **5.4** Duyệt giao diện Dark/Light, tiếng Việt/Anh, cỡ chữ lớn. *Đã duyệt trên web 375×812 và máy thật HONOR; cỡ chữ 1.3x còn dấu ba chấm nhẹ ở nhãn tab và nhãn KPI.*
- [ ] **5.5** Push: `NOTIFICATION_PUSH_ENABLED=true` + development build (Expo Go Android không nhận push từ xa). *Đã kiểm lời gọi push với máy chủ giả lập; chưa nhận trên máy thật.*
- [x] **5.6** Cập nhật `docs/qa/SMOKE_REPORT.md` bằng kết quả thật.

---

## 5. Thứ tự và phụ thuộc

1. Đợt 0 làm trước mọi thứ, để các PR sau có CI kiểm tra.
2. 1A và 1B độc lập, làm song song được. 1A ưu tiên hơn vì đang làm mất dữ liệu.
3. 2A, 2B, 2C theo sau Đợt 1. 2C sửa nhiều file nên làm cuối để tránh xung đột.
4. Đợt 3 làm sau Đợt 2.
5. BE-1 đến BE-3 làm song song ở repo DevFlow.
6. Đợt 5 chạy lại mỗi khi xong một đợt, và chạy đủ trước khi phát hành.

## 6. Tiêu chí hoàn tất

- [ ] Không còn lỗi P0, P1 trong mục 2 (F-09, F-10 phụ thuộc BE-1).
- [ ] Mỗi nút trong app gọi API thật, hoặc không hiển thị.
- [x] CI xanh: typecheck, lint, test, export Android và web. *Trên `main` @ `a73cba4`.*
- [x] Smoke test với backend thật đạt, có ghi lại kết quả.

---

## Phụ lục A — Mã lỗi cần bổ sung

- **Tài khoản:** `INVALID_CURRENT_PASSWORD`, `PASSWORD_NOT_SET`, `INVALID_MFA_CODE`, `MFA_CHALLENGE_INVALID`, `MFA_ALREADY_ENABLED`, `MFA_ENROLLMENT_INVALID`, `MFA_UNAVAILABLE`, `LAST_SIGN_IN_METHOD`, `SESSION_NOT_FOUND`
- **Task:** `ASSIGNEE_LIMIT_EXCEEDED`, `INVALID_ASSIGNEE`, `ASSIGNEE_NOT_MEMBER`, `TASK_ARCHIVED`, `TASK_DEPENDENCY_CYCLE`, `TASK_LINK_ALREADY_EXISTS`, `TASK_SELF_LINK`
- **Board:** `BOARD_ARCHIVED`, `BOARD_BUSY`, `COLUMN_NOT_EMPTY`, `COLUMN_LIMIT_REACHED`, `LABEL_NAME_TAKEN`, `LABEL_LIMIT_REACHED`, `FILTER_PRESET_NAME_TAKEN`, `CUSTOM_FIELD_*`, `AUTOMATION_RULE_LIMIT_REACHED`
- **Sprint:** `ACTIVE_SPRINT_EXISTS`, `TARGET_SPRINT_REQUIRED`
- **Workspace:** `INVITATION_ALREADY_PENDING`, `INVITATION_LIMIT_REACHED`, `WORKSPACE_OWNERSHIP_TRANSFER_REQUIRED`, `WORKSPACE_NAME_MISMATCH`, `REPOSITORY_ALREADY_CONNECTED`, `REPOSITORY_SECRET_NOT_MANAGED`
- **Tệp:** `WORKSPACE_STORAGE_QUOTA_EXCEEDED`, `UPLOAD_EXPIRED`, `MIME_TYPE_MISMATCH`, `UNSUPPORTED_FILE_TYPE`, `FILE_SIZE_MISMATCH`, `EXECUTABLE_FILE_REJECTED`
- **AI và chung:** `AI_CHAT_*`, `AI_PROMPT_*`, `RATE_LIMITED`, `VALIDATION_ERROR`, `SERVICE_UNAVAILABLE`
