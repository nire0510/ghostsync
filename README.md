# GhostSync

A privacy-first, end-to-end encrypted clipboard and file sharing tool for syncing between devices on your local network — no cloud storage, no account required.

## Features

- **E2EE Clipboard Sync** — text is encrypted client-side (AES-GCM via Web Crypto API) before it ever leaves your browser
- **Encrypted File Dropper** — drag-and-drop files that are encrypted in-browser; only devices with the same PIN can decrypt them
- **Sensitive Item Mode** — mark clipboard entries as sensitive; they require biometric/password confirmation before being revealed
- **Room-based Pairing** — devices pair via a 6-digit PIN, shareable as a URL or QR code
- **Zero server logs** — the relay server stores only in-memory, ephemeral state; files auto-expire after 10 minutes and empty rooms are purged
- **Privacy Audit Tab** — inspect what was last synced without exposing the plaintext

## How it works

1. The server ([server.ts](server.ts)) is a lightweight Node.js WebSocket relay. It never sees plaintext — it only routes encrypted payloads between peers in the same room.
2. Encryption/decryption happens entirely in the browser ([src/utils/crypto.ts](src/utils/crypto.ts)) using the PIN as the key derivation input.
3. Peers discover each other by joining the same room ID (the PIN). The server broadcasts state changes to all connected peers in that room.

## Getting started

### Prerequisites

- Node.js 18+
- npm

### Install dependencies

```bash
npm install
```

### Run in development

```bash
npm run dev
```

The app will be available at `http://localhost:3000`. Open it on another device on the same network (or another browser tab) and use the pairing PIN or QR code to connect.

### Build for production

```bash
npm run build
npm start
```

## Architecture

```
┌──────────────────────────────────────────────┐
│  Browser A                 Browser B          │
│  ┌─────────────┐           ┌─────────────┐   │
│  │ Encrypt(PIN)│──WS──────▶│Decrypt(PIN) │   │
│  └─────────────┘           └─────────────┘   │
│          │                        ▲           │
│          └──────────┐  ┌──────────┘           │
│                     ▼  │                      │
│              ┌──────────────┐                 │
│              │  GhostSync   │                 │
│              │  WS Relay    │  (no plaintext) │
│              └──────────────┘                 │
└──────────────────────────────────────────────┘
```

## Security notes

- The PIN is used to derive the AES-GCM encryption key — choose a PIN that is not easily guessable when sharing across a network.
- The server holds encrypted data in memory only; no database, no disk writes.
- Clipboard history is capped at 25 items per room; files are capped at 10 and auto-deleted after 10 minutes.
- For best security, use GhostSync on a trusted local network or behind a VPN.

## License

Apache 2.0 — see individual source files for SPDX headers.
