<p align="center"><img src="assets/favicon.svg" width="120" alt="Sync Ratio logo"></p>

# Sync Ratio

**A mood journal with a year grid, an HTTP page, and tools for your agents. Written in Blood.**

`Blood 0.0.26` · `pre-alpha` · `HTTP + UTCP + MCP` · `one binary`

Write as many entries a day as you like. Each has text, one or more mood words ("relaxed", "worried") and an optional photo. Every day becomes one square of a year grid, coloured by the day's main mood. Edits keep their history, deletes go to a 30-day trash, and every entry records which agent or page wrote it and the time zone it was written in.

One port speaks three ways: a web page for you, a UTCP manual and `POST /tools/<name>` for scripts, and MCP at `/mcp` for agents. All three read one tool registry, so they always offer the same tools.

Fair warning: Blood is pre-alpha and its HTTP stack has not been audited. **Sync Ratio has no authentication and no TLS.** It listens on `127.0.0.1` only. Reach it from elsewhere through a trusted private network or a reverse proxy that does the authenticating; never put it on the open internet.

## Endpoints

| Path | What |
|---|---|
| `GET /` | The page: year grid, day view, add/edit/delete, day-mood override, trash, export links |
| `GET /utcp` | UTCP manual (one HTTP call template per tool, arguments under `body`) |
| `POST /tools/<name>` | Call a tool with a JSON object body |
| `POST /mcp` | MCP over streamable HTTP (stateless: one JSON reply per POST) |
| `POST /photos`, `GET /photos/<name>` | Upload a photo (raw image bytes as the body), fetch it back |
| `GET /export.json`, `GET /export.md` | Download the journal (query: `from`, `to`, `trashed=1`); photos are referenced by path |
| `GET /healthz` | `ok` |
| `GET /assets/...` | The page's stylesheets, fonts and favicon, read from the assets directory (see Settings) |

## Tools

Listed at `/utcp` and over MCP `tools/list`. Defined once in `src/tools.blood`; a test checks every listed tool is dispatched.

| Tool | Does |
|---|---|
| `add_entry` | Add an entry: text, mood words, optional `date` (backfill), `time`, `photo`, `source`, `tz`. Returns the resolved `date`, `tz` and UTC instant `at` |
| `get_day` | One day: its entries, main mood and family counts (optional `tz` decides "today") |
| `update_entry` | Edit text, moods, date, time, photo or `tz`; the old version is kept as a revision; `source` records who edited |
| `delete_entry` | Move an entry to the trash (restorable for 30 days) |
| `restore_entry` | Bring an entry back from the trash |
| `list_trash` | Entries in the trash |
| `set_day_mood` | Set a day's main mood by hand; omit `family` to clear it |
| `missed_days` | Days with no entry |
| `list_moods` | Mood families and their words |
| `add_mood` | Add a word under a family; `color` (`#rrggbb`) only when the family is new. The same word in the same family is a no-op, in another family a 409 |
| `get_today` | The date, time, UTC offset and UTC instant now in a `tz` (default zone reported as `default_tz`) |
| `export_journal` | The whole journal as JSON or Markdown (`format`, optional `from`, `to`, `include_trashed`) |
| `search_entries` | Search by text, mood word, family and date range |
| `get_range` | Main mood per day plus family counts, for a date range |

## Moods and the main mood of a day

Mood words belong to a family; the family sets the square's colour and the word sets the shade (each later word in a family is 14 percent lighter, up to 42). The starter families are seeded on first run: calm, energetic, joyful, content, sad, anxious, angry and tired. Add more words or families any time with `add_mood`.

The day's main mood:

1. A family counts **once per entry**: an entry with three calm words is one calm vote, the same as an entry with one.
2. The family with the most votes wins.
3. On a tie, the family of the **latest** entry (ordered by its time, then its id) that holds a tied family wins. If that entry holds several tied families, the one of its first-listed word wins.
4. The shade comes from the winning family's most used word (a tie goes to the latest entry's word).
5. `set_day_mood` overrides all of this and stays when later entries arrive, until cleared.

## Dates, time zones and who wrote it

Each entry stores its wall-clock `date` and `time`, the IANA zone `tz` its writer was in, and the matching UTC instant `at`. The entry's day is the date in that zone, so a 10 PM entry that is already tomorrow in UTC stays on the writer's date. Revisions keep `tz` and `at` too. An explicit `date` always wins as the day, and `at` is computed from it; a date after today in the entry's zone is refused.

Mutating tools take an optional `tz`. Without one the server uses `SYNC_RATIO_DEFAULT_TZ` (default `UTC`). The page sends the browser's zone with each new entry and uses it for "today"; if the browser's zone is not supported it falls back to the server default and says so. Responses show the offset in effect (`utc_offset`).

Blood's std has no zone database, so the supported zones are built in with US and Canadian rules (daylight time from the second Sunday of March to the first Sunday of November, 02:00 local): America/Phoenix, Denver, Boise, Edmonton, Chicago, Winnipeg, New_York, Toronto, Detroit, Los_Angeles, Vancouver, Tijuana, Anchorage, Pacific/Honolulu and UTC. Anything else gets a 400. The rules are right from 2007; earlier dates can be an hour off. In the repeated hour when daylight time ends, a bare wall-clock time reads as the first (daylight) one.

Every entry and revision also has a `source`: the agent name or `page` that saved that version. `add_entry` and `update_entry` take an optional `source` (default `unknown`). Delete, restore and `set_day_mood` change no entry content, so they carry no source. Databases made before `source`, `tz` and `at` existed are migrated in place on start.

## Build, test, run

Needs Blood 0.0.26 (built and tested with that version) and Clang 16+ with lld. `scripts/dev` borrows Clang from a one-off `nix shell`; elsewhere set `BLOOD_CC` and call `blood` directly.

```sh
scripts/dev test      # blood test (unit tests; no network, no files)
scripts/dev check     # blood check + blood lint (the finish gate)
scripts/dev build     # regenerates src/page.blood, builds dist/sync-ratio
scripts/dev run       # foreground on a scratch data dir (.scratch-data)
```

`assets/index.html` is the page (plain HTML, CSS and JS, no dependencies); `scripts/embed-page.sh` compiles it into `src/page.blood`. Edit the HTML, then `scripts/dev page`. The look follows the shared design system (`DESIGN.md`): `assets/tokens.css`, `assets/theme.css`, self-hosted fonts and the favicon live in `assets/` and are served at `/assets/...`, so a binary run from elsewhere needs them beside it or `SYNC_RATIO_ASSETS` set.

Try it:

```sh
scripts/dev build && scripts/dev run &
curl -s -X POST -d '{"text":"slow morning","moods":["relaxed"]}' http://127.0.0.1:8492/tools/add_entry
curl -s -X POST -d '{"date":"2026-03-01"}' http://127.0.0.1:8492/tools/get_day
curl -s -X POST -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' http://127.0.0.1:8492/mcp
```

Photos: `curl -s --data-binary @pic.jpg http://127.0.0.1:8492/photos` returns `{"name": ...}`; pass that name as `photo` to `add_entry` or `update_entry`. JPEG, PNG, GIF and WebP up to 8 MiB are accepted, checked by their first bytes, and stored under a server-chosen name.

## Settings

| Variable | Default |
|---|---|
| `SYNC_RATIO_DATA_DIR` | `~/.local/share/sync-ratio` |
| `SYNC_RATIO_PORT` | `8492` (loopback only) |
| `SYNC_RATIO_ASSETS` | `assets/` beside the executable (when it holds `tokens.css`), else `~/.repositories/sync-ratio/assets`: where `/assets/...` files are read from on each request |
| `SYNC_RATIO_DEFAULT_TZ` | `UTC`: the zone for callers that name no `tz`. Shown in the UTCP manual under `timezone` |
| `SYNC_RATIO_PUBLIC_BASE_URL` | unset: the UTCP manual builds its URLs from the request's `Host` and `X-Forwarded-Proto` headers. Set it (for example `https://your-host.example:8448`) behind a proxy that does not forward them |

## Run as a service and reach it from other machines

```sh
scripts/dev install   # copies the binary to ~/sync-ratio, links deploy/sync-ratio.service, restarts
scripts/dev status
EXPOSE_PORT=8448 scripts/dev expose   # optional: tailscale serve --bg --https=8448 http://127.0.0.1:8492
```

`install` copies `assets/` to `~/sync-ratio/assets`, where the binary finds it. It sets up a systemd user service. The binary is dynamically linked against the glibc of the build shell, so `install` also adds a nix GC root for it. To pass settings to the service, uncomment or add `Environment=` lines in `deploy/sync-ratio.service`. Exposing it with Tailscale Serve (or any proxy) is your decision; the app itself has no login, so only expose it to networks you trust.

## Data and backups

Everything lives under the data directory: `sync-ratio.db` (SQLite) and `photos/`. Entries point at their photo files by path. Deleted entries sit in the trash for 30 days and are then purged, with their photo files.

To back it up, copy the folder. For a consistent database copy while it runs, use `sqlite3 sync-ratio.db ".backup 'copy.db'"` and copy `photos/` alongside.

## License

MIT. See `LICENSE`.
