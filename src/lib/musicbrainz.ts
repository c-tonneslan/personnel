// MusicBrainz client. Their API is open and free, no auth, but limits
// anonymous clients to 1 request per second per IP. So:
//   - everything runs through a single serialized fetch function on the
//     server, which adds a small delay between calls
//   - Next.js API routes proxy MusicBrainz with a generous revalidate
//     window so the same artist page doesn't keep re-fetching
// The User-Agent is required by their TOS; identify the project + a
// contact URL so they can email if something's wrong.

const UA = "personnel/0.1 (https://github.com/c-tonneslan/personnel)";
const BASE = "https://musicbrainz.org/ws/2";

let lastRequestAt = 0;
const MIN_GAP_MS = 1100; // a hair over 1s to be polite

async function rateLimitedFetch(url: string): Promise<Response> {
  const now = Date.now();
  const wait = Math.max(0, MIN_GAP_MS - (now - lastRequestAt));
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastRequestAt = Date.now();
  return fetch(url, {
    headers: { "User-Agent": UA, Accept: "application/json" },
    next: { revalidate: 3600 },
  });
}

async function get<T>(path: string, params: Record<string, string | number>): Promise<T | null> {
  const qs = new URLSearchParams({ ...Object.fromEntries(Object.entries(params).map(([k, v]) => [k, String(v)])), fmt: "json" });
  const url = `${BASE}${path}?${qs}`;
  try {
    const r = await rateLimitedFetch(url);
    if (!r.ok) return null;
    return (await r.json()) as T;
  } catch {
    return null;
  }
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

export interface Track {
  number: string;
  title: string;
  length: number | null;
  recordingId: string;
  artistCredit: Array<{ id: string; name: string; joinPhrase: string }>;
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
  // Personnel pulled from track-level artist-credit: every unique artist
  // who appears anywhere on the record, with the tracks they're credited on.
  personnel: Array<{ id: string; name: string; tracks: string[] }>;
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

interface RawRelease {
  id: string;
  title: string;
  date?: string;
  media?: Array<{
    tracks?: Array<{
      number: string;
      title: string;
      length?: number;
      recording: { id: string };
      "artist-credit"?: Array<{ artist: { id: string; name: string }; joinphrase?: string }>;
    }>;
  }>;
}

export async function getReleaseGroup(mbid: string): Promise<ReleaseGroupDetail | null> {
  const rg = await get<RawReleaseGroupDetail>(`/release-group/${mbid}`, {
    inc: "artist-credits+url-rels",
  });
  if (!rg) return null;

  // Fetch the earliest release in the group, with track listings + credits.
  const releases = await get<{ releases?: RawRelease[] }>("/release", {
    "release-group": mbid,
    inc: "recordings+artist-credits",
    limit: 25,
  });
  let representative: RawRelease | null = null;
  for (const r of releases?.releases ?? []) {
    if (!representative) representative = r;
    else if (r.date && (!representative.date || r.date < representative.date)) representative = r;
  }

  const tracks: Track[] = [];
  for (const media of representative?.media ?? []) {
    for (const t of media.tracks ?? []) {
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
      });
    }
  }

  const personnelMap = new Map<string, { id: string; name: string; tracks: string[] }>();
  for (const t of tracks) {
    for (const a of t.artistCredit) {
      const entry = personnelMap.get(a.id) ?? { id: a.id, name: a.name, tracks: [] };
      entry.tracks.push(t.title);
      personnelMap.set(a.id, entry);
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
    personnel: Array.from(personnelMap.values()).sort((a, b) => b.tracks.length - a.tracks.length),
  };
}
