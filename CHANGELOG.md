# Changelog

What changed in each version of Mandrake, the setup wizard for Stremio & Nuvio. Newest first. Small fixes are grouped with the version they belong to.

## 2.2 — 2 Jan 2027
- **2.2.2** (2 Jan): **Mandrake now tells you when something did not go as planned.** A review of every step found places where a failure was hidden or the message said more than was true:
  - Nuvio collections are only replaced if the backup managed to save the ones you had. Installing, copying to another profile and copying from Stremio all follow this.
  - If a change fails after the backup was made, that backup now stays in your browser so you can restore it. Before, the message said it was saved but it never reached you.
  - If an optional add-on you already had does not respond during an install, the one you had is kept and replaced once the new one answers. Before, you were left without it.
  - Restoring a backup says what could not be brought back: collections, app settings or the home order.
  - Restoring a backup made when Stremio had no custom home order now removes the order saved afterwards. Before, that later order stayed.
  - “Check & update” names the add-ons that did not respond instead of saying everything was up to date.
  - Reconnecting Watchly on Nuvio, updating AIOStreams, and undoing a failed change no longer report success unless it was confirmed.
  - “Quick install” really uses the recommended settings, even if you had picked others in “Step by step”. Your own choices come back when you leave it.
  - Going back to a starting point shows the SubSense keys again, and unticking “keep my catalog order” brings back the order you had made.
  - Opening Mandrake with http:// now always moves to https://.
- **2.2.1** (2 Jan): FenixFlix could not be installed from the website because its server refuses requests from ours. Mandrake now adds it without asking that server; your Stremio or Nuvio connects to it directly.
- **2.2.0** (2 Jan): **FenixFlix is a new optional source for Brazil.** [FenixFlix](https://fenixflix.fenixhub.online/configure) gives direct links to movies and series dubbed or subtitled in Brazilian Portuguese. It works without an account or Debrid. Choose Português (Brasil) as the language and tick it in “Extras”, under “Extra sources”; it is off by default.
  - If you already use FenixFlix with your own supporter link, Mandrake keeps yours as it is.

## 2.1 — 1 Jan 2027
- **2.1.0** (1 Jan): **HdHub is a new optional source.** [HdHub](https://hdhub.thevolecitor.qzz.io) by TheVolecitor gives direct links from websites, with no torrents. It works without Debrid and uses TorBox if you have it. Tick it in “Extras”, under “Extra sources”; it is off by default.
  - **All credit goes to TheVolecitor.** He built HdHub, keeps it running for free, and set up a way for Mandrake to install it without the verification step of his page. Thank you!
  - If HdHub is useful to you, please support him with a donation on [his page](https://hdhub.thevolecitor.qzz.io) and join his Discord from there.
  - If you already set up HdHub yourself on his page, Mandrake keeps yours as it is.

## 2.0 — 31 Dec 2026
- **2.0.3** (31 Dec): “Check & update” now scrolls down to its result. Before, the result appeared below the three options and it looked like nothing had happened. In English, one sentence of that screen was half in Spanish; fixed.
- **2.0.2** (31 Dec): in “Home catalogs”, the “Your lists” group now shows a ticked box like the others, and a line below explains that it is always included while Trakt, Simkl or MyAnimeList is connected. Before, it had no box and looked broken.
- **2.0.1** (31 Dec): “Step by step” is now a button the same size as “Quick install”. Before, it was a small link under it.
- **2.0.0** (31 Dec): **the wizard is reorganised: one question per screen.**
  - **Home:** it only asks which app you use and signs you in. Then one screen asks what you want to do: set up your account, check what you already have, or open Tools.
  - **Tools:** a new screen for everything that is not installing. Copy to another profile, use the same setup in Stremio and Nuvio, watched history, backups, order addons and catalogs, reset the account, and export or import your choices.
  - **Copy to another Nuvio profile** without installing again. Before, it was only offered right after an install.
  - **Watched history from Stremio to Nuvio:** marks as watched in a Nuvio profile the movies and episodes you watched in Stremio. You see the titles first and it only adds what is missing.
  - **Real progress bar:** it shows the steps of the path you chose (2 in Quick install, 4 in Simple, 9 in Custom, 10 on Nuvio). Tap a step you already passed to go back.
  - **Shorter screens:** preferences and metadata are split into smaller ones.
  - **Shorter final screen:** result, test, your AIOStreams key and what to do next. The “Save in browser” button is gone; “Copy both values” and the download remain.

## 1.1 — 27 Dec 2026
- **1.1.3** (28 Dec): **help for people without a TorBox account.** A link next to the TorBox key opens the part of the guide that explains how to create one. The guide now says exactly what the referral code gives: 7 extra days per month bought, on your first purchase.
- **1.1.2** (27 Dec): If AnimES, Latinobrid or Castellanobrid move to a new address, Mandrake now looks it up in the stremio-addons.net directory and installs them from there.
- **1.1.1** (27 Dec): **AnimES works again.** Its old server was shut down, so Mandrake now installs it from its new address. If you already had it, run Mandrake again to replace the old one.
- **1.1.0** (27 Dec): **copy what you already watched to another Nuvio profile.** Connect Nuvio and choose “Copy watched history to another profile”.
  - You see the movies and series that will be added before copying. It only adds what is missing: the other profile keeps everything it had.
  - You can undo the copy while the page stays open.
  - It does not copy what is half-watched in “Continue Watching” or the library. If a profile gets its history from Trakt, Simkl or MDBList, Nuvio shows that history instead.

## 1.0 — 24 Dec 2026
- **1.0.2** (26 Dec): the Subtitle Sync link opens its Spanish page when you use Mandrake in Spanish.
- **1.0.1** (25 Dec): fixes from a full review of the code.
  - **Nuvio collections:** if you untick all of them, none is installed. Before, all five were.
  - **Copying between Stremio and Nuvio** works right after you change something on the page, like reordering or removing add-ons. Before, it stopped with an error.
  - **Nuvio plan:** it no longer says Cinemeta is kept. Nuvio doesn't use it.
  - **Main AIOStreams server down:** the page now tells you the backup one will be used.
  - **Guide and texts:** correct step numbers, where to connect Trakt, and Latinobrid also works with Offcloud.
  - The Christmas card is gone. If you added the “Christmas Movies” row, it stays in your account.
  - Old code that was no longer used is gone.
- **1.0.0** (24 Dec): Mandrake leaves 0.x. This version brings together the latest changes:
  - **Backup AIOStreams server:** if the main one is down while you set up, your AIOStreams is created on a backup server with the same setup, and the last screen tells you. Existing installs are not moved.
  - **Stats panel:** installs per day, Stremio vs Nuvio, and the countries where Mandrake is used. Only totals, no personal data.
  - **Clearer home page:** a short explanation of what Mandrake does, with three common questions.
  - **Castellanobrid:** new option for Spanish from Spain. **Jackettio** is no longer offered, because its public server closes on 1 Jan 2027.
  - **Clearer messages** when Stremio or Nuvio has an outage.

## 0.55 — 13 Dec 2026
- **0.55.22** (24 Dec): new installs now have a **backup AIOStreams server**. If the main one (Midnight) is down while you set up, your AIOStreams is created on aiostreams.fortheweak.cloud (Yeb) with the same setup, and the last screen tells you. Existing installs are not moved. The privacy page names both servers.
- **0.55.21** (24 Dec): the home page now has a short explanation of what Mandrake does, with three common questions. Page titles and descriptions are clearer in search results.
- **0.55.20** (19 Dec): new **stats** button next to the install counter. It opens a panel with installs per day, Stremio vs Nuvio, and the countries where Mandrake is used. Only totals, no personal data.
- **0.55.19** (19 Dec): the install counter now also keeps a permanent count per day: installs by app (Stremio or Nuvio) and by country, and failed installs. Only numbers and 2-letter country codes, no personal data.
- **0.55.18** (19 Dec): the AIOStreams status check now waits up to 20 seconds, like the install itself. A slow moment on the AIOStreams server no longer shows it as offline on the home page or in the outage notices.
- **0.55.17** (19 Dec): new **Castellanobrid** option under Spanish addons (Spanish from Spain only, by the author of Latinobrid; needs TorBox, Premiumize or Offcloud). **Jackettio** is no longer offered: ElfHosted switches off its public instance on 1 Jan 2027. If you already have it, the plan offers to remove it and "Review my setup" marks it as retired.
- **0.55.16** (18 Dec): when Stremio or Nuvio answers with an error page instead of data (an outage or a block on their side), the wizard now says so plainly and asks you to wait a few minutes, instead of a technical message. The anonymous counters also keep the status code of that answer, to tell an outage from a block.
- **0.55.15** (17 Dec): from 15 to 31 December the home page shows a **Christmas card** with one button that adds Stremio's own **“Christmas Movies”** row to your Stremio or Nuvio account. It saves a backup first, adds only that addon at the end of your list and changes nothing else.
- **0.55.14:** Jackettio no longer breaks the whole setup. Its public server sometimes answers the wizard with a "rate limit" message instead of its manifest; the wizard saved that message and Stremio then showed only the default addons. Now it uses a saved copy of Jackettio's manifest, or skips the addon. Thanks to the Discord user who helped find it.
- **0.55.12:** the wizard no longer saves an addon that came back without a valid manifest. Stremio accepted it, but its apps then showed only the default addons. This happened with StremThru Store and some Debrid keys (EasyDebrid); now that addon is skipped and nothing else changes.
- **0.55.1:** the addon outage notices in Discord are now checked **every hour** by the site itself (before, they ran about once a day), and each addon gets its own **“back”** notice as soon as it responds again, even if another one is still down.
- **0.55.0:** on Stremio accounts with a paid plan, the home screen now **really follows the order you pick in the wizard**. Stremio keeps its own saved home order on those accounts and it was winning over the wizard's; now the wizard saves your order there when it installs or copies to a profile, with “Top Picks for You” first and the other Watchly rows switched off. The order you had before goes into the backup and comes back with your addons if you restore it. New option under “Home catalogs”: **“Don't order the catalogs; keep the setup I already have”** rebuilds the catalogs you have today, with the same names and in the same order, and leaves your Stremio home order alone. Lists you added by hand in AIOMetadata cannot be kept, and the result tells you which ones.

## 0.54 — 12 Dec 2026
- **0.54.5:** new base order for the home rows: **Latest** first, then **Trending**, then your personal lists (Trakt, Simkl, MyAnimeList), then the rest. With Watchly on, “Top Picks for You” stays at the very top. You can still reorder everything with the arrows.
- **0.54.4:** “Backup and restore” now lets you **pick which backup to restore**, with its date and number of addons; before it always restored the latest one. Catalog groups you tick (Top 10, decades, studios, countries, themes, anime) now reach the **home screen**, not only Discover. On Stremio the wizard no longer continues with more than **100 catalog rows**, and explains it clearly if Stremio rejects a setup for being too large. The “Remove WatchHub” checkbox now does what it says. No more false “new version” notice right after installing with anime. Stremio’s local files addon is kept by default.
- **0.54.3:** “Review and update” no longer reports new versions for addons that did not change. It was comparing against the copy the Stremio app rewrites in its own format.
- **0.54.2:** your personal lists (Trakt, Simkl, MyAnimeList) are now one more item in the home catalog order. They start first and can be moved with the arrows like any other group.
- **0.54.1:** no more collapsible menus anywhere on the wizard pages, and shorter texts. The home catalog groups show only their titles, in columns that read top to bottom. Connecting Trakt for Stremio moved to the “Tracking and recommendations” page. The final screen is much shorter: small links for the AIOStreams key, fewer instructions, and other Stremio profiles before the Nuvio button. The home-row reorder on the final screen was removed; addons can still be reordered in step 1.
- **0.54.0:** every option is now **in view**: the collapsible menus are gone, texts are shorter and the pages are more compact. New options: a **maximum file size** (hides results heavier than the limit), a fifth starting point, **No sources** (only catalogs, metadata and subtitles; your video addons stay as they are), **ordering the home catalog groups** with arrows, and optional home rows from the **Stremio & Nuvio ESP** community lists (thanks to them). The guides gained a **“How to read a result”** section. The notice about the new address was removed.

## 0.53 — 9 Dec 2026
- **0.53.7** (11 Dec): Mandrake now has a **Discord** for questions and help, linked from the page footer, the final screen, the guides and the README.
- **0.53.6** (10 Dec): new results format, **Light Google Drive in 4 lines**: same look as Light Google Drive, with size and languages on one line, for TV apps that cut off the fifth line.
- **0.53.5:** failed setups now log a short anonymous reason code (service, HTTP status, fixed code), so failures can be diagnosed. Privacy policy updated.
- **0.53.4:** every key field now uses the same link under the box (Trakt, Simkl and MyAnimeList included). Debridio is shutting down, so its field stays for existing users but no longer links to sign-up. The guide lists every Debrid service the wizard accepts.
- **0.53.3:** code comments translated to English. No change in how the wizard works.
- **0.53.2:** a "What's new" link next to the version, pointing to this changelog.
- **0.53.1:** the guide is now called **User guide**. The page invites first-time users to read it, and the final screen links to it under "What's next?".
- **0.53.0:** a public counter of successful installs under the title.

## 0.52 — 9 Dec 2026
- **Nuvio app settings:** the wizard sets up the profile's own settings: it follows the add-on order, uses AIOMetadata for detail pages and turns on TMDB data. With TorBox or Premiumize it also turns on Nuvio's **Instant Debrid**. Only those settings change; the previous ones go into the backup and come back on restore.
- **Pin collections on top:** an option to show the Nuvio home collections before the add-on rows.

## 0.51 — 3 to 9 Dec 2026
- **0.51.16:** if your add-ons changed since the backup, the plan makes a new backup and checks again instead of stopping.
- **0.51.14 – 0.51.15:** the guides got the same ES · EN switch as the wizard, links to more apps by maniac75, and catch up with recent changes.
- **0.51.9 – 0.51.13:** new address, **mandrake.maniac75.com** (old addresses redirect), and the repository is now maniac75/mandrake.
- **0.51.4 – 0.51.8:** AIOStreams is built on the current Tamtaro template, with a **result format picker and live preview**, 4K results before 1080p, and a **"Bring everything up to date"** button in Check & update.
- **0.51.0 – 0.51.3:** the chosen Stremio profile is kept when applying, and the version is shown on the page. Internal reorganization with no visible change.

## 0.50 — 2 Dec 2026
- Full review: unused code removed, English gaps filled, more automated tests.
- Copying to a profile replaces the AIOStreams, AIOMetadata or Watchly it already had instead of leaving two.

## 0.49 — 2 Dec 2026
- **Stremio Pro profiles:** set up one profile or all of them, and copy a whole setup or chosen add-ons to another profile.

## 0.48 — 2 Dec 2026
- **Check & update tells you if everything works:** a test search, key and Debrid expiry checks, Watchly, duplicates, AIOMetadata and Nuvio.
- The service warning says which service is down.

## 0.47 — 2 Dec 2026
- Simkl and MyAnimeList lists fill themselves from Stremio.
- Copying to Nuvio or Stremio in three guided steps.
- Watchly uses your own TMDB key.

## 0.44 – 0.46 — 1 Dec 2026
- **New look:** paper, ink and red, with clearer menus and fields.
- **Quick install:** language and Debrid on one screen, straight to the plan.
- Spanish installs prefer the original audio, then the dub.
- A green check or red cross on each key as you type.

## 0.37 – 0.43 — 1 Dec 2026
- **Simple mode by default:** one topic per screen, with instructions on each.
- **Automatic test after setup**, and missing add-ons are retried and installed automatically.
- Your choices (never your keys) survive a page reload.
- Readable type: bigger text and shorter explanations.

## 0.35 – 0.36 — 1 Dec 2026
- Richer subtitles: SubSense with English fallback, optional SubDL and SubSource keys, and optional SubMaker.

## 0.33 – 0.34 — 30 Nov 2026
- **Check & update:** refreshes your add-ons and updates AIOStreams while keeping your keys.
- New AIOStreams installs run on a stable instance, with your own TMDB key.

## 0.31 – 0.32 — 29 Nov 2026
- **Automatic backup** right after connecting your account.
- A plain-language plan before applying: what is kept, added and removed.

## 0.29 – 0.30 — 28 Nov 2026
- **New name: Mandrake.** The old address redirects.

## 0.26 – 0.28 — 24 to 26 Nov 2026
- Choose and order Nuvio collections and folders.
- Simkl and MyAnimeList lists in AIOMetadata.
- Subtitle Sync tip (an external tool, linked at its author's request).

## 0.24 – 0.25 — 19 to 21 Nov 2026
- **Sign in with Stremio's official site** (no password typed into the wizard), with QR code and email as alternatives.

## 0.19 – 0.23 — 19 Nov 2026
- 9 content languages, Watchly with a Trakt guide, and home customization after installing.
- One-click Trakt connect for Stremio, plus Trakt Up Next and Watchlist rows.
- Key checks for Premiumize, AllDebrid, Debrid-Link, EasyDebrid, Offcloud, Debrider, RPDB and Easynews.
- Optional "remember my keys" in this browser.

## 0.14 – 0.18 — 15 to 16 Nov 2026
- Runs on Cloudflare Workers; the server keeps no copy of your backups.
- Nuvio home collections and apply to several Nuvio profiles.
- Copy between Stremio and Nuvio.
- "Check my setup" and a daily add-on monitor.
- The language follows your browser (Spanish or English).

## 0.13 — 15 Nov 2026
- First public release.
