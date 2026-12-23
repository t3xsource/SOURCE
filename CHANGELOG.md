# Changelog

All notable changes to SOURCE are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-12-23

First public release.

### Added

- **Discover** — a curated home feed with featured software, categories and collections.
- **Trending** — the most active projects ranked from live GitHub data.
- **Search** — a single top search bar that queries the built-in catalogue and, once a
  GitHub token is configured, GitHub itself.
- **AI Finder** — plain-language software discovery in English and French. The Finder builds
  a candidate pool from the catalogue and a live GitHub search, then asks the configured model
  to select and describe what genuinely matches. When no candidate fits, it widens the search
  before answering.
- **Library** — saved, favourite, downloaded and installed software.
- **Software detail** — releases, screenshots, README excerpts, and one-click download of an
  installer or of the source archive when no binary is published.
- **Settings** — GitHub token, AI provider, language (English / French) and general options.
- **Onboarding** — a guided first run that configures language, GitHub and AI.
- Custom `Select` component (portal-based popovers), global themed scrollbars and a hand-written
  CSS design system.

### Notes

- The Windows binaries are not code-signed yet, so SmartScreen warns on first launch.
