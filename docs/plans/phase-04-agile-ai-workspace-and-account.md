# Giai đoạn 4 — Agile Planning, Tìm kiếm, Trợ lý AI, Workspace & Tài khoản

[← Quay lại Master Plan](../IMPLEMENTATION_PLAN.md) | [← Giai đoạn 3: Bảng công việc & Chi tiết Task](./phase-03-board-views-and-task-detail.md) | [Giai đoạn 5: Offline-First, RFC 7807, QA & Phát hành EAS →](./phase-05-offline-resilience-qa-and-release.md)

---

## 1. Mục tiêu giai đoạn & Điều kiện tiên quyết

### Mục tiêu giai đoạn
Hoàn thiện toàn bộ các phân hệ nâng cao còn lại của ứng dụng **DevFlow Mobile** (tổng cộng **13 màn hình chính `SCR-21..33`** và **15 modal/bottom sheet `MOD-29..43`** trải rộng trên 4 trang Figma `PG-07`..`PG-10`), tuân thủ nguyên tắc **UI-First → Full Feature** (dựng giao diện khớp **DevFlow Dawn** Dark + Daylight Light trước, sau đó nối REST API, STOMP streaming và kiểm thử trạng thái biên/bảo mật):

1. **Agile Planning, Báo cáo & Tự động hóa (`PG-07` — `M-013`, `M-014`):** Product Backlog sắp xếp LexoRank, vòng đời Sprint (chặn đa active sprint), 4 nhóm biểu đồ phân tích (Burndown, CFD, Cycle/Lead Time P85, Member Workload), Butler-lite Automation Rules (`max-depth = 3`), Execution Log, Task Templates và Recurring Schedules.
2. **Việc của tôi, Tìm kiếm toàn cục & Trợ lý AI Streaming (`PG-08` — `M-015`, `M-016`):** Tab 3 `Việc của tôi` xuyên workspace, Tìm kiếm theo workspace hỗ trợ exact-key `T-XXX` và full-text `3..120` ký tự, cùng Trợ lý AI streaming qua STOMP `/user/queue/chat` có inline `TaskProposalCard` và bảng chia nhỏ công việc.
3. **Không gian làm việc & Vận hành GitHub (`PG-09` — `M-017`):** Tab 4 `Không gian`, quản trị thành viên/vai trò/lời mời/chuyển quyền sở hữu, kết nối GitHub Webhook (bảo vệ `callbackUrl === null`, tiết lộ 1 lần `whsec_` + chu kỳ ân hạn 24h khi xoay khóa) và giám sát/thử lại Git Outbox lỗi.
4. **Tài khoản, PAT/MCP, Bảo mật sinh trắc học & GDPR (`PG-10` — `M-018`):** Hồ sơ & chuyển giao diện System/Light/Dark, quản lý Personal Access Token (`dfp_*`) & thiết lập `.mcp.json`, khóa ứng dụng FaceID/TouchID + quản lý thiết bị đăng nhập, và quy trình xóa tài khoản GDPR có chặn quyền sở hữu workspace.

### Điều kiện tiên quyết (Prerequisites)
- **Từ Giai đoạn 1 (`M-001`, `M-002`):**
  - Đã hoàn thiện DevFlow Dawn Design System (20 semantic tokens Dark/Light, typography `Plus Jakarta Sans` / `Inter` / `JetBrains Mono`, 52 icons, 6 Atom sets, 10 Molecules).
  - Đã có 4-Tab Navigation Shell (`Hộp thư`, `Bảng việc`, `Việc của tôi`, `Không gian`), chuẩn hóa vị trí **Board Sub-Nav** (`Bảng` / `Kế hoạch` / `Báo cáo` / `Tự động hóa`), `api-client.ts` (JWT auto-refresh + RFC 7807 `ProblemDetail`), và STOMP client (`@stomp/stompjs`) hỗ trợ tự kết nối lại sau khi refresh JWT hoặc foreground.
- **Từ Giai đoạn 2 (`M-003`, `M-004`, `M-005`):**
  - Đã đăng nhập đầy đủ bằng Email/Password và GitHub OAuth PKCE.
  - **`M-003` (Backend Prereq — repo `DevFlow`):** Bắt buộc cho các API profile/password/sessions trong `M-018` (`PATCH /api/v1/auth/me`, `POST /api/v1/auth/change-password`, `GET/DELETE /api/v1/auth/me/sessions` đồng bộ với backlog `T-072`). Nếu `M-003` chưa merge, dựng trọn vẹn UI và bật feature-flag / graceful fallback cho các nút gọi endpoint chưa sẵn sàng.
- **Từ Giai đoạn 3 (`M-007`, `M-010`):**
  - Đã có Board context (`activeWorkspaceId`, `activeBoardId`), Board Switcher (`MOD-07`), Board More Menu (`MOD-13`), và **Task Detail 4-Tab Sheet (`SCR-17..20`)** để mở nhanh chi tiết thẻ từ Backlog, My Tasks, Global Search và AI Proposal.
- **Các điểm phụ thuộc/gap phía Backend đã xác minh trên mã nguồn `DevFlow/backend`:**
  - `M-013`: `SprintService.updateSprint` từ chối field JSON lạ (`UNKNOWN_FIELDS`); mã lỗi HTTP `409` single active sprint là `ACTIVE_SPRINT_EXISTS`.
  - `M-014`: `AutomationExecutionStatus` là `SUCCEEDED | FAILED | SKIPPED_DEPTH_LIMIT` (map sang `LOOP_GUARD`); `RecurringCadence` chỉ gồm `DAILY | WEEKLY | MONTHLY` (`BIWEEKLY` ↔ `WEEKLY` interval `2`).
  - `M-015`: Backend `GET /api/v1/tasks/me` hiện chưa có query param `blockedOnly` (đã guard client-side cross-ref + notice banner, `MY_TASKS_BLOCKED_ONLY_SERVER_SUPPORTED = false`).
  - `M-016`: `ProjectQueryRequest` dùng `{ projectId, question }` (tối đa `1000` ký tự); `TaskBreakdownProposal.ProposedTask` chỉ trả `{ title, description, checklist }`; lỗi 429 hỗ trợ cả `RATE_LIMITED` và `AI_RATE_LIMITED`.
  - `M-017`: Backlog **`T-064` ĐÃ tồn tại** trên `WorkspaceSettingsController` (`GET /settings`, `PATCH/DELETE /api/v1/workspaces/{id}` với `confirmationName` NFC) — đã nối live kèm fallback `404/405/501`; `GitOutboxOpsService` dùng enum `git.commit_linked | git.pr_opened | git.pr_merged`; endpoint disconnect/test webhook trên `GitHubRepositoryOnboardingController` chưa tồn tại (đã guard bằng `GITHUB_WEBHOOK_TEST_AND_DISCONNECT_ENABLED = false`).
  - `M-018`: `BrowserSessionController` **ĐÃ tồn tại** (`GET/DELETE /api/v1/auth/me/sessions`, đã nối live kèm fallback `404/405/501`); `PATCH /api/v1/auth/me` và `POST /api/v1/auth/change-password` chưa tồn tại (đã guard bằng `PROFILE_EDIT_API_ENABLED = false`, `CHANGE_PASSWORD_API_ENABLED = false`).

---

## 2. Bảng tổng quan Ticket (`M-013` .. `M-018`)

| Mã | Tên Ticket & Link Trello | Figma Nodes (`PG-07` .. `PG-10`) | Priority | Effort | Owner | Dependencies |
|---|---|---|---|---|---|---|
| **M-013** | [M-013: Agile Backlog (LexoRank), Sprint Lifecycle & Advanced Reports](https://trello.com/c/8CrTt0QU/111-m-013-agile-backlog-lexorank-sprint-lifecycle-advanced-reports) | [PG-07](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=8-7): [SCR-21](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=39-872), [SCR-22](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=39-1113) ([Light](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2202)), [MOD-29](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=40-485), [MOD-30](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=40-613), [MOD-31](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=40-706) | P1 | L | `@xuanle2` | `M-002`, `M-007` |
| **M-014** | [M-014: Board Automation Rules (Butler-lite), Task Templates & Recurring Tasks](https://trello.com/c/syi5WcYs/112-m-014-board-automation-rules-butler-lite-task-templates-recurring-tasks) | [PG-07](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=8-7): [SCR-23](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=39-1333), [MOD-32](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=40-818), [MOD-33](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=40-960), [MOD-34](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=40-1074), [MOD-35](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=40-1167) | P2 | L | `@xuanle2` | `M-002`, `M-007` |
| **M-015** | [M-015: Cross-Workspace My Tasks & Global Search](https://trello.com/c/tFtNgKUT/113-m-015-cross-workspace-my-tasks-global-search) | [PG-08](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=8-8): [SCR-24](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=30-137) ([Light](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1999)), [SCR-25](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=30-355) ([Light](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2291)), [MOD-36](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=30-628) | P1 | M | `@xuanle2` | `M-001`, `M-002`, `M-010` |
| **M-016** | [M-016: AI Streaming Chat Assistant & Task Breakdown Proposals](https://trello.com/c/8sT3H0e0/114-m-016-ai-streaming-chat-assistant-task-breakdown-proposals) | [PG-08](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=8-8): [SCR-26](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=30-486), [MOD-37](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=30-772) | P1 | L | `@xuanle2` | `M-002`, `M-007` |
| **M-017** | [M-017: Workspace Hub, Members/Invitations & GitHub Webhook/Outbox Ops](https://trello.com/c/h9D8zxeJ/115-m-017-workspace-hub-members-invitations-github-webhook-outbox-ops) | [PG-09](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=8-9): [SCR-27](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=42-550) ([Light](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2065)), [SCR-28](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=42-764) ([Light](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2338)), [SCR-29](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=42-907), [SCR-30](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=42-1044), [MOD-38](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=43-399), [MOD-39](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=43-482), [MOD-40](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=43-594) | P1 | L | `@xuanle2` | `M-001`, `M-002` |
| **M-018** | [M-018: Account Profile, PAT/MCP Tokens, Biometric Security & GDPR Deletion](https://trello.com/c/ANT57Cgy/116-m-018-account-profile-pat-mcp-tokens-biometric-security-gdpr-deletion) | [PG-10](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=8-10): [SCR-31](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-138) ([Light](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2400)), [SCR-32](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-252), [SCR-33](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-380), [MOD-41](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-475), [MOD-42](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-580), [MOD-43](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-721) | P1 | M | `@xuanle2` | `M-001`, `M-003`, `M-017` |

---

## 3. Checklist chi tiết từng Ticket

### M-013 — Agile Backlog (LexoRank), Sprint Lifecycle & Advanced Reports
> **Trello:** [M-013](https://trello.com/c/8CrTt0QU/111-m-013-agile-backlog-lexorank-sprint-lifecycle-advanced-reports) | **Branch:** `feature/M-013-agile-backlog-sprints-reports` | **OpenSpec:** `m-013-agile-backlog-sprints-reports`

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [x] Gắn kết **Board Agile Sub-Nav** (`Bảng` / `Kế hoạch` / `Báo cáo` / `Tự động hóa`) đồng nhất với quyết định bố cục từ `M-002`, và nối các lối vào từ Board More Menu (`MOD-13`). *(Đã nối qua `onNavigateBoardSection` trong `board-workspace-screen.tsx` + `src/app/(tabs)/board/index.tsx`.)*
- [x] Dựng `SCR-21` **Backlog & Sprint Planning** ([39-872](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=39-872)) tại route `src/app/(tabs)/board/planning.tsx`:
  - Thẻ **Active Sprint** (`Sprint 14 · Mobile`): mục tiêu sprint, khoảng ngày & đếm ngược (`09–23/12 · Còn 4 ngày`), tiến độ (`14/22 việc · 34/52 điểm`), progress bar, nút hành động `Quản lý` / `Hoàn thành` (`MOD-30`) và danh sách task thuộc sprint (tap mở `SCR-17`).
  - Nhóm **Sắp tới (`PLANNED`)**: nút `+ Tạo Sprint` (`MOD-29`), nút `Bắt đầu` (`MOD-30`), nút chỉnh sửa/gắn task.
  - Mục thu gọn **Đã hoàn thành (`COMPLETED`)**: xem tóm tắt các sprint đã đóng.
  - Nhóm **Chưa xếp lịch (Product Backlog)**: danh sách task hỗ trợ kéo-thả / nút dịch chuyển lên-xuống để đổi thứ tự **LexoRank** (`react-native-gesture-handler` + `Reanimated`), kèm thao tác nhanh chuyển task vào Sprint.
- [x] Dựng `SCR-22` **Agile Reports & Analytics** ([39-1113](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=39-1113), đối chiếu Daylight Light [77-2202](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2202)) tại route `src/app/(tabs)/board/reports.tsx`:
  - Thanh filter chips (chọn Sprint, khoảng ngày `7d`/`14d`/`30d`, nút ngưỡng quá tải → `MOD-31`).
  - **Biểu đồ Burndown** (`Việc còn lại`): 2 đường `Ideal` vs `Actual`, toggle chuyển đổi giữa `Điểm (Story Points)` và `Số việc (Tasks)` dùng SVG chart nhẹ (`react-native-svg` / `victory-native` tương thích Expo SDK 58).
  - **Biểu đồ CFD** (`Tiến độ theo ngày · 14/30 ngày`): stacked area chart 4 dải trạng thái (`status/todo`, `status/in-progress`, `status/in-review`, `status/done`).
  - **Cycle & Lead Time**: 4 chỉ số (`Trung bình`, `Trung vị`, `P85 xử lý`, `P85 tổng`) + biểu đồ cột phân bố thời gian (`<8h`, `8–24h`, `24–48h`, `>48h`).
  - **Member Workload**: thanh ngang theo từng thành viên (`X việc · Y điểm`), tô nổi badge cảnh báo quá tải khi vượt ngưỡng `maxTasks` hoặc `maxPoints`.
- [x] Dựng `MOD-29` **Create / Edit Sprint Sheet** ([40-485](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=40-485)): tên sprint, mục tiêu (Goal), date pickers ngày bắt đầu/kết thúc, danh sách chọn nhiều task từ Backlog hiển thị tổng (`Đã chọn X việc · Y điểm`), CTA `Lưu`.
- [x] Dựng `MOD-30` **Sprint Lifecycle Modal** ([40-613](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=40-613)):
  - Chế độ **Bắt đầu Sprint**: hiển thị hộp cảnh báo chặn (`Hãy kết thúc Sprint hiện tại trước.`) nếu đã tồn tại sprint `ACTIVE`.
  - Chế độ **Hoàn thành Sprint**: thống kê số việc hoàn thành / chưa hoàn thành, radio chọn đích chuyển tiếp (`Danh sách chờ / Backlog` hoặc dropdown `Sprint kế tiếp`), CTA xác nhận `Hoàn thành Sprint`.
- [x] Dựng `MOD-31` **Reports Filter & Threshold Sheet** ([40-706](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=40-706)): chip khoảng ngày, chọn Sprint, 2 ô nhập ngưỡng cảnh báo quá tải (`Số việc tối đa / người`, `Điểm tối đa / người`), nút `Đặt lại` & `Áp dụng`.

#### B. State, API & Realtime
- [x] Mirror DTOs trong `src/types/agile.ts` khớp `board-api` (`BacklogResponse`, `ReorderBacklogTaskRequest/Response`, `SprintResponse`, `CreateSprintRequest`, `PatchSprintRequest`, `AssignSprintTasksRequest`, `StartSprintRequest`, `CompleteSprintRequest/Response`, `BurndownReportResponse`, `CfdReportResponse`, `DurationReportResponse`, `WorkloadReportResponse`).
- [x] Tích hợp API Backlog & Sprint trong `src/lib/agile-api.ts`:
  - `GET /api/v1/boards/{boardId}/backlog` & `PATCH /api/v1/boards/{boardId}/backlog/rank` (optimistic reorder + rollback khi lỗi).
  - `GET /api/v1/boards/{boardId}/sprints`, `POST /api/v1/boards/{boardId}/sprints`, `PATCH /api/v1/sprints/{sprintId}`.
  - `POST /api/v1/sprints/{sprintId}/tasks`, `DELETE /api/v1/sprints/{sprintId}/tasks`, `DELETE /api/v1/sprints/{sprintId}/tasks/{taskId}`.
  - `POST /api/v1/sprints/{sprintId}/start` & `POST /api/v1/sprints/{sprintId}/complete`.
- [x] Tích hợp 5 endpoint Reports:
  - `GET /api/v1/boards/{boardId}/reports/burndown?sprintId={id}`
  - `GET /api/v1/boards/{boardId}/reports/cfd?days={14|30}&sprintId={id}`
  - `GET /api/v1/boards/{boardId}/reports/cycle-time?days={30}&sprintId={id}`
  - `GET /api/v1/boards/{boardId}/reports/lead-time?days={30}&sprintId={id}`
  - `GET /api/v1/boards/{boardId}/reports/workload?sprintId={id}&maxTasks={n}&maxPoints={p}` (lưu ý backend mặc định `maxTasks=5, maxPoints=13`; cho phép override qua `MOD-31`).
- [x] Định nghĩa TanStack Query keys (`['boards', boardId, 'backlog']`, `['boards', boardId, 'sprints']`, `['boards', boardId, 'reports', type, params]`), truyền `AbortSignal`, và invalidate tự động khi nhận sự kiện STOMP `/topic/boards/{boardId}`.

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [x] Enforce quy tắc **single active sprint**: khóa CTA `Bắt đầu` và xử lý HTTP `409 Conflict` (`ACTIVE_SPRINT_EXISTS`) từ backend với thông báo RFC 7807 rõ ràng. *(`agileApi.updateSprint` chỉ serialize field hợp lệ tránh `UNKNOWN_FIELDS`.)*
- [x] Xử lý trạng thái trống hợp lý: board chưa có sprint nào, sprint không có task, báo cáo chưa đủ dữ liệu hoàn thành (không chia cho 0 / không vỡ SVG chart khi `points === 0`).
- [x] Đảm bảo kéo-thả LexoRank có fallback nút `Đẩy lên` / `Đẩy xuống` thân thiện với accessibility và không xung đột cử chỉ vuốt tab.
- [x] Viết unit/component tests (Jest + RNTL) cho: LexoRank optimistic reorder & rollback, `MOD-30` single-active-sprint guard + carryover selection, `SCR-22` chart empty/zero-point states & workload overload badge theo ngưỡng `MOD-31`. *(`m013-agile.test.tsx`: 5/5 PASS.)*

---

### M-014 — Board Automation Rules (Butler-lite), Task Templates & Recurring Tasks
> **Trello:** [M-014](https://trello.com/c/syi5WcYs/112-m-014-board-automation-rules-butler-lite-task-templates-recurring-tasks) | **Branch:** `feature/M-014-automation-templates-recurring` | **OpenSpec:** `m-014-automation-templates-recurring`

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [x] Dựng `SCR-23` **Automation & Templates** ([39-1333](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=39-1333)) tại route `src/app/(tabs)/board/automation.tsx`:
  - Banner phân quyền RBAC ở đầu trang (`Chỉ quản trị viên và chủ sở hữu được chỉnh sửa.`) khi user có role `MEMBER` (ẩn/vô hiệu hóa các nút tạo/sửa/xóa/toggle).
  - 3 sub-tabs: `Quy tắc (Rules)`, `Mẫu thẻ (Templates)`, `Lịch lặp (Recurring)`.
  - Thanh hành động nhanh: `+ Quy tắc mới` (`MOD-32`) và `Nhật ký chạy` (`MOD-33`).
  - Thẻ Rule hiển thị tên, trạng thái `ToggleSwitch`, tóm tắt `Khi (Trigger) → Thì (Action)` dạng badges, tap để sửa (`MOD-32`) hoặc xóa có xác nhận.
  - Danh sách **Mẫu thẻ** (`Mẫu báo lỗi`, tap → `MOD-34`, kèm nút nhanh tạo thẻ từ mẫu nếu đang chọn cột) và danh sách **Lịch lặp** (`Kiểm tra Sentry`, `ToggleSwitch`, thời gian chạy kế tiếp `nextRunAt`, tap → `MOD-35`).
- [x] Dựng `MOD-32` **Rule Builder Sheet** ([40-818](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=40-818)):
  - Tên quy tắc (tối đa 120 ký tự), toggle `Bật ngay`.
  - Khu vực **Khi (Trigger)** — đủ 6 trigger chip khớp enum `AutomationTriggerType`: `TASK_CREATED`, `TASK_MOVED_TO_COLUMN`, `TASK_MOVED_TO_CATEGORY`, `TASK_PRIORITY_CHANGED`, `TASK_ASSIGNED`, `CHECKLIST_COMPLETED` + form cấu hình động tương ứng (chọn cột, category, priority...).
  - Khu vực **Thì (Action)** — đủ 5 action chip khớp enum `AutomationActionType`: `MOVE_TO_COLUMN`, `SET_PRIORITY`, `ASSIGN_USER`, `ADD_LABEL`, `ADD_COMMENT` (comment tối đa 1.000 ký tự) + form cấu hình động.
  - Ghi chú bảo vệ vòng lặp (`Giới hạn lồng tối đa 3 cấp · max-depth = 3`), CTA `Lưu quy tắc`.
- [x] Dựng `MOD-33` **Execution Log Sheet** ([40-960](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=40-960)):
  - Danh sách `Hoạt động gần đây` (tối đa 50 bản ghi gần nhất của bảng), hiển thị badge màu theo trạng thái (`SUCCESS` xanh, `SKIPPED / LOOP_GUARD` vàng cam, `FAILED` đỏ; map từ enum backend `SUCCEEDED | FAILED | SKIPPED_DEPTH_LIMIT`), tên quy tắc, mã task liên quan, thời gian chạy và lý do chi tiết.
- [x] Dựng `MOD-34` **Task Template Editor** ([40-1074](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=40-1074)):
  - Tên mẫu, chọn loại việc (`Type`), mức ưu tiên (`Priority`), `Story Points`, mô tả, danh sách **Việc cần làm (`Checklist`, tối đa 20 mục)** thêm/xóa inline, CTA `Lưu mẫu`. *(Template built-in `BUG`/`FEATURE` hiển thị read-only.)*
- [x] Dựng `MOD-35` **Recurring Schedule Editor** ([40-1167](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=40-1167)):
  - Tên lịch, tiêu đề thẻ mẫu, mô tả, bộ chọn cột đích & người phụ trách, Type/Priority/Points, chip tần suất (`Hàng ngày` / `Hàng tuần` / `2 tuần một lần` / `Hàng tháng` — map `BIWEEKLY` ↔ `{ cadence: 'WEEKLY', intervalValue: 2 }`), ngày & giờ chạy kế tiếp, toggle `Tự động tạo thẻ`, CTA `Lưu lịch`.

#### B. State, API & Realtime
- [x] Mirror DTOs trong `src/types/automation.ts` khớp `board-api` (`BoardAutomationRuleResponse`, `BoardAutomationExecutionResponse`, `CreateAutomationRuleRequest`, `PatchAutomationRuleRequest`, `TaskTemplateResponse`, `CreateTaskTemplateRequest`, `RecurringTaskResponse`, `CreateRecurringTaskRequest`).
- [x] Tích hợp REST endpoints chính xác theo backend controllers (`BoardAutomationController`, `BoardTaskTemplateController`, `BoardRecurringTaskController`):
  - Automation Rules: `GET/POST /api/v1/boards/{boardId}/automation-rules`, `PATCH/DELETE /api/v1/boards/{boardId}/automation-rules/{ruleId}`.
  - **Execution Log (đường dẫn cấp board chính xác theo `BoardAutomationController.java:41`):** `GET /api/v1/boards/{boardId}/automation-rules/executions` *(KHÔNG dùng `{ruleId}/executions` — đã audit 0 hit)*.
  - Task Templates: `GET/POST /api/v1/boards/{boardId}/task-templates`, `PATCH/DELETE /api/v1/boards/{boardId}/task-templates/{templateId}`, và liên kết `POST /api/v1/columns/{columnId}/tasks/from-template` (dùng chung với `MOD-09`).
  - Recurring Tasks: `GET/POST /api/v1/boards/{boardId}/recurring-tasks`, `PATCH/DELETE /api/v1/boards/{boardId}/recurring-tasks/{recurringTaskId}`.
- [x] Quản lý TanStack Query keys (`['boards', boardId, 'automation-rules']`, `['boards', boardId, 'automation-executions']`, `['boards', boardId, 'task-templates']`, `['boards', boardId, 'recurring-tasks']`) với optimistic toggle bật/tắt rule & recurring schedule.

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [x] Guard RBAC phía client + xử lý RFC 7807 `403 Forbidden`: `MEMBER` chỉ được xem ở chế độ read-only; chỉ `ADMIN`/`OWNER` được tạo, bật/tắt, sửa, xóa.
- [x] Guard giới hạn dữ liệu: tối đa **50 automation rules/board**, **30 custom templates**, **30 recurring schedules**, **20 checklist items/template**, tên tối đa 120 ký tự, comment action tối đa 1.000 ký tự; hiển thị rõ trạng thái `SKIPPED / LOOP_GUARD` (`SKIPPED_DEPTH_LIMIT`, `max-depth = 3`) trong `MOD-33`.
- [x] Validate cấu hình trigger/action bắt buộc trước khi submit (VD: `TASK_MOVED_TO_COLUMN` bắt buộc chọn `columnId`, `ADD_LABEL` bắt buộc chọn `labelId` còn tồn tại trên board).
- [x] Viết unit/component tests cho: RBAC read-only mode trên `SCR-23`, form validation động của 6 triggers × 5 actions trong `MOD-32`, hiển thị `LOOP_GUARD` trong `MOD-33`, và thêm/xóa tối đa 20 checklist items trong `MOD-34`. *(`m014-automation.test.tsx`: 6/6 PASS.)*

---

### M-015 — Cross-Workspace My Tasks & Global Search
> **Trello:** [M-015](https://trello.com/c/tFtNgKUT/113-m-015-cross-workspace-my-tasks-global-search) | **Branch:** `feature/M-015-my-tasks-global-search` | **OpenSpec:** `m-015-my-tasks-global-search`

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [x] Dựng `SCR-24` **My Tasks (Tab 3 root — `Việc của tôi`)** ([30-137](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=30-137), đối chiếu Daylight Light [77-1999](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1999)) tại route `src/app/(tabs)/my-tasks/index.tsx`:
  - `TopAppBar` gồm tiêu đề `Việc của tôi` và 3 icon hành động góc phải: `Search` (mở `SCR-25`), `Sparkles` (mở `SCR-26` AI Chat), `Filter` (mở `MOD-36` kèm chấm badge khi có filter đang bật).
  - Hàng 6 quick-filter chips (cuộn ngang): `Tất cả`, `Bị chặn (blockedOnly)`, `Quá hạn`, `Ưu tiên cao/khẩn`, `Theo không gian`, `Sắp tới hạn`.
  - Dòng đếm & sắp xếp (`X trong Y việc`, dropdown `Hạn gần nhất ▾` / `Ưu tiên` / `Mới cập nhật` — backend `sort` hỗ trợ `dueDate|priority|status`).
  - Danh sách thẻ dạng timeline theo hạn xử lý: ô ngày lịch bên trái + thanh dọc timeline + breadcrumb `Workspace / Board` + mã thẻ `JetBrains Mono` + tiêu đề + phụ trạng thái (bị chặn / quá hạn) + badges Status/Priority; tap mở `SCR-17`; footer `Tải thêm` (`Load More`) hoặc infinite scroll.
- [x] Dựng `SCR-25` **Global Workspace Search** ([30-355](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=30-355), đối chiếu Daylight Light [77-2291](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2291)) tại route `src/app/(tabs)/my-tasks/search.tsx` (hỗ trợ push từ cả Tab 2 & Tab 3):
  - Thanh tìm kiếm auto-focus + nút quay lại + nút xóa nhanh `X`, chip chọn phạm vi Workspace hiện tại.
  - Khu vực `Gần đây`: chip các truy vấn gần nhất lưu cục bộ theo user/workspace (có nút xóa lịch sử).
  - Trạng thái hướng dẫn khi nhập `< 3` ký tự (`Nhập ít nhất 3 ký tự hoặc mã thẻ như T-104`).
  - Khu vực **Mã thẻ (`Exact-Key Match`)**: card nổi bật riêng ở đầu kết quả khi khớp `^[Tt]-(\d{3,4})$` (VD `T-104`).
  - Khu vực **Kết quả khác**: danh sách thẻ khớp full-text có tô sáng từ khóa trong tiêu đề/snippet, phân trang `Load More`, tap mở `SCR-17`.
- [x] Dựng `MOD-36` **My Tasks Filter Sheet** ([30-628](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=30-628)):
  - Bộ chọn Workspace (Tất cả / cụ thể), 4 chip Status (`TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`), 4 chip Priority (`LOW`, `MEDIUM`, `HIGH`, `URGENT`), khoảng ngày (`Từ ngày` / `Đến ngày`), tùy chọn sắp xếp + chiều (`ASC`/`DESC`), nút `Đặt lại` & `Áp dụng`.

#### B. State, API & Realtime
- [x] Mirror DTOs trong `src/types/discovery.ts` khớp `board-api` (`MyTaskPageResponse`, `MyTaskItem`, `WorkspaceTaskSearchPageResponse`, `WorkspaceTaskSearchItem`).
- [x] Tích hợp API chính xác theo `TaskDiscoveryController`:
  - **My Tasks:** gọi **`GET /api/v1/tasks/me`** *(0 hit `/api/v1/my-tasks`)* với đầy đủ params `workspaceId`, `priority`, `status`, `dueFrom`, `dueTo`, `sort` (`dueDate|priority|status`), `direction`, `page`, `size` (tối đa `size=50`).
  - **Global Search:** gọi **`GET /api/v1/workspaces/{workspaceId}/tasks/search?q={query}&page={page}&size={size}`** với debounce `300ms` và hủy request cũ bằng `AbortSignal`.
- [x] **Xử lý Backend Gap cho `blockedOnly`:**
  - Đã xử lý tường minh qua cross-ref cache `column-tasks` đang nạp (`blocked === true`) kèm banner cảnh báo trung thực (`MY_TASKS_BLOCKED_ONLY_SERVER_SUPPORTED = false`); chip `Ưu tiên cao/khẩn` lọc `HIGH | URGENT` client-side khi `filters.priority` chưa đặt.
- [x] Quản lý state với TanStack Query `useInfiniteQuery` (`['tasks', 'me', filters]`, `['workspaces', workspaceId, 'search', q]`) và Zustand (`useDiscoveryStore`) in-memory cho bộ lọc `my-tasks` + danh sách tìm kiếm gần đây (tối đa 10 mục, tự xóa khi logout/đổi user/GDPR 204).

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [x] Validate nghiêm ngặt đầu vào tìm kiếm (`SCR-25`): chỉ gửi request khi độ dài đã trim nằm trong **`3..120` ký tự** (Unicode code points) — hoặc khớp mã thẻ `^[Tt]-(\d{3,4})$`; chặn gửi query trống / quá 120 ký tự và hiển thị gợi ý thân thiện.
- [x] Tuân thủ **`Cache-Control: private, no-store`** của `TaskDiscoveryController`: `gcTime: 0`, `staleTime: 0`, không lưu kết quả search xuống đĩa và không log từ khóa tìm kiếm ra console/telemetry.
- [x] Xử lý lỗi RFC 7807: `404` khi truy cập workspace không còn là thành viên (IDOR-safe empty state), `429` rate limit tìm kiếm, `503` khi backend query timeout (`4s`).
- [x] Viết unit/component tests cho: quy tắc `3..120` ký tự & nhận diện exact-key `T-104`, debounce + `AbortSignal` hủy truy vấn cũ, filter/sort state sync giữa `SCR-24` và `MOD-36`, và xóa lịch sử tìm kiếm khi đổi tài khoản. *(`m015-discovery.test.tsx`: PASS; tổng `m015+m016` 14/14 PASS.)*

---

### M-016 — AI Streaming Chat Assistant & Task Breakdown Proposals
> **Trello:** [M-016](https://trello.com/c/8sT3H0e0/114-m-016-ai-streaming-chat-assistant-task-breakdown-proposals) | **Branch:** `feature/M-016-ai-streaming-chat-breakdown` | **OpenSpec:** `m-016-ai-streaming-chat-breakdown`

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [x] Dựng `SCR-26` **DevFlow AI Streaming Chat** ([30-486](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=30-486)) tại route `src/app/ai-chat.tsx` *(đã đăng ký modal stack trong `src/app/_layout.tsx`, mở từ icon `Sparkles` ở `SCR-24`)*:
  - Header gồm `BrandMark` + `Trợ lý DevFlow`, nút làm mới hội thoại (`RotateCcw` — tạo `conversationId` mới), nút đóng (`X`).
  - Hàng chip ngữ cảnh (Workspace đang chọn + Board đích để tạo task từ đề xuất) và chip gợi ý nhanh (Quick Prompts).
  - Khung chat (FlatList inverted / auto-scroll thông minh có tôn trọng thao tác kéo xem lại của người dùng): bong bóng tin nhắn người dùng, bong bóng AI đang streaming (`Đang trả lời…`, badge trạng thái, hiển thị markdown + khối mã/lỗi inline), nút `Dừng trả lời` khi đang stream.
  - **Inline `TaskProposalCard`**: render ngay trong tin nhắn AI khi nhận `TASK_PROPOSAL` metadata — hiển thị danh sách subtask đề xuất (tiêu đề, ưu tiên, điểm ước lượng), nút **1 chạm `Tạo thẻ`** (có chọn cột đích nếu chưa chọn, trạng thái `Đã tạo · T-XXX` không tạo trùng) và nút mở bảng chi tiết `Chia nhỏ công việc` (`MOD-37`).
  - Ô nhập prompt bám đáy (`KeyboardAvoidingView`), đếm ký tự tối đa (`2000`), CTA `Gửi`.
- [x] Dựng `MOD-37` **AI Task Breakdown Sheet** ([30-772](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=30-772)):
  - Ô nhập mô tả bài toán/yêu cầu + chọn Board/Cột đích + CTA `Phân tích & Đề xuất`.
  - Danh sách thẻ đề xuất (`TaskBreakdownProposal.ProposedTask` chỉ trả `{ title, description, checklist }`, UI cho phép chỉnh tiêu đề/ưu tiên/điểm ước lượng trước khi tạo), nút `Thêm` riêng từng thẻ và CTA đáy `Tạo tất cả`.

#### B. State, API & Realtime
- [x] Tích hợp STOMP Streaming Chat khớp `ChatGatewayController` & `ChatStreamService`:
  - Subscribe kênh riêng tư theo user: **`/user/queue/chat`** (tuyệt đối không dùng topic công khai).
  - Gửi tin nhắn: **`SEND /app/chat`** với payload `ChatMessageRequest` (`conversationId: UUID`, `workspaceId`/`projectId`, `message: string`, `MAX_MESSAGE_LENGTH=2000`).
  - Hủy luồng đang chạy: **`SEND /app/chat/cancel`** với `CancelChatRequest` (`conversationId: UUID`).
  - Xử lý đầy đủ các loại frame `ChatMessageResponse`: `CHUNK` (ghép nối theo thứ tự `seq`), `TASK_PROPOSAL`, `END` (`seq=-1` cancel-ack), và `ERROR` (`seq=-1`).
- [x] Tích hợp REST endpoints AI (`TaskBreakdownController`, `ProjectQueryController`):
  - `POST /api/v1/ai/task-breakdown` (`{ workspaceId, description }` → `TaskBreakdownProposal` cho `MOD-37`).
  - `POST /api/v1/ai/project-query` (`{ projectId, question }` theo `ProjectQueryRequest.java`, tối đa `1000` ký tự — dự phòng khi WebSocket tạm mất).
  - Tạo thẻ thực tế sau khi người dùng xác nhận qua `POST /api/v1/columns/{columnId}/tasks` (invalidate cache board/backlog ngay sau khi tạo).
- [x] **Lưu ý phiên hội thoại tạm thời (Ephemeral Session):**
  - Quản lý tin nhắn bằng Zustand store (`useAiChatStore`) in-memory theo `workspaceId`, tự reset khi bấm `RotateCcw`, đăng xuất, đổi user hoặc GDPR 204 (`registerAccountWipeHook` + `registerPerUserResetHook` trong `_layout.tsx`).

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [x] Xử lý chuẩn từng mã lỗi nghiệp vụ & giới hạn NFR từ `ChatStreamService`:
  - `AI_CHAT_BUSY` (đạt ngưỡng **32 luồng đồng thời** toàn hệ thống): hiện banner trạng thái bận + nút thử lại sau giây lát.
  - `AI_CHAT_STREAMS_LIMIT` (đạt ngưỡng **2 luồng/user**): thông báo chờ luồng cũ xong hoặc bấm dừng luồng cũ.
  - `RATE_LIMITED` & `AI_RATE_LIMITED` (**10 yêu cầu / 10 phút**, đếm ngược **`90s`** fallback): khóa nút gửi tạm thời kèm đồng hồ đếm ngược.
  - `WORKSPACE_REQUIRED`, `AI_MESSAGE_REQUIRED`, `AI_MESSAGE_TOO_LONG`, `AI_CHAT_FAILED`: hiển thị inline error rõ ràng, không làm mất nội dung người dùng đã gõ.
- [x] Bảo vệ dữ liệu & tránh tạo thẻ trùng: mọi thao tác tạo task từ AI **bắt buộc có xác nhận người dùng** + khóa `inFlightRef` chống double-tap và đánh dấu đã tạo.
- [x] Xử lý mất kết nối STOMP giữa chừng khi đang stream: hiển thị trạng thái gián đoạn và nút gửi lại an toàn sau khi STOMP reconnect.
- [x] Viết unit/component tests cho: ghép chunk theo `seq`, hủy stream (`/app/chat/cancel`), render inline `TaskProposalCard` + tạo task chống double-tap, xử lý `AI_CHAT_BUSY` / `AI_CHAT_STREAMS_LIMIT` / `RATE_LIMITED`+`AI_RATE_LIMITED`, và `MOD-37` batch create. *(`m016-ai-chat.test.tsx`: PASS; tổng `m015+m016` 14/14 PASS.)*

---

### M-017 — Workspace Hub, Members/Invitations & GitHub Webhook/Outbox Ops
> **Trello:** [M-017](https://trello.com/c/h9D8zxeJ/115-m-017-workspace-hub-members-invitations-github-webhook-outbox-ops) | **Branch:** `feature/M-017-workspace-hub-members-gitops` | **OpenSpec:** `m-017-workspace-hub-members-gitops`

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [x] Dựng `SCR-27` **Không gian làm việc (Tab 4 root — Workspace Hub)** ([42-550](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=42-550), đối chiếu Daylight Light [77-2065](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2065)) tại route `src/app/(tabs)/workspace/index.tsx`:
  - Avatar user góc trên; thẻ banner Dawn workspace hiện tại (`DevFlow Core`, badge vai trò `Owner`/`Admin`/`Member`, số thành viên & số bảng).
  - 3 nút hành động nhanh: `Chuyển đổi` (`MOD-07`), `Chỉnh sửa` (`MOD-38`), `Tạo mới` (`MOD-38`).
  - 7 dòng điều hướng đầy đủ theo Figma:
    1. `Thành viên và lời mời` → `SCR-28`
    2. `Kết nối GitHub` → `SCR-29`
    3. `Đồng bộ GitHub` → `SCR-30` (kèm badge đếm số sự kiện Outbox đang lỗi)
    4. `Hồ sơ và GitHub` → `SCR-31` (`M-018`)
    5. `Khóa truy cập` → `SCR-32` (`M-018`)
    6. `Bảo mật và thiết bị` → `SCR-33` (`M-018`)
    7. `Thông báo` → `SCR-11` (`M-006`)
  - Nút `Đăng xuất` ở cuối màn hình (dọn sạch SecureStore, cache, STOMP).
- [x] Dựng `SCR-28` **Thành viên & Lời mời** ([42-764](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=42-764), đối chiếu Daylight Light [77-2338](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2338)) tại `src/app/(tabs)/workspace/members.tsx`:
  - Header + CTA `+ Mời` (`MOD-39`), ô tìm kiếm theo tên/email (`q`).
  - Danh sách `Thành viên (N)`: avatar, tên, GitHub handle (tùy chọn nếu API trả), email (tùy chọn nếu API trả), badge vai trò (`Owner`/`Admin`/`Member`), nút `⋯` mở `MOD-39` (chỉ hiện tùy chọn đúng quyền RBAC).
  - Danh sách `Lời mời đang chờ`: email, badge vai trò, đếm ngược thời hạn, nút `Thu hồi` (`Revoke`).
- [x] Dựng `SCR-29` **Kết nối GitHub** ([42-907](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=42-907)) tại `src/app/(tabs)/workspace/github-connections.tsx`:
  - Header + CTA `+ Kết nối Repo` (`MOD-40`); khi server trả về **`callbackUrl === null`**, vô hiệu hóa nút `+ Kết nối Repo` và hiển thị banner cảnh báo cấu hình máy chủ (`Webhook callback chưa được cấu hình trên máy chủ`).
  - Banner cảnh báo tổng hợp khi có sự kiện lỗi (`X cập nhật chưa đồng bộ` → điều hướng tới `SCR-30`).
  - Danh sách thẻ repo đã kết nối (`owner/repo`, badge trạng thái, số lỗi 24h, lần đồng bộ cuối, Webhook URL có nút sao chép, nút `Xoay khóa bí mật (Rotate Secret)` mở `MOD-40`, cùng trạng thái guard cho `Test` / `Ngắt kết nối`).
- [x] Dựng `SCR-30` **Giám sát Git Outbox** ([42-1044](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=42-1044)) tại `src/app/(tabs)/workspace/git-outbox.tsx`:
  - Header + nút `Thử lại tất cả` (`Retry All`), badge đếm số lỗi, bộ lọc theo `Repository` và `Event Type` **theo enum thực tế `GitOutboxOpsService`: `git.commit_linked | git.pr_opened | git.pr_merged`**.
  - Danh sách sự kiện thất bại: badge loại sự kiện, tên repo, nhánh/PR, thời điểm, số lần thử, thông báo lỗi dễ hiểu, nút `Thử lại` riêng từng dòng, phân trang `Load More`.
- [x] Dựng `MOD-38` **Workspace CRUD Modal** ([43-399](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=43-399)): tạo workspace mới (giới hạn **10 workspace sở hữu / tài khoản**), form đổi tên và Danger Zone xóa workspace NFC-exact (`T-064` live kèm fallback `404/405/501`).
- [x] Dựng `MOD-39` **Invite & Role Confirmations** ([43-482](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=43-482)): form mời qua email + chọn vai trò (`MEMBER`/`ADMIN`) + CTA gửi; các thẻ xác nhận phân quyền: `Đổi vai trò`, `Chuyển quyền sở hữu` (nhắc rõ Owner hiện tại sẽ thành `ADMIN`), `Xóa thành viên` / `Thu hồi lời mời`.
- [x] Dựng `MOD-40` **Connect Repo & Webhook Secret** ([43-594](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=43-594)):
  - Form nhập `owner/repo` + chọn board mặc định.
  - Hộp **tiết lộ 1 lần duy nhất (`Khóa kết nối`)**: Webhook URL + khóa bí mật **`whsec_...`** có nút sao chép, cảnh báo không thể xem lại sau khi đóng, thông báo **chu kỳ ân hạn 24 giờ (`24h grace period`)** khi xoay khóa, hướng dẫn cài đặt trên GitHub cho 3 sự kiện JSON (`push`, `pull_request`, `check_run`), CTA `Đã lưu khóa`, guard `activeRef` hủy plaintext nếu đóng modal khi request đang bay.

#### B. State, API & Realtime
- [x] Tích hợp REST endpoints Workspace & Thành viên (`AuthController`, `WorkspaceController`):
  - `GET /api/v1/auth/workspaces`, `POST /api/v1/auth/workspaces`.
  - `GET /api/v1/auth/workspaces/{workspaceId}/members?q=&page=0&size=20`.
  - `PATCH /api/v1/auth/workspaces/{workspaceId}/members/{memberId}/role` (Owner only).
  - `DELETE /api/v1/auth/workspaces/{workspaceId}/members/{memberId}` (Owner only).
  - `POST /api/v1/auth/workspaces/{workspaceId}/transfer-ownership` (Owner only).
  - `GET/POST /api/v1/auth/workspaces/{workspaceId}/invitations`, `DELETE /api/v1/auth/workspaces/{workspaceId}/invitations/{invitationId}` (Owner/Admin).
- [x] Tích hợp REST endpoints GitHub Onboarding & Outbox (`GitHubRepositoryOnboardingController`, `GitOutboxOpsController`):
  - `GET /api/v1/gitci/workspaces/{workspaceId}/repositories` (kiểm tra trường `callbackUrl`).
  - `POST /api/v1/gitci/workspaces/{workspaceId}/repositories` (`Cache-Control: no-store`).
  - `POST /api/v1/gitci/workspaces/{workspaceId}/repositories/{repositoryId}/rotate-secret` (`Cache-Control: no-store`).
  - `GET /api/v1/gitci/workspaces/{workspaceId}/outbox/failed?page=0&size=20&repositoryId=&eventType=`.
  - `POST /api/v1/gitci/workspaces/{workspaceId}/outbox/failed/{eventId}/requeue` & `POST /api/v1/gitci/workspaces/{workspaceId}/outbox/failed/requeue`.
- [x] **Đánh dấu Backend Gaps rõ ràng (đã kiểm chứng trên `DevFlow/backend`):**
  - **`T-064` (Workspace Settings / Rename / Delete):** **ĐÃ triển khai** tại `WorkspaceSettingsController.java` (`GET /api/v1/workspaces/{id}/settings`, `PATCH/DELETE /api/v1/workspaces/{id}` với NFC `confirmationName`). Đã nối live (`WORKSPACE_SETTINGS_T064_ENABLED = true`) kèm graceful fallback `404/405/501`.
  - **GitHub Test Webhook & Disconnect (`SCR-29`):** thực sự chưa tồn tại trên `GitHubRepositoryOnboardingController`; đã guard sạch sẽ qua `GITHUB_WEBHOOK_TEST_AND_DISCONNECT_ENABLED = false`.

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [x] Bảo vệ tiết lộ 1 lần **`whsec_...`**: không cache đĩa, keyed inner modal unmount xóa state plaintext ngay khi đóng `MOD-40`, `activeRef` drop response nếu modal đóng khi đang in-flight, không ghi secret ra log.
- [x] Enforce **`callbackUrl === null` guard** trên `SCR-29`: ngăn người dùng mở form kết nối tạo repo lỗi khi backend chưa cấu hình public webhook URL.
- [x] Enforce RBAC & giới hạn: kiểm tra lỗi `409`/`422` khi đạt trần **10 owned workspaces**, không cho phép xóa chính mình hoặc hạ quyền `OWNER` mà không dùng luồng `transfer-ownership`, chặn `MEMBER` truy cập quản trị lời mời/outbox (xử lý `403` sạch sẽ).
- [x] Viết unit/component tests cho: `SCR-29` khi `callbackUrl === null`, `MOD-40` 1-time `whsec_` reveal + 24h rotation grace copy + wipe-on-close, `MOD-39` RBAC visibility (`Owner` vs `Admin` vs `Member`), và `SCR-30` single + bulk requeue. *(`workspace-ops.test.tsx` + `account-security.test.tsx`: 9/9 PASS.)*

---

### M-018 — Account Profile, PAT/MCP Tokens, Biometric Security & GDPR Deletion
> **Trello:** [M-018](https://trello.com/c/ANT57Cgy/116-m-018-account-profile-pat-mcp-tokens-biometric-security-gdpr-deletion) | **Branch:** `feature/M-018-account-pat-mcp-security-gdpr` | **OpenSpec:** `m-018-account-pat-mcp-security-gdpr`

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [x] Dựng `SCR-31` **Hồ sơ & Giao diện** ([32-138](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-138), đối chiếu Daylight Light [77-2400](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2400)) tại `src/app/(tabs)/workspace/profile.tsx`:
  - Thẻ hồ sơ: avatar, họ tên, email, badge `Đã xác minh`, CTA `Chỉnh sửa` (`MOD-42`).
  - Thẻ **Đăng nhập (`Sign-in Methods`)**: trạng thái Mật khẩu (+ nút `Đổi mật khẩu` → `MOD-42`), trạng thái GitHub (`@handle` đã liên kết + nút `Liên kết` / `Gỡ liên kết`), cảnh báo lockout guard (`Giữ ít nhất một cách đăng nhập.`) khi chỉ còn 1 phương thức duy nhất.
  - Thẻ **Giao diện (`Theme`)**: 3 card xem trước trực quan (`Theo hệ thống`, `Sáng · Daylight`, `Tối · Dawn`) cập nhật tức thì toàn app qua `useThemeStore`.
  - **VÙNG NGUY HIỂM (GDPR ERASURE)**: nút đỏ `Xóa tài khoản vĩnh viễn` mở `MOD-43`.
- [x] Dựng `SCR-32` **PAT & Tích hợp MCP** ([32-252](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-252)) tại `src/app/(tabs)/workspace/pat-mcp.tsx`:
  - Header + CTA `+ Tạo khóa mới` (`MOD-41`), hộp nhắc quy tắc chỉ hiển thị 1 lần.
  - Danh sách Personal Access Tokens đang hoạt động: tên khóa, tiền tố che giấu `dfp_••••`, lần dùng cuối / ngày hết hạn, nút `Thu hồi` (`Revoke`) có hộp xác nhận.
  - Thẻ **Kết nối công cụ lập trình (MCP)**: hiển thị endpoint SSE (`${API_BASE_URL}/sse`) có nút Copy nhanh và nút `Sao chép cấu hình .mcp.json` / hướng dẫn thiết lập.
- [x] Dựng `SCR-33` **Bảo mật & Thiết bị** ([32-380](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-380)) tại `src/app/(tabs)/workspace/security.tsx`:
  - Thẻ **Khóa ứng dụng**: toggle `Khóa bằng sinh trắc học (Face ID / Vân tay)`, chip chọn thời gian tự động khóa (`Ngay lập tức`, `1 phút`, `5 phút`, `15 phút`), toggle `Yêu cầu Face ID khi tạo hoặc xem khóa` (bảo vệ `MOD-41` và `MOD-40`).
  - Thẻ **Thiết bị đang đăng nhập**: danh sách phiên (`BrowserSessionController` live, fallback thiết bị hiện tại trên `404/405/501`), nút `Thu hồi`, CTA `Đăng xuất khỏi tất cả thiết bị khác` (lặp `DELETE` từng phiên không phải current).
  - Footer thông tin phiên bản ứng dụng & trạng thái bảo mật kết nối `TLS 1.3`.
- [x] Dựng `MOD-41` **Create PAT & `.mcp.json` Reveal** ([32-475](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-475)):
  - Bước 1: tên token, chip chọn thời hạn (`30 ngày`, `90 ngày`, `1 năm`, `Không hết hạn`), CTA `Tạo khóa`.
  - Bước 2 (1-time reveal): hộp hiển thị plaintext **`dfp_...`** + nút Copy, khối cấu hình **`.mcp.json`** có sẵn nút `Sao chép cấu hình` và vùng selectable dự phòng, CTA `Tôi đã lưu khóa`, guard `activeRef` hủy plaintext nếu đóng modal khi request đang bay.
- [x] Dựng `MOD-42` **Edit Profile & Password** ([32-580](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-580)): form sửa tên hiển thị/avatar và form `Đổi mật khẩu` (guard bằng `PROFILE_EDIT_API_ENABLED = false`, `CHANGE_PASSWORD_API_ENABLED = false` vì backend chưa có endpoint).
- [x] Dựng `MOD-43` **GDPR Delete Account** ([32-721](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=32-721)):
  - Cảnh báo xóa vĩnh viễn không thể khôi phục (ẩn danh hóa lịch sử hoạt động, thu hồi toàn bộ phiên/PAT/liên kết GitHub).
  - **Khối chặn quyền sở hữu workspace (Owner-Transfer Blocker):** phát hiện chủ động các workspace sở hữu có `totalElements > 1` + làm mới khi nhận HTTP `409`, điều hướng thẳng sang `SCR-28` (`MOD-39`) và vô hiệu hóa nút xóa.
  - Ô xác thực lại (mật khẩu hoặc nút `Xác thực lại qua GitHub` mở `authorizationUrl` qua `expo-web-browser` + ô nhập `reauthToken` cho GitHub-only), checkbox xác nhận, nút đỏ `Xóa vĩnh viễn tài khoản`.

#### B. State, API & Realtime
- [x] Tích hợp REST endpoints đã có sẵn trên Backend (`AuthController`, `GitHubOAuthController`, `PersonalAccessTokenController`):
  - Hồ sơ & phương thức đăng nhập: `GET /api/v1/auth/me`, `GET /api/v1/auth/me/sign-in-methods`, `POST /api/v1/auth/oauth/github/link`, `POST /api/v1/auth/oauth/github/reauth`, `DELETE /api/v1/auth/identities/github`.
  - Personal Access Tokens: `GET /api/v1/auth/tokens`, `POST /api/v1/auth/tokens` (`Cache-Control: no-store`, chỉ chấp nhận JWT), `DELETE /api/v1/auth/tokens/{tokenId}`.
  - Xóa tài khoản GDPR: `DELETE /api/v1/auth/me` (`DeleteAccountRequest` — trả `204` thành công, `403` sai mật khẩu / reauth grant hết hạn, `409` `OwnershipTransferRequiredException`).
- [x] Tích hợp phần phụ thuộc **`M-003` / `T-072` (đã xác minh trên `DevFlow/backend`):**
  - `GET /api/v1/auth/me/sessions?limit=&cursor=` & `DELETE /api/v1/auth/me/sessions/{sessionId}` (`BrowserSessionController`) đã nối live kèm fallback `404/405/501` thiết bị cục bộ.
  - `PATCH /api/v1/auth/me` & `POST /api/v1/auth/change-password` (`MOD-42`) chưa tồn tại trên backend — đã guard cleanly bằng feature flags (`false`).
- [x] Lưu cấu hình khóa sinh trắc học & thời gian auto-lock bằng `expo-secure-store` + `expo-local-authentication`; mounted `<BiometricAppLockObserver />` trong `src/app/_layout.tsx` theo dõi `AppState` để tự động khóa khi vượt quá thời gian cấu hình.

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [x] **Bảo vệ 1-time reveal cho PAT `dfp_...`:** không cache xuống đĩa, keyed inner modal unmount xóa state plaintext ngay khi đóng `MOD-41`, `activeRef` drop response nếu modal đóng khi đang in-flight, yêu cầu FaceID/TouchID nếu bật bảo vệ khóa ở `SCR-33`.
- [x] **Lockout Guard trên `SCR-31`:** khi `sign-in-methods` chỉ còn 1 phương thức, khóa nút `Gỡ liên kết GitHub` và xử lý tương ứng lỗi RFC 7807 từ backend.
- [x] **Luồng dọn dẹp triệt để sau GDPR `DELETE /api/v1/auth/me` (`204`):** `wipeAllLocalAccountData()` xóa sạch `SecureStore` (tokens, biometric flags, `devflow_last_profile`), TanStack Query cache, reset toàn bộ Zustand stores (kể cả `discovery-store` và `ai-chat-store` qua `registerAccountWipeHook`), đóng STOMP, gọi `signOut({ callBackendLogout: false, resetWorkspace: true })` (không bắn `/logout` dư thừa) và `router.replace('/login')`.
- [x] Viết unit/component tests cho: `MOD-41` 1-time `dfp_` reveal + `.mcp.json` generator + clear-on-close, `SCR-31` last-auth-method lockout guard & theme persistence, `SCR-33` biometric auto-lock timer, và `MOD-43` owner-transfer blocker (`409`) + reauth (`403`) + full wipe (`204`). *(`account-security.test.tsx` + `workspace-ops.test.tsx`: 9/9 PASS.)*

---

## 4. Cổng nghiệm thu giai đoạn (Phase Exit Gate)

Chỉ đánh dấu hoàn thành **Giai đoạn 4** và chuyển sang **Giai đoạn 5** khi toàn bộ các mục sau đều đạt:

- [ ] **Đủ 100% phạm vi Figma `PG-07`..`PG-10`:** toàn bộ **13 màn hình (`SCR-21..33`)** và **15 modal/sheet (`MOD-29..43`)** đã được triển khai bằng semantic tokens DevFlow Dawn (Dark + Daylight Light). *(Lưu ý thủ công: Figma MCP không khả dụng trong worker context, do đó bước đối chiếu screenshot thiết bị thực Dark & Daylight Light cho `SCR-22`, `SCR-24`, `SCR-25`, `SCR-27`, `SCR-28`, `SCR-31` vẫn cần QA thủ công trước khi merge/chốt Done.)*
- [x] **Khớp hợp đồng API thực tế & quản trị Backend Gaps minh bạch:**
  - `M-014` gọi đúng `GET /api/v1/boards/{boardId}/automation-rules/executions` (board-level, 0 hit `/{ruleId}/executions`).
  - `M-015` gọi đúng `GET /api/v1/tasks/me` (0 hit `/api/v1/my-tasks`) và `GET /api/v1/workspaces/{workspaceId}/tasks/search` (`3..120` chars + exact-key, `Cache-Control: no-store`).
  - `M-016` stream qua STOMP `/app/chat` → `/user/queue/chat` và xử lý đủ `AI_CHAT_BUSY` / `AI_CHAT_STREAMS_LIMIT` / `RATE_LIMITED` + `AI_RATE_LIMITED` (90s fallback).
  - `M-017`/`M-018` nối live `T-064` & `BrowserSessionController` kèm fallback `404/405/501`, dùng đúng Outbox enums (`git.commit_linked | git.pr_opened | git.pr_merged`), và guard sạch sẽ `blockedOnly`, `gitci` disconnect/test, `PATCH /api/v1/auth/me`, `POST /api/v1/auth/change-password`.
- [x] **Bảo mật đạt chuẩn Production SaaS:** `whsec_` và `dfp_` chỉ hiển thị 1 lần, không lưu đĩa/log, có `activeRef` in-flight guard + keyed unmount; `callbackUrl === null` chặn kết nối repo; GDPR owner-transfer blocker hoạt động chính xác và xóa sạch dữ liệu cục bộ khi `204`. Zero hits cho `any`, `axios`, `AsyncStorage`, `console.*`, `dangerouslySetInnerHTML`, `innerHTML`, `eval(`.
- [x] **Cổng kỹ thuật xanh:** `npm run typecheck` (`EXIT=0`), `npm run lint` (`EXIT=0`, 0 errors / 1 non-blocking test warning tại `m013-agile.test.tsx:36`), `npm test -- --no-coverage` (`29/29 suites, 272/272 tests, EXIT=0`), `npx expo export --platform android` (`4829 modules, EXIT=0`) & `--platform web` (`60 routes, EXIT=0`, đã dọn thư mục tạm). *(6 thẻ Trello `M-013..M-018` được cập nhật checklists + comment + chuyển sang `In Review` đồng nhất với `M-001..M-012`.)*
