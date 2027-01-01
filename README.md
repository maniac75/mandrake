# Mandrake — setup wizard for Stremio & Nuvio

[![Mandrake: guide and wizard for Stremio + Nuvio](public/preview-afiche-en.png)](https://mandrake.maniac75.com)

A step-by-step setup wizard for **Stremio** and **Nuvio**: connect your account, take a verified backup, pick add-ons, review every change, then apply. Built for Spanish-speaking users (UI in Spanish and English).

**Live:** <https://mandrake.maniac75.com> · **Beginner guide (ES):** <https://mandrake.maniac75.com/guia> · **More by maniac75:** <https://maniac75.com>

[![Ko-fi](https://img.shields.io/badge/Ko--fi-support-FF5E5B?logo=ko-fi&logoColor=white)](https://ko-fi.com/maniac75)
[![Discord](https://img.shields.io/badge/Discord-join-5865F2?logo=discord&logoColor=white)](https://discord.gg/twSRxppYfG)
[![GitHub Sponsors](https://img.shields.io/badge/GitHub%20Sponsors-support-EA4AAA?logo=githubsponsors&logoColor=white)](https://github.com/sponsors/maniac75)

> **Unofficial project.** Not affiliated with Stremio, Nuvio, AIOStreams or any add-on author. The wizard does not host, index or link to any media; it only edits the add-on list of *your own* account. You are responsible for how you use third-party add-ons in your country.

## Features

- **Quick install:** after connecting, pick your language and Debrid on a single screen and go straight to the plan; everything else uses the recommended settings (no TMDB key asked, so title matching in AIOStreams stays off until you add one). "Step by step" shows every option.
- **Sign in with Stremio:** approve access on Stremio’s official link page (or scan the QR), no password typed into the wizard.
- **Safe by default:** a verified, encrypted backup is required before any change, and the wizard refuses to apply if the account changed since that backup. Failed applies roll back.
- **Review before apply:** shows what will be added, replaced or removed, and lets you keep your own add-ons.
- **9 content languages:** Latin American Spanish, Spain Spanish, English, Brazilian and European Portuguese, French, Italian, German and Dutch, plus an advanced, ordered list of audio and subtitle languages.
- **Starting points:** Recommended, Minimal, Full, HTTP only (no torrents) or No sources (catalogs, metadata and subtitles only), plus a factory reset to Stremio's official add-ons.
- **AIOStreams + AIOMetadata** set up with sensible defaults for your language, optional Debrid (TorBox, Real-Debrid, AllDebrid, Premiumize, Debrid-Link, EasyDebrid, Offcloud, Debrider) and Easynews (Usenet), with "cached only" mode.
- **Home catalogs:** choose AIOMetadata row groups (streaming services, genres, decades, studios, countries, themes, anime) before installing; optional Gemini AI search.
- **Subtitles and trailers:** SubSense (your language plus English, with optional free SubDL/SubSource keys), OpenSubtitles PRO, optional SubMaker (more sources and AI translation with your Gemini key), optional SubSync (fixes frame-rate drift), Streailer, plus a link to Subtitle Sync (set up on its own page).
- **Result format:** pick how each stream result looks (Light Google Drive, Minimalistic, or Tamtaro's formats, including Apple TV and Nuvio), with a live sample of each. AIOStreams is always built from the current Tamtaro template.
- **Stremio Pro profiles:** set up one profile or all of them; afterwards, copy the whole setup or only the add-ons you pick to another profile (each one backed up first). Trakt, Simkl and MyAnimeList are shared; each profile gets its own Watchly.
- **Copy between apps:** Stremio → Nuvio and Nuvio → Stremio, reusing the same AIOStreams instance.
- **Nuvio extras:** home-screen collections (Watch now, Genres, Decades, Themed, International, and Franchises with your own TMDB key), and one-click copy of the setup to the other profiles of the account. Collections are included in the backup.
- **Watched history:** copy the movies and episodes already watched from one Nuvio profile to another, or from Stremio to a Nuvio profile. It shows the titles first, only adds what is missing and can be undone while the page stays open.
- **Watchly recommendations (optional):** “Because you watched…” rows from your Stremio or Nuvio history, plus one-click Trakt connect for Stremio (auto-detected).
- **Reorder what you have:** move your add-ons and, in Stremio, hide catalogs, right after connecting (a backup is made first).
- **Remember my keys (optional):** service keys saved encrypted in your own browser for the next run.
- **Restore** any previous backup or an exported JSON.
- **Check & update:** one button brings everything up to date (add-ons with a new version and your AIOStreams, each with a backup first), and you can change the result format there. In detail, it finds broken or retired add-ons and removes them; refreshes add-ons that have a new version from their same URL (your keys don't change); and updates your AIOStreams to the latest configuration while keeping your services and keys. It also tests a movie, checks your keys and when your Debrid expires, reconnects Watchly, removes duplicate add-ons and can rebuild AIOMetadata on its own. Always with a backup first.
- **Add-on monitor:** the site checks the add-ons it installs every few minutes, warns you before you pick one that is down and posts outages on Discord; a GitHub Action also opens an issue.
- **Posters with ratings:** free PostersPlus styles (no key, with live preview), RPDB with your own key, or your own pattern (private PostersPlus, Pictorium…).
- **Nuvio quality badges:** a short guide to add a community Fusion badge pack.
- **Optional MDBList key** for watch tracking and MDBList search in AIOMetadata.
- **Nuvio collections your way:** choose which home collections and folders to install, in what order, and whether they're pinned on top.
- **Nuvio app settings:** sets up the profile's own settings (add-on order, detail pages from AIOMetadata, TMDB data) and, with TorBox or Premiumize, turns on Nuvio's Instant Debrid. Only those settings change; the previous ones go into the backup and come back on restore.
- **Simkl and MyAnimeList (optional):** your lists as home rows in AIOMetadata, like Trakt. AIOMetadata also marks on them what you finish watching in Stremio and adds what you put in your Stremio library to "Plan to watch" (can be turned off).
- **Trakt (optional):** one-click Trakt connect for your Stremio account (auto-detected), plus Trakt Up Next and Watchlist rows in AIOMetadata with a validated Token ID.
- **What's new:** see the [changelog](CHANGELOG.md).
- **User guide** in [English](https://mandrake.maniac75.com/guide) and [Spanish](https://mandrake.maniac75.com/guia).

## How it works

- `public/` is the static front end (served by Cloudflare Workers Static Assets).
- `core.js` is the API entry point and `core/*.js` hold the wizard logic by topic (accounts, AIOStreams, services, plan, setup, transfer, review); `worker.js` exposes it as a Cloudflare Worker and `server.js` as a plain Node server (Node 20.11 or later).
- **Stateless:** the server keeps no data. Each backup is encrypted (AES-256-GCM) with a server-side key and handed back to *your* browser, which sends it back when you apply or restore. Backups expire after 30 days.
- Per-IP rate limiting protects the sign-in endpoints.

## Deploy on Cloudflare Workers

```bash
npm install
npx wrangler secret put BACKUP_KEY     # 32 random bytes in base64, e.g. `openssl rand -base64 32`
npm run deploy
```

Local development: put `BACKUP_KEY=...` in `.dev.vars` and run `npm run dev`.

## Self-hosting with Node

Requirements: Node.js 20+.

```bash
npm start            # http://127.0.0.1:8787
```

`PORT` and `HOST` are optional. The backup key is read from `BACKUP_KEY` or generated in `data/wizard.key` on first run (never commit it). Put HTTPS in front of it.

## Privacy

Passwords are used once to sign in and never stored. The server stores nothing; encrypted backups live in your browser and expire after 30 days. Full details: [PRIVACY.md](PRIVACY.md).

## Contributing

Questions and help: [Mandrake Discord](https://discord.gg/twSRxppYfG). Bug reports and ideas are welcome in [Issues](https://github.com/maniac75/mandrake/issues). Please never paste passwords, auth keys, Debrid keys or add-on URLs that contain them.

## Support

If the wizard saved you time, you can support it on [Ko-fi](https://ko-fi.com/maniac75) or [GitHub Sponsors](https://github.com/sponsors/maniac75). Thank you!

## License

[MIT](LICENSE). Stremio and Nuvio names and logos belong to their respective owners and are used only to identify the apps.

---

## En español

Asistente paso a paso para configurar **Stremio** y **Nuvio**: conecta tu cuenta, crea un respaldo verificado, elige complementos, revisa los cambios y aplica. Proyecto **no oficial** y sin relación con Stremio ni Nuvio; no aloja ni enlaza contenido, sólo configura complementos de terceros en tu propia cuenta.

- Úsalo en <https://mandrake.maniac75.com> o sigue la [guía de uso](https://mandrake.maniac75.com/guia).
- Tu contraseña no se guarda y el servidor no guarda nada: los respaldos quedan cifrados en tu navegador y vencen a los 30 días ([detalle](PRIVACY.md)).
- Dudas y ayuda en el [Discord de Mandrake](https://discord.gg/twSRxppYfG).
- Errores y sugerencias en [Issues](https://github.com/maniac75/mandrake/issues), sin pegar claves ni contraseñas.
- ¿Te sirvió? Apóyalo en [Ko-fi](https://ko-fi.com/maniac75) o [GitHub Sponsors](https://github.com/sponsors/maniac75).
- Más proyectos de maniac75: <https://maniac75.com/es/>.

This product uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.
