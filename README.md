# DevFlow Mobile

Ứng dụng di động cho **DevFlow**, xây dựng bằng **Expo (SDK 58)**, **React Native (0.88)**, **TypeScript**, **Expo Router**, **NativeWind v5 (Tailwind CSS v4)**, **Zustand** và **TanStack Query**.

## Kế hoạch triển khai

Lộ trình phát triển đầy đủ 5 giai đoạn (`UI-First -> Full Feature`) cho 20 ticket `M-001`..`M-020` (35 màn hình `SCR-01..35`, 44 modal `MOD-01..44`) được theo dõi tại [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md), kèm checklist chi tiết từng giai đoạn trong `docs/plans/`.

## Cấu trúc thư mục

```text
src/
├── app/
│   ├── _layout.tsx              # Root layout (SafeArea, QueryClient, Auth hydration)
│   └── (tabs)/
│       ├── _layout.tsx          # Bottom tabs (Trang chủ, Tài khoản)
│       ├── index.tsx            # Kiểm tra kết nối DevFlow API & danh sách Workspace
│       └── account.tsx          # Đăng nhập JWT (SecureStore) & quản lý phiên
├── components/
│   └── status-badge.tsx         # Badge trạng thái dùng NativeWind + cn()
├── lib/
│   ├── api-client.ts            # Fetch client (timeout 10s, Bearer token, auto refresh 401)
│   ├── cn.ts                    # clsx + tailwind-merge
│   ├── env.ts                   # Đọc EXPO_PUBLIC_API_URL (fallback 10.0.2.2 trên Android)
│   ├── problem-detail.ts        # Parser chuẩn RFC 7807 ProblemDetail của DevFlow backend
│   ├── query-client.ts          # TanStack Query + NetInfo onlineManager
│   └── token-storage.ts         # Lưu JWT bằng Expo SecureStore (fallback web)
├── stores/
│   └── auth-store.ts            # Zustand auth state
├── types/
│   ├── auth.ts                  # DTO khớp DevFlow backend
│   └── env.d.ts                 # TypeScript env declarations
└── global.css                   # Tailwind CSS v4 + NativeWind theme tokens
```

## Cấu hình `.env`

Copy `.env.example` thành `.env` (đã được tạo sẵn ở local và git-ignored):

```dotenv
EXPO_PUBLIC_API_URL=http://localhost:8080
```

- **Web / iOS Simulator:** dùng `http://localhost:8080`.
- **Android Emulator:** chạy `adb reverse tcp:8080 tcp:8080` để dùng `http://localhost:8080`, hoặc đổi thành `http://10.0.2.2:8080`.
- **Điện thoại thật (Expo Go cùng Wi-Fi):** đổi thành `http://<IP_LAN_MAY_TINH>:8080` (xem IP bằng `ipconfig`).

## Các lệnh thường dùng

```bash
# Cài dependencies
npm install

# Chạy Expo Dev Server (quét QR bằng Expo Go)
npm start

# Chạy trực tiếp trên Android / Web
npm run android
npm run web

# Kiểm tra TypeScript & Lint
npm run typecheck
npm run lint
```
