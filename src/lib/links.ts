// Construct search URLs for the streaming/video services where we DON'T
// have explicit links from MusicBrainz. Cheap fallback so every release
// gets at least "listen on Spotify" + "watch on YouTube" links.

export function spotifySearchUrl(artist: string, title: string): string {
  return `https://open.spotify.com/search/${encodeURIComponent(`${artist} ${title}`)}`;
}

export function youtubeSearchUrl(artist: string, title: string): string {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${artist} ${title}`)}`;
}

export function appleMusicSearchUrl(artist: string, title: string): string {
  return `https://music.apple.com/us/search?term=${encodeURIComponent(`${artist} ${title}`)}`;
}

// Discogs has dramatically richer personnel data than MusicBrainz does, so
// the fallback "find this on Discogs" link is genuinely useful when MB's
// recording-level relations are empty (which is most older albums).
export function discogsSearchUrl(artist: string, title: string): string {
  return `https://www.discogs.com/search/?q=${encodeURIComponent(`${artist} ${title}`)}&type=release`;
}

// MusicBrainz returns external relation types like "discogs" or "official
// homepage". Map them to a friendly label + a sort weight so the most
// useful ones come first.
const LABELS: Record<string, { label: string; weight: number }> = {
  "official homepage": { label: "Official site", weight: 1 },
  wikipedia: { label: "Wikipedia", weight: 2 },
  wikidata: { label: "Wikidata", weight: 3 },
  discogs: { label: "Discogs", weight: 4 },
  allmusic: { label: "AllMusic", weight: 5 },
  imdb: { label: "IMDB", weight: 6 },
  bandcamp: { label: "Bandcamp", weight: 7 },
  soundcloud: { label: "SoundCloud", weight: 7 },
  youtube: { label: "YouTube", weight: 8 },
  streaming: { label: "Streaming", weight: 8 },
  "free streaming": { label: "Streaming (free)", weight: 9 },
  "purchase for download": { label: "Buy", weight: 10 },
  "social network": { label: "Social", weight: 11 },
  lyrics: { label: "Lyrics", weight: 12 },
  songkick: { label: "Songkick", weight: 13 },
  setlistfm: { label: "Setlist.fm", weight: 13 },
};

export function describeLink(type: string): { label: string; weight: number } {
  return LABELS[type] ?? { label: type, weight: 99 };
}

export function formatMs(ms: number | null): string {
  if (!ms) return "—";
  const total = Math.floor(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}
