# Báo cáo Smoke Test — M-022

- **Ngày chạy:** 2026-12-25; bổ sung 2026-12-27 (máy thật, backend hợp nhất) và 2026-12-28 (chạy lại smoke, máy thật)
- **Lần chạy mới nhất, 28/12 lúc 16:46:** **94/94 trong một lượt**, exit 0, backend `develop` cục bộ. Script tự chờ khi gặp giới hạn 5 đăng nhập/phút (dòng `WAIT`). Ba lần chạy trước trong ngày không đạt đủ: 93/94 (`T-51`, giới hạn đăng nhập), 93/94 (`T-36`, Gemini trả 503) và 35/65 (giới hạn 3 lượt đăng ký/10 phút). Cần cách nhau ít nhất 10 phút giữa hai lần chạy.
- **Kết quả:** **95/95 bước tự động** ngày 25/12; chạy lại trên `develop` @ `17e229a` đạt **93/94** trong 1 lượt (`T-40..42` đạt với `NOTIFICATION_WEBHOOK_SECRET_KEY`) và **1/1 `T-51` MFA recovery code** đạt khi chạy độc lập sau cửa sổ rate limit 5 login/phút. Đã kiểm trực tiếp trên máy thật **HONOR LGN-LX2** (Android 15 / API 35, `720x1610`). Các mục cần development build / dịch vụ ngoài **chưa kiểm** (mục 5).
- **Backend:** repo `DevFlow`, nhánh `develop` @ `17e229a` (đã merge PR #128 và #129), migration tới `V66`.
- **Mobile:** 25/12 và 27/12 trên `feature/M-022-feature-parity-verification`; 28/12 trên `fix/M-022-i18n-and-device-qa`.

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
| Mở app nguội: chữ được đo bằng font hệ thống rồi mới vẽ bằng Inter / Plus Jakarta Sans nên bị cắt. Đây là gốc của phần lớn lỗi cắt chữ ở trên | mobile (`src/app/_layout.tsx`: chỉ dựng màn hình khi font đã nạp) |
| Nhãn nút bị cắt vì khoảng đệm 10px thêm vào để chữa lỗi trên (`Chuy...`, `Ưu ti...`, `Xác nhận chuy...`) | mobile (`button.tsx`, `board-list-view.tsx`) |
| Tab Tiến độ và tệp không cuộn được, không tới được phần tệp khi checklist dài | mobile (`task-progress-files-tab.tsx`) |
| Hộp thư ghi "sau 2 phút" cho thông báo vừa tới | mobile (`formatters.ts`, `triage-inbox-screen.tsx`, `notification-center-screen.tsx`) |
| Bàn phím che ô nhập ở bình luận, chat AI, cài đặt board và các sheet | mobile (`keyboard-avoiding-content.tsx`, `bottom-sheet-shell.tsx`) |
| Hết phiên làm mất bình luận, mô tả đang viết | mobile (`session-draft-store.ts`, chỉ trả lại nháp cho đúng tài khoản) |
| Khoảng 385 dòng tiếng Việt viết cứng vẫn hiện khi dùng tiếng Anh; mã thô `TASK`, `MEDIUM`, `OWNER` hiện ra màn hình | mobile (`src/i18n/*-copy.ts`, `enum-labels.ts`; `i18n-hardcoded.test.ts` chặn tái phát) |
| Nhắc tên hoặc PR tới trực tiếp làm tăng số trên chuông nhưng danh sách ở Hộp thư không tự tải lại | mobile (`notifications-realtime.ts`) |
| Sheet tạm ẩn hiện mã UUID của thẻ (`Cho thẻ 122a4051-...`). Biểu thức nhận mã thẻ cũng không khớp dạng `T-001` nên thẻ rủi ro, CI, PR ở Hộp thư có thể thiếu mã | mobile (`task-key.ts`, `snooze-mute-sheet.tsx`, `notification-center-screen.tsx`, `triage-inbox-screen.tsx`) |
| Không nối được máy chủ rồi mở lại app: các cột đã lưu bị xóa khỏi máy, `SCR-34` ghi "0 cột" | mobile (`offline-cache.ts`, `offline-cache-summary.ts`) |
| Mở thẻ khi mất mạng chỉ thấy màn lỗi và mã `122a4051`, dù thẻ đã lưu trên máy | mobile (`task-detail-shell.tsx`) |
| Banner mất mạng hiện ra thì thanh Lưu bị đẩy xuống sau bàn phím, không bấm được | mobile (`keyboard-avoiding-content.tsx`) |
| Sheet thêm liên kết (`MOD-24`) gửi từ khóa rỗng ngay khi mở, backend từ chối dưới 3 ký tự nên luôn báo "Không thể tải danh sách thẻ" | mobile (`add-dependency-sheet.tsx`) |
| Tên trường thô (`assigneeIds`...) ở nhật ký và mã trạng thái CI tiếng Anh (`CI: failure`) ở tab Mã nguồn, chi tiết lượt kiểm tra, tóm tắt AI; nhãn đọc màn hình `1 active` ở nhóm người đang xem bảng | mobile (`changed-field-labels.ts`, `ci-status-meta.ts`, `board-workspace-screen.tsx`) |
| Đã đăng xuất mà mở thẳng màn khóa sinh trắc học thì vẫn thấy tên và email rút gọn của người dùng trước | mobile (`deep-link-navigation.ts`: chuyển về màn đăng nhập) |
| Nhãn `100%` lệch lên mép trên ở trình xem ảnh (`MOD-26`); nút ở màn chặn lỗi lệch trái | mobile (`attachment-lightbox-modal.tsx`, `route-error-boundary.tsx`) |

## 5. Chưa kiểm & kết quả máy thật

- **Kiểm ngày 28/12 (HONOR LGN-LX2, Expo Go SDK 58, backend `develop` cục bộ):**
  - Đăng nhập MFA: mã ngắn, mã sai, TOTP và mã khôi phục. Đăng nhập bị giới hạn (429) hiện đếm ngược.
  - Thẻ có 3 người phụ trách: sửa tiêu đề xong vẫn đủ 3 người.
  - Xung đột 412 khi đang có mạng và khi gửi lại từ hàng đợi ngoại tuyến (`MOD-44`): đã chọn giữ bản của mình và, ở nền tối, tải bản mới từ máy chủ. Ngắt mạng bằng proxy đóng/mở được, thay cho `adb reverse --remove`.
  - Mở lại app hai lần khi không nối được máy chủ: board còn đủ cột và thẻ, `SCR-34` ghi đúng số cột, thẻ `T-001` mở được, sửa được và vào hàng đợi.
  - Mất mạng rồi có lại: màn lỗi tự tải lại. Hết phiên: đăng nhập lại thì nháp còn nguyên, tài khoản khác không thấy nháp đó.
  - Sáu trạng thái lỗi `SCR-35` ở cả sáng và tối. Các màn chính ở tối (tiếng Anh) và sáng (tiếng Anh, tiếng Việt).
  - 12 màn mẫu sáng `DS-02..04` đã so từng màn với Figma. Khác biệt giữ lại: vị trí thanh Bảng / Kế hoạch / Báo cáo / Tự động hóa.
  - Mở khoảng 45 sheet và hộp thoại, trong đó có sửa/bắt đầu/hoàn thành Sprint, bốn thao tác hàng loạt, sửa cột, thao tác nhanh, chuyển quyền, xóa thành viên, thu hồi lời mời, xóa thẻ, xóa bình luận, xem ảnh đính kèm, xóa tài khoản. Các thao tác phá hủy chỉ mở để xem, không xác nhận.
  - Nhắc tên từ tài khoản khác hiện ngay ở Hộp thư.
  - Thời gian tương đối ("Vừa xong", "8 phút trước"), chip `7 ngày / 14 ngày / 21 ngày` ở form Sprint, nhãn loại và ưu tiên trong sheet mẫu, sheet lặp lại.
  - Mở sheet chia nhỏ việc bằng AI (`MOD-37`, chưa bấm tạo) và tạm ẩn thông báo (`MOD-06`, chưa bấm áp dụng).
- **Kiểm trên máy tính ngày 28/12, code cuối:** typecheck đạt, lint 0 lỗi, Jest 659/659, `expo export` đạt cho Android, web và iOS.
- **Quét sáng và tối ngày 28/12 (cùng máy, tiếng Việt):**
  - 28 màn sau đăng nhập và các màn chưa đăng nhập (đăng nhập, đăng ký, quên mật khẩu, đặt lại, xác minh email, lời mời, lỗi GitHub OAuth), cùng phần lớn hộp thoại `MOD-04..44`, mỗi nơi chụp cả hai giao diện và đo độ tương phản chữ. Chỗ tương phản thấp còn lại là nút đang tắt.
  - Chẩn đoán rủi ro và lỗi CI (`MOD-04`, `MOD-05`). Chi tiết lượt kiểm tra PR (`MOD-27`) dùng **dữ liệu giả lập** qua proxy, chưa thử với PR thật có CI lỗi.
  - Màn chặn lỗi: tạm cho màn thẻ ném lỗi. **Thử lại** mở lại thẻ, **Về trang chính** về Hộp thư. Chưa chụp lại sau khi căn giữa nút.
  - Bàn phím không che ô nhập ở `MOD-24`, thêm mục checklist, tên nhãn mới, tên bảng và khung nhắc tên.
- **Chưa kiểm trên máy:** mở khóa bằng vân tay (mới xem giao diện), Turnstile (`MOD-02`, cần khóa thật). `MOD-01`, `MOD-03` và `MOD-44` chưa chụp đủ cả sáng và tối trong đợt quét này.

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

- Chưa có thiết bị iOS để kiểm; bản iOS mới dừng ở `expo export`.
- Mở liên kết tới thẻ khi chưa đăng nhập: đăng nhập xong vào Hộp thư, không vào thẻ đó.
- Tiêu đề và nội dung thông báo do backend gửi bằng tiếng Anh (`Comment mention`), web cũng hiển thị như vậy.
- Màn cài đặt thông báo ghi push đang bật dù quyền thông báo của hệ thống bị từ chối.
- `expo-doctor` báo 8 gói lệch phiên bản nhỏ so với Expo SDK 58 (19/20 mục đạt).
- `AppendixDRouteMatrix.java` bên repo `DevFlow` (`T-085`) vẫn còn thiếu 3 route M-022 ở chế độ split gateway (monolith `:8080` phục vụ bình thường).
- Ngắt kết nối repository không xóa webhook phía GitHub; chủ repository phải tự xóa.
