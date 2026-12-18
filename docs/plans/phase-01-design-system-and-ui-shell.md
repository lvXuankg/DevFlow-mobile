[← Quay lại Master Plan](../IMPLEMENTATION_PLAN.md) | [Giai đoạn 2: Backend Prereqs, Auth & Hộp thư →](./phase-02-auth-onboarding-and-inbox.md)

# Giai đoạn 1: Design System (DevFlow Dawn) & UI Navigation Shell (`M-001`, `M-002`)

> **Trọng tâm:** Xây dựng nền móng **UI-First** khớp 100% thiết kế Figma **DevFlow Dawn** (`kFW8USUMieMkrjsyhRy3m8`, Dark-first + Daylight Light), hoàn thiện bộ component tái sử dụng, khung điều hướng 4-Tab Expo Router, tầng mạng mở rộng (`If-Match`/`ETag` + Presigned S3 Upload), STOMP Realtime client và i18n VI/EN trước khi triển khai các luồng nghiệp vụ.

---

## 1. Mục tiêu giai đoạn & Điều kiện tiên quyết

### 1.1 Mục tiêu giai đoạn
1. **Chuẩn hóa nền tảng mã nguồn & kiểm thử:** Commit toàn bộ scaffold bootstrap hiện có trong `DevFlow-mobile` lên nhánh `main`, đồng thời thiết lập bộ kiểm thử unit/component (Jest + React Native Testing Library) và cấu hình ESLint.
2. **Hiện thực hóa DevFlow Dawn Design System (`PG-02`):** Đưa đầy đủ 20 semantic color tokens (Dark + Daylight Light), 3 họ font (`Plus Jakarta Sans`, `Inter`, `JetBrains Mono`), 52 biểu tượng đa nền tảng, 6 nhóm Atom, 10 Molecule và 3 tranh minh họa vector Dawn vào codebase.
3. **Hoàn thiện App Shell & Hạ tầng giao tiếp (`PG-01`):** Chuyển từ starter 2-tab sang 4-tab chuẩn (`Hộp thư`, `Bảng việc`, `Việc của tôi`, `Không gian`), chuẩn hóa deep link `devflow://`, nâng cấp `api-client.ts` hỗ trợ optimistic locking (`ETag`/`If-Match`) và S3 presigned upload, xây dựng STOMP client dùng chung cho `/ws` và hệ thống đa ngôn ngữ i18n (VI mặc định, EN tùy chọn).

### 1.2 Đối chiếu Baseline hiện có trong `DevFlow-mobile` vs. Phần cần xây dựng

| Hạng mục | Đã có sẵn trong baseline `DevFlow-mobile` | Cần xây dựng mới / nâng cấp trong Giai đoạn 1 |
|---|---|---|
| **Git & CI/Test Harness** | Nhánh `main` (`ec6e21e Initial commit`); toàn bộ scaffold bootstrap đang ở trạng thái untracked/uncommitted. Có script `typecheck` và `lint` trong `package.json`. | Commit chuẩn hóa bootstrap ban đầu (`M-001`); cài đặt `jest-expo`, `@testing-library/react-native`, `@testing-library/jest-native`, cấu hình ESLint chuẩn Expo/RN và viết smoke test cho design kit & API/STOMP client. |
| **Stack & Styling** | Expo SDK `~58.1.3`, React `19.3.0`, RN `0.88.2`, Expo Router `~58.1.0` (`typedRoutes`, `reactCompiler`, scheme `devflow`), NativeWind `5.0.0-rc.2` + Tailwind CSS `4.3.5` + `lightningcss@1.30.1` pinned, `src/lib/cn.ts`. `src/global.css` mới chỉ có 8 biến màu xanh mặc định (`#2563eb`). | Thay thế hoàn toàn token tạm trong `src/global.css` bằng 20 semantic tokens **DevFlow Dawn** cho cả Dark & Daylight Light; thêm typography/spacing/radius/elevation tokens; tích hợp `expo-font` với 3 họ font chuẩn; giữ nguyên pin `lightningcss@1.30.1`. |
| **Theme Management** | `src/app/_layout.tsx` mới đọc `useColorScheme()` trực tiếp từ hệ thống (chưa có lựa chọn lưu cứng `System` / `Light` / `Dark`). | Tạo `src/stores/theme-store.ts` persist lựa chọn `system \| light \| dark`, đồng bộ NativeWind `colorScheme` + React Navigation `ThemeProvider` + `expo-status-bar` + `expo-system-ui` background color. |
| **Icons, Atoms, Molecules & Artwork** | Mới có duy nhất `src/components/status-badge.tsx` và `expo-symbols` (chỉ chạy iOS) + PNG tab icons mặc định. | Xây dựng bộ 52 icon cross-platform (`lucide-react-native` + `react-native-svg`), 6 Atom sets, 10 Molecule components, `Artwork / DevFlow Dawn` và 3 vector Dawn illustrations. |
| **Navigation Shell & Deep Links** | `src/app/(tabs)/_layout.tsx` mới có 2 tab thử nghiệm (`Trang chủ` `index.tsx`, `Tài khoản` `account.tsx`); chưa có route group `(auth)` và chưa có route guard. | Chuyển sang cấu trúc route group `(auth)` + `(tabs)` với 4 tab theo `BottomTabBar` (`inbox`, `board`, `my-tasks`, `workspace`), route guard theo `useAuthStore`, thống nhất vị trí Board Sub-Nav và cấu hình deep links `devflow://`. |
| **API Client & Error Handling** | `src/lib/api-client.ts` đã có timeout 10s, Bearer token, single-flight 401 refresh (`POST /api/v1/auth/refresh`), 5 hàm `authApi`; `src/lib/problem-detail.ts` đã parse RFC 7807 `ProblemDetail` + `ApiError`. | Mở rộng `apiRequest` hỗ trợ custom headers (`If-Match`, `Idempotency-Key`), đọc & trả về response header `ETag` (`"task-<uuid>-v<n>"`, `"comment-<uuid>-v<n>"`), chuẩn hóa mã lỗi HTTP `412`/`428`, và bổ sung `uploadToPresignedUrl()` (PUT trực tiếp lên S3 kèm `requiredHeaders` & tiến độ). |
| **Realtime & i18n** | Chưa có STOMP WebSocket client; toàn bộ chuỗi UI đang hardcode tiếng Việt. | Tích hợp `@stomp/stompjs` trong `src/lib/stomp-client.ts` kết nối `/ws` (Bearer JWT, heartbeat 10s/10s, auto-reconnect theo JWT refresh & `AppState` foreground), cùng hạ tầng i18n (`vi` mặc định, `en` đầy đủ key) trong `src/i18n/`. |

### 1.3 Điều kiện tiên quyết
- Node.js LTS, npm, Android Emulator / Expo Go (hoặc iOS Simulator) hoạt động ổn định tại `D:\project-tren-truong\DevFlow-mobile`.
- Backend `DevFlow` chạy cục bộ ở `http://localhost:8080` (hoặc `http://10.0.2.2:8080` cho Android Emulator) để kiểm thử kết nối `GET /api/v1/auth/health` và STOMP `/ws`.
- Trước khi code `M-001`, trích xuất giá trị mã màu hex chính xác của 20 semantic tokens Dark & Light từ Figma `DS-01` (`node-id=17-855`) qua Figma MCP `get_variable_defs` để tránh sai lệch sắc độ.

---

## 2. Bảng tổng quan Ticket

| Mã Ticket | Tên Ticket & Link Trello | Phạm vi Figma (Clickable Node IDs) | Priority | Effort | Owner | Dependencies |
|---|---|---|---|---|---|---|
| **M-001** | [M-001: DevFlow Dawn Design System, Dark/Light Theme & Component Kit](https://trello.com/c/3dluVzy0/99-m-001-devflow-dawn-design-system-dark-light-theme-component-kit) | `PG-02` ([8-2](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=8-2)): `DS-01` ([17-855](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-855)), `_Library` 52 Icons ([16-1114](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=16-1114)), 6 Atom Sets ([16-1316](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=16-1316)), 10 Molecules ([17-331](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-331)), Dawn Artwork & 3 Illustrations ([60-3811](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=60-3811), [76-1646](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=76-1646), [76-1673](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=76-1673), [76-1703](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=76-1703)), Daylight Refs `DS-02..04` ([52-1512](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-1512), [77-1633](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1633), [84-2051](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=84-2051)) | **P0** | **L** | `@xuanle2` | — *(Foundation; commit bootstrap ban đầu)* |
| **M-002** | [M-002: 4-Tab Navigation Shell, API ETag/Upload Client, STOMP Realtime & i18n](https://trello.com/c/XHfsMpBL/100-m-002-4-tab-navigation-shell-api-etag-upload-client-stomp-realtime-i18n) | `PG-01` ([0-1](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=0-1)): `COV-01` ([18-101](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=18-101)), `MAP-01` ([18-309](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=18-309)), `BottomTabBar` ([17-531](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-531)), `TopAppBar` ([17-410](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-410)), `SyncBanner` ([17-824](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-824)) | **P0** | **L** | `@xuanle2` | `M-001` |

---

## 3. Checklist chi tiết từng Ticket

### Ticket `M-001`: DevFlow Dawn Design System, Dark/Light Theme & Component Kit
- **Trello:** [M-001](https://trello.com/c/3dluVzy0/99-m-001-devflow-dawn-design-system-dark-light-theme-component-kit) | **Repo:** `DevFlow-mobile` | **Branch:** `feature/M-001-design-system-theme-kit` | **OpenSpec:** `m-001-design-system-theme-kit`

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [x] **Bootstrap Git Commit:** Rà soát `.gitignore`, loại trừ file bí mật cục bộ (`.env`, `.env.trello`), commit sạch toàn bộ scaffold khởi tạo ban đầu lên `main` trước khi tách nhánh `feature/M-001-design-system-theme-kit`.
- [x] **20 Semantic Color Tokens (`DS-01` [17-855](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-855), Color Set [17-900](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-900)):** Định nghĩa biến CSS trong `src/global.css` và token TypeScript trong `src/theme/tokens.ts` cho cả **Dark (`Tối` [17-903](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-903))** và **Daylight Light (`Sáng` [17-966](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-966))**:
  - Surfaces (5): `bg/canvas`, `bg/surface`, `bg/surface-elevated`, `bg/surface-column`, `bg/surface-interactive`.
  - Borders (2): `border/subtle`, `border/strong`.
  - Text (3): `text/primary`, `text/secondary`, `text/muted`.
  - Brand (3): `brand/primary`, `brand/violet`, `brand/cyan`.
  - Workflow Status (4): `status/todo`, `status/in-progress`, `status/in-review`, `status/done`.
  - Semantic Feedback (3): `semantic/success-fg`, `semantic/warning-fg`, `semantic/danger-fg`.
  - Label Palette Samples: `#6366F1`, `#38BDF8`, `#FB7185`, `#34D399` (và bộ màu nhãn mở rộng cho `MOD-17`).
- [x] **Typography Scale ([17-1030](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-1030)):** Cài và tải qua `expo-font` (`@expo-google-fonts/plus-jakarta-sans`, `@expo-google-fonts/inter`, `@expo-google-fonts/jetbrains-mono`), giữ `SplashScreen` đến khi font sẵn sàng:
  - Headings (`Plus Jakarta Sans`): ExtraBold `24/32`, Bold `20/28`, Bold `17/24`.
  - UI & Body (`Inter`): SemiBold `14/20`, Regular `14/20`, Medium `13/18`, SemiBold `12/16`, SemiBold `11/14`.
  - Code / Task Keys / Git SHAs (`JetBrains Mono`): Bold `11/16`, Regular `12/18`.
  - Xây dựng primitive `src/components/ui/text.tsx` hỗ trợ `variant` chuẩn hóa (đảm bảo hiển thị dấu tiếng Việt đầy đủ, không vỡ font trên Android/iOS).
- [x] **Spacing, Radius & Elevation Tokens:**
  - Spacing ([17-1063](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-1063)): `xs: 4`, `sm: 8`, `md: 12`, `lg: 16`, `2xl: 24`, `3xl: 32`.
  - Border Radius ([17-1083](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-1083)): `micro: 6`, `sm: 8`, `md: 12`, `lg: 16`, `xl: 24`, `full: 9999`.
  - Elevation / Shadows ([17-1102](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-1102)): 4 tầng tương thích iOS `shadow*` + Android `elevation` (`card` / `Thẻ việc`, `floating` / `Thanh nổi`, `sheet` / `Bảng tùy chọn`, `accent` / `Điểm nhấn`).
- [x] **52 Cross-Platform Icons (`_Library` [16-1114](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=16-1114)):** Cài `lucide-react-native` + `react-native-svg`, tạo wrapper typed `src/components/ui/icon.tsx` (`IconName` union type) ánh xạ đủ 52 biểu tượng:
  - Navigation & Views: `Inbox`, `Bell`, `Kanban`, `List`, `Timeline`, `Calendar`, `CheckSquare`, `LayoutGrid`.
  - Actions & Chevrons: `Search`, `Filter`, `Plus`, `X`, `Check`, `ChevronDown`, `ChevronRight`, `ChevronLeft`, `ArrowRight`, `MoreHorizontal`, `Refresh`, `Trash`, `Archive`, `Copy`, `Download`, `ExternalLink`, `RotateCcw`.
  - AI, Git & CI: `Sparkles`, `GitBranch`, `GitCommit`, `GitPullRequest`, `GitMerge`, `GitHub`, `Zap`, `BarChart`.
  - Status & Metadata: `AlertTriangle`, `CheckCircle`, `AlertCircle`, `Ban`, `Clock`, `Tag`, `Paperclip`, `MessageSquare`, `Send`, `WifiOff`, `Users`, `Settings`.
  - Auth & Security: `Eye`, `EyeOff`, `Lock`, `ShieldCheck`, `Key`, `ScanFace`, `Moon`.
- [x] **6 Atom Component Sets (`_Library` [16-1316](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=16-1316)):**
  - `src/components/ui/brand-mark.tsx` — `BrandMark` ([16-1336](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=16-1336)): 3 kích thước `sm` (32), `md` (36), `lg` (48).
  - `src/components/ui/avatar.tsx` — `Avatar` ([16-1369](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=16-1369)): 4 size (`xs` 20, `sm` 24, `md` 32, `lg` 44) × 4 màu fallback (`indigo`, `sky`, `violet`, `emerald`) + tải ảnh qua `expo-image` với initials fallback.
  - `src/components/ui/badge.tsx` — `Badge` ([16-1479](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=16-1479)): 7 tone (`neutral`, `brand`, `violet`, `info`, `success`, `warning`, `danger`) × 2 size (`sm` 22, `md` 26); thay thế/tái cấu trúc `status-badge.tsx`.
  - `src/components/ui/button.tsx` — `Button` ([16-1587](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=16-1587)): 4 variant (`primary`, `secondary`, `ghost`, `danger`) × 3 size (`sm` 34, `md` 42, `lg` 48) + trạng thái `loading`, `disabled`, `leftIcon`/`rightIcon`, haptics nhẹ.
  - `src/components/ui/input-field.tsx` — `InputField` ([16-1632](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=16-1632)): 4 trạng thái (`default`, `focused`, `error`, `disabled`) + label, helper text, inline error message, toggle hiện/ẩn mật khẩu (`Eye`/`EyeOff`).
  - `src/components/ui/toggle-switch.tsx` — `ToggleSwitch` ([16-1637](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=16-1637)): `off` / `on` kích thước `46×26` có chuyển động Reanimated mượt và `accessibilityRole="switch"`.
- [x] **10 Molecule Components (`_Library` [17-331](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-331)):**
  - `src/components/molecules/app-status-bar.tsx` — `StatusBar` ([17-333](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-333)): cấu hình đồng bộ theme & safe-area top.
  - `src/components/molecules/top-app-bar.tsx` — `TopAppBar` ([17-410](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-410)): 3 biến thể `board` (chọn bảng + tìm kiếm/lọc + nút `⋯`), `subpage` (nút quay lại + tiêu đề + hành động), `triage` (tiêu đề + chuông thông báo badge + tìm kiếm/AI).
  - `src/components/molecules/bottom-tab-bar.tsx` — `BottomTabBar` ([17-531](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-531)): 4 trạng thái active (`Hộp thư`, `Bảng việc`, `Việc của tôi`, `Không gian`) + badge chưa đọc + safe-area bottom inset.
  - `src/components/molecules/task-card.tsx` — `TaskCard` ([17-770](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-770)): 3 mức ưu tiên (`normal`, `high`, `urgent`), task key `JetBrains Mono`, nhãn màu, avatar, hạn chót, badge PR/CI & cảnh báo trễ hạn.
  - `src/components/molecules/task-list-row.tsx` — `TaskListRow` ([17-771](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-771)): dòng rút gọn dùng cho List view, Calendar agenda và My Tasks.
  - `src/components/molecules/notification-card.tsx` — `NotificationCard` ([17-794](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-794)): hiển thị icon theo loại sự kiện (`@mention`, CI fail, deadline risk, PR, comment), chấm chưa đọc, nội dung plain-text, timestamp tương đối.
  - `src/components/molecules/sync-banner.tsx` — `SyncBanner` ([17-824](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-824)): 3 trạng thái `online` (ẩn/nhẹ), `offline` (hổ phách + số mục chờ đồng bộ), `error` (đỏ + nút thử lại).
  - `src/components/molecules/undo-toast.tsx` — `UndoToast` ([17-825](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-825)): thanh nổi có đếm ngược & nút `Hoàn tác` (dùng khi chuyển cột/lưu trữ thẻ).
  - `src/components/molecules/bottom-sheet-shell.tsx` — `BottomSheetShell` ([17-831](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-831)): khung bottom sheet thống nhất (drag handle, header, scrollable body, sticky footer, keyboard avoidance).
  - `src/components/molecules/modal-dialog-shell.tsx` — `ModalDialogShell` ([17-839](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-839)): khung dialog giữa màn hình cho cảnh báo, xác nhận xóa, bot challenge, 429/412.
- [x] **Artwork & 3 Dawn Vector Illustrations (`react-native-svg`):**
  - `src/components/illustrations/dawn-hero-artwork.tsx` — `Artwork / DevFlow Dawn` ([60-3811](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=60-3811)) cho màn hình Auth/Splash/Workspace banner.
  - `src/components/illustrations/dawn-email-sent.tsx` — `Dawn / Thư đã gửi` ([76-1646](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=76-1646)) cho `SCR-04`.
  - `src/components/illustrations/dawn-first-board.tsx` — `Dawn / Bảng đầu tiên` ([76-1673](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=76-1673)) cho `SCR-16`.
  - `src/components/illustrations/dawn-offline.tsx` — `Dawn / Mất kết nối` ([76-1703](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=76-1703)) cho `SCR-16` offline & `SCR-34`.
- [x] **Dev-only Design Kit Preview Screen & Daylight Parity Check:** Tạo màn hình xem trước nội bộ (`__DEV__` only, ví dụ `src/app/_dev-kit.tsx`) trưng bày toàn bộ 20 token, typography, 52 icons, 6 atoms, 10 molecules và 3 illustrations để đối chiếu trực quan cả Dark và Daylight Light theo 12 màn hình tham chiếu trong `DS-02` ([52-1512](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=52-1512)), `DS-03` ([77-1633](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1633)), `DS-04` ([84-2051](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=84-2051)) (`SCR-02` [77-1634](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1634), `SCR-09` [77-1709](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1709), `SCR-12` [77-1798](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1798), `SCR-15` [77-1838](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1838), `SCR-24` [77-1999](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-1999), `SCR-27` [77-2065](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2065), `SCR-17` [77-2148](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2148), `SCR-22` [77-2202](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2202), `SCR-25` [77-2291](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2291), `SCR-28` [77-2338](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2338), `SCR-31` [77-2400](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2400), `SCR-34` [77-2460](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=77-2460)).

#### B. State, API & Realtime
- [x] **Persisted Theme Store (`src/stores/theme-store.ts`):** Lưu trạng thái `preference: 'system' | 'light' | 'dark'` (dùng `@react-native-async-storage/async-storage` hoặc `expo-sqlite/kv-store` — chỉ lưu preference không nhạy cảm; KHÔNG chứa token), giải quyết `resolvedScheme: 'dark' | 'light'`, hỗ trợ chuyển đổi tức thì không cần reload app.
- [x] **Theme Provider Integration (`src/app/_layout.tsx`):** Bọc `GestureHandlerRootView` + `SafeAreaProvider` + `DevFlowThemeProvider` đồng bộ với NativeWind, `expo-status-bar`, `expo-system-ui` (tránh nháy trắng khi khởi động chế độ Dark) và React Navigation `ThemeProvider`.
- [x] **Splash Screen Synchronization:** Giữ `SplashScreen.preventAutoHideAsync()` cho đến khi đồng thời hoàn tất `fontsLoaded`, `themeStore.hydrate()` và `authStore.hydrate()`.
- [x] **API / Realtime Impact:** Không yêu cầu gọi API mới trong `M-001` (giữ tương thích ngược hoàn toàn với 5 phương thức `authApi` hiện có).

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [x] **Font Fallback & Dynamic Type:** Kiểm tra hiển thị khi kích thước chữ hệ thống (`fontScale`) tăng lên 1.3× (không cắt chữ nút bấm/tab bar; dùng `numberOfLines` + `ellipsizeMode` hợp lý).
- [x] **Safe Area & Keyboard Handling:** Xác nhận toàn bộ shell (`TopAppBar`, `BottomTabBar`, `BottomSheetShell`, `ModalDialogShell`) dùng `react-native-safe-area-context` (không dùng `SafeAreaView` cũ của RN) và `useWindowDimensions()` thay vì `Dimensions.get()`.
- [x] **Accessibility & Contrast:** Đảm bảo tỷ lệ tương phản chữ/nền đạt tối thiểu WCAG AA ở cả Dark và Daylight Light, kích thước vùng chạm tối thiểu `44×44pt` cho nút/icon/switch, đầy đủ `accessibilityRole` & `accessibilityLabel`.
- [x] **Thiết lập Jest + RNTL & Unit/Component Tests:**
  - Cài `jest`, `jest-expo`, `@testing-library/react-native`, cấu hình `jest.config.js` và script `npm test` trong `package.json`.
  - Viết unit test cho `theme-store.ts` (hydration, chuyển `system -> light -> dark`, fallback khi storage lỗi).
  - Viết component test cho `Button` (loading/disabled/press), `InputField` (error state, password visibility toggle), `ToggleSwitch` (on/off accessibility), `Badge`, `SyncBanner` (3 trạng thái) và `UndoToast`.
- [x] **Build & Pin Integrity:** Xác nhận `lightningcss@1.30.1` vẫn được ghim đúng, `npm run typecheck`, `npm run lint`, `npm test`, `npx expo export --platform android` và `--platform web` đều xanh.

---

### Ticket `M-002`: 4-Tab Navigation Shell, API ETag/Upload Client, STOMP Realtime & i18n
- **Trello:** [M-002](https://trello.com/c/XHfsMpBL/100-m-002-4-tab-navigation-shell-api-etag-upload-client-stomp-realtime-i18n) | **Repo:** `DevFlow-mobile` | **Branch:** `feature/M-002-nav-shell-api-stomp-i18n` | **OpenSpec:** `m-002-nav-shell-api-stomp-i18n`

#### A. Lập UI & Điều hướng (UI-First, Dark + Daylight Light)
- [x] **Kiến trúc Route Expo Router (`MAP-01` [18-309](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=18-309), `COV-01` [18-101](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=18-101)):** Tổ chức `src/app/` chỉ chứa file route (không đặt util/store/component vào `src/app/`):
  - `src/app/_layout.tsx` — Root layout + Auth/Biometric route guard + Global `SyncBanner` + Global `UndoToast` host.
  - `src/app/(auth)/_layout.tsx` — Unauthenticated stack cho `SCR-01..08` (`biometric-lock`, `login`, `register`, `verify-email`, `forgot-password`, `reset-password`, `oauth/github`, `invite`).
  - `src/app/(tabs)/_layout.tsx` — 4-Tab Navigation sử dụng `BottomTabBar` ([17-531](https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=17-531)):
    1. `src/app/(tabs)/inbox/` — Tab 1 **Hộp thư** (`Triage`), badge số lượng chưa đọc realtime.
    2. `src/app/(tabs)/board/` — Tab 2 **Bảng việc** (`Board`), tích hợp shell 4 view (`Kanban`, `List`, `Timeline`, `Calendar`) và Agile Sub-Nav.
    3. `src/app/(tabs)/my-tasks/` — Tab 3 **Việc của tôi** (`MyTasks`), stack tới Search (`SCR-25`) và AI Chat (`SCR-26`).
    4. `src/app/(tabs)/workspace/` — Tab 4 **Không gian** (`Workspace`), stack tới Admin Workspace (`SCR-28..30`) và Account/Security (`SCR-31..33`, `SCR-11`).
  - `src/app/tasks/[taskId].tsx` — Modal presentation route cho Task Detail 4-tab sheet (`SCR-17..20`), mở được từ mọi tab.
- [x] **Thống nhất vị trí Board Sub-Nav (Giải quyết điểm khác biệt trên Figma):**
  - Tài liệu Figma đặt `Điều hướng phụ` ở cạnh dưới trên `SCR-12..15` nhưng đặt thành dải tab trên cùng ngay dưới `TopAppBar` trên `SCR-21..23`.
  - Chốt thiết kế chuẩn trong `M-002`: dựng component `src/components/molecules/board-sub-nav.tsx` hiển thị cố định dạng **top segmented strip ngay dưới `TopAppBar`** (`Bảng` / `Kế hoạch` / `Báo cáo` / `Tự động hóa`) trên cả 4 màn hình Board và 3 màn hình Agile để tránh 2 thanh tab chồng nhau ở đáy màn hình.
- [x] **Deep Linking Configuration (`devflow://`):** Khai báo ánh xạ URL scheme trong `app.json` + Expo Router (`src/lib/deep-links.ts`) cho toàn bộ đường dẫn:
  - `devflow://verify-email?token=<token>` → `/(auth)/verify-email`
  - `devflow://reset-password?token=<token>` → `/(auth)/reset-password`
  - `devflow://oauth/github/callback` → `/(auth)/oauth/github`
  - `devflow://invite?token=<token>` → `/(auth)/invite`
  - `devflow://tasks/<taskId>` → `/tasks/<taskId>`
  - `devflow://boards/<boardId>` → `/(tabs)/board?boardId=<boardId>`
  - `devflow://notifications` → `/(tabs)/inbox/notifications`
- [x] **Placeholder Skeleton Screens cho 4 Tab:** Xây dựng khung UI tĩnh sạch (Dark + Daylight Light) cho 4 tab root (tái sử dụng health/workspace preview hiện có ở tab tạm vào màn hình chuẩn) để điều hướng 4 tab chạy hoàn chỉnh ngay cuối Phase 1.

#### B. State, API & Realtime
- [x] **Nâng cấp `src/lib/api-client.ts` — Hỗ trợ Custom Headers, `If-Match` & `ETag`:**
  - Mở rộng `RequestOptions` thêm `headers?: Record<string, string>`, `ifMatch?: string`, `timeoutMs?: number`, `includeMeta?: boolean`.
  - Tạo phương thức `apiRequestWithMeta<T>()` trả về `{ data: T; etag: string | null; status: number; headers: Headers }` để lưu chính xác Strong ETag từ backend (`TaskController.java`: `"task-<uuid>-v<version>"`, `"comment-<uuid>-v<version>"`).
  - Hỗ trợ rõ ràng `PUT` / `PATCH` / `DELETE` kèm header `If-Match` cho các endpoint mutation yêu cầu khóa lạc quan (`/api/v1/tasks/{taskId}`, `/api/v1/tasks/{taskId}/schedule`, `/api/v1/tasks/{taskId}/archive`, `/api/v1/tasks/{taskId}/comments/{commentId}`).
  - Phân biệt rõ mã lỗi HTTP `428 Precondition Required` (thiếu `If-Match`) và `412 Precondition Failed` (xung đột phiên bản) trong `ApiError` (`src/lib/problem-detail.ts`).
- [x] **Presigned S3 File Upload Helper (`src/lib/file-upload.ts`):**
  - Hiện thực quy trình 3 bước khớp `TaskAttachmentController.java`:
    1. `POST /api/v1/tasks/{taskId}/attachments/presign` → nhận `PresignTaskAttachmentResponse` (`attachmentId`, `uploadUrl`, `expiresAt`, `requiredHeaders`, `sanitizedFilename`, `contentType`, `byteSize`).
    2. `uploadToPresignedUrl(uploadUrl, fileUri, requiredHeaders, onProgress, signal)` sử dụng `XMLHttpRequest` / `expo-file-system` upload trực tiếp lên S3/R2 **không gửi Bearer JWT**, gắn đủ `requiredHeaders`, hỗ trợ progress callback và hủy tải (`AbortSignal`), timeout riêng (mặc định 60s).
    3. `POST /api/v1/tasks/{taskId}/attachments` xác nhận hoàn tất upload.
- [x] **Shared STOMP WebSocket Client (`src/lib/stomp-client.ts`):**
  - Cài `@stomp/stompjs` (kèm polyfill `TextEncoder`/`TextDecoder` nếu cần cho Hermes).
  - Kết nối tới `${WS_BASE_URL}/ws` (suy ra `ws://` / `wss://` từ `API_BASE_URL` trong `src/lib/env.ts`), gửi `Authorization: Bearer <accessToken>` trong STOMP `CONNECT` header (khớp `WebSocketConfig.java`: heartbeat `10_000 / 10_000`, broker `/topic`, `/queue`, prefix `/app`).
  - Cung cấp API subscription có reference counting cho 4 kênh chính thức:
    - `/topic/boards/{boardId}` (board mutations)
    - `/topic/boards/{boardId}/presence` (live presence)
    - `/user/queue/notifications` (realtime notifications)
    - `/user/queue/chat` (AI streaming chat + SEND `/app/chat`, `/app/chat/cancel`)
  - Tự động **re-authenticate & reconnect** với exponential backoff (có jitter) khi access token được refresh qua `refreshAccessTokenSingleFlight()`.
  - Lắng nghe `AppState` (`background -> active`) và `NetInfo` (`offline -> online`) để tái kết nối STOMP và phát sự kiện resync cho TanStack Query (`invalidateQueries` các màn hình đang mở).
  - Ngắt kết nối dứt khoát và xóa toàn bộ subscription khi `signOut()` hoặc 401 refresh thất bại.
- [x] **Workspace Context & TanStack Query Key Factory:**
  - Tạo `src/stores/workspace-store.ts` quản lý `activeWorkspaceId`, `activeBoardId` (reset sạch khi đăng xuất).
  - Tạo `src/lib/query-keys.ts` chuẩn hóa toàn bộ query key theo domain (`auth`, `workspaces`, `triage`, `notifications`, `boards`, `tasks`, `sprints`, `reports`, `gitci`, `search`) để các phase sau invalidate đồng nhất.
- [x] **Hệ thống đa ngôn ngữ i18n (`src/i18n/`):**
  - Cài `i18next` + `react-i18next` (hoặc giải pháp typed gọn nhẹ tương đương), mặc định ngôn ngữ **Tiếng Việt (`vi`)** khớp toàn bộ copy Figma, kèm từ điển **Tiếng Anh (`en`)** cho toàn bộ shell, lỗi RFC 7807, và các module lõi (`common`, `nav`, `errors`, `auth`, `inbox`).
  - Lưu lựa chọn ngôn ngữ trong `src/stores/locale-store.ts` và format ngày giờ/số tương đối theo locale hiện tại.

#### C. Trạng thái biên, Bảo mật & Kiểm thử
- [x] **Bảo mật Deep Link & Token Hygiene:**
  - Chỉ chấp nhận đường dẫn nằm trong allowlist của `devflow://`; bỏ qua query parameter lạ; không ghi token xác thực/mời nhóm từ deep link ra log console hay AsyncStorage (giữ in-memory để Phase 2 xử lý).
  - Không gửi header `Authorization` sang URL S3 bên thứ ba trong `uploadToPresignedUrl()`; kiểm tra giao thức `https://` (chỉ cho phép `http://` ở môi trường `__DEV__` cục bộ).
- [x] **Trạng thái mạng, Timeout & STOMP Backoff:**
  - Hiển thị `SyncBanner` trạng thái `offline` khi `NetInfo` báo mất mạng và `error` khi STOMP mất kết nối quá ngưỡng retry, cung cấp nút thử kết nối lại thủ công.
  - Xử lý cleanly khi `AbortSignal` hủy request đang bay (không báo lỗi toast giả).
- [x] **RFC 7807 Error Mapper tập trung (`src/lib/error-messages.ts`):**
  - Ánh xạ `ApiError.code` / HTTP status (`401`, `403`, `404`, `412`, `413`, `428`, `429` + `retryAfterSeconds`, `503`) sang thông điệp i18n chuẩn (không bao giờ nhánh logic dựa trên chuỗi message tiếng Việt/Anh từ server).
- [x] **Unit & Integration Tests (Jest + RNTL):**
  - Test `api-client.ts`: gửi `If-Match`, trích xuất `ETag`, single-flight 401 refresh (nhiều request đồng thời chỉ gọi `/refresh` đúng 1 lần), lỗi `412`/`428`/`429` (`retryAfterSeconds`), timeout và `AbortSignal`.
  - Test `file-upload.ts`: không rò rỉ `Authorization` header sang presigned URL, gắn đủ `requiredHeaders`, báo tiến độ & hủy upload.
  - Test `stomp-client.ts` (mock WebSocket): gắn `Bearer` khi CONNECT, reconnect khi token đổi hoặc `AppState` chuyển `active`, dọn sạch subscription khi logout.
  - Test `BottomTabBar` & `i18n`: chuyển đổi 4 tab, hiển thị unread badge, chuyển đổi `vi` ↔ `en` không rớt key.

---

## 4. Cổng nghiệm thu giai đoạn (Phase 1 Exit Gate)

Chỉ chuyển sang triển khai UI/API ở Giai đoạn 2 (`M-004`..`M-006`) khi **toàn bộ** điều kiện dưới đây đạt trạng thái xanh:

- [ ] **Git Baseline sạch:** Bootstrap commit ban đầu đã nằm trên `main`; PR cho `M-001` và `M-002` đã được review & merge gọn gàng.
- [ ] **Figma Design Parity (`PG-01` & `PG-02`):** Đủ 20 semantic tokens (Dark + Daylight Light), 3 fonts (`Plus Jakarta Sans`, `Inter`, `JetBrains Mono`), 52 icons, 6 atoms, 10 molecules, 3 Dawn vector illustrations và 4-tab `BottomTabBar` hiển thị đúng trên cả Android Emulator & Web/iOS.
- [x] **Quyết định thiết kế đã chốt:** Vị trí Board Sub-Nav (top segmented strip dưới `TopAppBar`) đã được cài đặt chuẩn để Phase 3 tái sử dụng trực tiếp.
- [x] **Hạ tầng kỹ thuật sẵn sàng:** `apiRequestWithMeta` (`If-Match`/`ETag`), `uploadToPresignedUrl`, `stompClient` (`/ws` reconnect + JWT refresh + `AppState`), `theme-store` (System/Light/Dark) và `i18n` (VI/EN) hoạt động ổn định và có unit test bao phủ.
- [x] **Cổng CI cục bộ xanh:**
  - `npm run typecheck` — **0 lỗi**.
  - `npm run lint` — **0 lỗi**.
  - `npm test` (Jest + RNTL) — **100% pass**.
  - `npx expo export --platform android --output-dir .expo/export-check` và `npx expo export --platform web --output-dir .expo/export-check` — **bundle thành công** (và đã xóa thư mục tạm `.expo/export-check` sau kiểm tra).

---

[← Quay lại Master Plan](../IMPLEMENTATION_PLAN.md) | [Giai đoạn 2: Backend Prereqs, Auth & Hộp thư →](./phase-02-auth-onboarding-and-inbox.md)
