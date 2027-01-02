# Changelog

All notable changes to DishLog are documented in this file. One canonical file: the
`## [Unreleased]` section at the top is where every user-facing change lands the
moment it ships.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Changed

- Copy, page titles and seed messages use a comma, colon, middle dot or hyphen where they used an em dash, so the interface reads in the same voice everywhere
- UI foundation: corrected radius scale (12px controls, 16px cards, 24px sheets), added star/strip/verified tokens, shared primitives and the app shell with a five-slot bottom navigation
- Venue screen now matches the POC: hero with freshness strip, segmented Menu/Picks/History views, progress card, search with sort, filter chips with counts, rich dish cards with price, inline stars, note and table actions, and the app bottom navigation
- Shared table rebuilt: one live table session shared across the venue menu and the table view, room card with QR and copy link, inline per-item split chips, split mode previews (Equal, Per item, Item split), per-person breakdown and check-off CTA
- Social surfaces rebuilt: passport view with visited place accordion and filters, redesigned feed and review cards, connections list, and sectioned settings with visibility controls
- Discover, login, claim strip and owner console rebuilt on the app shell: kind chips, filter sheet and tried counts on Discover; sectioned owner console with segmented views and stat cards
- Owner console redesigned: attention-first overview, reports and scans inboxes, sheet-based dish editor with explicit save, publish confirmation sheet, and category and dish reordering
- Dark theme follows the system setting: the palette moved into CSS variables, so screens, sheets, chips and toasts switch with prefers-color-scheme and the light theme looks the same as before
- Empty states on connections and the venue history tab use the shared empty state card with a next step instead of a bare line of text
- Switching bottom nav tabs no longer refetches the page: the client router cache keeps a dynamic route for 30 seconds, so Discover, Table, Feed, Passport and Settings reopen instantly instead of flashing the loading skeleton, and a mutation still calls router.refresh()
- Bottom nav holds four slots in a new order (Feed, Discover, Table, Passport) and Settings left the bar: it opens from a gear in the passport header, and the Settings page points back to the passport

### Added

- Own this place? on the venue page: a signed-in diner who runs a place added by the community can claim it with a contact and a proof note, the claim is reviewed by an operator, and once approved the account becomes the owner with the owner console unlocked and a Verified owner badge on the venue page
- Playwright end-to-end and visual test suite: layout and token assertions, dish sheet and table flows, service worker reload check and committed screenshot baselines
- Owner console demo fixtures script and Playwright owner functional and visual tests
- Skeleton placeholders while a screen loads on Discover, a venue and the shared table, each announced to screen readers as loading; the signed-in screens keep their server redirect instead, because a loading file would turn that redirect into a streamed page
- Share sheets on a venue, a review and a shared table: phones get the native share sheet, other browsers copy the link, and the link opens straight at the menu, the diner's passport log or the table join
- Link previews name what is shared: a venue card carries the name, area, cuisine and kind, a passport carries the display name and stats, a table carries the room code, and every route falls back to a DishLog preview image
- Discover can find people by username or display name: typing a handle opens that diner's passport, an exact handle also finds a private account (marked private profile, so the follow request control is reachable), guests are told to sign in, and blocked accounts stay out of the results

### Fixed

- Service worker no longer serves stale stylesheets: network-first for pages and assets, cache name bumped and registration skipped in dev
- Venue location line no longer repeats the city when the area already names it
- Dark theme contrast on the surfaces that stay dark on purpose: the passport hero card, the active filter chip, the table room card and the table toggle on a dish card use a dedicated hero surface token, so their text no longer washes out when the ink token flips
- Discover and venue menu filter chips scroll sideways only: the chip rail is now tall enough for the 44px tap target and hides vertical overflow, so a swipe pans the chips instead of the row
- Selected state reads in dark mode: the active filter chip, the split picker pill, the dish table toggle and the segmented control now invert to a light pill with dark text instead of using a dark surface that the background barely separated

## [0.1.0] - 2026-12-31

First working build. The phases below shipped together as the v1 line; nothing in
it is simulated, every flow reads and writes the real Supabase project.

### Added

- **Foundation**: Next.js 16 app shell, CI, Supabase migrations and typed schema, auth through magic link, password and Google, row level security, PWA shell, `/api/health`, and JSON export/import.
- **Diner core**: venue discovery and search, menu browse with filter and sort, check/rate/note/tags per dish, flags, community menu verification, derived Picks, real dish history, and a read-only offline cache.
- **Shared table**: create or join a table by 6-character code, link and QR, guest device ids, realtime cart, quantity and split edits with version conflicts, and a server-side bill snapshot (tax, service, largest-remainder rounding, per-member reconcile) with price and menu snapshots.
- **Owner console**: venue list and per-venue console with a draft to publish menu workflow (clone published, edit categories, dishes, price, veg flag and availability, archive the old version, clear stale flags), a diner report queue, and verification counts.
- **Scan pipeline**: private `scan-images` bucket with per-folder uploads, `scan_jobs` RPCs with rate limiting, a provider adapter (manual by default, vision behind env), and an owner Scans tab.
- **Community dishes**: diners propose a dish, other diners confirm or dispute it (3 confirmations with no dispute verifies it), and places can be added without ownership.
- **Taxonomy**: curated `venue_kinds`, `cuisines` and `dish_categories` lookup tables, `venue_cuisines`, city and price band on venues, and `category_slug` on dishes, categories and proposals, mirrored in `lib/taxonomy.ts`.
- **Stable dish identity**: `venue_dishes` is "dish at a venue", so menu snapshots, community proposals and diner logs all key on it and republishing a menu keeps every log and rating.
- **Social layer**: profiles with handle, bio, visibility and follow approval, follow requests, blocks, log likes, profile favourites, content reports, a feed of accepted follows, and per-dish rating averages, all enforced by RLS.
- **Test accounts**: `npm run seed:test-users` creates four confirmed accounts with roles on the sample venue and prints fresh sign-in links.

### Changed

- Offline mode is read-only: cached pages render while mutations are disabled behind a banner.

[Unreleased]: https://github.com/qvesera/menumapper/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/qvesera/menumapper/releases/tag/v0.1.0
