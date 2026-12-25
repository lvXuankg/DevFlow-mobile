# Biên bản Kiểm toán Bảo mật Mobile — M-020

- **Ngày thực hiện:** 2026-12-20
- **Phạm vi:** `DevFlow-mobile` nhánh `feature/M-019-offline-outbox-rfc7807-conflict` (gồm thay đổi M-019 + tệp M-020)
- **Phương pháp:** grep audit toàn `src/`, quét bundle `npx expo export` (Android Hermes + Web), review code các luồng URL/deep link, và bộ test hồi quy tự động [`src/lib/__tests__/m020-security-audit.test.ts`](../../src/lib/__tests__/m020-security-audit.test.ts) (chạy trong CI).
- **Trạng thái duyệt:** ⏳ Chờ duyệt bởi `@xuanle2` và `@tienlam15`.

## 1. Token & Secret Storage

| Kiểm tra | Kết quả | Bằng chứng |
|---|---|---|
| JWT access/refresh chỉ lưu qua `src/lib/token-storage.ts` (`expo-secure-store`) | ✅ Đạt | Chỉ 4 tệp dùng SecureStore: `token-storage.ts`, `biometric-lock.ts`, `push-notifications.ts`, `auth-store.ts`. Test `keeps auth tokens strictly in expo-secure-store`. |
| 0 lần lưu token / mật khẩu / PAT `dfp_*` / `whsec_*` vào AsyncStorage | ✅ Đạt | Các tệp import AsyncStorage (`locale-store`, `theme-store`, `offline-outbox-store` qua `persistent-storage`, `offline-cache`) không chứa token. Invite token, PKCE verifier, deep-link secret chỉ giữ trong RAM (`pending-auth-flow-store`, `deep-links.ts`). |
| Persisted read cache chỉ chứa allowlist, TTL ≤ 24h | ✅ Đạt | `offline-cache.ts`: chặn root `auth`, `search`, `ai`, `gitci`, `account`, `security`; `maxAge` 24h; buster `m019-v1`. Test `never persists search, AI chat, auth or account caches offline`. |
| Outbox không chứa dữ liệu nhạy cảm | ✅ Đạt | Whitelist route `offline-outbox-policy.ts` chỉ gồm task/comment/checklist/notification-read; tối đa 100 mục. |
| Xóa cache + outbox khi đăng xuất / 401 refresh fail / xóa tài khoản | ✅ Đạt | `auth-store.resetPerUserState` và `security-store.wipeAllLocalAccountData` gọi `clearPersistedQueryCache()` + `clearOfflineOutbox()`. `_layout.tsx` xóa cache khôi phục nếu phiên chưa đăng nhập. Test M-019 `sign-out wipes the outbox and persisted cache`. |

## 2. Build Artifact & Env Hygiene

| Kiểm tra | Kết quả | Bằng chứng |
|---|---|---|
| `EXPO_PUBLIC_*` chỉ gồm biến công khai | ✅ Đạt | Chỉ `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_TURNSTILE_SITE_KEY` (site key công khai), `EXPO_PUBLIC_TURNSTILE_BASE_URL`. Test allowlist chặn tên chứa `SECRET/PASSWORD/TOKEN/PRIVATE`. |
| `.env`, `.env.trello` không bị commit | ✅ Đạt | `.gitignore` dòng 34–35 (`.env`, `.env.*`); chỉ `.env.example` được track, không chứa secret. |
| `app.json`, `eas.json` không có secret | ✅ Đạt | `eas.json` chỉ chứa `EXPO_PUBLIC_API_URL` cho profile `development` (`http://10.0.2.2:8080`, emulator). |
| Bundle xuất ra không lộ chuỗi bí mật | ✅ Đạt | Quét `ghp_`, `github_pat_`, `whsec_`, `dfp_`, `sk-`, `AIza`, `PRIVATE KEY`, `TRELLO`, `API_KEY` trên bundle Android + Web: 0 kết quả thật (1 false positive `…isk-modal…listChecklistItems` do bảng chuỗi Hermes nối liền). |

## 3. Deep-Link & Redirect Security

| Kiểm tra | Kết quả | Bằng chứng |
|---|---|---|
| Scheme `devflow` + intent filter host allowlist | ✅ Đạt | `app.json`: `verify-email`, `reset-password`, `oauth`, `invite`, `tasks`, `boards`, `notifications`. Test `registers only the expected devflow:// deep-link hosts`. |
| OAuth redirect cố định `devflow://oauth/github/callback`, PKCE S256, state verify | ✅ Đạt | `src/app/(auth)/oauth/github.tsx` (`OAUTH_REDIRECT_URI`, `verifyOAuthState`). |
| **[FIXED]** URL `authorizationUrl` từ backend chưa được kiểm tra host | ✅ Đã sửa | Trước đây 3 luồng (đăng nhập GitHub, liên kết GitHub ở Profile, re-auth GitHub khi xóa tài khoản) mở thẳng `authorizationUrl`. Đã thêm `isAllowedGitHubAuthorizeUrl` (chỉ `https://github.com/login/oauth/authorize`, không credential/port/subdomain) trong `src/lib/url-allowlist.ts`, áp dụng cả 3 nơi. Mức độ trước khi sửa: **P2** (yêu cầu backend bị chiếm quyền/MITM). |
| Link CI/PR log chỉ `https://github.com` (MOD-27) | ✅ Đạt | `isAllowedGitHubActionsUrl`, `gitci-url-guard.ts`; chặn `javascript:`, `file:`, `user@host`. |
| Markdown link chỉ HTTPS an toàn | ✅ Đạt | `safe-markdown-preview.tsx` → `openSafeExternalHttpsUrl`. |

## 4. Data & Export Safety

| Kiểm tra | Kết quả | Bằng chứng |
|---|---|---|
| CSV formula escaping (`=`, `+`, `-`, `@`, `\t`, `\r`) | ✅ Đạt | `src/lib/csv-export.ts` (`FORMULA_PREFIX_CHARS`, `containsUnescapedCsvFormula`); test Phase 3. |
| Không ghi PII/JWT/PAT/`whsec_` ra `console.*` | ✅ Đạt | 0 lời gọi `console.*` trong `src/` (ngoài test). Test `never logs to the console from app code`. |
| 403/404 IDOR-safe | ✅ Đạt | `ProblemDetailCard kind="notFoundSafe"` không nhắc 403/404/forbidden; test SCR-35. |
| Correlation ID 503/412 rút gọn, copy được, không stack trace | ✅ Đạt | `problem-detail-card.tsx` (`-correlation` testID). |

## 5. Tồn đọng / khuyến nghị (không chặn phát hành)

- **expo-doctor:** 5 gói lệch patch/minor SDK 58 (`expo` 58.1.3→58.1.4, `expo-router` 58.1.0→58.1.1, `@expo/ui` 58.1.2→58.2.0, `react-native-worklets` 0.13.0→0.13.3, `jest-expo` 58.0.16→58.0.17). CI chạy ở chế độ cảnh báo; nên chạy `npx expo install --check` trong một PR riêng.
- **Idempotency:** backend chỉ hỗ trợ `Idempotency-Key` cho board draft; POST comment/checklist khi mất mạng giữa chừng được đánh dấu `UNCERTAIN` và yêu cầu người dùng xác minh trước khi gửi lại (không tự động gửi lại để tránh tạo trùng).
- **Universal/App Links:** chưa có domain production → `ios.associatedDomains`, `assetlinks.json`, `apple-app-site-association` chưa cấu hình (xem Runbook).
