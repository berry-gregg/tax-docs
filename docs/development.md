# Development

## Run from source

The only runtime you need is [Bun](https://bun.sh). No Node, npm or database install.

```bash
bun install
cp .env.example .env.local   # optional: set OPENROUTER_API_KEY, or add it later in Settings > AI
bun run dev
```

| Service | URL |
|---------|-----|
| Client (Vite, proxies `/api`) | <http://localhost:5173> |
| API (Hono) | <http://127.0.0.1:3000> |

Development uses an in-memory MongoDB, seeded with the demo book on first boot. Data disappears when the process exits.

To keep data between runs, use Docker:

```bash
bun run db:up                # start MongoDB (db:down to stop)
# set MONGODB_URI=mongodb://127.0.0.1:27017 in .env.local
bun run seed                 # or: bun run seed -- --reset
bun run dev
```

## Source layout

```text
design-system/   Tokens, CSS, visual catalog
src/server/      Hono API, config, MongoDB, pipeline, validation, seed, OpenRouter
src/desktop/     Windows app: starts the server, opens the window, shuts down cleanly
src/client/      Vite app: shell chrome, param router, page registry, fetch layer
src/shared/      Zod schemas and constants shared by both sides
scripts/         Dev orchestration, seed, demo-docs generator, smoke
packaging/       Windows installer and its install test
tests/           Bun test suite
demo-docs/       Tracked TY2025 document pack + figures.json ledger
```

Zod parses at every boundary: HTTP bodies, Mongo reads, extraction output, engine payloads. Wire shapes live in [src/shared/schemas/api.ts](../src/shared/schemas/api.ts), so a row gains a field in exactly one place and both sides parse the same schema.

## The Windows app

`TaxDocs.exe` is the same server and client, compiled with Bun, plus an official MongoDB build that it starts and stops itself. The window is Microsoft Edge (or Chrome) in app mode with its own profile.

```mermaid
flowchart LR
    W["App window<br/>Edge or Chrome"] -->|"127.0.0.1 only"| E["TaxDocs.exe<br/>server and client"]
    E --> M[("mongod.exe")]
    E --> K["Windows Credential Manager<br/>OpenRouter key"]
    M --> F["%LOCALAPPDATA%/TaxDocs"]
    E -->|"uploaded files"| F
    E -->|"documents to read"| O["OpenRouter"]

    classDef ext fill:#f5f3ff,stroke:#7c3aed,color:#4c1d95
    class O ext
```

```powershell
bun run build:windows                 # build\windows; downloads MongoDB once and checks its SHA-256
ISCC packaging\tax-docs.iss          # build\installer\TaxDocs-Setup.exe (needs Inno Setup 6)
```

The build also needs Visual Studio or its free Build Tools with C++, which supply the runtime files that MongoDB depends on.

Logs are in `%LOCALAPPDATA%\TaxDocs\logs`.

**Releasing:** set `version` in `package.json`, then push a matching `v` tag. GitHub Actions runs the tests, builds the installer, and installs, uses, upgrades and uninstalls it on a clean machine. It publishes only if all of that passes.

## Configuration

Read in exactly one place: [src/server/config.ts](../src/server/config.ts).

| Variable | Default | Required | Notes |
|----------|---------|----------|-------|
| `OPENROUTER_API_KEY` | none | For uploads | Or save one in **Settings > AI**. This one wins if both are set |
| `OPENROUTER_MODEL` | `google/gemini-3.7-flash` | No | Any slug with PDF + structured output |
| `MONGODB_URI` | none | No | Unset means in-memory MongoDB |
| `MONGODB_DB` | `tax_docs` | No | |
| `PORT` | `3000` | No | API only; Vite is fixed at `5173` |
| `HOST` | `127.0.0.1` | No | There is no sign-in, so any other address exposes client data to your network and turns off the local-only check |
| `NODE_ENV` | `development` | No | |
| `UPLOADS_DIR` | `data/uploads` | No | Runtime uploads (git-ignored) |

Secrets go only into the client library - never a log, error, URL, or client payload.

## Scripts

```bash
bun run dev          # API :3000 + Vite :5173
bun run dev:server   # API only
bun run dev:client   # Vite only
bun run seed         # seed if empty (-- --reset to rebuild)
bun run demo-docs    # regenerate demo-docs/
bun run smoke        # live pipeline check (costs tokens)
bun run test
bun run typecheck
bun run build
bun run preview
bun run build:windows # Windows app folder
bun run db:up        # Docker MongoDB (db:down to stop)
```

**Quality gate:** `bun run typecheck && bun run test && bun run build`. All three pass before a change is done; `smoke` stays out because it spends tokens.

Tests run on `bun:test` and mock only at system boundaries. Persistence tests use the real driver against in-memory Mongo. See [.cursor/rules/testing.mdc](../.cursor/rules/testing.mdc).
