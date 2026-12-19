# personnel

Trace who played on what record. Search any musician, walk their discography, open an album, and click any sideman, producer, or engineer to land on their page. From there, keep going. The point is to see how the room moves between records and how the musicians you love connect to each other. Built on [MusicBrainz](https://musicbrainz.org), with [Discogs](https://www.discogs.com) filling in when MusicBrainz has no credits.

**Live:** [personnel-iota.vercel.app](https://personnel-iota.vercel.app) (the Vercel account is paused, so the demo is back after December 21, 2026)

## What it does

- **Artist search.** Free-text search against MusicBrainz, showing type, country, active years, disambiguation, and match score for each result.
- **Discography by year.** Each artist page lists every release group, grouped by first-release year and tagged with its type (Album, Single, EP...). Undated releases go at the end.
- **Related artists.** The sidebar lists the artist's MusicBrainz artist relations (band memberships, collaborations, and so on) with years, and each one links to that artist's page.
- **Per-track personnel.** Album pages show the tracklist with who played what on each track ("tenor saxophone", "producer", "engineer"...), and every name links to that person's artist page.
- **Personnel rollup.** A sidebar merges everyone on the record into one list with all their roles, sorted by how many tracks they appear on. A badge on each name shows where the credit came from: `M` for MusicBrainz, `D` for Discogs, `M+D` for both.
- **Discogs fallback.** When MusicBrainz has no personnel relations for a release, the app pulls credits from Discogs instead. Discogs-only names link to a MusicBrainz search, since Discogs IDs don't map to MusicBrainz IDs.
- **Listen links.** Every album gets search links for Spotify, YouTube, and Apple Music, plus any external links MusicBrainz has (official site, Wikipedia, Discogs, Bandcamp...), sorted so the most useful ones come first. If MusicBrainz has no Discogs link, the page adds a Discogs search link.
- **Starter artists.** The home page has a few jumping-off points (Coltrane, Miles Davis, Joni Mitchell, Brian Eno, D'Angelo, Stevie Wonder, James Jamerson, Bernard Purdie).
- **Clear failure states.** A missing MBID gets a 404 page. A MusicBrainz outage or rate-limit error gets a separate error page with a retry button. Artist and album routes have loading skeletons.

## How it works

Everything is server-rendered with Next.js App Router server components. The browser never calls MusicBrainz or Discogs directly.

**MusicBrainz** (`src/lib/musicbrainz.ts`) uses the public `ws/2` JSON API. It needs no auth, but anonymous clients are limited to 1 request per second, and requests must send an identifying User-Agent (`personnel/0.1 (https://github.com/c-tonneslan/personnel)`).

| Page | MusicBrainz calls |
|---|---|
| `/search?q=` | `/artist?query=…` (20 results) |
| `/artist/[mbid]` | `/artist/{mbid}?inc=release-groups+artist-rels+url-rels` |
| `/release-group/[mbid]` | `/release-group/{mbid}?inc=artist-credits+url-rels`, then `/release?release-group={mbid}&inc=recordings+artist-credits+recording-level-rels+release-rels&limit=25` |

For an album, the app fetches up to 25 releases in the release group and uses the one with the most artist relations, since that's usually the one MusicBrainz editors have filled in. Release-level relations (producer, engineer, mastering...) and recording-level relations (who played on each track) are both read and filtered to an allowlist of personnel roles. Roles show the instrument when MusicBrainz has one, so an `instrument` relation with the attribute `tenor saxophone` shows up as "tenor saxophone".

**Discogs** (`src/lib/discogs.ts`) only runs when MusicBrainz returns no personnel relations for the release. It takes three calls in a row: a master search for "artist title", the top-scored master (ranked on artist match, title match, and release year within one year), then that master's main release. Credits come from the release's top-level `extraartists` and from each track's `extraartists`. Discogs adds disambiguation suffixes like "Paul Chambers (3)" to names, and the app strips them. If a Discogs name matches a MusicBrainz name already on the record (case-insensitive), the two entries merge into one.

**Rate limiting and caching:**

- Both clients space requests at least 1100 ms apart, a bit over MusicBrainz's 1 req/s limit.
- MusicBrainz and Discogs fetches use `next: { revalidate: 3600 }`, so Next.js caches responses for an hour. Artist and album pages revalidate hourly too, and search pages every 5 minutes.
- An optional `DISCOGS_TOKEN` is sent with Discogs requests. Per `.env.example`, anonymous Discogs allows 25 req/min and a token raises it to 60.
- A MusicBrainz 404 counts as "doesn't exist" and returns the not-found page. Any other non-OK status throws, which reaches the route's error boundary. That page says MusicBrainz didn't respond cleanly and offers a retry, instead of showing a misleading 404.

## The rate limiter that didn't

The first version of the MusicBrainz limiter stored a "last request" timestamp and only updated it after sleeping. Server components render in parallel, so two concurrent calls would read the same stale timestamp, sleep for the same amount of time, and fire at the same moment, which is exactly what the limiter was supposed to prevent.

The fix reserves a slot synchronously, before any `await`:

```ts
const now = Date.now();
const slot = Math.max(now, nextSlotAt);
nextSlotAt = slot + MIN_GAP_MS;
const wait = slot - now;
if (wait > 0) await new Promise((r) => setTimeout(r, wait));
```

Each caller moves the cursor forward before it yields, so overlapping callers actually line up 1.1 s apart. The limiter state lives at module level, so it serializes requests within one server process, not across serverless instances.

## Stack

Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4. No other runtime dependencies. Data from the MusicBrainz and Discogs APIs.

## Running locally

```bash
git clone https://github.com/c-tonneslan/personnel
cd personnel
npm install
npm run dev        # http://localhost:3000
npm run build
npm run typecheck  # tsc --noEmit
```

Optional: copy `.env.example` to `.env.local` and set `DISCOGS_TOKEN` (create one free at https://www.discogs.com/settings/developers) for higher Discogs rate limits. Everything works without it.

There's no test suite or lint script yet.

## Data

Artist, release, and credit data comes from [MusicBrainz](https://musicbrainz.org) (CC0 / CC BY-NC-SA) and [Discogs](https://www.discogs.com). MusicBrainz coverage of personnel is spotty for older albums, which is why the Discogs fallback exists.

## License

No license file yet.
