# Contributing to SanMap Studio

Thank you for helping improve SanMap Studio.

## Before you start

- Search existing issues before opening a new one.
- Use a feature request for product proposals and a bug report for reproducible defects.
- Do not attach or commit proprietary GTA San Andreas assets.
- For security vulnerabilities, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Development setup

Use Windows 10/11, Node.js 22.13 or newer, and pnpm 11.8.0.

```powershell
corepack enable
pnpm install --frozen-lockfile
pnpm dev
```

## Architecture rules

- Project and Pawn data stay in native GTA Z-up coordinates. Use the established helpers at the renderer boundary.
- Persistent map changes belong in the project store and must preserve dirty state and undo/redo.
- Asset parsing stays outside the renderer and crosses typed IPC as serializable data.
- Do not add GTA models, textures, archives, or extracted game data to tests or examples.

Read `AGENTS.md` and `.agents/AGENTS.md` for the maintained architecture map and invariants.

## Before a pull request

Run the complete verification suite:

```powershell
pnpm run agent:check
pnpm test
pnpm run lint
pnpm run typecheck
pnpm run build
```

Keep pull requests focused, explain user-visible behavior, and include regression tests when changing parsing, transforms, project data, or Pawn output.

By contributing, you agree that your contribution is licensed under the project's [MIT License](LICENSE).
