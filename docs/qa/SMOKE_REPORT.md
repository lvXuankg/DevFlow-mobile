# Báo cáo Smoke Test — M-022

- **Ngày chạy:** 2026-12-25
- **Kết quả:** **95/95 bước tự động đạt** trên backend thật, chạy với database riêng. Các mục cần thiết bị hoặc dịch vụ bên ngoài **chưa kiểm** (mục 5).
- **Backend:** repo `DevFlow`, nhánh `feature/M-022-mobile-parity-apis` (tách từ `develop` @ `f8c7b41`), migration tới `V51`.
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

## 5. Chưa kiểm

- Android Emulator, máy thật, vùng an toàn thật và cỡ chữ lớn của hệ thống.
- Nhận push trên máy thật (cần development build).
- Đăng nhập và liên kết GitHub trọn vẹn, gồm quay lại app qua `devflow://` (cần GitHub OAuth App và development build).
- AI với nhà cung cấp thật: lần chạy này dùng câu trả lời dự phòng có sẵn của backend.
- Gửi tin tới Slack, Discord hoặc Teams thật.

## 6. Tồn đọng đã biết

- Phần quản trị board, chi tiết task và form tạo board còn hơn 330 chuỗi chỉ có tiếng Việt.
- Bản web ghi lỗi hydration React #418 trong console khi tải trang; các màn vẫn dùng được. Chưa tìm nguyên nhân.
- Tải lại trang `/board/reports` trên web không nhớ board đang chọn.
- Ngắt kết nối repository không xóa webhook phía GitHub; chủ repository phải tự xóa.
