# Giai đoạn 3: Bảng công việc (Board Views) & Chi tiết Task (`M-007`..`M-012`)

[← Quay lại Master Plan](../IMPLEMENTATION_PLAN.md) | [← Giai đoạn 2](./phase-02-auth-onboarding-and-inbox.md) | [Giai đoạn 4 →](./phase-04-agile-ai-workspace-and-account.md)

> **Phạm vi thiết kế (Figma `DevFlow Dawn`):** Toàn bộ **Trang 05 · Bảng công việc** ([`PG-05`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=8-5): `SCR-12`..`SCR-16` + 3 biến thể trạng thái + `MOD-07`..`MOD-20`) và **Trang 06 · Chi tiết công việc** ([`PG-06`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=8-6): `SCR-17`..`SCR-20` + `MOD-21`..`MOD-28`), bao gồm 3 màn hình tham chiếu Daylight Light ([`SCR-12`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1798), [`SCR-15`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1838), [`SCR-17`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2148)) và bổ sung Comment Emoji Reactions (PR #91 / `T-077`).
> **Nguyên tắc thực thi:** **UI-First → Full Feature** — hoàn thiện giao diện tĩnh, gesture/sheet và kiểm tra cả hai giao diện **Dark + Daylight Light** trước, sau đó nối REST API, STOMP Realtime, `If-Match`/ETag optimistic locking, presigned S3 upload và kiểm thử biên.
> **Trạng thái cập nhật Phase 3 (2026-12-20):** Toàn bộ code UI/API/STOMP/bảo mật/unit test cho `M-007`..`M-012` đã hoàn tất và pass CI gates (`typecheck`: 0 lỗi, `lint`: 0 lỗi / 0 cảnh báo, `jest`: 23/23 suites · 238/238 tests, `expo export` Android 4758 modules & Web 4055 modules / 39 routes PASS, đã dọn `.expo/export-check`). Đối chiếu hợp đồng thực tế: `PUT /tasks/{id}` cho cập nhật đầy đủ (`PATCH` chỉ nhận `issueType`/`storyPoints`), phản hồi reaction dùng `reactedByMe`, Bulk Action 4 nút `MOVE|ASSIGN|PRIORITY|ARCHIVE`, `MOD-20` export chips `7/30/60/90` ngày, 4 tab `PG-06` dùng nhãn chuẩn `Tổng quan | Tiến độ, tệp | Trao đổi | Mã nguồn`, `MOD-13` dòng 1–3 trỏ placeholder Phase 4, và `expo-file-system` SDK 58 dùng `File`/`Paths.cache`. **9 mục còn bỏ trống** bên dưới là các bước kiểm thử trực quan / E2E live trên Expo Go, Android Emulator hoặc thiết bị thật kết nối Spring Boot / S3 đang chạy.

---

## 1. Mục tiêu giai đoạn & Điều kiện tiên quyết

### 1.1 Mục tiêu cốt lõi
Xây dựng toàn bộ trải nghiệm làm việc hằng ngày trọng tâm của lập trình viên trên DevFlow Mobile (Wave 3 — cover màu `purple` trên Trello):
1. **Không gian Bảng việc (Tab 2 · `Bảng việc`):** 4 chế độ xem đồng nhất dữ liệu (**Kanban 88vw peek**, **List + Bulk 50**, **Timeline Gantt**, **Calendar + Day Agenda**), bộ lọc 7 tiêu chí + Saved Filter Presets, Quick Capture tạo thẻ từ mẫu, quản trị cột & WIP Limit, đồng bộ thời gian thực qua STOMP + Live Presence, và xử lý đầy đủ 4 trạng thái biên (`SCR-16`).
2. **Quản trị Bảng (Board Admin):** Menu mở rộng `⋯`, Insights & Activity (7/14/30 ngày), tạo/cài đặt/xóa bảng, quản lý Nhãn (tối đa 50/bảng), Trường tùy chỉnh (tối đa 20/bảng), Ngăn thẻ đã lưu trữ và Xuất CSV/PDF an toàn công thức.
3. **Chi tiết công việc (Task Detail 4-Tab Sheet):** Sheet tập trung 4 tab (`Tổng quan`, `Tiến độ`, `Bình luận`, `Git/CI`) thay thế modal 2.178 dòng của bản web, hỗ trợ mở từ mọi tab & deep link `devflow://tasks/{taskId}`, bảo vệ đồng thời bằng `ETag`/`If-Match` (HTTP `412`), checklist, liên kết phụ thuộc chặn vòng lặp (DFS cycle guard), tải tệp 2 pha qua presigned S3 (20 tệp/thẻ, 10 MB/tệp, 250 MiB/workspace), bình luận + `@mention` + emoji reactions (PR #91), và kiểm tra Linked PR / Reviewers / CI Checks với allowlist chống open-redirect.

### 1.2 Điều kiện tiên quyết (Prerequisites)
- **Từ Giai đoạn 1 (`M-001`, `M-002`):**
  - Bộ Design System `DevFlow Dawn` (`20` semantic color tokens Dark/Light trong `src/global.css`, font `Plus Jakarta Sans` / `Inter` / `JetBrains Mono`, 52 icons, 6 Atom sets, các Molecule dùng trực tiếp trong Phase 3: [`TopAppBar`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-410), [`BottomTabBar`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-531), [`TaskCard`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-770), [`TaskListRow`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-771), [`SyncBanner`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-824), [`UndoToast`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-825), [`BottomSheetShell`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-831), [`ModalDialogShell`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-839), và 2 minh họa vector [`Dawn / Bảng đầu tiên`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=76-1673), [`Dawn / Mất kết nối`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=76-1703)).
  - 4-Tab Navigation Shell (`src/app/(tabs)/`), quyết định chuẩn hóa vị trí **Board Sub-Nav** (`Bảng` / `Kế hoạch` / `Báo cáo` / `Tự động hóa` — đồng nhất giữa `PG-05` và `PG-07` thành dải top sub-nav dưới `TopAppBar` để không đè `BottomTabBar`), `api-client.ts` đã mở rộng đọc/gửi header `ETag` & `If-Match`, hỗ trợ tải nhị phân / presigned `PUT` S3 & `AbortSignal`, client STOMP `@stomp/stompjs` tự kết nối lại khi refresh JWT / `AppState` foreground, và test harness Jest + RNTL.
- **Từ Giai đoạn 2 (`M-004`, `M-005`, `M-006`):**
  - Phiên đăng nhập JWT + danh sách Workspace đã hydrate trong `auth-store.ts` (`GET /api/v1/auth/me`, `GET /api/v1/auth/workspaces`).
  - Hai bottom sheet dùng chung từ `M-006`: [`MOD-04` AI Risk Diagnosis](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-593) (mở từ cảnh báo trễ hạn trên `SCR-17`) và [`MOD-05` CI Failure AI Summary](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-671) (mở từ nút `Tóm tắt lỗi` trên `SCR-20` & `MOD-27`).
- **Sẵn sàng phía Backend (`DevFlow` — `board-impl` & `gitci-impl`):**
  - Toàn bộ REST API và STOMP topic của Giai đoạn 3 **đã được triển khai sẵn** trong backend Spring Boot (`BoardController`, `ColumnController`, `TaskController`, `BoardFilterPresetController`, `BoardBulkActionController`, `BoardScheduleController`, `BoardAnalyticsController`, `BoardLabelController`, `BoardCustomFieldController`, `BoardExportController`, `BoardPresenceController`, `TaskChecklistController`, `TaskLinkController`, `TaskAttachmentController`, `TaskWatcherController`, `TaskCommentReactionController`, `GitCiReadController`, `TaskPullRequestController`).

### 1.3 Đối chiếu Hợp đồng Thiết kế vs. Backend thực tế (Lưu ý quan trọng trước khi code)
| Hạng mục | Ghi chú trên Figma | Thực tế Backend (`DevFlow`) & Cách xử lý trên Mobile |
|---|---|---|
| **Tải dữ liệu Board (`SCR-12`)** | Ghi tắt `GET /boards/{id}/snapshot` | Backend không có endpoint gộp `/snapshot`. Mobile fan-out song song qua TanStack Query: `GET /api/v1/boards/{boardId}`, `GET /api/v1/boards/{boardId}/columns`, `GET /api/v1/columns/{colId}/tasks?page&size`, `GET /api/v1/boards/{boardId}/labels`, `GET /api/v1/boards/{boardId}/custom-fields`, `GET /api/v1/boards/{boardId}/filter-presets`, `GET /api/v1/boards/{boardId}/presence`, và `GET /api/v1/gitci/workspaces/{wsId}/task-summaries?taskIds=...` (batch tối đa 50 ID). |
| **Tải chi tiết Task (`SCR-17`)** | Ghi tắt `GET /tasks/{id}/detail` | Mobile gọi `GET /api/v1/tasks/{taskId}` (lấy kèm header `ETag: "task-<uuid>-v<n>"`) + tải theo từng tab (`watchers`, `custom-fields`, `checklist-items`, `links`, `attachments`, `comments`, `activity`, `gitci/.../pull-request`). |
| **Bulk Actions (`SCR-13`, `MOD-11`)** | Mockup ghi 4 nút Move / Assign / Label / Archive | Backend `BoardBulkActionType` hỗ trợ đúng 4 hành động: **`MOVE`**, **`ASSIGN`**, **`PRIORITY`**, **`ARCHIVE`** (tối đa 50 thẻ/lần). Mobile triển khai khớp 4 hành động thực của backend (`Chuyển cột`, `Giao việc`, `Ưu tiên`, `Lưu trữ`); không gọi payload `LABEL` không tồn tại. |
| **Custom Field `TEXT/URL` (`MOD-18`)** | Hiển thị nhãn `TEXT/URL` (max 500 ký tự) | Backend `CustomFieldType` gồm `TEXT`, `NUMBER`, `SELECT`, `DATE`. Với kiểu `TEXT` có giá trị hợp lệ `https://...`, mobile hiển thị liên kết mở an toàn sau khi kiểm tra URL scheme. |
| **Comment Emoji Reactions (`SCR-19`)** | Chưa vẽ trên bản Figma gốc | Backend đã merge PR #91 (`T-077`) với allowlist 6 emoji `THUMBS_UP`, `HEART`, `LAUGH`, `HOORAY`, `ROCKET`, `EYES`. Mobile bắt buộc tích hợp thanh reaction parity đầy đủ trong `M-012`. |
| **Vị trí Board Sub-Nav** | `SCR-12..15` đặt ở dưới; `SCR-21..23` đặt ở trên | Thống nhất đặt Board Sub-Nav (`Bảng` / `Kế hoạch` / `Báo cáo` / `Tự động hóa`) dạng thanh cuộn ngang ngay dưới `TopAppBar` (nhất quán với `M-002` và tránh xung đột với `BottomTabBar` / sticky Bulk Bar). |

---

## 2. Bảng tổng quan 6 Ticket (`M-007`..`M-012`)

| Mã | Ticket & Link Trello | Figma Nodes (`kFW8USUMieMkrjsyhRy3m8`) | Priority | Effort | Dependencies | Owner |
|---|---|---|---|---|---|---|
| `M-007` | [M-007: Board Kanban View (88vw Peek), Filters/Presets, Quick Capture & Columns](https://trello.com/c/4W4KzUxG/105-m-007-board-kanban-view-88vw-peek-filters-presets-quick-capture-columns) | [`SCR-12`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-1434) ([Daylight](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1798)), [`SCR-16`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2343) ([Chưa có cột](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=73-4944), [Đã lưu trữ](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=73-5044), [Mất kết nối](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=73-5145)), [`MOD-07`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2473), [`MOD-08`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2543), [`MOD-09`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2668), [`MOD-10`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2800), [`MOD-12`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2969) | `P0` | `XL` | `M-001`, `M-002` | `@xuanle2` |
| `M-008` | [M-008: Board List View (Bulk 50), Timeline Gantt & Calendar Day Agenda](https://trello.com/c/2KGByIPq/106-m-008-board-list-view-bulk-50-timeline-gantt-calendar-day-agenda) | [`SCR-13`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-1709), [`SCR-14`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-1899), [`SCR-15`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2087) ([Daylight](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1838)), [`MOD-11`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2905) | `P1` | `L` | `M-007` | `@xuanle2` |
| `M-009` | [M-009: Board Admin — Insights, Settings, Labels, Custom Fields, Archive & Export](https://trello.com/c/7Wn7YB3D/107-m-009-board-admin-insights-settings-labels-custom-fields-archive-export) | [`MOD-13`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1077), [`MOD-14`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1208), [`MOD-15`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1327), [`MOD-16`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1416), [`MOD-17`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1507), [`MOD-18`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1628), [`MOD-19`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1743), [`MOD-20`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1842) | `P1` | `L` | `M-007` | `@xuanle2` |
| `M-010` | [M-010: Task Detail — Overview (ETag/If-Match), Metadata Pickers & Confirmations](https://trello.com/c/RHLOPE07/108-m-010-task-detail-overview-etag-if-match-metadata-pickers-confirmations) | [`SCR-17`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-686) ([Daylight](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2148)), [`MOD-21`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1302), [`MOD-22`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1406), [`MOD-23`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1506), [`MOD-28`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1883) | `P0` | `L` | `M-001`, `M-002`, `M-007` | `@xuanle2` |
| `M-011` | [M-011: Task Detail — Checklists, Dependency Links & S3 File Attachments](https://trello.com/c/lEoCXfrx/109-m-011-task-detail-checklists-dependency-links-s3-file-attachments) | [`SCR-18`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-861), [`MOD-24`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1654), [`MOD-26`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1781) | `P1` | `L` | `M-002`, `M-010` | `@xuanle2` |
| `M-012` | [M-012: Task Detail — Comments, Mentions, Emoji Reactions & Linked PR/CI Checks](https://trello.com/c/1m3V3ebL/110-m-012-task-detail-comments-mentions-emoji-reactions-linked-pr-ci-checks) | [`SCR-19`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-995), [`SCR-20`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1130), [`MOD-25`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1738), [`MOD-27`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1818) | `P1` | `L` | `M-006` *(`MOD-05`)*, `M-010` | `@xuanle2` |

> **Quy ước Expo Router (theo `.agents/skills/mobile-dev/SKILL.md`):** `src/app/` chỉ chứa file route, toàn bộ component, hook, API client, store và DTO type được đặt trong `src/components/`, `src/lib/`, `src/stores/`, `src/types/`.

---

## 3. Checklist chi tiết từng Ticket (`M-007`..`M-012`)

---

### Ticket `M-007`: Board Kanban View (88vw Peek), Filters/Presets, Quick Capture & Columns
- **Trello:** [M-007 (Card `4W4KzUxG`)](https://trello.com/c/4W4KzUxG/105-m-007-board-kanban-view-88vw-peek-filters-presets-quick-capture-columns) | **Branch:** `feature/M-007-board-kanban-filters-columns` | **Priority:** `P0` | **Effort:** `XL`
- **Figma Coverage:** [`SCR-12`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-1434) ([Daylight `77-1798`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1798)), [`SCR-16`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2343) ([`73-4944`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=73-4944), [`73-5044`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=73-5044), [`73-5145`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=73-5145)), [`MOD-07`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2473), [`MOD-08`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2543), [`MOD-09`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2668), [`MOD-10`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2800), [`MOD-12`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2969)

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [x] Thiết lập route Tab 2 tại `src/app/(tabs)/board/_layout.tsx` và `src/app/(tabs)/board/index.tsx` với compact 1-line [`TopAppBar`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-410) (nút chuyển bảng kèm chevron mở `MOD-07`, avatar Live Presence xếp chồng, nút Lọc mở `MOD-08` có chấm badge khi đang lọc, nút `⋯` mở `MOD-13`).
- [x] Dựng thanh **Board Sub-Nav** thống nhất (`Bảng` / `Kế hoạch` / `Báo cáo` / `Tự động hóa`) và thanh **4-way View Switcher** (`Kanban` / `List` / `Timeline` / `Calendar`) cho phép chuyển mượt giữa `SCR-12`, `SCR-13`, `SCR-14`, `SCR-15` mà vẫn giữ nguyên filter/board đang chọn.
- [x] Dựng màn hình **[`SCR-12` Board Kanban View](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-1434)** (`src/components/board/kanban-board-view.tsx`) chuẩn UX **88vw peek**:
  - [x] Dải column pill tabs phía trên có màu trạng thái (`status/*`), số lượng thẻ / WIP Limit (`5/6` đổi cảnh báo khi vượt WIP) và đồng bộ cuộn hai chiều với danh sách cột ngang.
  - [x] Cuộn ngang dạng snap (`snapToInterval` tính từ `useWindowDimensions().width * 0.88`, dùng `react-native-gesture-handler` + `Reanimated`), để lộ phần mép cột kế tiếp (`88vw peek`).
  - [x] Header mỗi cột gồm tên cột, bộ đếm WIP, nút bánh răng cài đặt cột mở `MOD-12`; thân cột render `FlatList` các [`TaskCard`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-770) (`Normal` / `High` / `Urgent`, mã thẻ `JetBrains Mono`, nhãn, deadline, PR/CI summary badge, watcher/blocked indicator, avatar người thực hiện), nút `Xem thêm X thẻ` (phân trang theo cột), và CTA Quick Add (`+ Thêm thẻ`) mở `MOD-09`.
  - [x] Cử chỉ chạm vào `TaskCard` điều hướng tới `/tasks/[taskId]` (`SCR-17`); nhấn giữ (**long-press**) + haptic feedback mở `MOD-10`; hiển thị [`UndoToast`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-825) sau khi chuyển cột hoặc lưu trữ nhanh.
  - [ ] Kiểm đối chiếu trực quan chế độ sáng với [`SCR-12 Daylight`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1798). *(Chờ đối chiếu trực quan trên Expo Go / Android Emulator)*
- [x] Dựng đầy đủ **[`SCR-16` Board Empty & Sync States](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2343)** (`src/components/board/board-empty-states.tsx`) cho 4 biến thể:
  - [x] **Chưa có bảng (`44-2343`):** Minh họa [`Dawn / Bảng đầu tiên`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=76-1673) + CTA `Tạo bảng đầu tiên` mở `MOD-15`.
  - [x] **Chưa có cột ([`73-4944`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=73-4944)):** Trạng thái bảng trống cột + CTA `Tạo nhanh 4 cột mặc định` (`Cần làm`, `Đang làm`, `Chờ duyệt`, `Hoàn thành`) hoặc `Thêm cột đầu tiên`.
  - [x] **Bảng đã lưu trữ ([`73-5044`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=73-5044)):** Chế độ chỉ đọc (ẩn nút Quick Add/chỉnh sửa) kèm banner và CTA `Khôi phục bảng` (cho Admin/Owner).
  - [x] **Mất kết nối ([`73-5145`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=73-5145)):** Minh họa [`Dawn / Mất kết nối`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=76-1703), hiển thị mốc thời gian bản lưu cục bộ gần nhất + nút `Thử lại`.
- [x] Dựng 5 bottom sheets tương tác bằng `BottomSheetShell`:
  - [x] **[`MOD-07` Workspace & Board Switcher](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2473):** Header workspace hiện tại (`DevFlow Core · X bảng · Y thành viên`), danh sách bảng hoạt động + mục thu gọn bảng đã lưu trữ kèm số thẻ, 2 nút đáy (`Đổi không gian` / `Tạo bảng mới` → `MOD-15`).
  - [x] **[`MOD-08` Board Filter & Presets Sheet](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2543):** Đủ 7 tiêu chí lọc (từ khóa tìm kiếm, cột/trạng thái, người thực hiện, mức ưu tiên, nhãn, hạn chót/quá hạn, chỉ thẻ bị chặn/giao cho tôi), khu vực `Bộ lọc đã lưu` (chọn áp dụng, lưu bộ lọc mới, xóa preset), và nút `Đặt lại` / `Áp dụng`.
  - [x] **[`MOD-09` Quick Capture & Create Task](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2668):** Dải chip `Chọn mẫu` (Task Templates), ô Tiêu đề, các chip metadata (cột đích, mức ưu tiên, người thực hiện, hạn chót, loại việc), ô Mô tả ngắn, CTA `Tạo thẻ`.
  - [x] **[`MOD-10` Card Quick Actions & Move](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2800):** Hàng chip `Chuyển cột` 1 chạm (highlight cột hiện tại), các dòng thao tác `Giao cho tôi`, `Theo dõi thẻ` / `Bỏ theo dõi`, `Sao chép mã và liên kết`, `Lưu trữ thẻ`.
  - [x] **[`MOD-12` Column Edit, Reorder & WIP](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2969):** Ô Tên cột, badge `Trạng thái` (Status Category), ô `Giới hạn WIP`, điều khiển `Vị trí cột (x / n)` với 2 nút `Sang trái` / `Sang phải`, nút `Xóa cột` và `Lưu thay đổi`.

#### B. State, API & Realtime
- [x] Xây dựng `src/types/board.ts`, `src/lib/board-api.ts` và `src/stores/board-store.ts` (lưu `activeWorkspaceId`, `activeBoardId`, `activeView`, `activeFilters`, `activeColumnIndex`).
- [x] Kết nối REST API tải bảng & chuyển bảng:
  - [x] `GET /api/v1/workspaces/{workspaceId}/boards?page=0&size=20&includeArchived=true` (nạp `MOD-07` và phát hiện trạng thái `SCR-16` chưa có bảng).
  - [x] `GET /api/v1/boards/{boardId}` (metadata bảng, phát hiện trạng thái `archived`).
  - [x] `GET /api/v1/boards/{boardId}/columns` và phân trang thẻ mỗi cột qua `GET /api/v1/columns/{columnId}/tasks?page={p}&size=20` (nút `Xem thêm X thẻ`).
  - [x] Batch làm giàu huy hiệu Git/PR/CI trên `TaskCard`: `GET /api/v1/gitci/workspaces/{workspaceId}/task-summaries?taskIds=...` (chia chunk tối đa `50` taskId mỗi request theo `MAX_BATCH_TASK_IDS = 50`).
- [x] Kết nối REST API thao tác cột & thẻ:
  - [x] Tạo/cập nhật/sắp xếp/xóa cột (`MOD-12` & `SCR-16` tạo 4 cột mẫu): `POST /api/v1/boards/{boardId}/columns`, `PATCH /api/v1/columns/{columnId}`, `PATCH /api/v1/columns/{columnId}/reorder`, `DELETE /api/v1/columns/{columnId}`.
  - [x] Tạo thẻ (`MOD-09`): `POST /api/v1/columns/{columnId}/tasks`, hoặc `POST /api/v1/columns/{columnId}/tasks/from-template` khi chọn Task Template (tải danh sách từ `GET /api/v1/boards/{boardId}/task-templates`).
  - [x] Chuyển cột nhanh & hoàn tác (`MOD-10` + `UndoToast`): `PATCH /api/v1/tasks/{taskId}/move` (kèm optimistic update trên TanStack Query cache và hoàn tác bằng gọi lại `move` về cột/vị trí cũ trong 5 giây).
  - [x] Thao tác nhanh `MOD-10`: `Giao cho tôi` → `PATCH /api/v1/tasks/{taskId}` (kèm `If-Match`), `Theo dõi thẻ` → `POST /api/v1/tasks/{taskId}/watchers` / `DELETE /api/v1/tasks/{taskId}/watchers`, `Lưu trữ thẻ` → `PUT /api/v1/tasks/{taskId}/archive` (kèm `If-Match`) + `UndoToast` gọi `DELETE /api/v1/tasks/{taskId}/archive` (kèm `If-Match` mới trả về).
- [x] Kết nối Saved Filter Presets (`MOD-08`): `GET /api/v1/boards/{boardId}/filter-presets`, `POST /api/v1/boards/{boardId}/filter-presets`, `DELETE /api/v1/boards/{boardId}/filter-presets/{presetId}`.
- [x] Kết nối Realtime STOMP & Live Presence:
  - [x] Subscribe `/topic/boards/{boardId}`: xử lý idempotent các sự kiện `BoardMutationType` (`CARD_CREATED`, `CARD_UPDATED`, `CARD_DELETED`, `CARD_ARCHIVED`, `CARD_RESTORED`, `CARD_MOVED`, `CARD_REORDERED`, `COLUMN_CREATED`, `COLUMN_UPDATED`, `COLUMN_DELETED`, `COLUMN_REORDERED`, `BOARD_UPDATED`, `BOARD_DELETED`, `LABEL_CATALOG_CHANGED`, `CARD_LABELS_CHANGED`, `BOARD_BULK_MUTATED`) để invalidate đúng TanStack Query keys (`['board', boardId]`, `['board-columns', boardId]`, `['column-tasks', colId]`).
  - [x] Khởi tạo và subscribe Live Presence: `GET /api/v1/boards/{boardId}/presence` + STOMP `/topic/boards/{boardId}/presence` để hiển thị avatar đồng nghiệp đang xem cùng bảng.

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [x] Kiểm tra đầy đủ 4 biến thể [`SCR-16`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2343): trống bảng, trống cột (`73-4944`), bảng đã lưu trữ chỉ đọc (`73-5044`), và mất mạng hiển thị snapshot cache kèm `SyncBanner Offline` (`73-5145`).
- [x] Xử lý lỗi RFC 7807: WIP limit warning / vi phạm ràng buộc, xóa cột đang còn thẻ (hiển thị hướng dẫn chuyển thẻ), HTTP `403`/`404` IDOR-safe (không rò rỉ tồn tại board), HTTP `412` khi lưu trữ/giao nhanh thẻ đã bị người khác sửa.
- [x] Khử trùng/kiểm tra input client-side trước khi gửi (`title` không rỗng, WIP limit là số nguyên dương trong khoảng hợp lệ, giới hạn độ dài tên cột & preset) và truyền `AbortSignal` cho mọi query.
- [x] Viết unit & component tests (Jest + RNTL):
  - [x] Test chuyển cột 88vw peek, đồng bộ pill tab và hiển thị cảnh báo WIP.
  - [x] Test logic lọc 7 tiêu chí & lưu/xóa `MOD-08` filter presets.
  - [x] Test optimistic move + rollback khi API lỗi và `UndoToast` khi thành công.
  - [x] Test cả 4 trạng thái `SCR-16` và handler STOMP `/topic/boards/{boardId}` (idempotent + dọn subscription khi rời bảng).

---

### Ticket `M-008`: Board List View (Bulk 50), Timeline Gantt & Calendar Day Agenda
- **Trello:** [M-008 (Card `2KGByIPq`)](https://trello.com/c/2KGByIPq/106-m-008-board-list-view-bulk-50-timeline-gantt-calendar-day-agenda) | **Branch:** `feature/M-008-board-list-timeline-calendar` | **Priority:** `P1` | **Effort:** `L`
- **Figma Coverage:** [`SCR-13`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-1709), [`SCR-14`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-1899), [`SCR-15`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2087) ([Daylight `77-1838`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1838)), [`MOD-11`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2905)

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [x] Tích hợp 3 view vào `src/app/(tabs)/board/index.tsx` thông qua 4-way View Switcher dùng chung bộ lọc `MOD-08` và `TopAppBar`.
- [x] Dựng **[`SCR-13` Board List & Bulk Mode](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-1709)** (`src/components/board/board-list-view.tsx`):
  - [x] Header chế độ chọn nhiều (`Đã chọn X thẻ` / `Chọn tất cả` tối đa 50 thẻ / chọn kiểu sắp xếp theo hạn chót, ưu tiên, cột, ngày cập nhật).
  - [x] Danh sách [`TaskListRow`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-771) gọn (checkbox, mã thẻ, tiêu đề, badge cột/trạng thái, hạn chót, avatar); chạm mở `/tasks/[taskId]` (`SCR-17`), nhấn giữ hoặc chạm checkbox bật Bulk Mode.
  - [x] Sticky bottom **Bulk Action Bar** (tự động tôn trọng safe area đáy): hiển thị `Đã chọn X thẻ`, nút `Bỏ chọn`, và 4 nút hành động khớp backend (`Chuyển cột`, `Giao việc`, `Ưu tiên`, `Lưu trữ`) mở `MOD-11`.
- [x] Dựng **[`MOD-11` Bulk Action & Partial Errors](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2905)** (`src/components/board/bulk-action-sheet.tsx`):
  - [x] Bộ chọn giá trị đích theo từng loại hành động (`destinationColumnId`, `assigneeId` hoặc bỏ giao, `priority`: `LOW|MEDIUM|HIGH|URGENT`, `archived`: `true|false`).
  - [x] Banner phản hồi lỗi từng phần (**partial failure**): ví dụ `Đã cập nhật 3/4 thẻ · T-115 đang bị khóa bởi quy tắc tự động.`, kèm danh sách thẻ lỗi + mã lý do, và nút `Giữ chọn các thẻ lỗi` / `Đóng`.
- [x] Dựng **[`SCR-14` Board Timeline (Gantt)](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-1899)** (`src/components/board/board-timeline-view.tsx`):
  - [x] Thanh điều khiển thu phóng / khoảng thời gian (`Tuần` / `2 Tuần` / `Tháng`, nhãn ví dụ `07/12 – 21/12/2026`, nút `<` / `Hôm nay` / `>`).
  - [x] Lưới cột ngày dọc có đường nhấn **`Hôm nay`** (`brand/primary`), hỗ trợ cuộn ngang mượt (pan/scroll đồng bộ giữa trục ngày cố định phía trên và vùng thanh công việc phía dưới).
  - [x] Thanh công việc ngang (task bars) thể hiện mã thẻ, tiêu đề cắt gọn, màu trạng thái, avatar, dấu cảnh báo quá hạn; chạm vào thanh mở sheet chỉnh lịch `MOD-23` (hoặc nút xem chi tiết `SCR-17`), nhóm thẻ chưa có ngày vào mục `Chưa xếp lịch` để gán nhanh ngày.
- [x] Dựng **[`SCR-15` Board Calendar View](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=44-2087)** (`src/components/board/board-calendar-view.tsx`):
  - [x] Toggle `Tháng` / `Tuần`, điều hướng `< Tháng 12, 2026 >` + chip `Hôm nay`.
  - [x] Lưới lịch 5–6 tuần chuẩn **thứ Hai đầu tuần (`T2..CN`)** có chấm màu trạng thái/ưu tiên cho từng ngày (tối đa 3 chấm + `+n`).
  - [ ] Khu vực **Day Agenda** bên dưới (`Thứ Ba, 15/12`) liệt kê các `TaskListRow` có hạn/lịch trong ngày đang chọn + trạng thái trống khi ngày không có việc; đối chiếu giao diện sáng với [`SCR-15 Daylight`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1838). *(UI & test Daylight Light đã xong; chờ đối chiếu trực quan trên emulator/thiết bị)*

#### B. State, API & Realtime
- [x] Kết nối Bulk Action API cho `SCR-13` & `MOD-11`:
  - [x] `POST /api/v1/boards/{boardId}/bulk-actions` với payload `BoardBulkActionRequest`: `{ action: 'MOVE' | 'ASSIGN' | 'PRIORITY' | 'ARCHIVE', taskIds: UUID[], destinationColumnId?, assigneeId?, priority?, archived? }`.
  - [x] Parse `BoardBulkActionResponse` (`totalCount`, `succeededCount`, `failedCount`, `results: BulkTaskItemResult[]`) và invalidate cache bảng + cột khi `succeededCount > 0`.
- [x] Kết nối Schedule API cho `SCR-14` (Gantt) & `SCR-15` (Calendar):
  - [x] `GET /api/v1/boards/{boardId}/schedule?from={ISO_DATE}&to={ISO_DATE}` (lấy danh sách thẻ có lịch + metadata WIP cột, hỗ trợ `AbortSignal` khi người dùng chuyển tháng/khoảng ngày nhanh).
  - [x] Khi người dùng chỉnh ngày trực tiếp từ Timeline (`MOD-23`), gọi `PATCH /api/v1/tasks/{taskId}/schedule` kèm header `If-Match` và cập nhật lại `['board-schedule', boardId, from, to]`.
- [x] Đồng bộ Realtime: sự kiện STOMP `BOARD_BULK_MUTATED`, `CARD_UPDATED`, `CARD_MOVED`, `CARD_ARCHIVED` trên `/topic/boards/{boardId}` tự làm mới cả List, Gantt và Calendar; xóa khỏi `selectedTaskIds` các thẻ vừa bị xóa/lưu trữ bởi người khác.

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [x] **Giới hạn Bulk 50:** Chặn chọn quá `50` thẻ ở UI (hiển thị toast/cảnh báo `Chỉ có thể thao tác tối đa 50 thẻ mỗi lần` khi bấm `Chọn tất cả` trên bảng có > 50 thẻ), trùng khớp giới hạn server (`1..50`).
- [x] **Xử lý Partial Error (`MOD-11`):** Khi `failedCount > 0 && succeededCount > 0`, vẫn cập nhật các thẻ thành công, giữ lại danh sách thẻ lỗi trong `MOD-11` kèm thông điệp RFC 7807 / lý do từng thẻ (ví dụ bị automation/WIP/permission chặn) để người dùng rà soát hoặc thử lại.
- [x] **Múi giờ & ngày tháng:** Chuẩn hóa tính toán ngày theo múi giờ cục bộ khi hiển thị lưới lịch `T2..CN` và serialize ISO-8601 UTC đúng chuẩn khi gọi `/schedule` và `PATCH /tasks/{id}/schedule`; xử lý thẻ chỉ có `dueDate` mà không có `startDate` (hiển thị dạng mốc 1 ngày trên Gantt).
- [x] **Quyền đọc / Bảng lưu trữ:** Ẩn Bulk Action Bar và khóa chỉnh lịch khi bảng đang `archived` (`SCR-16` variant `73-5044`) hoặc đang offline.
- [x] Viết unit & component tests (Jest + RNTL):
  - [x] Test multi-select giới hạn 50 thẻ, bỏ chọn và payload 4 hành động `MOVE|ASSIGN|PRIORITY|ARCHIVE`.
  - [x] Test hiển thị partial error banner trong `MOD-11` (`3/4` thành công, `1` lỗi).
  - [x] Test tính toán tọa độ thanh Gantt (gồm thẻ xuyên tháng và thẻ thiếu `startDate`) và lưới lịch Monday-first `T2..CN` + lọc Day Agenda trên `SCR-15`.

---

### Ticket `M-009`: Board Admin — Insights, Settings, Labels, Custom Fields, Archive & Export
- **Trello:** [M-009 (Card `7Wn7YB3D`)](https://trello.com/c/7Wn7YB3D/107-m-009-board-admin-insights-settings-labels-custom-fields-archive-export) | **Branch:** `feature/M-009-board-admin-insights-export` | **Priority:** `P1` | **Effort:** `L`
- **Figma Coverage:** [`MOD-13`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1077), [`MOD-14`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1208), [`MOD-15`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1327), [`MOD-16`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1416), [`MOD-17`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1507), [`MOD-18`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1628), [`MOD-19`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1743), [`MOD-20`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1842)

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [x] Dựng **[`MOD-13` Board More Menu (`⋯`)](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1077)** (`src/components/board/board-more-menu-sheet.tsx`) với đủ 9 dòng điều hướng chuẩn thứ tự Figma:
  1. `Lên kế hoạch` → route `SCR-21` (stub/placeholder trỏ sang Phase 4 `M-013`)
  2. `Báo cáo` → route `SCR-22` (`M-013`)
  3. `Tự động hóa` → route `SCR-23` (`M-014`)
  4. `Tiến độ và hoạt động` → `MOD-14` (`src/app/boards/[boardId]/insights.tsx`)
  5. `Thẻ đã lưu trữ` → `MOD-19` (`src/app/boards/[boardId]/archived.tsx`)
  6. `Nhãn` → `MOD-17` (`src/app/boards/[boardId]/labels.tsx`)
  7. `Trường tùy chỉnh` → `MOD-18` (`src/app/boards/[boardId]/custom-fields.tsx`)
  8. `Xuất dữ liệu` → `MOD-20` (`src/app/boards/[boardId]/export.tsx`)
  9. `Cài đặt bảng` → `MOD-16` (`src/app/boards/[boardId]/settings.tsx`)
- [x] Dựng **[`MOD-14` Board Insights & Activity](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1208):** Segmented toggle `Tiến độ` / `Hoạt động`, bộ chọn khoảng `7 ngày` / `14 ngày` / `30 ngày`, 4 thẻ KPI (`Hoàn thành`, `Đang thực hiện`, `Cần làm`, `Cần chú ý`), thanh phân bổ trạng thái xếp chồng (stacked bar), biểu đồ tạo-mới vs hoàn-thành (`created vs completed`), và tab dòng thời gian hoạt động có phân trang.
- [x] Dựng **[`MOD-15` Create Board Modal](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1327)** (mở từ `MOD-07` & `SCR-16`): Badge workspace hiện tại, ô Tên bảng & Mô tả, radio bố cục (`Tạo sẵn 4 cột` vs `Bảng trống`), CTA `Tạo bảng`.
- [x] Dựng **[`MOD-16` Board Settings & Danger Zone](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1416):** Form đổi Tên bảng & Mô tả, công tắc `Lưu trữ bảng`, và khu vực Danger Zone `Xóa vĩnh viễn` yêu cầu nhập chính xác tên bảng (**type-to-confirm**) trước khi mở khóa nút xóa đỏ.
- [x] Dựng **[`MOD-17` Board Labels Manager](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1507):** Bộ đếm `Nhãn (x/50)`, form tạo nhanh inline + bảng chọn màu swatch (`#6366F1`, `#38BDF8`, `#FB7185`, `#34D399` cùng bảng màu chuẩn DevFlow Dawn), danh sách nhãn kèm số thẻ đang dùng, nút sửa tên/màu và nút xóa có xác nhận.
- [x] Dựng **[`MOD-18` Board Custom Fields Manager](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1628):** Bộ đếm `Trường tùy chỉnh (x/20)`, danh sách trường có badge kiểu dữ liệu (`SELECT`, `NUMBER`, `DATE`, `TEXT` — hỗ trợ gợi ý URL tối đa 500 ký tự), nhãn `Bắt buộc`, nút sửa/xóa và sheet thêm/sửa trường (quản lý danh sách lựa chọn khi chọn `SELECT`).
- [x] Dựng **[`MOD-19` Archived Cards Drawer](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1743):** Tiêu đề `Thẻ đã lưu trữ (n)`, ô tìm kiếm cục bộ, danh sách thẻ đã lưu trữ (mã thẻ, tiêu đề, người lưu trữ & thời điểm) + nút `Khôi phục` trên từng dòng.
- [x] Dựng **[`MOD-20` Board Export CSV / PDF](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=45-1842):** Chip khoảng thời gian (`7 ngày` / `14 ngày` / `30 ngày`), công tắc `Gồm cả thẻ đã lưu trữ`, 2 CTA `Xuất CSV` & `Xuất PDF` kèm trạng thái đang tạo tệp (hỗ trợ hủy) và hộp thoại chia sẻ/lưu tệp hệ điều hành.

#### B. State, API & Realtime
- [x] Insights & Activity (`MOD-14`):
  - [x] `GET /api/v1/boards/{boardId}/progress?days={7|14|30}`
  - [x] `GET /api/v1/boards/{boardId}/activity?page={p}&size=20`
- [x] Board CRUD & Archive (`MOD-15`, `MOD-16`):
  - [x] `POST /api/v1/boards` (nếu chọn `Tạo sẵn 4 cột`, xác minh backend tự seed cột hay gọi thêm `POST /api/v1/boards/{boardId}/columns` tương ứng).
  - [x] `PATCH /api/v1/boards/{boardId}` (đổi tên, mô tả, bật/tắt `archived`), `DELETE /api/v1/boards/{boardId}` (chuyển về bảng kế tiếp hoặc `SCR-16` sau khi xóa).
- [x] Labels Manager (`MOD-17`): `GET /api/v1/boards/{boardId}/labels`, `POST /api/v1/boards/{boardId}/labels`, `PATCH /api/v1/boards/{boardId}/labels/{labelId}`, `DELETE /api/v1/boards/{boardId}/labels/{labelId}`.
- [x] Custom Fields Manager (`MOD-18`): `GET /api/v1/boards/{boardId}/custom-fields`, `POST /api/v1/boards/{boardId}/custom-fields`, `PATCH /api/v1/boards/{boardId}/custom-fields/{fieldId}`, `DELETE /api/v1/boards/{boardId}/custom-fields/{fieldId}`.
- [x] Archived Cards (`MOD-19`): `GET /api/v1/boards/{boardId}/tasks/archived?page={p}&size=20`, khôi phục qua `DELETE /api/v1/tasks/{taskId}/archive` (kèm header `If-Match` lấy từ `version` của thẻ lưu trữ).
- [x] Export CSV / PDF (`MOD-20`):
  - [x] `GET /api/v1/boards/{boardId}/export/csv?days={d}&includeArchived={bool}`
  - [x] `GET /api/v1/boards/{boardId}/export/pdf?days={d}&includeArchived={bool}`
  - [x] Lưu tệp tạm vào `FileSystem.cacheDirectory` (`expo-file-system`) và mở native share sheet (`expo-sharing`, trên web tải Blob trực tiếp); dọn tệp tạm sau khi đóng share sheet.
- [x] Đồng bộ Realtime: lắng nghe `BOARD_UPDATED`, `BOARD_DELETED`, `LABEL_CATALOG_CHANGED`, `CARD_ARCHIVED`, `CARD_RESTORED` trên `/topic/boards/{boardId}` để cập nhật tức thời các danh mục quản trị.

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [x] **An toàn Xuất CSV/PDF (`MOD-20`):**
  - [x] Áp đặt timeout client tường minh **60 giây** (`AbortController` + nút Hủy), tách biệt với timeout 10s mặc định của `api-client.ts`.
  - [x] Xác minh tệp CSV tải từ backend có UTF-8 BOM và đã escape chống **CSV Formula Injection** (các ô bắt đầu bằng `=`, `+`, `-`, `@`, `\t`, `\r` phải được prefix `'` — đồng thời cung cấp helper kiểm thử/xác thực đầu ra và tôn trọng `Content-Disposition` sanitized filename, `Cache-Control: no-store`).
  - [x] Xử lý giới hạn tối đa `5.000` thẻ xuất (`MAX_EXPORT_TASKS`) và rate-limit HTTP `429` (`Retry-After`).
- [x] **Giới hạn danh mục & Validation:** Khóa nút tạo mới khi đạt `50/50` nhãn (`MOD-17`) hoặc `20/20` trường tùy chỉnh (`MOD-18`); kiểm tra `TEXT` max 500 ký tự, `SELECT` phải có ít nhất 1 lựa chọn không trùng.
- [x] **Phân quyền RBAC:** Ẩn/khóa Danger Zone (`Xóa vĩnh viễn`), sửa/xóa nhãn, trường tùy chỉnh cho Member thường nếu backend yêu cầu Admin/Owner, đồng thời xử lý gọn `403 Forbidden` bằng banner RFC 7807.
- [x] Viết unit & component tests (Jest + RNTL):
  - [x] Test `MOD-16` type-to-confirm chỉ mở khóa nút xóa khi gõ khớp chính xác tên bảng.
  - [x] Test `MOD-17` giới hạn 50 nhãn & `MOD-18` giới hạn 20 trường tùy chỉnh (đủ 4 kiểu `TEXT|NUMBER|SELECT|DATE`).
  - [x] Test `MOD-20` timeout 60s, abort khi hủy, kiểm tra escape công thức CSV (`=cmd|...`, `+1+1`, `-2+3`, `@SUM(...)`) và lưu/chia sẻ native.

---

### Ticket `M-010`: Task Detail — Overview (ETag/If-Match), Metadata Pickers & Confirmations
- **Trello:** [M-010 (Card `RHLOPE07`)](https://trello.com/c/RHLOPE07/108-m-010-task-detail-overview-etag-if-match-metadata-pickers-confirmations) | **Branch:** `feature/M-010-task-detail-overview-pickers` | **Priority:** `P0` | **Effort:** `L`
- **Figma Coverage:** [`SCR-17`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-686) ([Daylight `77-2148`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2148)), [`MOD-21`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1302), [`MOD-22`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1406), [`MOD-23`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1506), [`MOD-28`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1883) (liên kết chéo [`MOD-04`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-593) và [`MOD-25`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1738))

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [x] Tạo route modal dùng chung toàn app `src/app/tasks/[taskId].tsx` (`presentation: 'modal'`, hỗ trợ deep link `devflow://tasks/{taskId}?tab=overview|progress|comments|git`) để mọi tab đều mở được **Task Detail 4-Tab Sheet**.
- [x] Dựng shell header & thanh tab cố định của Task Detail (`src/components/task-detail/task-detail-shell.tsx`):
  - [x] Header: badge mã thẻ (`JetBrains Mono`), badge cột hiện tại (chạm để chuyển cột nhanh), nút theo dõi kèm số watcher (`Eye` + count), nút `⋯` (mở các hành động lưu trữ/xóa qua `MOD-28`), nút đóng `X` (bật cảnh báo bỏ nháp nếu đang có thay đổi chưa lưu).
  - [x] Thanh 4-tab segmented bar: `Tổng quan` (`SCR-17`) · `Tiến độ` (`SCR-18`) · `Bình luận` (`SCR-19`) · `Git/CI` (`SCR-20`) kèm bộ đếm nhỏ (ví dụ số bình luận / số PR).
- [x] Dựng tab **[`SCR-17` Task Detail · Overview](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-686)** (`src/components/task-detail/task-overview-tab.tsx`):
  - [x] Ô tiêu đề có thể chỉnh sửa trực tiếp (multiline, auto-grow).
  - [x] Thẻ tóm tắt Metadata: mức ưu tiên, loại việc (`Task`/`Bug`/`Feature`/`Chore`), điểm ước lượng Fibonacci, người thực hiện (chạm mở `MOD-21`), ngày bắt đầu & hạn chót (chạm mở `MOD-23`), danh sách nhãn (chạm mở `MOD-22`).
  - [x] Dải cảnh báo **AI Risk alert strip** (`Nguy cơ trễ hạn · Xem lý do`) khi thẻ có rủi ro tiến độ — chạm mở [`MOD-04` AI Risk Diagnosis](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-593) từ `M-006`.
  - [x] Khu vực Mô tả có chuyển đổi `Chỉnh sửa` / `Xem trước` (Markdown an toàn, chống XSS).
  - [x] Khu vực **Thông tin thêm** (Custom Fields theo định nghĩa của bảng: `TEXT`, `NUMBER`, `SELECT`, `DATE`, đánh dấu trường bắt buộc).
  - [ ] Thanh chân trang dính (sticky footer) khi form bẩn (`isDirty`): trạng thái `Chưa lưu`, nút `Hủy thay đổi` và nút `Lưu` (gửi kèm `If-Match` ETag); đối chiếu giao diện sáng với [`SCR-17 Daylight`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2148). *(Sticky footer & If-Match đã xong; chờ đối chiếu trực quan trên emulator/thiết bị)*
- [x] Dựng 4 modal/sheet đồng hành:
  - [x] **[`MOD-21` Assignee Picker Sheet](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1302):** Ô tìm kiếm thành viên theo tên/email, 2 nút nhanh (`Giao cho tôi` / `Bỏ giao`), danh sách thành viên workspace kèm avatar, vai trò và dấu tích người đang được giao.
  - [x] **[`MOD-22` Task Labels Picker](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1406):** Bộ đếm `Nhãn (x/10)`, ô tìm kiếm nhãn, danh sách nhãn bật/tắt (`CheckSquare` / `Plus`), nút `Lưu`.
  - [x] **[`MOD-23` Schedule & Estimation](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1506):** Bộ chọn Ngày bắt đầu & Ngày/giờ hạn chót + các chip chọn nhanh (`Hôm nay`, `Ngày mai`, `Cuối tuần`, `Xóa ngày`), chọn `Loại việc` (`TASK`/`BUG`/`FEATURE`/`CHORE`), dải chip Fibonacci `Điểm ước lượng` (`1`, `2`, `3`, `5`, `8`, `13`, `21`), nút `Lưu`.
  - [x] **[`MOD-28` Archive/Delete/Comment Confirms](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1883):** Component xác nhận tái sử dụng cho cả 3 luồng bảo vệ: `Xóa thẻ T-XXX?` (destructive), `Xóa bình luận?` (kèm ghi chú phân quyền tác giả/admin, tái sử dụng trong `M-012`), và `Lưu trữ hoặc bỏ nháp` (khi đóng sheet lúc còn dữ liệu chưa lưu).

#### B. State, API & Realtime
- [x] Xây dựng `src/types/task.ts` & `src/lib/task-api.ts` giữ cặp `{ data: TaskResponse, etag: string }` cho mọi thao tác đọc/ghi Task.
- [x] Đọc dữ liệu Overview:
  - [x] `GET /api/v1/tasks/{taskId}` (lưu lại header `ETag: "task-<taskId>-v<version>"`).
  - [x] `GET /api/v1/tasks/{taskId}/watchers`, `GET /api/v1/tasks/{taskId}/custom-fields`, `GET /api/v1/auth/workspaces/{workspaceId}/members?q&page&size` (cho `MOD-21`), `GET /api/v1/boards/{boardId}/labels` (cho `MOD-22`).
- [x] Lưu cập nhật có bảo vệ Optimistic Locking (`If-Match`):
  - [x] Lưu tiêu đề / mô tả / ưu tiên / loại việc / story points / assignee: `PATCH /api/v1/tasks/{taskId}` hoặc `PUT /api/v1/tasks/{taskId}` kèm header bắt buộc `If-Match: "task-<taskId>-v<version>"`; cập nhật ngay `etag` mới từ response header.
  - [x] Lưu lịch trình từ `MOD-23`: `PATCH /api/v1/tasks/{taskId}/schedule` kèm `If-Match`.
  - [x] Cập nhật nhãn (`MOD-22`): `PUT /api/v1/tasks/{taskId}/labels/{labelId}` và `DELETE /api/v1/tasks/{taskId}/labels/{labelId}` (diff các nhãn thêm/bớt).
  - [x] Cập nhật Custom Fields: `PUT /api/v1/tasks/{taskId}/custom-fields`.
  - [x] Theo dõi / bỏ theo dõi: `POST /api/v1/tasks/{taskId}/watchers`, `DELETE /api/v1/tasks/{taskId}/watchers` (optimistic update số `Eye`).
  - [x] Lưu trữ / khôi phục / xóa vĩnh viễn (`MOD-28`): `PUT /api/v1/tasks/{taskId}/archive` (`If-Match`), `DELETE /api/v1/tasks/{taskId}/archive` (`If-Match`), `DELETE /api/v1/tasks/{taskId}`.
- [x] Đồng bộ Realtime: khi `/topic/boards/{boardId}` nhận `CARD_UPDATED` cho đúng `taskId` đang mở:
  - [x] Nếu form **không bẩn** (`!isDirty`): tự động refetch và cập nhật `etag` mới.
  - [x] Nếu form **đang có bản nháp** (`isDirty`): hiển thị banner nhẹ `Thẻ vừa có cập nhật mới` và KHÔNG ghi đè bản nháp của người dùng.

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [x] **Xử lý xung đột HTTP `412 Precondition Failed` & `428 Precondition Required`:** Khi `PATCH/PUT` trả về `412` (do phiên bản `ETag` cũ), mở hộp thoại xung đột (dùng chung [`MOD-25`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1738)): hiển thị rõ `Có thay đổi mới · Thẻ vừa được sửa. Hãy sao chép bản nháp trước khi tải lại.`, cho phép `Sao chép bản nháp` vào clipboard rồi `Tải lại bản mới nhất` — tuyệt đối không làm mất chữ người dùng đã gõ.
- [x] **Chặn điều hướng khi có bản nháp chưa lưu:** Dùng `usePreventRemove` / intercept nút `X` và cử chỉ vuốt đóng sheet để mở `MOD-28` (`Lưu trữ hoặc bỏ nháp`).
- [x] **Giới hạn & Validation:** `MOD-22` chặn gán vượt `10/10` nhãn trên 1 thẻ (`MAX_LABELS_PER_TASK = 10`), `MOD-23` kiểm tra `startDate <= dueDate`, kiểm tra định dạng số/ngày/độ dài cho Custom Fields và làm sạch (sanitize) Markdown preview (chặn `javascript:` / raw HTML).
- [x] Viết unit & component tests (Jest + RNTL):
  - [x] Test vòng đời `ETag` / `If-Match` khi đọc và lưu `SCR-17`, bao gồm trường hợp server trả `412` giữ nguyên bản nháp.
  - [x] Test `MOD-21` tìm kiếm + gán/bỏ gán, `MOD-22` chặn vượt 10 nhãn, `MOD-23` chọn Fibonacci + kiểm tra `startDate > dueDate`, và `MOD-28` chặn thoát khi form bẩn.

---

### Ticket `M-011`: Task Detail — Checklists, Dependency Links & S3 File Attachments
- **Trello:** [M-011 (Card `lEoCXfrx`)](https://trello.com/c/lEoCXfrx/109-m-011-task-detail-checklists-dependency-links-s3-file-attachments) | **Branch:** `feature/M-011-task-detail-progress-links-files` | **Priority:** `P1` | **Effort:** `L`
- **Figma Coverage:** [`SCR-18`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-861), [`MOD-24`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1654), [`MOD-26`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1781)

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [x] Dựng tab **[`SCR-18` Progress & Files](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-861)** (`src/components/task-detail/task-progress-files-tab.tsx`) gắn vào Tab 2 (`Tiến độ`) của `src/app/tasks/[taskId].tsx`, gồm 3 khối card tách bạch:
  - [x] **Khối Checklist:** Header `Đã xong x/y mục`, thanh tiến độ phần trăm, nút `+ Thêm mục` (nhập nhanh inline), danh sách mục tick bật/tắt, sửa tiêu đề, xóa mục, và dòng thu gọn/mở rộng các mục đã hoàn thành.
  - [x] **Khối Liên kết phụ thuộc (Dependency Links):** Header + nút `+ Thêm liên kết` mở `MOD-24`; chia rõ 2 nhóm `Chờ ...` (`Blocked by`) và `Chặn ...` (`Blocks`), mỗi dòng hiện mã thẻ, tiêu đề, badge cột/trạng thái (chạm nhảy sang thẻ đích) và nút gỡ liên kết `X`.
  - [x] **Khối Tệp đính kèm (Attachments):** Header `Tệp đính kèm (x/20)`, thanh dung lượng workspace `64.2 / 250 MiB` (đổi màu cảnh báo khi > 85%), danh sách tệp (thumbnail ảnh bằng `expo-image` hoặc icon theo MIME type, tên tệp, dung lượng, người tải, chạm để xem trước `MOD-26`, nút tải xuống), nút CTA `Tải tệp lên` (mở picker chọn Ảnh/Camera qua `expo-image-picker` hoặc Tài liệu qua `expo-document-picker`) kèm thanh tiến trình tải lên.
- [x] Dựng **[`MOD-24` Add Dependency Link](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1654)** (`src/components/task-detail/add-dependency-sheet.tsx`):
  - [x] Toggle chiều liên kết `Bị chặn bởi (Blocked by)` / `Đang chặn (Blocks)`.
  - [x] Ô tìm kiếm thẻ trong cùng bảng, danh sách thẻ ứng viên kèm badge trạng thái (tự động ẩn thẻ hiện tại và các thẻ đã liên kết).
  - [x] Khu vực hiển thị lỗi vòng lặp phụ thuộc (cycle guard): `Hai thẻ không thể chờ nhau. Hãy chọn thẻ khác.` ngay trên sheet mà không đóng modal để người dùng chọn thẻ khác.
- [x] Dựng **[`MOD-26` Attachment Lightbox & Errors](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1781)** (`src/components/task-detail/attachment-lightbox-modal.tsx`):
  - [x] Lightbox xem trước ảnh toàn màn hình (hỗ trợ pinch-to-zoom / double-tap zoom) kèm tên tệp (`pkce-flow-diagram.png`), thông tin `1,4 MB · Tien Lam`; với tệp không phải ảnh (PDF/log/zip) hiển thị card thông tin + mở bằng ứng dụng hệ thống sau khi tải.
  - [x] Banner lỗi kiểm tra dung lượng / định dạng / quota (`Tệp vượt quá 10 MB`, `Đạt giới hạn 20 tệp/thẻ`, `Vượt hạn mức 250 MiB của workspace`), các nút `Tải xuống / Chia sẻ`, `Xóa tệp` (có xác nhận) và `Đóng`.

#### B. State, API & Realtime
- [x] **Checklists API:**
  - [x] `GET /api/v1/tasks/{taskId}/checklist-items`
  - [x] `POST /api/v1/tasks/{taskId}/checklist-items`
  - [x] `PATCH /api/v1/tasks/{taskId}/checklist-items/{itemId}` (optimistic toggle hoàn thành + rollback nếu lỗi)
  - [x] `DELETE /api/v1/tasks/{taskId}/checklist-items/{itemId}`
- [x] **Dependency Links API:**
  - [x] `GET /api/v1/tasks/{taskId}/links` (nhận `blockedByCount`, `isBlocked`, `blocks[]`, `blockedBy[]`)
  - [x] `POST /api/v1/tasks/{taskId}/links` với `{ targetTaskId, direction: 'BLOCKS' | 'BLOCKED_BY' }`
  - [x] `DELETE /api/v1/tasks/{taskId}/links/{linkId}`
- [x] **Two-Phase Presigned S3 Attachments API:**
  - [x] Danh sách & hạn mức: `GET /api/v1/tasks/{taskId}/attachments` (trả danh sách tệp, số lượng hiện tại, `workspaceQuotaBytes`, `maxFileBytes`, `usedBytes`).
  - [x] **Pha 1 — Xin URL ký sẵn:** `POST /api/v1/tasks/{taskId}/attachments/presign` với `{ filename, contentType, byteSize }` → nhận `uploadUrl` (staging object key), `requiredHeaders`, `attachmentReservationId` / `objectKey`, `expiresAt`.
  - [x] **Pha 2 — Tải nhị phân trực tiếp lên S3:** Gửi `PUT` tới `uploadUrl` với đúng `Content-Type` và headers ký sẵn (tuyệt đối **không** đính kèm header `Authorization: Bearer` của DevFlow tới S3!), đọc header `ETag` phản hồi từ S3 và cập nhật tiến trình upload.
  - [x] **Pha 3 — Xác nhận promote ETag-pinned:** `POST /api/v1/tasks/{taskId}/attachments` gửi metadata + S3 `etag` để backend xác thực và chuyển tệp từ `staging/` sang chính thức.
  - [x] Tải xuống & xem trước: `GET /api/v1/attachments/{id}/download` → nhận presigned download URL có thời hạn ngắn, cache tạm để hiển thị Lightbox hoặc chia sẻ qua `expo-sharing`.
  - [x] Xóa tệp: `DELETE /api/v1/attachments/{id}` và invalidate lại danh sách tệp + dung lượng đã dùng.
- [x] **Realtime STOMP:** Lắng nghe `CARD_CHECKLIST_CHANGED`, `CARD_LINKS_CHANGED`, `CARD_ATTACHMENTS_CHANGED` trên `/topic/boards/{boardId}` để đồng bộ tức thì giữa nhiều thiết bị.

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [x] **Kiểm soát hạn mức tệp đính kèm (Client pre-check + Server enforcement):**
  - [x] Tối đa **20 tệp / thẻ** (khóa CTA tải lên khi `20/20`, map mã lỗi `TASK_ATTACHMENT_LIMIT_REACHED`).
  - [x] Tối đa **10 MB / tệp** (kiểm tra `file.size <= 10 * 1024 * 1024` ngay trước khi gọi `/presign` để tránh tốn băng thông; map HTTP `413` sang banner trên `MOD-26`).
  - [x] Hạn mức **250 MiB / workspace** (hiển thị thanh quota và map mã lỗi `WORKSPACE_STORAGE_QUOTA_EXCEEDED`).
  - [x] Không bao giờ gửi JWT `Authorization` tới S3 presigned URL; xử lý gọn trường hợp presign URL hết hạn (TTL) hoặc tải lên giữa chừng bị rớt mạng (cho phép `Thử lại`).
- [x] **Dependency Cycle Guard (`MOD-24`):**
  - [x] Chặn chọn chính thẻ đang mở (`400 TASK_SELF_LINK`).
  - [x] Map chính xác mã lỗi `422 TASK_DEPENDENCY_CYCLE` từ DFS cycle detector của backend sang thông báo tiếng Việt thân thiện trên `MOD-24`, đồng thời cập nhật lại huy hiệu `Bị chặn` trên `TaskCard` sau khi thêm/gỡ link.
- [x] Viết unit & component tests (Jest + RNTL):
  - [x] Test optimistic toggle & tạo/xóa checklist item (tính đúng tiến độ `3/4`).
  - [x] Test `MOD-24` xử lý cả `TASK_SELF_LINK` và `TASK_DEPENDENCY_CYCLE` (giữ sheet mở kèm thông báo lỗi).
  - [x] Test luồng 3 bước presigned S3 upload (xác nhận không rò rỉ `Authorization` sang host S3), pre-check > 10 MB, giới hạn 20 tệp, vượt quota 250 MiB, và Lightbox `MOD-26`.

---

### Ticket `M-012`: Task Detail — Comments, Mentions, Emoji Reactions & Linked PR/CI Checks
- **Trello:** [M-012 (Card `1m3V3ebL`)](https://trello.com/c/1m3V3ebL/110-m-012-task-detail-comments-mentions-emoji-reactions-linked-pr-ci-checks) | **Branch:** `feature/M-012-task-detail-comments-git-ci` | **Priority:** `P1` | **Effort:** `L`
- **Figma Coverage:** [`SCR-19`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-995) (+ PR #91 Emoji Reactions), [`SCR-20`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1130), [`MOD-25`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1738), [`MOD-27`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1818) (tái sử dụng [`MOD-05`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-671) và [`MOD-28`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1883))

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [x] Dựng tab **[`SCR-19` Comments & Edit](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-995)** (`src/components/task-detail/task-comments-tab.tsx`) gắn vào Tab 3 (`Bình luận`) của `src/app/tasks/[taskId].tsx`:
  - [x] Chip lọc `Bình luận` / `Hoạt động` (hoặc hiển thị gộp luồng hoạt động như `PR #48 đã chuyển thẻ sang Đang làm.`).
  - [x] Thẻ bình luận gồm avatar, tên, dấu thời gian, badge `(đã chỉnh sửa)`, làm nổi bật `@mention`, nút Sửa inline (`Tien Lam · Đang sửa` với khung nhập, nút `Hủy`, `Lưu`, icon `Xóa` mở [`MOD-28`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1883)).
  - [x] **Thanh Emoji Reactions (PR #91 / `T-077` Parity):** Dưới mỗi bình luận hiển thị các pill reaction đang có số đếm (`👍`, `❤️`, `😄`, `🎉`, `🚀`, `👀`) làm nổi bật trạng thái `viewerReacted`, kèm nút `+` mở popover chọn nhanh đúng 6 emoji cho phép.
  - [x] Sticky composer cố định đáy có `KeyboardAvoidingView` chuẩn iOS/Android: nút `@` (kích hoạt popup `MOD-25`), ô nhập bình luận auto-grow và nút `Gửi`.
- [x] Dựng **[`MOD-25` @Mention & 412 Conflict](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1738)** (`src/components/task-detail/mention-and-conflict-modals.tsx`):
  - [x] **@Mention Autocomplete Popup:** Tự động bật khi gõ `@` hoặc bấm nút `@`, lọc thành viên workspace theo ký tự sau `@` (`@xuanle2`, `@anhlytuan`), chạm chèn mention vào vị trí con trỏ.
  - [x] **HTTP 412 ETag Conflict Dialog (dùng chung cho `SCR-17` & `SCR-19`):** Modal `Có thay đổi mới · Thẻ/bình luận vừa được sửa. Hãy sao chép bản nháp trước khi tải lại.` với 2 nút `Sao chép bản nháp` và `Tải lại`.
- [x] Dựng tab **[`SCR-20` Task Detail · Git, PRs & CI](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1130)** (`src/components/task-detail/task-gitci-tab.tsx`) gắn vào Tab 4 (`Git/CI`):
  - [x] Dải chip tóm tắt trạng thái: trạng thái PR (`Open` / `Merged` / `Draft` / `Closed`), trạng thái CI (`Passed` / `Failed` / `Running`), tổng số commit.
  - [x] Thẻ Pull Request (`PR #48 · feat/oauth-pkce → develop`, nút `ExternalLink` mở trình duyệt an toàn, mã commit `JetBrains Mono` `9f3c2a1 · +312 / −48`, phân trang nếu thẻ liên kết nhiều PR).
  - [x] Khu vực **`Người duyệt` (Reviewers):** Danh sách reviewer (`@xuanle2`, `@anhlytuan`, `@tienlam15`) kèm badge trạng thái (`APPROVED`, `CHANGES_REQUESTED`, `PENDING`), và trạng thái phụ khi `reviewAvailability` là `NOT_CONFIGURED` hoặc `UNAVAILABLE`.
  - [x] Khu vực **`Kiểm thử` (CI Check Runs):** Danh sách check run (`ci/backend-test (42s)`, `ci/android-lint (18s)`, `ci/ios-swiftlint (12s)`) kèm icon kết luận, nút `Tóm tắt lỗi` (mở [`MOD-05` CI Failure AI Summary](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=21-671) từ `M-006`) và chạm từng dòng mở `MOD-27`.
  - [x] Khu vực hoạt động Git mở rộng (commits & CI runs gần nhất).
- [x] Dựng **[`MOD-27` PR Check Run Log Detail](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=38-1818)** (`src/components/task-detail/pr-check-run-sheet.tsx`):
  - [x] Hiển thị tên check run (`ci/backend-test`), lần chạy (`attempt`), thời lượng (`42s`), branch/commit SHA (`9f3c2a1 · feat/oauth-pkce`), kết luận, nút `Xem tóm tắt AI` (→ `MOD-05`) và nút `Mở trên GitHub` (chỉ bật khi URL đi qua bộ lọc allowlist an toàn).

#### B. State, API & Realtime
- [x] **Comments & Activity API (`SCR-19`):**
  - [x] `GET /api/v1/tasks/{taskId}/comments?page={p}&size=20` (mỗi comment lưu `version` để tạo `If-Match: "comment-<commentId>-v<version>"`).
  - [x] `POST /api/v1/tasks/{taskId}/comments` (nhận về comment kèm header `ETag`).
  - [x] `PATCH /api/v1/tasks/{taskId}/comments/{commentId}` (bắt buộc header `If-Match: "comment-<commentId>-v<version>"`).
  - [x] `DELETE /api/v1/tasks/{taskId}/comments/{commentId}` (bắt buộc header `If-Match`, xác nhận qua `MOD-28`).
  - [x] `GET /api/v1/tasks/{taskId}/activity?page={p}&size=20` (nạp chip lọc `Hoạt động`).
- [x] **Comment Emoji Reactions API (PR #91 / `T-077`):**
  - [x] Allowlist cứng trên client: `CommentReactionEmoji = 'THUMBS_UP' | 'HEART' | 'LAUGH' | 'HOORAY' | 'ROCKET' | 'EYES'`.
  - [x] Thêm reaction: `POST /api/v1/tasks/{taskId}/comments/{commentId}/reactions` với `{ emoji }`.
  - [x] Gỡ reaction: `DELETE /api/v1/tasks/{taskId}/comments/{commentId}/reactions/{emoji}`.
  - [x] Triển khai optimistic toggle (tăng/giảm count và đảo cờ `viewerReacted` tức thì, tự rollback và đồng bộ lại từ `CommentReactionsResponse` nếu lỗi).
- [x] **Linked PRs, Reviewers & CI Checks API (`SCR-20`, `MOD-27`):**
  - [x] `GET /api/v1/gitci/workspaces/{workspaceId}/tasks/{taskId}/pull-request?page={p}` (phân trang tối đa 20 PR/trang).
  - [x] `GET /api/v1/gitci/workspaces/{workspaceId}/tasks/{taskId}/pull-requests/{prId}/checks` (nhận `headSha`, `reviewAvailability`, `checksAvailability`, `reviewers[]`, `checks[]`).
  - [x] `GET /api/v1/gitci/workspaces/{workspaceId}/tasks/{taskId}/activity?commitsLimit=20&prsLimit=20&ciRunsLimit=10`.
- [x] **Realtime STOMP:** Lắng nghe sự kiện `/topic/boards/{boardId}` có `refreshTargets` chứa `TASK_DETAIL` (bao gồm sự kiện `commentReactions` và cập nhật comment/PR) để làm mới tab đang mở mà không phá hủy nội dung đang gõ trong composer hay inline edit.

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [x] **PR Log & Check URL Host Allowlist (`MOD-27` — chống Open Redirect / SEC-10):**
  - [x] Port chính xác 2 hàm kiểm duyệt từ web (`isSafeGitHubUrl` và `scopedGitHubCheckLink` trong `src/lib/gitci-url-guard.ts`):
    - Chỉ chấp nhận `https://github.com/<owner>/<repo>/...`, không có port tùy chỉnh, không có `username`/`password`, không có `search`/`hash`, không cho phép path traversal (`.` / `..`) hoặc khoảng trắng đầu/cuối.
    - Với `checkUrl` / `logUrl` trên `MOD-27`, bắt buộc khớp đúng `<owner>/<repo>` của PR gốc và đúng `checkId` (`/runs/{checkId}`, `/actions/runs/{runId}/job/{checkId}`, `/runs/{runId}/jobs/{checkId}`).
    - Nếu URL không vượt qua allowlist hoặc là `null`: **vô hiệu hóa** nút `Mở trên GitHub` kèm chú thích bảo mật `Liên kết ngoài không thuộc GitHub repo hợp lệ`.
  - [x] Mở liên kết hợp lệ qua `expo-web-browser` (`openBrowserAsync`), không dùng `Linking.openURL` trực tiếp cho URL không tin cậy.
- [x] **Xung đột sửa/xóa bình luận (HTTP `412`) & Phân quyền xóa:**
  - [x] Khi sửa/xóa bình luận gặp `412` (`COMMENT_CHANGED`), bật dialog `MOD-25` bảo toàn bản nháp văn bản để sao chép trước khi tải lại.
  - [x] Chỉ hiển thị nút Sửa cho tác giả bình luận; nút Xóa cho tác giả hoặc Admin/Owner workspace (vẫn xử lý `403` phía server nếu vai trò vừa bị thu hồi).
- [x] **Trạng thái biên Git/CI (`SCR-20`):** Xử lý rõ 3 trạng thái `reviewAvailability` / `checksAvailability` (`AVAILABLE`, `NOT_CONFIGURED` → gợi ý kết nối GitHub trong Tab 4 `SCR-29`, `UNAVAILABLE` → nút `Thử lại`), và trạng thái trống khi thẻ chưa gắn nhánh/PR nào.
- [x] Viết unit & component tests (Jest + RNTL):
  - [x] Test `@mention` filter/chèn văn bản và HTTP `412` conflict dialog (`MOD-25`) giữ nguyên bản nháp.
  - [x] Test optimistic add/remove cho toàn bộ 6 emoji allowlist (PR #91) và từ chối emoji ngoài danh sách.
  - [x] Test bộ vector bảo mật `isSafeGitHubUrl` & `scopedGitHubCheckLink` (`MOD-27`): chấp nhận URL hợp lệ cùng repo, chặn `http://`, `javascript:`, host giả mạo (`github.com.evil.com`), path traversal (`..`), sai `owner/repo`, sai `checkId`.
  - [x] Test hiển thị `SCR-20` cho các trạng thái `NOT_CONFIGURED`, `UNAVAILABLE` và danh sách PR/check run đầy đủ.

---

## 4. Cổng nghiệm thu giai đoạn (Phase Exit Gate)

Chỉ đánh dấu hoàn tất **Giai đoạn 3** và chuyển sang **[Giai đoạn 4](./phase-04-agile-ai-workspace-and-account.md)** khi **100%** các mục dưới đây đạt chuẩn:

### 4.1 Độ phủ Figma & Chất lượng Giao diện (Dark + Daylight Light)
- [x] Đủ 100% màn hình và modal của `PG-05` (`SCR-12`..`SCR-16` + 3 biến thể `73-4944`, `73-5044`, `73-5145`; `MOD-07`..`MOD-20`) và `PG-06` (`SCR-17`..`SCR-20`; `MOD-21`..`MOD-28`).
- [ ] Đối chiếu trực quan **Dark** và **Daylight Light** khớp 3 màn hình tham chiếu `DS-03` ([`SCR-12`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1798), [`SCR-15`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1838), [`SCR-17`](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2148)); không lỗi tràn chữ tiếng Việt, safe area hoặc bị bàn phím che composer. *(Chờ QA trực quan trên thiết bị thật / Android Emulator)*
- [ ] Cử chỉ mobile mượt trên thiết bị thật / Android Emulator: Kanban 88vw peek snap, long-press `MOD-10` + `UndoToast`, List multi-select Bulk 50, Gantt cuộn ngang, Calendar agenda, 4-tab Task Detail và Lightbox ảnh. *(Chờ QA cử chỉ trên thiết bị thật / Android Emulator)*

### 4.2 Tích hợp API, Realtime & Tính toàn vẹn dữ liệu
- [ ] Chuyển đổi qua lại giữa 4 view (`Kanban`, `List`, `Timeline`, `Calendar`) giữ nguyên bộ lọc `MOD-08` và đồng bộ dữ liệu thời gian thực qua STOMP `/topic/boards/{boardId}` & `/presence` giữa 2 phiên đồng thời (mobile + web). *(Logic STOMP idempotent & filter dùng chung đã unit-test; chờ kiểm thử 2 phiên live mobile + web với Spring Boot)*
- [ ] Chỉnh sửa đồng thời trên `SCR-17` và `SCR-19` với `If-Match` / `ETag` kích hoạt đúng HTTP `412` (`MOD-25`) và giữ an toàn bản nháp. *(Đã unit/component-test giữ bản nháp 412; chờ kiểm thử đồng thời live với Spring Boot)*
- [ ] Kiểm tra end-to-end luồng 2 pha presigned S3 upload/download/delete (`SCR-18` / `MOD-26`), tạo/xóa checklist, liên kết phụ thuộc có cycle guard (`MOD-24`), bình luận + 6 emoji reactions (PR #91), và xem Linked PR / Reviewers / CI Checks (`SCR-20` / `MOD-27`). *(Đã unit/component-test từng phần; chờ E2E live với Spring Boot & S3 thật)*

### 4.3 Bảo mật & Trạng thái biên
- [x] Xác minh các lớp phòng thủ: giới hạn Bulk 50 + partial error (`MOD-11`), CSV formula escape + timeout 60s (`MOD-20`), cycle guard `TASK_DEPENDENCY_CYCLE` (`MOD-24`), allowlist GitHub URL chống open-redirect (`MOD-27`), giới hạn 20 tệp / 10 MB / 250 MiB & không rò rỉ JWT sang S3 (`SCR-18`), IDOR-safe `403`/`404` và `type-to-confirm` xóa bảng (`MOD-16`).

### 4.4 Cổng kỹ thuật & CI (Bắt buộc trước khi merge PR)
- [x] `npm run typecheck` đạt 0 lỗi TypeScript (không dùng `any`).
- [x] `npm run lint` đạt 0 lỗi.
- [x] Toàn bộ unit & component tests của `M-007`..`M-012` (Jest + RNTL) chạy xanh.
- [x] `npx expo export --platform android --output-dir .expo/export-check` và `npx expo export --platform web --output-dir .expo/export-check` đóng gói sạch (đã xóa thư mục `.expo/export-check` sau khi kiểm tra).
- [ ] Đã kiểm thử thực tế trên Expo Go hoặc Android Emulator kết nối backend `DevFlow` đang chạy và cập nhật đầy đủ 6 thẻ Trello `M-007`..`M-012`. *(6 thẻ Trello M-007..M-012 đã cập nhật tiến độ & chuyển sang `In Review`; chờ QA thực tế trên Expo Go / Android Emulator kết nối backend `DevFlow` đang chạy)*

---

[← Quay lại Master Plan](../IMPLEMENTATION_PLAN.md) | [← Giai đoạn 2](./phase-02-auth-onboarding-and-inbox.md) | [Giai đoạn 4 →](./phase-04-agile-ai-workspace-and-account.md)
