# Git Workflow & Commit Guidelines — DevFlow Mobile

This rule defines the Git branching strategy, commit message standards, and pull request workflow for `DevFlow-mobile`.

---

## 1. Branch Strategy

- **`main`**: Stable release branch. Direct feature work should happen on short-lived branches.
- **`develop`** *(when created)*: Active integration branch for mobile sprints.
- **Feature / Fix Branches**: Created from the latest remote tip (`git fetch origin && git switch -c feature/M-<id>-<slug> origin/main` or `origin/develop`).

### Branch Naming Conventions
Always include the Trello mobile ticket ID (`M-XXX`):

| Type | Pattern | Example |
|---|---|---|
| **Feature** | `feature/M-<id>-<short-description>` | `feature/M-001-dawn-design-system` |
| **Bugfix** | `fix/M-<id>-<short-description>` | `fix/M-007-kanban-drag-scroll` |
| **Chore / Setup** | `chore/<short-description>` | `chore/setup-jest-rntl` |
| **Documentation** | `docs/<short-description>` | `docs/update-mobile-readme` |

---

## 2. Commit Message Standards (Conventional Commits)

```text
<type>(<scope>): <short imperative description>

[optional body]

[optional footer: Refs #M-XXX or Closes #M-XXX]
```

### Allowed Types
`feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`

### Allowed Scopes
- Features: `auth`, `inbox`, `board`, `task`, `agile`, `search`, `ai`, `workspace`, `account`, `offline`
- Core / UI: `app`, `ui`, `theme`, `nav`, `api`, `realtime`, `i18n`
- Tooling: `expo`, `ci`, `deps`, `agent`, `docs`

---

## 3. Pull Request Guidelines

- **PR Title Format:** `[M-XXX] <Concise imperative summary>`
- **Merge Strategy:** **Squash and Merge** to keep linear history.
- **Verification before PR:** `npm run typecheck`, `npm run lint`, `npm test` (when configured), and `npx expo export --platform android` pass cleanly.
