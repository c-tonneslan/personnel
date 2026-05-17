import Link from "next/link";
import { notFound } from "next/navigation";
import { getReleaseGroup } from "@/lib/musicbrainz";
import { describeLink, formatMs, spotifySearchUrl, youtubeSearchUrl, appleMusicSearchUrl } from "@/lib/links";

export const revalidate = 3600;

export default async function ReleaseGroupPage({
  params,
}: {
  params: Promise<{ mbid: string }>;
}) {
  const { mbid } = await params;
  const rg = await getReleaseGroup(mbid);
  if (!rg) notFound();

  const primaryArtistName = rg.artistCredit.map((a) => a.name + a.joinPhrase).join("");

  // Spotify/YouTube/Apple Music link constructors give an at-least-something
  // path to the audio. Real MusicBrainz URL relations (Discogs, Bandcamp,
  // official streaming) are surfaced separately when present.
  const searchLinks = [
    { label: "Spotify", url: spotifySearchUrl(primaryArtistName, rg.title) },
    { label: "YouTube", url: youtubeSearchUrl(primaryArtistName, rg.title) },
    { label: "Apple Music", url: appleMusicSearchUrl(primaryArtistName, rg.title) },
  ];

  const externalLinks = rg.externalLinks
    .map((l) => ({ ...l, ...describeLink(l.type) }))
    .sort((a, b) => a.weight - b.weight);

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <p className="text-xs uppercase tracking-widest text-muted font-mono">
          {rg.primaryType ?? "release"}
          {rg.firstReleaseDate && ` · ${rg.firstReleaseDate}`}
        </p>
        <h1 className="text-3xl font-bold">{rg.title}</h1>
        <p className="text-lg">
          {rg.artistCredit.map((a, i) => (
            <span key={`${a.id}-${i}`}>
              <Link href={`/artist/${a.id}`} className="hover:text-accent">
                {a.name}
              </Link>
              <span className="text-muted">{a.joinPhrase}</span>
            </span>
          ))}
        </p>
        {rg.disambiguation && (
          <p className="text-muted text-sm italic">{rg.disambiguation}</p>
        )}

        <div className="flex flex-wrap gap-2 pt-3">
          {searchLinks.map((l) => (
            <a
              key={l.label}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-mono px-3 py-1.5 rounded border border-accent/40 text-accent hover:bg-accent/10"
            >
              Listen on {l.label} →
            </a>
          ))}
          {externalLinks.map((l, i) => (
            <a
              key={`ext-${i}`}
              href={l.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-mono px-3 py-1.5 rounded border border-panel-border hover:border-accent/40 hover:bg-panel"
            >
              {l.label} →
            </a>
          ))}
        </div>
      </header>

      <div className="grid grid-cols-1 md:grid-cols-[1fr_280px] gap-8">
        <section className="min-w-0">
          <h2 className="text-xs uppercase tracking-widest text-muted mb-3">
            Tracks{rg.releaseTitle && ` · ${rg.releaseTitle}`}
          </h2>
          {rg.tracks.length === 0 ? (
            <p className="text-muted text-sm">No track list available.</p>
          ) : (
            <ol className="space-y-2">
              {rg.tracks.map((t) => (
                <li
                  key={t.recordingId}
                  className="grid grid-cols-[2rem_1fr_3rem] gap-3 items-baseline border-b border-panel-border pb-2"
                >
                  <span className="font-mono text-xs text-muted">{t.number}</span>
                  <div className="min-w-0">
                    <div className="truncate">{t.title}</div>
                    {t.artistCredit.length > 0 && (
                      <div className="text-xs text-muted truncate">
                        {t.artistCredit.map((a, i) => (
                          <span key={`${a.id}-${i}`}>
                            <Link href={`/artist/${a.id}`} className="hover:text-accent">
                              {a.name}
                            </Link>
                            <span>{a.joinPhrase}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <span className="font-mono text-xs text-muted text-right">
                    {formatMs(t.length)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <aside className="md:border-l md:border-panel-border md:pl-6 space-y-4">
          <section>
            <h2 className="text-xs uppercase tracking-widest text-muted mb-3">Personnel</h2>
            {rg.personnel.length === 0 ? (
              <p className="text-muted text-sm">No personnel credits available.</p>
            ) : (
              <ul className="space-y-1.5">
                {rg.personnel.slice(0, 30).map((p) => (
                  <li key={p.id}>
                    <Link href={`/artist/${p.id}`} className="block hover:text-accent">
                      <span className="text-sm">{p.name}</span>
                      <span className="block text-xs text-muted">
                        {p.tracks.length} track{p.tracks.length === 1 ? "" : "s"}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
