# DevFlow Mobile — Kế hoạch triển khai tổng thể (Master Implementation Plan)

> **Phạm vi:** Ứng dụng di động **DevFlow Mobile** (`D:\project-tren-truong\DevFlow-mobile`, repo `lvXuankg/DevFlow-mobile`) kết nối trực tiếp với DevFlow Backend Modular Monolith (`D:\project-tren-truong\DevFlow`, REST `/api/v1/*` + STOMP `/ws`).
>
> **Nguồn chân lý (Source of Truth):**
> - **Thiết kế Figma (`DevFlow Dawn`):** [Figma Design File (`kFW8USUMieMkrjsyhRy3m8`)](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=0-1) — 11 trang, **35 màn hình chính (`SCR-01..35`)**, **14 biến thể trạng thái**, **44 modal/bottom sheet (`MOD-01..44`)**, **12 màn hình tham chiếu Daylight (`DS-02..04`)**, giao diện Dark + Daylight Light, ngôn ngữ tiếng Việt mặc định.
> - **Bảng Trello:** [Nhóm 25 (`6aa2a6d90ff05c484f131687`)](https://trello.com/b/CKoJR2cC/nh%C3%B3m-25) — 20 ticket mobile (`M-001`..`M-020`) trong cột `Backlog` (`6aa2a6f3ec35f4c26d96df17`).
> - **Owner chính (Mobile):** `@xuanle2` *(phối hợp backend với `@tienlam15` cho các hạng mục ở repo `DevFlow` như `M-003`)*.

---

## 1. Tổng quan dự án & Nguyên tắc triển khai (`UI-First -> Full Feature`)

### 1.1. Nguyên tắc triển khai 2 nhịp: `UI-First -> Full Feature`

Thay vì vừa dựng giao diện vừa gỡ lỗi tích hợp mạng/backend cùng lúc, toàn bộ 5 giai đoạn và từng ticket `M-XXX` tuân thủ nghiêm mô hình **UI-First -> Full Feature**:

1. **Nhịp 1 — UI-First (Khung hình & Tương tác khớp Figma trước):**
   - Khóa Design System `DevFlow Dawn` (tokens Dark/Light, typography, 52 icons, 6 Atom sets, 10 Molecules, 3 tranh vector Dawn) và khung điều hướng 4-tab ngay ở Giai đoạn 1.
   - Với mỗi ticket tính năng, dựng đầy đủ route Expo Router (`src/app/...`), bố cục màn hình `SCR-*`, modal/sheet `MOD-*`, gesture (88vw Kanban peek, swipe, long-press, pull-to-refresh), kiểm tra Safe Area + bàn phím và xác minh trực quan cả **Dark** lẫn **Daylight Light** bằng dữ liệu fixture/mock trước.
   - Cho phép chạy song song UI của Giai đoạn 2 (`M-004`..`M-006`) trong lúc hoàn thiện Backend Prereq (`M-003`), không bị tắc nghẽn lịch trình.
2. **Nhịp 2 — Full Feature (Nối API, Realtime, Offline & QA/EAS):**
   - Thay thế mock data bằng `apiClient` (`src/lib/api-client.ts`, hỗ trợ `If-Match`/`ETag`, `AbortSignal`, presigned S3 upload), TanStack Query, Zustand stores và kết nối STOMP `/ws` (`/topic/boards/{boardId}`, `/presence`, `/user/queue/notifications`, `/user/queue/chat`).
   - Đóng đầy đủ các trạng thái biên: loading skeleton, empty state, offline cache/outbox, RFC 7807 `ProblemDetail` (`401`, `403/404` IDOR-safe, `412` ETag conflict, `413`, `429`, `503`, uncertain mutation).
   - Hoàn thiện kiểm thử tự động (Jest + RNTL), kiểm toán bảo mật, CI pipeline và cấu hình phát hành EAS Build (`M-020`).

### 1.2. Đối chiếu Baseline đã khởi tạo sẵn trong `DevFlow-mobile`

Repo `DevFlow-mobile` hiện ở nhánh `main` (commit gốc `ec6e21e Initial commit`, toàn bộ mã bootstrap đang nằm ở working tree chưa commit — sẽ được chuẩn hóa và commit sạch trong `M-001`).

**Stack nền tảng đã cài trong `package.json` & `app.json`:**
- **Core:** Expo SDK `~58.1.3`, React `19.3.0`, React Native `0.88.2`, TypeScript `~6.0.3`.
- **Routing & Deep Link:** Expo Router `~58.1.0` (`typedRoutes: true`, `reactCompiler: true`, scheme `devflow://`, iOS bundle / Android package `io.devflow.mobile`).
- **Styling & UI:** NativeWind `5.0.0-rc.2`, Tailwind CSS `4.3.5`, `react-native-css 4.0.0-rc.1` (giữ `lightningcss` pin ở `1.30.1`), `@expo/ui ~58.1.2`, `expo-image`, `expo-glass-effect`, `react-native-reanimated 4.7.1`, `react-native-gesture-handler ~3.3.0`, `react-native-safe-area-context ~5.11.1`.
- **State, Data & Security:** Zustand `5.1.0`, TanStack Query `5.108.7`, `@react-native-community/netinfo 12.0.1`, `expo-secure-store`, `expo-web-browser`, `expo-linking`.

| Hạng mục | Đã có sẵn trong Baseline | Chưa có / Cần xây dựng theo kế hoạch |
|---|---|---|
| **Git & CI/CD** | Repo khởi tạo + cấu hình `.agents/`, `openspec/`, `tsconfig.json`, `metro.config.js` | Commit bootstrap sạch (`M-001`), ESLint config hoàn chỉnh, Jest + RNTL harness (`M-001`), GitHub Actions CI & `eas.json` (`M-020`) |
| **Theme & Design System** | `src/global.css` (token màu xanh cơ bản `#2563eb`), `src/lib/cn.ts`, `src/components/status-badge.tsx` | 20 semantic tokens `DevFlow Dawn` Dark/Light, font `Plus Jakarta Sans`/`Inter`/`JetBrains Mono`, 52 icons đa nền tảng, 6 Atom sets, 10 Molecules, 3 tranh Dawn, persisted `System/Light/Dark` (`M-001`) |
| **Navigation & Auth Gate** | `src/app/_layout.tsx` (SafeArea, QueryClient, ThemeProvider, SplashScreen) + starter 2 tab `(tabs)/index.tsx`, `account.tsx` | Tách `(auth)` và `(tabs)` 4 tab (`Hộp thư`, `Bảng việc`, `Việc của tôi`, `Không gian`), `BoardSubNav` thống nhất, deep link `devflow://`, i18n VI/EN (`M-002`) |
| **Networking & Realtime** | `src/lib/api-client.ts` (timeout 10s, Bearer JWT, single-flight 401 refresh, 5 hàm `authApi`), `problem-detail.ts`, `token-storage.ts`, `query-client.ts` + NetInfo, `env.ts` | Hỗ trợ header `If-Match` & đọc `ETag` (`412`), upload nhị phân S3 có progress, STOMP client `@stomp/stompjs` auto-reconnect theo JWT/`AppState` (`M-002`), Offline Outbox queue (`M-019`) |
| **Màn hình nghiệp vụ** | Màn kiểm tra `/auth/health` + form login email/password tối thiểu (`auth-store.ts`, `types/auth.ts`) | Toàn bộ 35 màn hình `SCR-01..35`, 14 biến thể trạng thái và 44 modal/sheet `MOD-01..44` (`M-004`..`M-019`) |

---

## 2. Bản đồ 5 Giai đoạn (Phase Roadmap)

> **Lưu ý về ánh xạ giữa `Phase` (tài liệu kế hoạch) và `Wave` (nhãn màu Trello):**
> Kế hoạch nhóm 20 ticket thành **5 Giai đoạn thực thi nối tiếp** theo logic `UI-First -> Full Feature`. Trong đó, `M-003` mang nhãn `Wave 1 (sky)` trên Trello nhưng được xếp vào **Giai đoạn 2** để đóng gói trọn vẹn nhóm Backend Prereqs + Auth + Push/Triage; `M-019` mang nhãn `Wave 4 (green)` trên Trello nhưng được gộp vào **Giai đoạn 5** để hoàn thiện lớp Offline-First & RFC 7807 ngay sát cổng QA/Release (`M-020`, `Wave 5 orange`).

| Giai đoạn | Tài liệu chi tiết | Tickets | Màn hình (`SCR`) | Modal (`MOD`) | Tiêu chí qua cổng giai đoạn (Phase Exit Gate) |
|---|---|---|---|---|---|
| **Giai đoạn 1** | [Design System & UI Shell](./plans/phase-01-design-system-and-ui-shell.md) | `M-001`, `M-002` | `0` chính *(+ `MAP-01`, `DS-01..04` 12 màn Daylight)* | `0` chính *(+ 2 shell modal/sheet dùng chung)* | Đủ 20 tokens Dark/Light, 3 font, 52 icons, 6 Atoms, 10 Molecules; 4-tab shell + `BoardSubNav` thống nhất; `api-client` hỗ trợ `ETag`/`If-Match` + S3 upload; STOMP kết nối/reconnect ổn định; Jest/RNTL + `typecheck` + `expo export` pass; bootstrap đã commit sạch. |
| **Giai đoạn 2** | [Backend Prereqs, Auth & Hộp thư Triage](./plans/phase-02-auth-onboarding-and-inbox.md) | `M-003`..`M-006` | `11` (`SCR-01..11` + 11 biến thể) | `6` (`MOD-01..06`) | Backend `M-003` qua `./gradlew check` & `:verifyModuleBoundaries`; chạy trọn vẹn luồng Biometric, Login/Register (Turnstile WebView), Verify/Reset, GitHub PKCE `devflow://`, Invitation; Triage Inbox + Notification Center realtime qua `/user/queue/notifications` + Push/DND hoạt động hai chế độ Dark/Light. |
| **Giai đoạn 3** | [Bảng công việc & Chi tiết Task](./plans/phase-03-board-views-and-task-detail.md) | `M-007`..`M-012` | `9` (`SCR-12..20` + 3 biến thể) | `22` (`MOD-07..28`) | Chạy mượt 4 góc nhìn bảng (Kanban 88vw peek + `UndoToast`, List Bulk 50, Gantt, Calendar) + 4 trạng thái `SCR-16`; đủ Board Admin/Export (60s timeout + CSV escape); Task Detail 4 tab với `If-Match`/ETag, S3 attachments (10MB/20 tệp/250MiB), dependency cycle guard, comments + emoji reactions PR #91, Linked PR/CI + host allowlist; đồng bộ STOMP `/topic/boards/{boardId}` & `/presence`. |
| **Giai đoạn 4** | [Agile, Tìm kiếm, AI, Workspace & Tài khoản](./plans/phase-04-agile-ai-workspace-and-account.md) | `M-013`..`M-018` | `13` (`SCR-21..33`) | `15` (`MOD-29..43`) | Hoàn chỉnh Backlog LexoRank, Sprint lifecycle, 4 biểu đồ Reports, Automation (`max-depth=3`)/Templates/Recurring; My Tasks (`tasks/me`) + Global Search (`3..120` ký tự, exact-key); AI Streaming Chat (`/user/queue/chat`) + Task Breakdown + đủ 3 guard rate-limit; Workspace Hub/Members/GitHub Webhooks (`callbackUrl===null` guard, 1-time `whsec_`); Account/PAT `dfp_*`/Biometric/GDPR owner-transfer blocker. |
| **Giai đoạn 5** | [Offline-First, RFC 7807, QA & Phát hành EAS](./plans/phase-05-offline-resilience-qa-and-release.md) | `M-019`, `M-020` | `2` (`SCR-34..35`) | `1` (`MOD-44`) | Offline Cache & Mutation Outbox đồng bộ lại an toàn khi có mạng; giải quyết xung đột HTTP `412` qua `MOD-44`; phủ đủ RFC 7807 gallery (`401/403/404/413/429/503`/uncertain); đối chiếu visual Dark/Light với `DS-02..04` đạt 100%; hoàn tất audit bảo mật, GitHub Actions CI xanh và bản dựng `eas.json` preview/production smoke-test đạt trên thiết bị/emulator. |
| **Tổng cộng** | **5 tài liệu Phase** | **20 tickets** | **35 `SCR` (+14 biến thể)** | **44 `MOD`** | **Đủ 11 trang Figma `DevFlow Dawn`, 100% kiểm chứng trên Android & Web.** |

> **Giai đoạn 6 (bổ sung sau audit 2026-12-25):** [Đối xứng API với backend & xóa mock](./plans/phase-06-api-parity-and-mock-removal.md) — 22 phát hiện (5 P0), 2 ticket [`M-021`](https://trello.com/c/9Um9yvk8) và [`M-022`](https://trello.com/c/JqsjZfZJ).
>
> **Giai đoạn 7 (bổ sung 2027-01-01):** [Cử chỉ, chuyển động & hiệu năng cảm nhận](./plans/phase-07-gesture-motion-and-performance.md) — vuốt trên nội dung, kéo đóng sheet, giảm render thừa.

---

## 3. Danh mục đầy đủ 20 Ticket (`M-001`..`M-020`) & Theo dõi tiến độ tổng

### 3.1. Bảng tổng hợp 20 Ticket

> **Ghi chú Owner:** `@xuanle2` chịu trách nhiệm triển khai và nghiệm thu toàn bộ ứng dụng trên repo `DevFlow-mobile`. Riêng `M-003` nằm trên repo backend `DevFlow` (cần phối hợp chặt chẽ với `@tienlam15` phụ trách module `auth`/`notification`/`ai`; trên thẻ Trello các hạng mục thuộc domain Auth/Notification/AI cũng ghi `Suggested Owner` tham chiếu `@tienlam15` để tiện phối hợp chéo).

| Ticket (Trello) | Tiêu đề & Phạm vi chính | Repo | Wave (Cover) | Phase | Priority | Effort | Dependencies | Owner |
|---|---|---|---|---|---|---|---|---|
| [M-001](https://trello.com/c/3dluVzy0/99-m-001-devflow-dawn-design-system-dark-light-theme-component-kit) | DevFlow Dawn Design System, Dark/Light Theme & Component Kit (`DS-01..04`, 52 icons, 6 Atoms, 10 Molecules, Jest/RNTL, commit bootstrap) | `DevFlow-mobile` | Wave 1 (`sky`) | [P1](./plans/phase-01-design-system-and-ui-shell.md) | `P0` | `L` | — *(Foundation)* | `@xuanle2` |
| [M-002](https://trello.com/c/XHfsMpBL/100-m-002-4-tab-navigation-shell-api-etag-upload-client-stomp-realtime-i18n) | 4-Tab Navigation Shell, API ETag/Upload Client, STOMP Realtime & i18n (`MAP-01`, `BottomTabBar`, `BoardSubNav`, `devflow://`) | `DevFlow-mobile` | Wave 1 (`sky`) | [P1](./plans/phase-01-design-system-and-ui-shell.md) | `P0` | `L` | `M-001` | `@xuanle2` |
| [M-003](https://trello.com/c/iOt0WEMg/101-m-003-backend-prereq-mobile-auth-pkce-push-device-tokens-profile-session-apis) | [Backend Prereq] Mobile Auth PKCE, Push Device Tokens & Profile/Session APIs (`T-072`, STOMP Origin, Turnstile mobile) | `DevFlow` | Wave 1 (`sky`) | [P2](./plans/phase-02-auth-onboarding-and-inbox.md) | `P0` | `L` | `T-072` *(align)* | `@xuanle2` *(phối hợp `@tienlam15`)* |
| [M-004](https://trello.com/c/8bBqFKzA/102-m-004-auth-flow-biometric-lock-login-register-email-verification) | Auth Flow — Biometric Lock, Login, Register & Email Verification (`SCR-01..04` + 5 variants, `MOD-01..02`) | `DevFlow-mobile` | Wave 2 (`blue`) | [P2](./plans/phase-02-auth-onboarding-and-inbox.md) | `P0` | `M` | `M-001`, `M-002`, `M-003` *(Turnstile)* | `@xuanle2` |
| [M-005](https://trello.com/c/mxYuqiZs/103-m-005-auth-recovery-github-oauth-pkce-workspace-invitation-deep-links) | Auth Recovery, GitHub OAuth PKCE & Workspace Invitation Deep-Links (`SCR-05..08` + 6 variants, `MOD-03`) | `DevFlow-mobile` | Wave 2 (`blue`) | [P2](./plans/phase-02-auth-onboarding-and-inbox.md) | `P1` | `M` | `M-003` *(PKCE)*, `M-004` | `@xuanle2` |
| [M-006](https://trello.com/c/ebtK4Nse/104-m-006-triage-inbox-cho-b%E1%BA%A1n-notification-center-push-dnd-preferences) | Triage Inbox ("Cho bạn"), Notification Center & Push/DND Preferences (`SCR-09..11`, `MOD-04..06`, STOMP notifications) | `DevFlow-mobile` | Wave 2 (`blue`) | [P2](./plans/phase-02-auth-onboarding-and-inbox.md) | `P1` | `L` | `M-001`, `M-002`, `M-003` *(Push/DND)* | `@xuanle2` |
| [M-007](https://trello.com/c/4W4KzUxG/105-m-007-board-kanban-view-88vw-peek-filters-presets-quick-capture-columns) | Board Kanban View (88vw Peek), Filters/Presets, Quick Capture & Columns (`SCR-12`, `SCR-16` + 3 variants, `MOD-07..10`, `MOD-12`) | `DevFlow-mobile` | Wave 3 (`purple`) | [P3](./plans/phase-03-board-views-and-task-detail.md) | `P0` | `XL` | `M-001`, `M-002` | `@xuanle2` |
| [M-008](https://trello.com/c/2KGByIPq/106-m-008-board-list-view-bulk-50-timeline-gantt-calendar-day-agenda) | Board List View (Bulk 50), Timeline Gantt & Calendar Day Agenda (`SCR-13..15`, `MOD-11`) | `DevFlow-mobile` | Wave 3 (`purple`) | [P3](./plans/phase-03-board-views-and-task-detail.md) | `P1` | `L` | `M-007` | `@xuanle2` |
| [M-009](https://trello.com/c/7Wn7YB3D/107-m-009-board-admin-insights-settings-labels-custom-fields-archive-export) | Board Admin — Insights, Settings, Labels, Custom Fields, Archive & Export (`MOD-13..20`) | `DevFlow-mobile` | Wave 3 (`purple`) | [P3](./plans/phase-03-board-views-and-task-detail.md) | `P1` | `L` | `M-007` | `@xuanle2` |
| [M-010](https://trello.com/c/RHLOPE07/108-m-010-task-detail-overview-etag-if-match-metadata-pickers-confirmations) | Task Detail — Overview (`ETag`/`If-Match`), Metadata Pickers & Confirmations (`SCR-17`, `MOD-21..23`, `MOD-28`) | `DevFlow-mobile` | Wave 3 (`purple`) | [P3](./plans/phase-03-board-views-and-task-detail.md) | `P0` | `L` | `M-001`, `M-002`, `M-007` | `@xuanle2` |
| [M-011](https://trello.com/c/lEoCXfrx/109-m-011-task-detail-checklists-dependency-links-s3-file-attachments) | Task Detail — Checklists, Dependency Links & S3 File Attachments (`SCR-18`, `MOD-24`, `MOD-26`) | `DevFlow-mobile` | Wave 3 (`purple`) | [P3](./plans/phase-03-board-views-and-task-detail.md) | `P1` | `L` | `M-002`, `M-010` | `@xuanle2` |
| [M-012](https://trello.com/c/1m3V3ebL/110-m-012-task-detail-comments-mentions-emoji-reactions-linked-pr-ci-checks) | Task Detail — Comments, Mentions, Emoji Reactions & Linked PR/CI Checks (`SCR-19..20`, `MOD-25`, `MOD-27`) | `DevFlow-mobile` | Wave 3 (`purple`) | [P3](./plans/phase-03-board-views-and-task-detail.md) | `P1` | `L` | `M-006` *(`MOD-05`)*, `M-010` | `@xuanle2` |
| [M-013](https://trello.com/c/8CrTt0QU/111-m-013-agile-backlog-lexorank-sprint-lifecycle-advanced-reports) | Agile Backlog (LexoRank), Sprint Lifecycle & Advanced Reports (`SCR-21..22`, `MOD-29..31`) | `DevFlow-mobile` | Wave 4 (`green`) | [P4](./plans/phase-04-agile-ai-workspace-and-account.md) | `P1` | `L` | `M-002`, `M-007` | `@xuanle2` |
| [M-014](https://trello.com/c/syi5WcYs/112-m-014-board-automation-rules-butler-lite-task-templates-recurring-tasks) | Board Automation Rules (Butler-lite), Task Templates & Recurring Tasks (`SCR-23`, `MOD-32..35`) | `DevFlow-mobile` | Wave 4 (`green`) | [P4](./plans/phase-04-agile-ai-workspace-and-account.md) | `P2` | `L` | `M-002`, `M-007` | `@xuanle2` |
| [M-015](https://trello.com/c/tFtNgKUT/113-m-015-cross-workspace-my-tasks-global-search) | Cross-Workspace My Tasks & Global Search (`SCR-24..25`, `MOD-36`) | `DevFlow-mobile` | Wave 4 (`green`) | [P4](./plans/phase-04-agile-ai-workspace-and-account.md) | `P1` | `M` | `M-001`, `M-002`, `M-010` | `@xuanle2` |
| [M-016](https://trello.com/c/8sT3H0e0/114-m-016-ai-streaming-chat-assistant-task-breakdown-proposals) | AI Streaming Chat Assistant & Task Breakdown Proposals (`SCR-26`, `MOD-37`, STOMP `/user/queue/chat`) | `DevFlow-mobile` | Wave 4 (`green`) | [P4](./plans/phase-04-agile-ai-workspace-and-account.md) | `P1` | `L` | `M-002`, `M-007` | `@xuanle2` |
| [M-017](https://trello.com/c/h9D8zxeJ/115-m-017-workspace-hub-members-invitations-github-webhook-outbox-ops) | Workspace Hub, Members/Invitations & GitHub Webhook/Outbox Ops (`SCR-27..30`, `MOD-38..40`) | `DevFlow-mobile` | Wave 4 (`green`) | [P4](./plans/phase-04-agile-ai-workspace-and-account.md) | `P1` | `L` | `M-001`, `M-002` | `@xuanle2` |
| [M-018](https://trello.com/c/ANT57Cgy/116-m-018-account-profile-pat-mcp-tokens-biometric-security-gdpr-deletion) | Account Profile, PAT/MCP Tokens, Biometric Security & GDPR Deletion (`SCR-31..33`, `MOD-41..43`) | `DevFlow-mobile` | Wave 4 (`green`) | [P4](./plans/phase-04-agile-ai-workspace-and-account.md) | `P1` | `M` | `M-001`, `M-003`, `M-017` | `@xuanle2` |
| [M-019](https://trello.com/c/1GbnKIxm/117-m-019-offline-cache-mutation-outbox-queue-rfc-7807-412-conflict-handling) | Offline Cache, Mutation Outbox Queue & RFC 7807 / 412 Conflict Handling (`SyncBanner`, `SCR-34..35`, `MOD-44`) | `DevFlow-mobile` | Wave 4 (`green`) | [P5](./plans/phase-05-offline-resilience-qa-and-release.md) | `P1` | `L` | `M-002`, `M-007`, `M-010` | `@xuanle2` |
| [M-020](https://trello.com/c/XtMo8BgJ/118-m-020-mobile-qa-dark-light-parity-security-audit-ci-pipeline-eas-build) | Mobile QA, Dark/Light Parity, Security Audit, CI Pipeline & EAS Build (`DS-02..04` QA, GitHub Actions, `eas.json`) | `DevFlow-mobile` | Wave 5 (`orange`) | [P5](./plans/phase-05-offline-resilience-qa-and-release.md) | `P1` | `M` | `M-001`..`M-019` | `@xuanle2` |

### 3.2. Checklist theo dõi tiến độ tổng (20/20 Ticket)

#### Giai đoạn 1 — [Design System & UI Shell](./plans/phase-01-design-system-and-ui-shell.md)
- [ ] **[M-001](https://trello.com/c/3dluVzy0/99-m-001-devflow-dawn-design-system-dark-light-theme-component-kit)** — DevFlow Dawn Design System, Dark/Light Theme & Component Kit (`feature/M-001-design-system-theme-kit`)
- [ ] **[M-002](https://trello.com/c/XHfsMpBL/100-m-002-4-tab-navigation-shell-api-etag-upload-client-stomp-realtime-i18n)** — 4-Tab Navigation Shell, API ETag/Upload Client, STOMP Realtime & i18n (`feature/M-002-nav-shell-api-stomp-i18n`)

#### Giai đoạn 2 — [Backend Prereqs, Auth & Hộp thư Triage](./plans/phase-02-auth-onboarding-and-inbox.md)
- [ ] **[M-003](https://trello.com/c/iOt0WEMg/101-m-003-backend-prereq-mobile-auth-pkce-push-device-tokens-profile-session-apis)** — [Backend Prereq] Mobile Auth PKCE, Push Device Tokens & Profile/Session APIs (`DevFlow` · `feature/M-003-mobile-backend-prereqs`)
- [ ] **[M-004](https://trello.com/c/8bBqFKzA/102-m-004-auth-flow-biometric-lock-login-register-email-verification)** — Auth Flow — Biometric Lock, Login, Register & Email Verification (`feature/M-004-auth-biometric-login-register`)
- [ ] **[M-005](https://trello.com/c/mxYuqiZs/103-m-005-auth-recovery-github-oauth-pkce-workspace-invitation-deep-links)** — Auth Recovery, GitHub OAuth PKCE & Workspace Invitation Deep-Links (`feature/M-005-auth-recovery-oauth-invites`)
- [ ] **[M-006](https://trello.com/c/ebtK4Nse/104-m-006-triage-inbox-cho-b%E1%BA%A1n-notification-center-push-dnd-preferences)** — Triage Inbox ("Cho bạn"), Notification Center & Push/DND Preferences (`feature/M-006-triage-inbox-notifications`)

#### Giai đoạn 3 — [Bảng công việc & Chi tiết Task](./plans/phase-03-board-views-and-task-detail.md)
- [ ] **[M-007](https://trello.com/c/4W4KzUxG/105-m-007-board-kanban-view-88vw-peek-filters-presets-quick-capture-columns)** — Board Kanban View (88vw Peek), Filters/Presets, Quick Capture & Columns (`feature/M-007-board-kanban-filters-columns`)
- [ ] **[M-008](https://trello.com/c/2KGByIPq/106-m-008-board-list-view-bulk-50-timeline-gantt-calendar-day-agenda)** — Board List View (Bulk 50), Timeline Gantt & Calendar Day Agenda (`feature/M-008-board-list-timeline-calendar`)
- [ ] **[M-009](https://trello.com/c/7Wn7YB3D/107-m-009-board-admin-insights-settings-labels-custom-fields-archive-export)** — Board Admin — Insights, Settings, Labels, Custom Fields, Archive & Export (`feature/M-009-board-admin-insights-export`)
- [ ] **[M-010](https://trello.com/c/RHLOPE07/108-m-010-task-detail-overview-etag-if-match-metadata-pickers-confirmations)** — Task Detail — Overview (`ETag`/`If-Match`), Metadata Pickers & Confirmations (`feature/M-010-task-detail-overview-pickers`)
- [ ] **[M-011](https://trello.com/c/lEoCXfrx/109-m-011-task-detail-checklists-dependency-links-s3-file-attachments)** — Task Detail — Checklists, Dependency Links & S3 File Attachments (`feature/M-011-task-detail-progress-links-files`)
- [ ] **[M-012](https://trello.com/c/1m3V3ebL/110-m-012-task-detail-comments-mentions-emoji-reactions-linked-pr-ci-checks)** — Task Detail — Comments, Mentions, Emoji Reactions & Linked PR/CI Checks (`feature/M-012-task-detail-comments-git-ci`)

#### Giai đoạn 4 — [Agile, Tìm kiếm, AI, Workspace & Tài khoản](./plans/phase-04-agile-ai-workspace-and-account.md)
- [ ] **[M-013](https://trello.com/c/8CrTt0QU/111-m-013-agile-backlog-lexorank-sprint-lifecycle-advanced-reports)** — Agile Backlog (LexoRank), Sprint Lifecycle & Advanced Reports (`feature/M-013-agile-backlog-sprints-reports`)
- [ ] **[M-014](https://trello.com/c/syi5WcYs/112-m-014-board-automation-rules-butler-lite-task-templates-recurring-tasks)** — Board Automation Rules (Butler-lite), Task Templates & Recurring Tasks (`feature/M-014-automation-templates-recurring`)
- [ ] **[M-015](https://trello.com/c/tFtNgKUT/113-m-015-cross-workspace-my-tasks-global-search)** — Cross-Workspace My Tasks & Global Search (`feature/M-015-my-tasks-global-search`)
- [ ] **[M-016](https://trello.com/c/8sT3H0e0/114-m-016-ai-streaming-chat-assistant-task-breakdown-proposals)** — AI Streaming Chat Assistant & Task Breakdown Proposals (`feature/M-016-ai-streaming-chat-breakdown`)
- [ ] **[M-017](https://trello.com/c/h9D8zxeJ/115-m-017-workspace-hub-members-invitations-github-webhook-outbox-ops)** — Workspace Hub, Members/Invitations & GitHub Webhook/Outbox Ops (`feature/M-017-workspace-hub-members-gitops`)
- [ ] **[M-018](https://trello.com/c/ANT57Cgy/116-m-018-account-profile-pat-mcp-tokens-biometric-security-gdpr-deletion)** — Account Profile, PAT/MCP Tokens, Biometric Security & GDPR Deletion (`feature/M-018-account-pat-mcp-security-gdpr`)

#### Giai đoạn 5 — [Offline-First, RFC 7807, QA & Phát hành EAS](./plans/phase-05-offline-resilience-qa-and-release.md)
- [x] **[M-019](https://trello.com/c/1GbnKIxm/117-m-019-offline-cache-mutation-outbox-queue-rfc-7807-412-conflict-handling)** — Offline Cache, Mutation Outbox Queue & RFC 7807 / 412 Conflict Handling (`feature/M-019-offline-outbox-rfc7807-conflict`)
- [ ] **[M-020](https://trello.com/c/XtMo8BgJ/118-m-020-mobile-qa-dark-light-parity-security-audit-ci-pipeline-eas-build)** — Mobile QA, Dark/Light Parity, Security Audit, CI Pipeline & EAS Build (`feature/M-020-mobile-qa-ci-eas-release`)

---

## 4. Sơ đồ phụ thuộc (Dependency Graph & Critical Path)

```mermaid
flowchart TD
    subgraph P1["Giai đoạn 1: Design System & UI Shell"]
        M001["M-001: DevFlow Dawn DS & Kit"]
        M002["M-002: 4-Tab Shell, ETag, STOMP & i18n"]
        M001 --> M002
    end

    subgraph P2["Giai đoạn 2: Backend Prereqs, Auth & Inbox"]
        M003["M-003: Backend Prereqs (Repo DevFlow)"]
        M004["M-004: Biometric, Login, Register, Verify"]
        M005["M-005: Recovery, GitHub PKCE, Invites"]
        M006["M-006: Triage Inbox, Notif Center & Push/DND"]
        M002 --> M004
        M003 -. "Turnstile WebView" .-> M004
        M004 --> M005
        M003 --> M005
        M002 --> M006
        M003 --> M006
    end

    subgraph P3["Giai đoạn 3: Board Views & Task Detail"]
        M007["M-007: Kanban 88vw, Filters & Columns"]
        M008["M-008: List Bulk 50, Gantt & Calendar"]
        M009["M-009: Board Admin, Archive & Export"]
        M010["M-010: Task Overview (ETag) & Pickers"]
        M011["M-011: Checklists, Links & S3 Files"]
        M012["M-012: Comments, Reactions & PR/CI"]
        M002 --> M007
        M007 --> M008
        M007 --> M009
        M007 --> M010
        M010 --> M011
        M010 --> M012
        M006 -. "MOD-05 CI AI Summary" .-> M012
    end

    subgraph P4["Giai đoạn 4: Agile, Search, AI, Workspace & Account"]
        M013["M-013: Backlog, Sprints & Reports"]
        M014["M-014: Automation, Templates & Recurring"]
        M015["M-015: My Tasks & Global Search"]
        M016["M-016: AI Streaming Chat & Breakdown"]
        M017["M-017: Workspace Hub, Members & GitOps"]
        M018["M-018: Account, PAT/MCP, Security & GDPR"]
        M007 --> M013
        M007 --> M014
        M010 --> M015
        M007 --> M016
        M002 --> M017
        M017 --> M018
        M003 --> M018
    end

    subgraph P5["Giai đoạn 5: Offline, QA & EAS Release"]
        M019["M-019: Offline Cache, Outbox & 412 Conflict"]
        M020["M-020: QA, Dark/Light Parity, CI & EAS Build"]
        M002 --> M019
        M007 --> M019
        M010 --> M019
        M005 --> M020
        M008 --> M020
        M009 --> M020
        M011 --> M020
        M012 --> M020
        M013 --> M020
        M014 --> M020
        M015 --> M020
        M016 --> M020
        M018 --> M020
        M019 --> M020
    end
```

### Đường găng (Critical Path) & Làn chạy song song

- **Đường găng chính (Mobile Core):** `M-001` -> `M-002` -> `M-007` -> `M-010` -> `M-019` -> `M-020`.
- **Đường găng phụ (Backend Prereq -> Auth/Push/Account):** `M-003` -> `M-005` / `M-006` / `M-018` -> `M-020`.
- **Gợi ý tối ưu nhịp độ:**
  - `M-003` trên repo `DevFlow` có thể khởi động **song song ngay từ Giai đoạn 1** trong lúc dựng `M-001`/`M-002` để khi sang Giai đoạn 2 không phải chờ endpoint PKCE/Push/Profile.
  - Sau khi hoàn thành `M-002`, nhánh Workspace (`M-017`) không phụ thuộc vào Kanban (`M-007`) nên có thể ghép linh hoạt hoặc làm UI-First trước.
  - Sau khi hoàn thành `M-007` và `M-010`, các nhóm `M-008`/`M-009`, `M-011`/`M-012` và `M-013`/`M-014`/`M-015`/`M-016` hoàn toàn độc lập về màn hình.

---

## 5. Phối hợp Backend & Các điểm thống nhất thiết kế từ Figma

### 5.1. Tổng hợp các điểm cần phối hợp Backend

| Ticket | Hạng mục / Khoảng trống Backend | Thực trạng trên `DevFlow` Backend | Phương án xử lý & Phối hợp |
|---|---|---|---|
| **`M-003`** *(Repo `DevFlow`)* | **GitHub OAuth Native PKCE** (`SCR-07`) | `GitHubOAuthController` đang dùng `HttpOnly` cookie (`devflow_oauth_binding`, `SameSite=Strict` `devflow_oauth_handoff`) và redirect cứng về `FRONTEND_BASE_URL` SPA. | Bổ sung luồng PKCE S256 + custom-scheme redirect `devflow://oauth/github/callback` + mã trao đổi 1 lần hết hạn ngắn, giữ nguyên rule `GITHUB_ACCOUNT_LINK_REQUIRED`. |
| **`M-003`** *(Repo `DevFlow`)* | **Push Notifications & Quiet Hours DND** (`SCR-11`) | Mới có in-app DB + STOMP + email SMTP/digest; chưa có đăng ký token thiết bị và adapter gửi Expo Push/FCM/APNs. | Tạo Flyway migration (`V<max+1>__*.sql`) cho `notification_device_tokens`, API `POST/DELETE /api/v1/notifications/devices`, mở rộng `GET/PUT /api/v1/notifications/preferences` cho Quiet Hours + critical bypass, cấu hình Resilience4j timeout/retry/circuit-breaker. |
| **`M-003`** *(Repo `DevFlow`)* | **Profile, Change Password & Active Sessions** (`SCR-33`, `MOD-42`) | Mới có `GET /api/v1/auth/me` và `DELETE /api/v1/auth/me`; chưa có sửa hồ sơ, đổi mật khẩu và quản lý phiên (gắn backlog `T-072`). | Bổ sung `PATCH /api/v1/auth/me`, `POST /api/v1/auth/change-password` (thu hồi refresh tokens khác) và `GET/DELETE /api/v1/auth/me/sessions` bám sát thiết kế `T-072`. |
| **`M-003`** *(Repo `DevFlow`)* | **STOMP `Origin` & Mobile Turnstile** (`MOD-02`) | `WebSocketConfig` siết `allowedOrigins` dạng `http`/`https`; `POST /register` và `/forgot-password` bắt buộc `turnstileToken` (`/login` cũng bắt buộc khi `TURNSTILE_ENABLED=true`). | Xác minh handshake STOMP khi native client không gửi hoặc gửi custom `Origin`; xác nhận `TurnstileVerifier` chấp nhận token từ Cloudflare Turnstile WebView mobile. |
| **`M-006`** | **Triage Inbox (`GET /triage/inbox`) & Xóa thông báo** (`SCR-09`, `SCR-10`) | Chưa có composite endpoint `GET /triage/inbox` và chưa có `DELETE /api/v1/notifications/{id}`. | Mobile fan-out song song qua repository layer (`notifications`, `tasks/me`, `gitci/failures/clusters`, `notifications/digest/preview`) để dễ hoán đổi sang composite API về sau. Vuốt `Tạm ẩn` dùng `POST /notifications/mute` (`MOD-06`); hành động `Xoá` gọi `PATCH /{id}/read` + ẩn cục bộ cho đến khi backend thêm `DELETE`. |
| **`M-015`** | **Endpoint My Tasks & Bộ lọc `blockedOnly`** (`SCR-24`) | Endpoint thật là `GET /api/v1/tasks/me` (khác mock Figma `/api/v1/my-tasks`); cần kiểm tra tham số `blockedOnly=true`. | Gọi đúng `GET /api/v1/tasks/me`; nếu backend chưa nhận query param `blockedOnly`, bổ sung 1 filter nhẹ ở `board-impl` (hoặc fallback lọc theo cờ `blocked` trả về kèm ghi chú phân trang). |
| **`M-017`** | **Workspace Update/Delete (`T-064`) & GitHub Repo Ops** (`SCR-29`, `MOD-38`) | `PATCH/DELETE /api/v1/auth/workspaces/{wsId}` nằm trong backlog `T-064`; cần xác minh thêm endpoint test/disconnect repo trên `gitci`. | Kiểm tra khả dụng API trước khi mở nút; nếu backend `T-064` chưa merge thì disable rõ ràng kèm badge trạng thái (không gây 404). Bắt buộc áp dụng guard `callbackUrl === null` trên `SCR-29`. |
| **`M-014` & `M-016`** *(Lưu ý đã kiểm chứng)* | **Execution Log Path & AI Chat Ephemeral** (`SCR-23`, `SCR-26`) | `BoardAutomationController` phục vụ log ở đường dẫn cấp board `GET /api/v1/boards/{boardId}/automation-rules/executions`; STOMP `/app/chat` -> `/user/queue/chat` không có REST lưu lịch sử. | `M-014` gọi đúng endpoint cấp board (lọc rule theo query/client nếu cần). `M-016` lưu transcript phiên hiện tại trong Zustand store cục bộ, có nút Reset và tự dọn khi đổi workspace hoặc đăng xuất. |

### 5.2. Các điểm thống nhất thiết kế từ Figma (`DevFlow Dawn`)

1. **Vị trí Board Sub-Nav (`Điều hướng phụ`):**
   - *Mâu thuẫn trên Figma:* Ở `PG-05` (`SCR-12..15`), thanh `Điều hướng phụ` (`Bảng / Kế hoạch / Báo cáo / Tự động hóa`) nằm phía dưới, còn ở `PG-07` (`SCR-21..23`) lại là dải nằm phía trên.
   - *Quyết định thống nhất (`M-002`):* Chuẩn hóa thành **1 component `BoardSubNav` dùng chung đặt cố định ngay dưới `TopAppBar` (top segmented strip)** cho toàn bộ `SCR-12..15` và `SCR-21..23`. Cách đặt này tránh chồng chéo cử chỉ với `BottomTabBar`, giữ cố định tầm mắt khi chuyển view và đơn giản hóa cấu trúc Expo Router.
2. **Emoji Reactions trên bình luận `SCR-19` (đồng bộ PR #91):**
   - *Thiếu sót trên Figma:* Màn hình `SCR-19` được thiết kế trước khi backend/web merge PR #91 (`POST /tasks/{taskId}/comments/{cid}/reactions`, `DELETE .../reactions/{emoji}`).
   - *Quyết định thống nhất (`M-012`):* Bổ sung dải reaction pills (emoji + số đếm, highlight theo token `brand/primary` khi user đã thả) cùng nút `+` mở bộ chọn emoji gọn ngay dưới mỗi bình luận, hỗ trợ optimistic toggle và đồng bộ realtime STOMP.
3. **Đồng nhất hạn mức tệp đính kèm (`10 MB` / `20 tệp` / `250 MiB`):**
   - *Mâu thuẫn mock copy:* Figma có nơi hiển thị giới hạn `10 MB` (lỗi `413` trên `SCR-35`) và nơi hiển thị hạn mức `250 MiB` (`SCR-18`).
   - *Quyết định thống nhất (`M-011`, `M-019`):* Áp dụng minh bạch cả 3 ngưỡng và validate phía client trước khi gọi `POST .../attachments/presign`: **tối đa 10 MB / tệp**, **tối đa 20 tệp / thẻ**, và **tối đa 250 MiB tổng hạn mức**; hiển thị rõ dung lượng đã dùng trên `SCR-18` và map đúng mã `413` trên `SCR-35`.
4. **Đồng nhất khung giờ im lặng DND (`08:00` vs `07:00`):**
   - *Mâu thuẫn mock copy:* `SCR-10` và `SCR-27` hiển thị giờ kết thúc Quiet Hours khác nhau (`08:00` và `07:00`).
   - *Quyết định thống nhất (`M-006`, `M-017`):* Không hardcode khung giờ DND ở bất kỳ màn hình nào. Mọi badge/nhãn trên `SCR-10`, `SCR-11`, `SCR-27` phải đọc trực tiếp từ cache `GET /api/v1/notifications/preferences` (giá trị mặc định thống nhất `22:00 – 07:00` khi người dùng chưa tùy chỉnh).

---

## 6. Quy trình làm việc cho từng Ticket (`M-001`..`M-020`)

Mỗi ticket thực thi khép kín theo 7 bước sau (tuân thủ `AGENTS.md`, `.agents/rules/git-workflow.md`, `.agents/skills/mobile-dev/SKILL.md` và `.agents/skills/devflow-apply/SKILL.md`):

```text
[1. Trello] -> [2. Branch] -> [3. OpenSpec] -> [4. UI-First] -> [5. API & Tests] -> [6. Gates] -> [7. PR & Archive]
```

1. **Trello — Nhận việc & Kiểm tra phụ thuộc:**
   - Lọc ticket trong cột `Backlog`: `node .agents/skills/trello-management/scripts/trello.js list-cards 6aa2a6f3ec35f4c26d96df17 --member xuanle2`.
   - Đối chiếu `Dependencies` trong Mục 3 và checklist chi tiết trong `./plans/phase-0X-*.md`, sau đó di chuyển thẻ sang `In Progress`.
2. **Git Branch — Tạo nhánh chuẩn:**
   - Trên `DevFlow-mobile`: `git fetch origin && git switch -c feature/M-<id>-<slug> origin/main` *(hoặc `origin/develop` khi nhánh tích hợp được tạo)*. Tuyệt đối không commit trực tiếp lên `main`.
   - Riêng `M-003` (trên repo `DevFlow`): `git fetch origin && git switch -c feature/M-003-mobile-backend-prereqs origin/develop`.
3. **OpenSpec — Chốt hợp đồng trước khi code:**
   - Chạy `/openspec-propose` với tên change `m-<id>-<slug>` (ví dụ `m-001-design-system-theme-kit`).
   - Rà soát `proposal.md`, delta specs, `design.md` (chốt Expo Router routes, REST/STOMP contracts, `If-Match`/ETag, Query keys, Zustand stores, Figma node-ids) và `tasks.md`.
4. **Thực thi Nhịp 1 (UI-First):**
   - Dựng component tái sử dụng trong `src/components/`, giữ file route trong `src/app/` gọn mỏng.
   - Kiểm tra cả **Dark** và **Daylight Light** (`DevFlow Dawn`), Safe Area insets, keyboard avoidance và trạng thái loading/empty/error.
5. **Thực thi Nhịp 2 (API, Realtime & Tests):**
   - Triển khai tuần tự từng task qua `/devflow-apply` (`openspec-apply-change`): nối `apiClient` (có `AbortSignal` & `If-Match`/`ETag`), TanStack Query, Zustand, STOMP realtime, xử lý RFC 7807 `ProblemDetail` theo `ApiError.code`.
   - Viết unit/component tests (Jest + RNTL) cho parser, store, hook và luồng UI cốt lõi trước khi tick task `- [x]`.
6. **Cổng kiểm định (Verification Gates — Bắt buộc xanh 100% trước PR):**
   - **Trên `DevFlow-mobile` (`M-001`, `M-002`, `M-004`..`M-020`):**
     ```powershell
     npm run typecheck
     npm run lint
     npm test
     npx expo export --platform android --output-dir .expo/export-check
     npx expo export --platform web --output-dir .expo/export-check
     Remove-Item -Recurse -Force .expo/export-check
     openspec validate m-<id>-<slug>
     ```
     Kèm kiểm thử trực tiếp trên Expo Go / Android Emulator đối chiếu backend thật ở cả 2 theme Dark & Light.
   - **Trên `DevFlow` backend (`M-003`):**
     ```powershell
     cd backend
     ./gradlew check
     ./gradlew :verifyModuleBoundaries
     ```
     Kèm `openspec validate` và kiểm tra bảo mật (PKCE/state, rate-limit, Turnstile, IDOR, không log token/PII).
7. **Pull Request, Cập nhật tiến độ & Archive:**
   - Commit theo Conventional Commits (`feat(board): implement 88vw kanban view`, footer `Refs #M-XXX`), mở PR với tiêu đề `[M-XXX] <Tóm tắt ngắn>` (chiến lược **Squash and Merge**; `M-003` bắt buộc dùng `--base develop`).
   - Sau khi merge: đánh dấu checklist trên thẻ Trello và chuyển sang `Done`, tick `- [x]` trong file Master Plan này và file `./plans/phase-0X-*.md` tương ứng, rồi chạy `/openspec-archive-change`.
