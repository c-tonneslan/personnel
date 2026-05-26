// MusicBrainz client. Their API is open and free, no auth, but limits
// anonymous clients to 1 request per second per IP. So:
//   - everything runs through a single serialized fetch function on the
//     server, which adds a small delay between calls
//   - Next.js API routes proxy MusicBrainz with a generous revalidate
//     window so the same artist page doesn't keep re-fetching
// The User-Agent is required by their TOS; identify the project + a
// contact URL so they can email if something's wrong.

import { fetchDiscogsCredits } from "./discogs";

const UA = "personnel/0.1 (https://github.com/c-tonneslan/personnel)";
const BASE = "https://musicbrainz.org/ws/2";

let nextSlotAt = 0;
const MIN_GAP_MS = 1100; // a hair over 1s to be polite

async function rateLimitedFetch(url: string): Promise<Response> {
  // Reserve a slot synchronously before awaiting. The old version only
  // updated the timestamp after sleeping, so two concurrent calls would
  // both read the same stale value, both wait the same delay, and both
  // fetch at the same instant -- which is exactly the rate limit we
  // were trying to dodge. Now each call eagerly bumps the cursor, so
  // overlapping callers actually queue.
  const now = Date.now();
  const slot = Math.max(now, nextSlotAt);
  nextSlotAt = slot + MIN_GAP_MS;
  const wait = slot - now;
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  return fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    next: { revalidate: 3600 },
  });
}

async function get<T>(path: string, params: Record<string, string | number>): Promise<T | null> {
  const qs = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), fmt: "json" });
  const url = `${BASE}${path}?${qs}`;
  const r = await rateLimitedFetch(url);
  // 404 is the "this thing doesn't exist" answer; everything else
  // (rate limits, gateway errors, network blips, parse failures) bubbles
  // up so route-level error.tsx can show "MusicBrainz is unavailable"
  // instead of the same 404 page the artist-not-found case uses.
  if (r.status === 404) return null;
  if (!r.ok) {
    throw new Error(`MusicBrainz ${r.status} on ${path}`);
  }
  return (await r.json()) as T;
}

// --- search ----------------------------------------------------------------

export interface ArtistSearchResult {
  id: string;
  name: string;
  sortName: string;
  disambiguation: string;
  type: string | null;
  country: string | null;
  beginYear: string | null;
  endYear: string | null;
  score: number;
}

interface RawArtistSearch {
  artists?: Array<{
    id: string;
    name: string;
    "sort-name": string;
    disambiguation?: string;
    type?: string;
    country?: string;
    "life-span"?: { begin?: string; end?: string };
    score: number;
  }>;
}

export async function searchArtists(query: string, limit = 12): Promise<ArtistSearchResult[]> {
  if (!query.trim()) return [];
  const data = await get<RawArtistSearch>("/artist", { query, limit });
  if (!data?.artists) return [];
  return data.artists.map((a) => ({
    id: a.id,
    name: a.name,
    sortName: a["sort-name"],
    disambiguation: a.disambiguation ?? "",
    type: a.type ?? null,
    country: a.country ?? null,
    beginYear: a["life-span"]?.begin ?? null,
    endYear: a["life-span"]?.end ?? null,
    score: a.score,
  }));
}

// --- artist ---------------------------------------------------------------

export interface ExternalLink {
  type: string;
  url: string;
}

export interface ArtistRelation {
  type: string;
  direction: string;
  artist: { id: string; name: string };
  beginYear: string | null;
  endYear: string | null;
}

export interface ReleaseGroup {
  id: string;
  title: string;
  primaryType: string | null;
  secondaryTypes: string[];
  firstReleaseDate: string | null;
  firstReleaseYear: number | null;
  disambiguation: string;
}

export interface Artist {
  id: string;
  name: string;
  sortName: string;
  disambiguation: string;
  type: string | null;
  country: string | null;
  beginArea: string | null;
  beginYear: string | null;
  endYear: string | null;
  gender: string | null;
  externalLinks: ExternalLink[];
  relations: ArtistRelation[];
  releaseGroups: ReleaseGroup[];
}

interface RawArtist {
  id: string;
  name: string;
  "sort-name": string;
  disambiguation?: string;
  type?: string;
  country?: string;
  gender?: string;
  "begin-area"?: { name: string };
  "life-span"?: { begin?: string; end?: string };
  "release-groups"?: Array<{
    id: string;
    title: string;
    "primary-type"?: string;
    "secondary-types"?: string[];
    "first-release-date"?: string;
    disambiguation?: string;
  }>;
  relations?: Array<{
    type: string;
    direction: string;
    artist?: { id: string; name: string };
    url?: { resource: string };
    begin?: string;
    end?: string;
  }>;
}

const URL_REL_TYPES = new Set([
  "official homepage",
  "wikipedia",
  "wikidata",
  "discogs",
  "imdb",
  "allmusic",
  "bandcamp",
  "soundcloud",
  "youtube",
  "social network",
  "streaming",
  "free streaming",
  "purchase for download",
  "lyrics",
  "songkick",
  "setlistfm",
]);

export async function getArtist(mbid: string): Promise<Artist | null> {
  const data = await get<RawArtist>(`/artist/${mbid}`, {
    inc: "release-groups+artist-rels+url-rels",
  });
  if (!data) return null;
  const rgs: ReleaseGroup[] = (data["release-groups"] ?? []).map((rg) => {
    const date = rg["first-release-date"] ?? null;
    const year = date ? parseInt(date.slice(0, 4), 10) : null;
    return {
      id: rg.id,
      title: rg.title,
      primaryType: rg["primary-type"] ?? null,
      secondaryTypes: rg["secondary-types"] ?? [],
      firstReleaseDate: date,
      firstReleaseYear: Number.isFinite(year) ? year : null,
      disambiguation: rg.disambiguation ?? "",
    };
  });
  rgs.sort((a, b) => {
    const ay = a.firstReleaseYear ?? 9999;
    const by = b.firstReleaseYear ?? 9999;
    return ay - by;
  });

  const externalLinks: ExternalLink[] = [];
  const relations: ArtistRelation[] = [];
  for (const r of data.relations ?? []) {
    if (r.url && URL_REL_TYPES.has(r.type)) {
      externalLinks.push({ type: r.type, url: r.url.resource });
    } else if (r.artist) {
      relations.push({
        type: r.type,
        direction: r.direction,
        artist: { id: r.artist.id, name: r.artist.name },
        beginYear: r.begin ? r.begin.slice(0, 4) : null,
        endYear: r.end ? r.end.slice(0, 4) : null,
      });
    }
  }

  return {
    id: data.id,
    name: data.name,
    sortName: data["sort-name"],
    disambiguation: data.disambiguation ?? "",
    type: data.type ?? null,
    country: data.country ?? null,
    gender: data.gender ?? null,
    beginArea: data["begin-area"]?.name ?? null,
    beginYear: data["life-span"]?.begin ?? null,
    endYear: data["life-span"]?.end ?? null,
    externalLinks,
    relations,
    releaseGroups: rgs,
  };
}

// --- release group --------------------------------------------------------

export interface TrackRelation {
  type: string;
  attributes: string[];
  artist: { id: string; name: string };
}

export interface Track {
  number: string;
  title: string;
  length: number | null;
  recordingId: string;
  artistCredit: Array<{ id: string; name: string; joinPhrase: string }>;
  // Recording-level artist relations: instrumentalist, vocalist, producer
  // for that specific track. Only populated when MusicBrainz has the data
  // (most often missing for older albums).
  relations: TrackRelation[];
}

export interface PersonnelEntry {
  // MusicBrainz MBID if the person is in MB, null if they came from
  // Discogs only. The UI uses this to decide whether to link directly to
  // an /artist page or fall back to a /search?q=name link.
  id: string | null;
  name: string;
  roles: string[];
  tracks: string[];
  // Where this entry's data came from: "mb" (MusicBrainz only), "discogs"
  // (Discogs only), or "both" (merged from both).
  source: "mb" | "discogs" | "both";
}

export interface ReleaseGroupDetail {
  id: string;
  title: string;
  disambiguation: string;
  primaryType: string | null;
  firstReleaseDate: string | null;
  artistCredit: Array<{ id: string; name: string; joinPhrase: string }>;
  externalLinks: ExternalLink[];
  releaseId: string | null;
  releaseTitle: string | null;
  tracks: Track[];
  personnel: PersonnelEntry[];
  // True if MusicBrainz had structured personnel relations (not just the
  // headline artist credit). False means we only have the billed artist
  // and we should tell the user to look elsewhere for sidemen.
  hasRichPersonnel: boolean;
}

interface RawReleaseGroupDetail {
  id: string;
  title: string;
  disambiguation?: string;
  "primary-type"?: string;
  "first-release-date"?: string;
  "artist-credit"?: Array<{ artist: { id: string; name: string }; joinphrase?: string }>;
  relations?: Array<{ type: string; url?: { resource: string } }>;
}

interface RawArtistRelation {
  type: string;
  direction?: string;
  attributes?: string[];
  artist?: { id: string; name: string };
}

interface RawRelease {
  id: string;
  title: string;
  date?: string;
  // Release-level artist relations: producer, engineer, mixer, etc.
  relations?: RawArtistRelation[];
  media?: Array<{
    tracks?: Array<{
      number: string;
      title: string;
      length?: number;
      recording: { id: string; relations?: RawArtistRelation[] };
      "artist-credit"?: Array<{ artist: { id: string; name: string }; joinphrase?: string }>;
    }>;
  }>;
}

// Roles that count as "made the record" — i.e., personnel a liner-note
// reader would care about. Things like "first track" or "publishing" are
// real relations on MusicBrainz too, but they're metadata, not personnel.
const PERSONNEL_REL_TYPES = new Set([
  "instrument",
  "vocal",
  "performer",
  "performance",
  "producer",
  "engineer",
  "mix",
  "mastering",
  "recording",
  "arranger",
  "composer",
  "lyricist",
  "writer",
  "conductor",
  "instrument arranger",
  "vocal arranger",
  "remixer",
  "programming",
]);

function formatRole(rel: RawArtistRelation): string {
  // "instrument" type with attributes ["tenor saxophone"] -> "tenor saxophone"
  // "producer" type with no attributes -> "producer"
  if (rel.attributes && rel.attributes.length > 0) return rel.attributes.join(", ");
  return rel.type;
}

export async function getReleaseGroup(mbid: string): Promise<ReleaseGroupDetail | null> {
  const rg = await get<RawReleaseGroupDetail>(`/release-group/${mbid}`, {
    inc: "artist-credits+url-rels",
  });
  if (!rg) return null;

  // Pull recording-level + release-level artist relations from the same
  // request. Some albums have personnel at one level, some at the other,
  // many at neither (MusicBrainz coverage is genuinely spotty for older
  // material).
  const releases = await get<{ releases?: RawRelease[] }>("/release", {
    "release-group": mbid,
    inc: "recordings+artist-credits+recording-level-rels+release-rels",
    limit: 25,
  });

  // Pick the release with the most personnel relations - that's the one
  // MusicBrainz editors have actually filled in. Falls back to earliest
  // release when nothing has personnel data.
  function relationCount(r: RawRelease): number {
    let n = (r.relations ?? []).length;
    for (const m of r.media ?? []) {
      for (const t of m.tracks ?? []) {
        n += (t.recording.relations ?? []).length;
      }
    }
    return n;
  }
  const all = releases?.releases ?? [];
  let representative: RawRelease | null = null;
  let bestRels = -1;
  for (const r of all) {
    const n = relationCount(r);
    if (n > bestRels) {
      bestRels = n;
      representative = r;
    }
  }
  if (representative === null && all.length > 0) representative = all[0];

  const tracks: Track[] = [];
  for (const media of representative?.media ?? []) {
    for (const t of media.tracks ?? []) {
      const recRels: TrackRelation[] = (t.recording.relations ?? [])
        .filter((r) => r.artist && PERSONNEL_REL_TYPES.has(r.type))
        .map((r) => ({
          type: r.type,
          attributes: r.attributes ?? [],
          artist: { id: r.artist!.id, name: r.artist!.name },
        }));
      tracks.push({
        number: t.number,
        title: t.title,
        length: t.length ?? null,
        recordingId: t.recording.id,
        artistCredit: (t["artist-credit"] ?? []).map((ac) => ({
          id: ac.artist.id,
          name: ac.artist.name,
          joinPhrase: ac.joinphrase ?? "",
        })),
        relations: recRels,
      });
    }
  }

  // Personnel rollup, merged across sources. Each entry is keyed by either
  // a MusicBrainz MBID (when we have one) or the lowercased artist name
  // (for Discogs-only entries that don't map to an MB id). If a name shows
  // up in both MB and Discogs, the entries collapse into one merged record.
  const personnelMap = new Map<string, PersonnelEntry>();
  const nameKeyToMbKey = new Map<string, string>();

  const upsertMb = (mbid: string, name: string, role: string, trackTitle: string | null) => {
    const key = `mb:${mbid}`;
    nameKeyToMbKey.set(`name:${name.toLowerCase()}`, key);
    const entry =
      personnelMap.get(key) ?? { id: mbid, name, roles: [], tracks: [], source: "mb" as const };
    if (!entry.roles.includes(role)) entry.roles.push(role);
    if (trackTitle && !entry.tracks.includes(trackTitle)) entry.tracks.push(trackTitle);
    personnelMap.set(key, entry);
  };

  const upsertDiscogs = (name: string, role: string, trackTitle: string | null) => {
    // If this name already has an MB entry, fold the Discogs role into it.
    const mappedKey = nameKeyToMbKey.get(`name:${name.toLowerCase()}`);
    if (mappedKey) {
      const entry = personnelMap.get(mappedKey)!;
      if (!entry.roles.includes(role)) entry.roles.push(role);
      if (trackTitle && !entry.tracks.includes(trackTitle)) entry.tracks.push(trackTitle);
      entry.source = "both";
      return;
    }
    const key = `name:${name.toLowerCase()}`;
    const entry =
      personnelMap.get(key) ?? { id: null, name, roles: [], tracks: [], source: "discogs" as const };
    if (!entry.roles.includes(role)) entry.roles.push(role);
    if (trackTitle && !entry.tracks.includes(trackTitle)) entry.tracks.push(trackTitle);
    personnelMap.set(key, entry);
  };

  let mbRichRelCount = 0;
  for (const r of representative?.relations ?? []) {
    if (r.artist && PERSONNEL_REL_TYPES.has(r.type)) {
      upsertMb(r.artist.id, r.artist.name, formatRole(r), null);
      mbRichRelCount++;
    }
  }
  for (const t of tracks) {
    for (const rel of t.relations) {
      upsertMb(rel.artist.id, rel.artist.name, formatRole(rel), t.title);
      mbRichRelCount++;
    }
  }
  for (const t of tracks) {
    for (const ac of t.artistCredit) {
      upsertMb(ac.id, ac.name, "credited artist", t.title);
    }
  }

  // Discogs pass. Only invoked when MusicBrainz personnel is thin, since
  // Discogs is slower (one search + one master fetch + one release fetch
  // = 3 sequential calls at ~1s each). When MB already has rich data we
  // skip Discogs to keep the page snappy.
  const primaryArtistName =
    (rg["artist-credit"] ?? []).map((ac) => ac.artist.name).join(" & ") || "";
  const year = rg["first-release-date"]
    ? parseInt(rg["first-release-date"].slice(0, 4), 10) || null
    : null;
  let discogsCount = 0;
  if (mbRichRelCount === 0 && primaryArtistName) {
    const discogsCredits = await fetchDiscogsCredits(primaryArtistName, rg.title, year);
    if (discogsCredits) {
      for (const c of discogsCredits) {
        upsertDiscogs(c.name, c.role, c.trackTitle);
        discogsCount++;
      }
    }
  }

  return {
    id: rg.id,
    title: rg.title,
    disambiguation: rg.disambiguation ?? "",
    primaryType: rg["primary-type"] ?? null,
    firstReleaseDate: rg["first-release-date"] ?? null,
    artistCredit: (rg["artist-credit"] ?? []).map((ac) => ({
      id: ac.artist.id,
      name: ac.artist.name,
      joinPhrase: ac.joinphrase ?? "",
    })),
    externalLinks: (rg.relations ?? [])
      .filter((r) => r.url && URL_REL_TYPES.has(r.type))
      .map((r) => ({ type: r.type, url: r.url!.resource })),
    releaseId: representative?.id ?? null,
    releaseTitle: representative?.title ?? null,
    tracks,
    personnel: Array.from(personnelMap.values()).sort((a, b) => {
      // Order: most tracks first, then alphabetical. Discogs entries with
      // only release-level credits have 0 tracks but still get full visibility.
      const aw = a.tracks.length || (a.source === "discogs" ? 0.5 : 0);
      const bw = b.tracks.length || (b.source === "discogs" ? 0.5 : 0);
      if (bw !== aw) return bw - aw;
      return a.name.localeCompare(b.name);
    }),
    hasRichPersonnel: mbRichRelCount > 0 || discogsCount > 0,
  };
}
