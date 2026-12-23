# Privacy Policy for Picortex

**Effective Date:** December 23, 2026  
**Project:** Picortex (`v0.1.0-alpha`)  
**Maintainer:** Jagan Ganesh (`ganesh.jagan@zohomail.in`)

## 1. Overview

Picortex is a local-first, zero-knowledge encrypted Markdown and PKM workspace. By default, your notes, journals, tasks, calendar events, and knowledge graph stay on your device.

## 2. Data Stored Locally

- **Vault & Content:** Notes, Morning Pages, tasks, calendar entries, graph metadata, and backups are encrypted locally using PBKDF2 key derivation and AES-256-GCM before being written as `*.md.enc.json` envelopes and `vault.meta.json`.
- **Master Key & Recovery:** Vault keys are wrapped locally; Recovery Keys and offline PDF Recovery Kits are generated for your own safekeeping.
- **Preferences & Cache:** UI settings (themes, typography, shortcuts) and build/runtime caches remain local to your machine.

## 3. Optional Sync & External Services

- **GitHub / GitLab Sync (Opt-In):** When you enable sync, Picortex uses OAuth 2.0 Device Flow (no client secret) and stores tokens via OS-level `safeStorage` to sync encrypted vault files to a private `picortex-vault` repository under your chosen account.
- **GitHub Sponsors / Donate Link:** Clicking **Donate** opens `https://github.com/sponsors/jaganganesh` in your browser; GitHub's own privacy policy applies there.
- **No Telemetry or Ad Networks:** Picortex does not include built-in analytics, tracking pixels, or advertising SDKs.

## 4. Your Responsibilities

- Because Picortex is zero-knowledge, the maintainer cannot recover a lost vault passphrase or Recovery Key.
- Keep backups of your Recovery Kit and verify your private sync repository permissions.

## 5. Contact

Questions or privacy concerns: `ganesh.jagan@zohomail.in`.
