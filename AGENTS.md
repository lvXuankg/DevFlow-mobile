# DevFlow Mobile — AI Agent Workspace Guide

> Entry point for AI agents working in **`DevFlow-mobile`** (Expo SDK 58, React Native 0.88, TypeScript 6, Expo Router, NativeWind v5 / Tailwind CSS v4, Zustand, TanStack Query).

---

## 1. Project Context

- **Mobile Repo:** `D:\project-tren-truong\DevFlow-mobile` (`https://github.com/lvXuankg/DevFlow-mobile`)
- **Backend & Web Monorepo (Sibling):** `D:\project-tren-truong\DevFlow` (Spring Boot 3.4 Modular Monolith serving `/api/v1/*` and STOMP `/ws` on `http://localhost:8080`)
- **Figma Design Source (DevFlow Dawn):** `https://www.figma.com/design/kFW8USUMieMkrjsyhRy3m8/Untitled?node-id=0-1` (11 pages, `SCR-01..35`, `MOD-01..44`, Dark + Daylight Light themes)
- **Trello Board:** `Nhóm 25` (`6aa2a6d90ff05c484f131687`, https://trello.com/b/CKoJR2cC/nh%C3%B3m-25) — Mobile backlog tickets `M-001`..`M-020`.
- **Implementation Plan:** [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md) — 5-phase `UI-First -> Full Feature` master roadmap for `M-001`..`M-020`, linking detailed phase checklists under `docs/plans/phase-01..05-*.md`.

---

## 2. Skills & Rules Index

`.agents/skills/` is the source of truth (shared by Antigravity, Codex, and Cursor); `.claude/skills/` holds thin Claude Code entry points pointing back to it.

### Project Skills (`.agents/skills/`)
| Skill | Purpose | Key Command |
|---|---|---|
| [`mobile-dev`](.agents/skills/mobile-dev/SKILL.md) | Expo Router layout, NativeWind v5/Tailwind v4 (`lightningcss@1.30.1`), SecureStore, RFC 7807 `ProblemDetail`, STOMP, gates | `npm run typecheck`, `npx expo export` |
| [`trello-management`](.agents/skills/trello-management/SKILL.md) | Trello board `Nhóm 25`, lists, cards (`M-001`..`M-020`), checklists | `node .agents/skills/trello-management/scripts/trello.js` |
| [`devflow-apply`](.agents/skills/devflow-apply/SKILL.md) | End-to-end OpenSpec mobile implementation loop + verification gates | `openspec`, `npm`, `expo` |
| `openspec-*` | Spec-driven workflow (`explore`, `propose`, `apply`, `update`, `sync`, `archive`) | `openspec` CLI |

### Project Rules (`.agents/rules/`)
| Rule | Scope |
|---|---|
| [`personal-user-identity.md`](.agents/rules/personal-user-identity.md) *(local, git-ignored)* | Developer identity, local toolchain, preferences |
| [`git-workflow.md`](.agents/rules/git-workflow.md) | Branch naming (`feature/M-<id>-<slug>`), Conventional Commits, PR rules |
| [`response-formatting.md`](.agents/rules/response-formatting.md) | Chat formatting rules (zero Mermaid/KaTeX in chat, clickable links, language) |

---

## 3. Common Operational Commands

```powershell
# Start Expo Dev Server (Expo Go)
npm start

# Run on Android Emulator / Web
npm run android
npm run web

# Verify TypeScript & Metro bundles
npm run typecheck
npx expo export --platform android --output-dir .expo/export-check
npx expo export --platform web --output-dir .expo/export-check

# Trello backlog tickets assigned to current user
node .agents/skills/trello-management/scripts/trello.js list-cards 6aa2a6f3ec35f4c26d96df17 --member xuanle2
```

---

## 4. Production Quality Checklist (Mobile)

- [ ] **Auth & Secrets:** Tokens stored strictly in `expo-secure-store` (never `AsyncStorage`); zero secrets in `EXPO_PUBLIC_*`; clear caches/stores on sign-out or 401 refresh failure.
- [ ] **Error & Edge States:** Handle RFC 7807 `ProblemDetail` (`ApiError.code`, `errors`, `retryAfterSeconds`), loading, empty, offline, and HTTP 412 `ETag`/`If-Match` conflicts cleanly.
- [ ] **Theme & Safe Area:** Verify both Dark and Daylight Light (`DevFlow Dawn`) modes, keyboard avoidance, and top/bottom safe area insets.
- [ ] **Gates:** `npm run typecheck`, `npm run lint` (when configured), tests, and `npx expo export --platform android` pass cleanly.
