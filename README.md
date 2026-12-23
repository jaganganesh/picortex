<div align="center">
  <img src="picortex.png" alt="Picortex logo: a glowing purple-to-cyan brain icon combining organic folds with a central microchip, gear, and circuit traces on a dark background." width="112" />
  <h1>Picortex</h1>
  <p>Local-first, zero-knowledge encrypted PKM &amp; Markdown workspace for desktop.</p>
</div>

Picortex is an open-source Electron + React + TypeScript workspace that keeps your notes, journals, tasks, calendar events, and knowledge graph encrypted locally with **AES-256-GCM**—with optional atomic sync to a private GitHub or GitLab repository.

## Features

- **Zero-Knowledge Local Vault:** PBKDF2 key derivation, dual-slot Master Vault Key wrapping, human-readable Recovery Key + offline PDF Recovery Kit, and an in-app E2EE Inspector for raw `*.md.enc.json` envelopes.
- **Notes:** Nested sub-notebooks with drag-and-drop and sorting, Markdown split/preview editing, fenced code syntax highlighting, templates, and `[[wikilink]]` backlinks.
- **Morning Pages:** Daily distraction-free journal stream, 750-word goal tracker, prompts, and mood metadata.
- **Tasks:** Natural-language quick-add parser, List & Board views, priority filters, and subtasks.
- **Unified Calendar:** Month, Week, and Day views with drag-and-drop task scheduling and persistent panel layout.
- **Knowledge Graph:** Force-directed canvas connecting notes, journals, tasks, events, and tags with physics controls.
- **Atomic Git Sync (GitHub & GitLab):** OAuth 2.0 Device Flow login (no client secret or local Git CLI required), OS-encrypted tokens via `safeStorage`, and bidirectional sync of `vault.meta.json` + `*.md.enc.json` to a private `picortex-vault` repository.
- **Portable Backups & Customization:** Single-file encrypted or plaintext JSON export/import, Material Design 3 light/dark themes, Google Fonts selector, typography scaling, and customizable keyboard shortcuts.

## Development

```bash
npm install
npm run format && npm run check && npm run dev
```

### OAuth Client IDs (Device Flow)

Create a `.env` file in the project root (kept out of Git via `.gitignore`) with your public client/application IDs—no client secrets are needed:

```env
GITHUB_CLIENT_ID=your_github_client_id
GITLAB_CLIENT_ID=your_gitlab_application_id
```

## Sync Notes (Alpha)

- Sync is currently manual (**Sync Now**) and intended for **single-device-at-a-time** workflows.
- Simultaneous offline edits to the same `*.md.enc.json` file are not merged automatically yet; conflict copies and client-side resolution are planned for a post-alpha update.

## Sponsor & Support

If Picortex helps your workflow, consider sponsoring on [GitHub Sponsors](https://github.com/sponsors/jaganganesh) (or via the **Donate** button in **Settings & Preferences**).

## License & Policies

Copyright (C) 2026 Jagan Ganesh.

Licensed under **GPL-3.0-or-later** (GNU General Public License v3.0 or later). See [LICENSE](LICENSE), [PRIVACY.md](PRIVACY.md), and [TERMS.md](TERMS.md) for details.
