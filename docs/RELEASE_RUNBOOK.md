# DevFlow Mobile — Release Runbook

> Áp dụng từ `M-020`. Cấu hình: [`eas.json`](../eas.json), CI: [`.github/workflows/ci.yml`](../.github/workflows/ci.yml).

## 0. Điều kiện tiên quyết (một lần)

1. `npm i -g eas-cli` (≥ 16) và `eas login` bằng tài khoản Expo của nhóm; `eas init` để gắn `projectId` vào `app.json`.
2. Profile `development` dùng `developmentClient: true` → cần cài `npx expo install expo-dev-client` trước khi build development.
3. Rollback OTA (`eas update`) cần `npx expo install expo-updates` + `eas update:configure` (thêm `runtimeVersion`, `updates.url` và `channel` cho từng profile). Hiện **chưa** bật — xem §5.
4. Khai báo **EAS Environment Variables** (chỉ giá trị công khai, không bao giờ đặt secret vào `EXPO_PUBLIC_*`):
   - `preview` → `EXPO_PUBLIC_API_URL=https://<staging-host>`
   - `production` → `EXPO_PUBLIC_API_URL=https://<production-host>`
   - (tuỳ chọn) `EXPO_PUBLIC_TURNSTILE_SITE_KEY`, `EXPO_PUBLIC_TURNSTILE_BASE_URL`
5. Android release mặc định **không** cho phép cleartext HTTP (chỉ bản debug được phép) → staging/production bắt buộc HTTPS.

## 1. Cổng chất lượng trước khi cắt release

Tất cả phải xanh trên `main` (CI `Mobile CI` → job `CI Gate`):

```powershell
npm ci
npm run typecheck
npm run lint
npm test -- --ci --coverage
npx expo export --platform android --output-dir .expo/export-check
npx expo export --platform web --output-dir .expo/export-check
npx expo-doctor
```

`expo-doctor` hiện ở chế độ cảnh báo (lệch patch SDK 58, xem `docs/qa/SECURITY_AUDIT.md` §5).

## 2. Cắt tag

1. Cập nhật `expo.version` trong `app.json` theo SemVer (build number Android/iOS do EAS `autoIncrement` + `appVersionSource: remote` quản lý).
2. Commit `chore(release): vX.Y.Z`, mở PR `[M-020] Release vX.Y.Z` → merge sau khi CI xanh.
3. `git tag -a vX.Y.Z -m "DevFlow Mobile vX.Y.Z"` và `git push origin vX.Y.Z`.

## 3. EAS preview → smoke → production

1. `eas build --profile preview --platform android` → APK nội bộ (iOS: `--platform ios` Ad-Hoc, cần thiết bị đã đăng ký).
2. Cài APK trên emulator/thiết bị, trỏ backend staging, chạy:
   - `node scripts/smoke-mobile-e2e.mjs --api https://<staging-host> --mailpit <mailpit-url>`
   - Kịch bản thủ công 1–5 trong `docs/plans/phase-05-offline-resilience-qa-and-release.md` §C → ghi kết quả vào `docs/qa/SMOKE_REPORT.md`.
3. Chỉ khi smoke không còn lỗi P0/P1 và `SECURITY_AUDIT.md` + `SMOKE_REPORT.md` được duyệt: `eas build --profile production --platform all` (Android AAB, iOS App Store).
4. `eas submit --profile production --platform android|ios` → track nội bộ/TestFlight → staged rollout 10% → 50% → 100%.

## 4. Tiêu chí tạm dừng phát hành

Tạm dừng rollout (Play Console *Halt rollout* / App Store *Pause phased release*) nếu một trong các điều kiện:

- Crash-free sessions **< 99.5%** trong 24h đầu của bất kỳ giai đoạn rollout nào.
- Bất kỳ lỗi P0 (mất dữ liệu, lộ token/PII, không đăng nhập được) hoặc tỷ lệ 5xx/412 bất thường từ app phiên bản mới.
- Hàng đợi outbox kẹt (`FAILED`/`CONFLICT_412` tăng đột biến) được báo cáo từ người dùng.

## 5. Hoàn tác (rollback)

- **Lỗi JS/asset (sau khi bật `expo-updates`):** `eas update --branch production --message "rollback to vX.Y.(Z-1)"` từ commit tag cũ, hoặc `eas update:republish --group <update-group-id>` của bản ổn định trước đó.
- **Lỗi native hoặc chưa bật OTA:** halt rollout, build lại từ tag ổn định trước (`git checkout vX.Y.(Z-1)` → `eas build --profile production`) với version mới hơn và submit lại.
- **Dữ liệu offline:** tăng `buster` trong `src/lib/offline-cache.ts` (vd. `m019-v2`) để vô hiệu cache cũ khi schema thay đổi; outbox lưu dưới khóa `devflow-offline-outbox-v1`.

## 6. Universal / App Links (khi có domain production)

- iOS: thêm `ios.associatedDomains: ["applinks:<domain>"]` vào `app.json`, phục vụ `https://<domain>/.well-known/apple-app-site-association`.
- Android: thêm intent filter `https://<domain>` với `autoVerify: true`, phục vụ `https://<domain>/.well-known/assetlinks.json` (SHA-256 của khóa ký EAS: `eas credentials`).
- Đường dẫn cần hỗ trợ: `/verify-email`, `/reset-password`, `/invite`, `/oauth/github/callback`.
