# Báo cáo Smoke Test — M-022

- **Ngày chạy:** 2026-12-25 (bổ sung kiểm máy thật & backend hợp nhất ngày 2026-12-27)
- **Kết quả:** **95/95 bước tự động** ngày 25/12; chạy lại trên `develop` @ `17e229a` đạt **93/94** trong 1 lượt (`T-40..42` đạt với `NOTIFICATION_WEBHOOK_SECRET_KEY`) và **1/1 `T-51` MFA recovery code** đạt khi chạy độc lập sau cửa sổ rate limit 5 login/phút. Đã kiểm trực tiếp trên máy thật **HONOR LGN-LX2** (Android 15 / API 35, `720x1610`). Các mục cần development build / dịch vụ ngoài **chưa kiểm** (mục 5).
- **Backend:** repo `DevFlow`, nhánh `develop` @ `17e229a` (đã merge PR #128 và #129), migration tới `V66`.
- **Mobile:** nhánh `feature/M-022-feature-parity-verification`.

Báo cáo trước (M-020) bị chặn vì volume `devflow_pgdata` lệch checksum migration `V43`. Lần này dùng PostgreSQL, Mailpit và MinIO tạm thời, không đụng tới volume đó.

## 1. Cách chạy lại

Cần một backend trỏ vào **database dùng một lần**, có Mailpit và kho tệp S3. Để kiểm push, bật thêm `NOTIFICATION_PUSH_ENABLED=true` và `EXPO_PUSH_API_URL=http://localhost:18099/push`.

```powershell
node scripts/smoke-mobile-e2e.mjs --api http://localhost:8080 --mailpit http://localhost:8025 --push-port 18099
```

Script tự tạo hai tài khoản với mật khẩu ngẫu nhiên và không in mật khẩu, token hay email. Bỏ `--push-port` thì bước T-15 được bỏ qua.

## 2. Kiểm tra tự động

| Nhóm | Bước | Nội dung |
|---|---|---|
| Đăng nhập, phiên | S-01..S-09, S-28, S-29 | đăng ký, xác minh email, đăng nhập, làm mới token, đăng xuất |
| Dữ liệu cơ bản, ngoại tuyến | S-10..S-27 | board, cột, task, ETag, 412, 428, Keep Local, bình luận, checklist |
| Phân quyền | T-01..T-03, T-45, T-53..T-55 | người ngoài và thành viên thường bị từ chối; người bị xóa mất quyền đọc và không còn nhận sự kiện trực tiếp |
| Mời thành viên | T-04..T-07 | gửi lời mời, xem trước, chấp nhận |
| Thời gian thực, push | T-08..T-16, T-29..T-31 | STOMP, phân công, nhắc tên, hiện diện; push gửi tới máy chủ Expo giả lập |
| Xung đột hai người | T-17..T-20 | bản sửa chờ gửi nhận 412, không mất bản sửa của người kia |
| Các lệnh PATCH | T-21..T-28 | ước lượng, lịch, cột, board, trường tùy chỉnh, lọc bị chặn và hạn |
| Tệp đính kèm | T-56..T-60 | xin URL, tải lên S3, xác nhận, tải về đúng nội dung, xóa |
| AI | T-32..T-36 | tóm tắt, checklist, nháp board, chat |
| Quản trị workspace | T-37..T-46 | nhật ký và CSV, webhook chat, kiểm tra và ngắt kết nối repository |
| Bảo mật tài khoản | T-47..T-52, T-61, T-62 | MFA, mã khôi phục, bắt đầu liên kết GitHub, đổi mật khẩu |

`__tests__/api-contract.test.ts` đối chiếu lời gọi API của app với `contracts/backend-api.json` (197 endpoint). Khi backend đổi API, sinh lại hoặc kiểm tệp này bằng:

```powershell
node scripts/extract-api-contract.mjs --backend D:\project-tren-truong\DevFlow\backend --check
```

## 3. Kiểm tra giao diện

Chạy bản web của app ở khung 375×812, nối với cùng backend:

- Hộp thư, Kanban, danh sách, lịch, timeline, kế hoạch, báo cáo, tự động hóa, việc của tôi, tìm kiếm.
- Workspace, thành viên, kết nối GitHub, nhật ký, webhook chat, token truy cập, hồ sơ, bảo mật, thông báo.
- Cài đặt board, chi tiết task, tóm tắt AI, checklist AI, chat AI, tạo board từ nháp AI.
- Bình luận khi mất mạng được xếp hàng và tự gửi khi có mạng lại.
- Giao diện tối và tiếng Anh trên các màn chính.

## 4. Lỗi tìm được và đã sửa

| Lỗi | Nơi sửa |
|---|---|
| Đăng xuất trả 500 trên PostgreSQL (có sẵn trên `develop`) | backend, module `auth` |
| Lịch và timeline luôn nhận 400 do sai định dạng ngày | mobile |
| Hộp thư báo chưa có workspace cho tới khi mở tab Bảng việc | mobile |
| Ngày giờ hiển thị theo ngôn ngữ máy, không theo ngôn ngữ app | mobile |
| Phiên không tên của máy khác bị ghi là "Thiết bị hiện tại" | mobile |
| Cảnh báo khóa tài khoản và nhãn đọc màn hình lẫn tiếng Việt khi dùng tiếng Anh | mobile |
| Cắt chữ trên Android Fabric (`Đăng nh...`, `DevFlo`, `Quên mật`...) sau khi đổi state/theme | mobile (`text.tsx`) |
| Avatar Kanban hiển thị `P(` thay vì `PU` khi nối `(Tôi)` vào tên | mobile (`avatar.tsx`) |
| Cắt `KHÔN...` / tách chữ `KHÔN / G HẠN` ở `font_scale=1.3` trên Việc của tôi | mobile (`my-tasks-screen.tsx`) |
| Cắt nhãn `Tự động ...`, `Tiến độ, tệp...` và `21/12/2026 – 03/...` trên màn 360dp | mobile (`board-sub-nav.tsx`, `task-detail-shell.tsx`, `board-timeline-view.tsx`) |
| Badge ưu tiên/chặn (`HIGH`/`URGENT`/`MEDIUM`/`Blocked`) còn tiếng Anh ở màn Kế hoạch | mobile (`backlog-reorder-list.tsx`) |
| Cold-start `devflow://notifications` báo `Unmatched Route`, `devflow://tasks/<id>` push đúp 2 modal và cảnh báo `modal` đầu stack | mobile (`+native-intent.tsx`, `_layout.tsx`) |
| Deep link `devflow://boards/...` và `devflow://notifications` điều hướng bên dưới modal đang mở | mobile (`deep-link-navigation.ts`) |
| Cắt chữ trên Android Fabric ở native APK (`DevFlo`, `Tiếp tục với GitHub`, `Hộp t...`, `Bả...`, email `selectable` bị cắt) | mobile (`login.tsx`, `button.tsx`, `bottom-tab-bar.tsx`, `board-sub-nav.tsx`, `profile-screen.tsx`) |
| Cold-start offline xóa nhầm token, cache đọc và hàng đợi outbox rồi đẩy về màn đăng nhập | mobile (`auth-store.ts`) |
| Sau khi cold-start offline rồi có mạng lại, banner tắt nhưng màn hình lỗi không tự tải lại và `user.id` vẫn rỗng | mobile (`auth-store.ts`, `root-hosts.tsx`) |
| Deep link `devflow://reset-password?token=...` khi đang đăng nhập bị đẩy về Hộp thư | mobile (`deep-link-navigation.ts`) |
| Tải lại `/board/reports` (hoặc `/planning`, `/automation`) không có `?boardId=` không tự nạp workspace/board mặc định và thiếu `workspaceRole` | mobile (`use-agile-board-context.ts`) |
| Thông báo `burndownZeroPointsHint` dùng `<Badge>` 1 dòng làm tràn mép phải thẻ Burndown trên web 390px | mobile (`agile-charts.tsx`) |
| Mở thẳng thẻ công việc lúc mất mạng rồi có mạng lại không tự tải lại lỗi | mobile (`task-detail-shell.tsx`) |
| Ô gợi ý checklist AI dùng 1 dòng khiến chữ bị cuộn ngang khó đọc | mobile (`ai-checklist-sheet.tsx`) |
| Ngày sprint ở màn Kế hoạch hiển thị `MM/DD` cả khi dùng tiếng Việt | mobile (`planning-screen.tsx`) |
| Chip mức ưu tiên trong Rule Builder và danh sách trường thay đổi ở feed Hoạt động còn tiếng Anh (`comments`, `assigneeId`, `assigneeIds`...) | mobile (`rule-builder-sheet.tsx`, `task-comments-tab.tsx`, `vi.ts`, `en.ts`) |

## 5. Chưa kiểm & kết quả máy thật

- **Đã kiểm trên máy thật HONOR LGN-LX2 (Android 15, API 35, `720x1610`, Expo Go SDK 58):** Đăng nhập sai/đúng, Inbox, Kanban, Danh sách, Tiến độ, Lịch, Kế hoạch, Báo cáo, Tự động hóa, Việc của tôi (`Bị chặn` + `timeZone`), Tìm kiếm, Chi tiết task (`<timeout> &`, `<script>literal</script>`, checklist, liên kết chặn), Nhãn, AI Chat STOMP live, Thành viên, Kết nối GitHub, Đồng bộ GitHub, Nhật ký hoạt động, Webhook chat, PAT & MCP, Thông báo, Hồ sơ & Giao diện (Light/Dark, VI/EN), Bảo mật và thiết bị, Đăng xuất trên PostgreSQL, banner `Đang kết nối lại...`, và `font_scale=1.3` (còn ellipsis nhẹ ở nhãn tab/KPI phụ khi phóng to `1.3x`).
- **Đã kiểm trên APK debug native (`npx expo run:android`, `io.devflow.mobile`, HONOR LGN-LX2):**
  - Toàn bộ deep link `devflow://` chưa đăng nhập (`oauth/github/callback` cancelled/link-required/state-mismatch, `verify-email`, `reset-password`, `invite`, guard `tasks/<id>`).
  - Chrome Custom Tab GitHub OAuth PKCE mở màn `Authorize DevFlow Local` thật (`code_challenge_method=S256`, `state`); bấm Back hủy an toàn (chưa bấm Authorize trên tài khoản GitHub cá nhân).
  - Cold-start `devflow://notifications` mở thẳng Thông báo (1), cold-start `devflow://tasks/<id>` mở T-001 (0 cảnh báo `modal`, bấm `×` 1 lần đóng về `Sprint 12 Mobile`), warm `devflow://boards/<id>` và `devflow://notifications` đóng modal rồi điều hướng đúng màn, URL lạ `devflow://does-not-exist/abc` fallback an toàn về Cho bạn.
  - Quyền `POST_NOTIFICATIONS` có trong merged manifest (`granted=false` mặc định), `ExpoFirebaseMessagingService` và `NotificationsService` đã đăng ký; màn `Bảo mật và thiết bị` hiển thị đầy đủ sinh trắc học (`Face ID / Vân tay`), 2FA và thiết bị đang đăng nhập.
  - `logcat` 0 lỗi `FATAL`/`Uncaught`/`Unmatched Route`; Google Password Manager autofill hoạt động native khi đăng nhập.
  - **Kiểm tra chức năng E2E bổ sung (Batch 1–7, HONOR LGN-LX2):**
    - CRUD thẻ (`T-004` `<alpha> & beta`, mô tả literal `<b>literal</b>`, ưu tiên, checklist, AI summary, AI checklist `multiline`, bình luận `<script>x</script>` -> chỉnh sửa, feed Hoạt động Việt hóa & khử trùng lặp `assigneeId`/`assigneeIds`), chuyển cột, lưu trữ & khôi phục, tạo cột (`QA Review`), tạo sprint (`27/12 – 09/01`), báo cáo CFD, form custom field validation + thêm lựa chọn `prod`, xuất CSV (`board-sprint-12-mobile.csv` mở Share Sheet Android).
    - HTTP `412 Precondition Failed` (`task-changed`) với `If-Match` cũ; tải tệp MinIO S3 (`presign` -> `PUT` -> `confirm` -> hiển thị -> `DELETE /api/v1/attachments/{id}`); tạo & thu hồi PAT (`dfp_...` + `.mcp.json`); lời mời workspace qua Mailpit (`devflow://invite?token=...`); `devflow://reset-password?token=...` khi đã đăng nhập; `devflow://verify-email?token=...` mở màn Kích hoạt tài khoản; Webhook chat Slack che URL bí mật (`…/****Y000`) và đã dọn sạch dữ liệu thử.
    - **Offline cold-start -> tự động khôi phục:** tắt `tcp:8080` trước khi mở app -> giữ nguyên phiên đăng nhập + hiện banner `Đang kết nối lại...`; khôi phục `tcp:8080` -> banner tắt và Hộp thư tự tải lại (`1 · Rủi ro · T-003`) mà không cần bấm `Thử lại`.
    - Đổi sang tiếng Anh (`en`) hoạt động ổn trên Bảng việc, Tự động hóa (`New Rule`, `Templates (2)`), sau đó trả lại tiếng Việt (`vi`).
  - **Kiểm tra bản Expo Web xuất tĩnh (`.expo/web-qa`, Playwright Chrome):** Quét 13 route × 3 cấu hình (`light`, `dark`, `en`) và kiểm thử **đã đăng nhập qua proxy CORS tạm (`localhost:5173` → `:8080`)**: F5 reload trực tiếp `/board/reports`, `/board/planning`, `/board/automation` không kèm `?boardId=` đều tự nạp `Sprint 12 Mobile` và quyền `OWNER` (`Quy tắc mới`); **0 lỗi console / 0 lỗi hydration `#418`** ở cả `light authed` và `dark unauth`.
  - **Kiểm tra bổ sung Batch 8 (HONOR LGN-LX2):**
    - Chat Webhook `ellipsizeMode="middle"` giữ hiển thị 4 ký tự cuối (`Slack · https://hook...ices/…/****Y000`), đã xóa webhook thử.
    - Tạo & xóa thành công Custom Field `Environment` (`SELECT`, `1 lựa chọn`).
    - Quy tắc Automation `QA Move Done High` trigger thật khi `PATCH /api/v1/tasks/{id}/move` sang `Done`, `Nhật ký chạy` hiển thị `SUCCESS | 27/12 18:20 | Độ sâu 0/3`, đã xóa quy tắc thử và trả `T-004` về `In Progress`.
    - Mở và hủy an toàn modal bật 2FA/TOTP trên màn `Bảo mật và thiết bị`.
    - Xác minh tiếng Anh trên máy thật: `Plan` hiển thị `12/27 – 01/09`, `New Rule` hiển thị `Low | Medium | High | Urgent`; đã trả về `Tiếng Việt`.
- **Lưu ý build Android trên Windows:** Đường dẫn `D:\project-tren-truong\DevFlow-mobile` vượt `MAX_PATH` 260 ký tự với Ninja 1.10.2 (CMake 3.22.1) ở `react-native-reanimated` và `RNGestureHandlerDetectorShadowNode.cpp.o`. Đã workaround cục bộ trong thư mục git-ignore `android/` (`buildStagingDirectory = D:/cx/<slug>` + rút gọn object dir `gh_sn`).
- Nhận push FCM từ xa trên máy thật (cần Firebase `google-services.json` và `extra.eas.projectId`).
- Hoàn tất callback GitHub OAuth sau bước Authorize (cần tài khoản/OAuth App test và bấm Authorize).
- AI với nhà cung cấp thật: lần chạy này dùng câu trả lời dự phòng có sẵn của backend.
- Gửi tin tới Slack, Discord hoặc Teams thật.

## 6. Tồn đọng đã biết

- **Chưa diễn được xung đột 412 trên giao diện app do hạn chế USB reverse:** `adb reverse --remove tcp:8080` không ngắt socket keep-alive cũ của OkHttp (nên lưu online thẳng lên server), còn cold-start offline vào thẳng deep link `T-004` chưa thấy cache đĩa nạp trước (đã sửa phần tự retry khi có mạng lại ở `task-detail-shell.tsx`; kịch bản 412/outbox đã pass ở unit test `m019-offline-outbox.test.tsx` và API `412` thật).
- **Lỗi tràn chữ ở thẻ Burndown (`burndownZeroPointsHint`) trên web 390px:** đã sửa trong `agile-charts.tsx`.
- Khoảng 385 dòng chuỗi cứng tiếng Việt ngoài `dev-kit-preview.tsx` (tập trung ở `task-progress-files-tab.tsx`, `board-insights-screen.tsx`, `board-custom-fields-screen.tsx`, `board-labels-screen.tsx`, `board-settings-screen.tsx`, `board-export-screen.tsx`).
- `AppendixDRouteMatrix.java` bên repo `DevFlow` (`T-085`) vẫn còn thiếu 3 route M-022 ở chế độ split gateway (monolith `:8080` phục vụ bình thường).
- Ngắt kết nối repository không xóa webhook phía GitHub; chủ repository phải tự xóa.
