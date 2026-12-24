// Discogs client. Anonymous Discogs is rate-limited to 25 req/min; an
// optional personal access token (env var DISCOGS_TOKEN) raises it to 60.
// We don't need either much because the Next.js API routes edge-cache for
// an hour, so a popular album is one Discogs call per hour per region.
//
// The shape we care about: a master release has a `main_release` ID; that
// release has top-level `extraartists` (band members + producer/engineer)
// AND per-track `extraartists` (sidemen on specific tracks). Both lists
// carry { name, role, id, anv } where anv is the artist-name-variant for
// this credit (sometimes a stage name).

const UA = "personnel/0.1 (https://github.com/c-tonneslan/personnel)";
const BASE = "https://api.discogs.com";

let nextSlotAt = 0;
const MIN_GAP_MS = 1100; // ~55 req/min, well inside the 60/min cap with token

async function rateLimited<T>(url: string): Promise<T | null> {
  // Reserve a slot synchronously before awaiting, same fix as musicbrainz.ts
  // (7ea2241): updating the timestamp only after the sleep let concurrent
  // callers read the same stale value and fire together.
  const now = Date.now();
  const slot = Math.max(now, nextSlotAt);
  nextSlotAt = slot + MIN_GAP_MS;
  const wait = slot - now;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  const token = process.env.DISCOGS_TOKEN;
  const sep = url.includes("?") ? "&" : "?";
  const fullUrl = token ? `${url}${sep}token=${token}` : url;
  try {
    const r = await fetch(fullUrl, {
      headers: { "User-Agent": UA, Accept: "application/json" },
      next: { revalidate: 3600 },
    });
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
}

export interface DiscogsCredit {
  name: string;
  role: string;
  // Discogs's internal artist id. Doesn't map to MusicBrainz; we link the
  // name to a /search instead so the user can find the MB entry if it
  // exists.
  discogsId: number;
  // Per-track credits attach the track title here. Release-level credits
  // leave this null.
  trackTitle: string | null;
}

interface RawSearchResult {
  results?: Array<{
    id: number;
    type: string;
    master_id?: number;
    title: string;
    year?: number;
  }>;
}

interface RawMaster {
  id: number;
  title: string;
  main_release?: number;
}

interface RawExtraArtist {
  name: string;
  role: string;
  id: number;
  anv?: string;
}

interface RawRelease {
  id: number;
  title: string;
  extraartists?: RawExtraArtist[];
  tracklist?: Array<{
    position: string;
    title: string;
    extraartists?: RawExtraArtist[];
  }>;
}

// Score search results: prefer the master that best matches both artist
// and title, since Discogs returns a lot of compilation / soundtrack noise.
function scoreResult(
  candidate: { title: string; year?: number },
  wantArtist: string,
  wantTitle: string,
  wantYear: number | null,
): number {
  const t = candidate.title.toLowerCase();
  let score = 0;
  if (t.includes(wantArtist.toLowerCase())) score += 5;
  if (t.includes(wantTitle.toLowerCase())) score += 5;
  if (wantYear && candidate.year && Math.abs(candidate.year - wantYear) <= 1) score += 3;
  return score;
}

// Cleanup pass on Discogs's quirky display names. "Paul Chambers (3)" means
// "the 3rd entity in Discogs's database called Paul Chambers" - a
// disambiguator they keep in the public display name. Strip it.
function cleanArtistName(name: string): string {
  return name.replace(/\s*\(\d+\)\s*$/, "").trim();
}

export async function fetchDiscogsCredits(
  artist: string,
  title: string,
  year: number | null,
): Promise<DiscogsCredit[] | null> {
  const q = encodeURIComponent(`${artist} ${title}`);
  const search = await rateLimited<RawSearchResult>(
    `${BASE}/database/search?q=${q}&type=master`,
  );
  if (!search?.results || search.results.length === 0) return null;

  const ranked = [...search.results].sort(
    (a, b) => scoreResult(b, artist, title, year) - scoreResult(a, artist, title, year),
  );
  const master = ranked.find((r) => r.type === "master");
  if (!master || !master.master_id) return null;

  const masterData = await rateLimited<RawMaster>(`${BASE}/masters/${master.master_id}`);
  if (!masterData?.main_release) return null;

  const release = await rateLimited<RawRelease>(`${BASE}/releases/${masterData.main_release}`);
  if (!release) return null;

  const credits: DiscogsCredit[] = [];
  for (const a of release.extraartists ?? []) {
    credits.push({
      name: cleanArtistName(a.name),
      role: a.role,
      discogsId: a.id,
      trackTitle: null,
    });
  }
  for (const t of release.tracklist ?? []) {
    for (const a of t.extraartists ?? []) {
      credits.push({
        name: cleanArtistName(a.name),
        role: a.role,
        discogsId: a.id,
        trackTitle: t.title,
      });
    }
  }
  return credits;
}
