---
name: mobile-dev
description: DevFlow Mobile rules and commands (Expo SDK 58, React Native 0.88, React 19, TypeScript 6, Expo Router, NativeWind v5 / Tailwind CSS v4, Zustand, TanStack Query, Expo SecureStore, STOMP realtime). Use before adding or changing anything under src/ - routes, components, API clients, stores, realtime sync, tests - or when running npm/expo scripts.
---

# DevFlow Mobile

## Commands (run in repo root)

| Goal | Command |
|---|---|
| Start Expo Dev Server (Expo Go / QR) | `npm start` |
| Start Android / iOS / Web | `npm run android` / `npm run ios` / `npm run web` |
| TypeScript check (CI gate) | `npm run typecheck` |
| Lint | `npm run lint` |
| Verify Android bundle (Hermes + NativeWind) | `npx expo export --platform android --output-dir .expo/export-check` |
| Verify Web bundle (Tailwind CSS + SSR routes) | `npx expo export --platform web --output-dir .expo/export-check` |

Before opening a PR, run `npm run typecheck`, `npm run lint` (when ESLint is configured), unit/component tests (once added in `M-001`), and verify `expo export` passes with zero errors (clean up temporary output dirs afterwards).

## Layout

```text
src/
├── app/            # Expo Router routes ONLY (never co-locate utils/types/components here)
│   ├── _layout.tsx
│   └── (tabs)/
├── components/     # Reusable UI components (kebab-case, e.g. status-badge.tsx)
├── lib/            # api-client.ts, problem-detail.ts, token-storage.ts, query-client.ts, env.ts, cn.ts
├── stores/         # Zustand stores (auth-store.ts, theme-store.ts, etc.)
├── types/          # Backend DTO mirrors (auth.ts, board.ts, env.d.ts, css.d.ts)
└── global.css      # Tailwind CSS v4 + NativeWind v5 theme tokens
```

## Rules

- **API calls**: use `apiClient` / `apiRequest` from `src/lib/api-client.ts` (native `fetch` — do NOT add `axios`). Base URL comes strictly from `API_BASE_URL` (`EXPO_PUBLIC_API_URL`, never hardcode host IPs or secrets). Parse responses with `readJsonResponse` and branch on `ApiError.code` / `problem.errors`, never on translated message text. Support `If-Match` / `ETag` on task/comment mutations (`M-002`).
- **Cancellation & Timeouts**: pass `AbortSignal` from TanStack Query `queryFn({ signal })` into `apiClient`. Keep explicit request timeouts.
- **Auth & Secrets**: store JWTs ONLY in `expo-secure-store` via `src/lib/token-storage.ts` (never `AsyncStorage`). Clear TanStack Query cache and per-user Zustand stores on logout or 401 refresh failure. Never put secrets in `EXPO_PUBLIC_*` env vars.
- **Realtime**: STOMP subscriptions (`/topic/boards/{boardId}`, `/topic/boards/{boardId}/presence`, `/user/queue/notifications`, `/user/queue/chat`) must reconnect cleanly after JWT refresh and `AppState` foregrounding, applying server events idempotently.
- **State**: TanStack Query for server state; Zustand for cross-screen client state (`auth`, `theme`, `offline outbox`); local `useState` otherwise.
- **Styling & NativeWind v5**: Tailwind CSS v4 utilities + `cn()` from `src/lib/cn.ts`. Keep `lightningcss` pinned at `1.30.1` in `package.json` (`overrides` + `resolutions`) until `react-native-css` supports newer `lightningcss`. Support both Dark and Daylight Light themes (`DevFlow Dawn`, Figma `kFW8USUMieMkrjsyhRy3m8`).
- **Platform & Safe Area**: prefer `process.env.EXPO_OS` over `Platform.OS`, `react-native-safe-area-context` or `<ScrollView contentInsetAdjustmentBehavior="automatic" />` over RN `SafeAreaView`, and `useWindowDimensions` over `Dimensions.get()`.
- **Types**: mirror DevFlow backend DTO records (`../DevFlow/backend/*-api`) accurately including nullability. No `any`.

## Done means

- `npm run typecheck` passes with 0 errors.
- `npx expo export --platform android` (and `--platform web` when applicable) bundles cleanly.
- Loading, empty, offline, and RFC 7807 error states are handled cleanly in both Dark and Light themes.
- Verified in Expo Go or Android Emulator against the live DevFlow backend.
