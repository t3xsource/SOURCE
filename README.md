# SOURCE

A premium desktop marketplace and discovery platform for Windows software, built as a
self-contained Electron application.

SOURCE browses, describes and installs open-source Windows software pulled straight from
GitHub. It ships with a curated catalogue, optionally talks to a live GitHub search, and can
answer natural-language questions about software using a local or cloud AI model.

> **Status:** version 1.0.0. The application is functional and the Windows installer builds
> cleanly. The binaries are not code-signed yet, so Windows SmartScreen will warn on first
> launch (see [Code signing](#code-signing)).

## Features

- **Discover** — a curated home feed with featured software, categories and collections.
- **Trending** — the most active projects, ranked from live GitHub data.
- **Search** — instant search across the catalogue and, once a GitHub token is configured,
  across GitHub itself.
- **AI Finder** — ask for software in plain language, in English or French. The Finder builds
  a candidate pool from the catalogue and a live GitHub search, then asks your model to pick
  and describe what genuinely fits. When nothing fits, it widens the search before answering
  instead of returning an unrelated entry.
- **Library** — saved, favourite, downloaded and installed software, kept clearly separate.
- **Software detail** — releases, screenshots, README excerpts, and one-click download of an
  installer or of the source archive.
- **Settings** — GitHub token, AI provider, language (English / French), and general options.
- **Onboarding** — a guided first run that configures the essentials.

## Requirements

- **Windows 10 or 11** (x64) to run the packaged application.
- **Node.js 22** or newer and npm to build from source.
- *Optional:* a GitHub personal access token to raise the API rate limit from 60 to 5,000
  requests per hour.
- *Optional:* [Ollama](https://ollama.com) running locally for on-device AI, or an API key for
  a cloud provider.

## Getting started

```bash
npm install
npm run dev
```

`npm run dev` starts the Electron application with hot reload.

## Building an installer

```bash
npm run dist            # NSIS installer
npm run dist:portable   # single portable .exe
```

Artifacts are written to `release/`:

- `SOURCE-Setup-<version>.exe` — NSIS installer (per-user, customisable install directory).
- `SOURCE-Portable-<version>.exe` — portable build.

The installer icon is generated from the brand assets. If you build from a fresh clone and the
icon is missing, generate it first:

```bash
npm run icons
```

## Configuration

SOURCE never bundles a server. Everything is local, and network access is limited to GitHub and
to the AI provider you choose.

### GitHub

Open **Settings → GitHub** and paste a personal access token. A token with **no scopes** is
enough: SOURCE only reads public repository data. Without a token, SOURCE falls back to the
built-in catalogue and the anonymous rate limit of 60 requests per hour.

### AI

Open **Settings → AI** and pick a provider:

- **Ollama** (default) — runs entirely on this machine. SOURCE detects installed models and can
  pull new ones. A larger model gives noticeably better Finder answers but is slower.
- **Cloud** — Anthropic, OpenAI or a compatible endpoint, using an API key you provide.

Keys are encrypted with the operating system keychain and never leave this computer except in
the requests you make.

## Project structure

```
src/
  main/                 Electron main process
    services/           catalogue, GitHub, AI, downloads, library, settings
    storage/            JSON store and encrypted secret store
    data/               bundled catalogue seed
    ipc.ts              IPC channel handlers
  preload/              contextBridge API exposed to the renderer
  renderer/             React interface (pages, components, stores, i18n)
  shared/               types, IPC channel names and the preload API contract
```

## Tech stack

Electron, electron-vite, React 19, React Router, TypeScript, Zustand, Tailwind CSS, and a
hand-written CSS design system.

## Scripts

| Script                | Purpose                                            |
| --------------------- | -------------------------------------------------- |
| `npm run dev`         | Run the app in development with hot reload         |
| `npm run build`       | Compile main, preload and renderer into `out/`     |
| `npm run typecheck`   | Type-check the Node and web projects               |
| `npm run icons`       | Regenerate the application icons                   |
| `npm run dist`        | Build the NSIS installer                           |
| `npm run dist:portable` | Build the portable executable                    |

## Code signing

Code signing is **not configured**. The build prints
`no code signing certificate configured, signing is skipped`, and Windows will show
"Unknown publisher" plus a SmartScreen prompt when users install SOURCE.

Signing requires a code-signing certificate (an OV or EV certificate from a certificate
authority). Once you have one, set these in a local environment file — never commit them — and
electron-builder will pick them up automatically:

```
CSC_LINK=<path to the .pfx, or its base64>
CSC_KEY_PASSWORD=<certificate password>
```

## Repository

Source code lives at <https://github.com/dav5408d-glitch/source>. The `repository`,
`homepage` and `bugs` fields in `package.json` point there; update them if the repository is
hosted elsewhere.

## License

MIT — see [LICENSE](LICENSE).
