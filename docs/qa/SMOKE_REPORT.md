# Báo cáo Smoke Test End-to-End — M-020

- **Ngày chạy:** 2026-12-20
- **Script:** [`scripts/smoke-mobile-e2e.mjs`](../../scripts/smoke-mobile-e2e.mjs) — kiểm tra đúng hợp đồng REST mà app mobile sử dụng (29 bước `S-01..S-29`), tạo tài khoản tạm thời mỗi lần chạy (mật khẩu ngẫu nhiên, không in ra stdout).
- **Kết quả tổng:** ⛔ **BLOCKED — chưa chạy được trên backend thật** (không phải PASS).

## 1. Lần chạy 2026-12-20

| Bước | Kết quả | Ghi chú |
|---|---|---|
| Khởi động backend `docker compose up -d --build db mailpit minio minio-init backend` (repo `DevFlow`, nhánh `docs/closed-loop-workspace-intelligence`) | ❌ | Container `backend` thoát mã 1: `FlywayValidateException: Migration checksum mismatch for migration version 43`. |
| `S-01 GET /api/v1/auth/health` | ❌ | `HTTP 0` (backend không chạy) → script dừng an toàn (`ABORT`). |

**Nguyên nhân:** volume Postgres cục bộ `pgdata` đã áp dụng migration `V43` với checksum khác nhánh backend hiện tại (dữ liệu từ nhánh khác). Đây là trạng thái môi trường cục bộ, không phải lỗi của app mobile.

**Cách gỡ (cần chủ môi trường quyết định — có thể mất dữ liệu cục bộ):**
1. Checkout nhánh backend khớp với dữ liệu hiện có (nhánh đã tạo `V43` đó), **hoặc**
2. Chạy `flyway repair` cho đúng nhánh, **hoặc**
3. Tạo lại DB sạch: `docker compose down` rồi xóa volume `devflow_pgdata` (mất toàn bộ dữ liệu local) và `docker compose up -d --build`.

Sau đó chạy lại:

```powershell
node scripts/smoke-mobile-e2e.mjs --api http://localhost:8080 --mailpit http://localhost:8025
```

## 2. Kịch bản tự động (S-01..S-29)

| Nhóm | Bước | Hợp đồng được kiểm |
|---|---|---|
| Auth | S-01..S-09 | health, register → mail Mailpit → verify-email (đặt mật khẩu) → sai mật khẩu 401 ProblemDetail → login → `/me` → token rác 401 → refresh xoay vòng |
| Dữ liệu cache offline | S-10..S-14, S-23 | workspace, tạo board/column/task, danh sách board, `/tasks/me` (đúng các nguồn trong allowlist persist) |
| ETag / MOD-44 | S-15..S-19 | `GET` trả `ETag`; `PUT` với `If-Match` mới → 200 + ETag mới; `If-Match` cũ → **412** ProblemDetail; thiếu `If-Match` → **428**; *Keep Local* gửi lại với ETag máy chủ → 200 |
| Outbox POST | S-20..S-22, S-24..S-25 | comment, xác minh UNCERTAIN bằng cách đọc lại comments, checklist, notifications + `read-all` |
| SCR-35 | S-26 | task không tồn tại → 404 ProblemDetail không lộ thông tin |
| Kết thúc | S-27..S-29 | xóa board, logout, refresh sau logout → 401 |

## 3. Kịch bản thủ công trên thiết bị (plan §C.2) — ⏳ chưa thực hiện

Các kịch bản 1–5 (Auth & Biometric, Triage & Realtime, Board/Task, Agile/Search/AI/Account, Offline & Conflict bằng chế độ máy bay) cần Android Emulator/Expo Go hoặc bản EAS `preview` + backend chạy được. Chưa thực hiện trong lần này.

## 4. Kiểm thử tự động thay thế đã chạy (không thay cho smoke thật)

- `npm test -- --ci`: **31/31 suites, 314/314 tests** pass, gồm `m019-offline-outbox.test.tsx` (34 tests: FIFO replay, 412 snapshot, Keep Local/Accept Server, 429 Retry-After, UNCERTAIN, crash recovery, xóa khi đăng xuất, SyncBanner, 6 thẻ SCR-35, MOD-44 Dark/Light) và `m020-security-audit.test.ts` (8 tests).
