import Link from "next/link";
import { notFound } from "next/navigation";
import { getArtist, type ReleaseGroup } from "@/lib/musicbrainz";
import { describeLink } from "@/lib/links";

export const revalidate = 3600;

export default async function ArtistPage({
  params,
}: {
  params: Promise<{ mbid: string }>;
}) {
  const { mbid } = await params;
  const artist = await getArtist(mbid);
  if (!artist) notFound();

  const byYear = groupByYear(artist.releaseGroups);
  const UNKNOWN_YEAR = 9999;
  const years = Array.from(byYear.keys()).sort((a, b) => a - b);

  return (
    <div className="grid grid-cols-1 md:grid-cols-[1fr_280px] gap-8">
      <article className="space-y-6 min-w-0">
        <header className="space-y-1">
          <h1 className="text-3xl font-bold">{artist.name}</h1>
          {artist.disambiguation && (
            <p className="text-muted text-sm italic">{artist.disambiguation}</p>
          )}
          <p className="text-muted text-sm font-mono">
            {[
              artist.type,
              artist.beginArea,
              artist.beginYear && (artist.endYear ? `${artist.beginYear}–${artist.endYear}` : `b. ${artist.beginYear}`),
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          {artist.externalLinks.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-2">
              {artist.externalLinks
                .map((l) => ({ ...l, ...describeLink(l.type) }))
                .sort((a, b) => a.weight - b.weight)
                .slice(0, 10)
                .map((l, i) => (
                  <a
                    key={i}
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-xs font-mono px-2 py-1 rounded border border-panel-border hover:border-accent/40 hover:bg-panel"
                  >
                    {l.label} →
                  </a>
                ))}
            </div>
          )}
        </header>

        <section>
          <h2 className="text-xs uppercase tracking-widest text-muted mb-4">
            Discography ({artist.releaseGroups.length})
          </h2>
          {artist.releaseGroups.length === 0 ? (
            <p className="text-muted text-sm">No releases catalogued.</p>
          ) : (
            <ol className="space-y-6">
              {years.map((year) => (
                <li key={year} className="grid grid-cols-[60px_1fr] gap-4">
                  <div className="font-mono text-sm text-muted pt-1">
                    {year === UNKNOWN_YEAR ? "—" : year}
                  </div>
                  <ul className="space-y-1.5">
                    {byYear.get(year)!.map((rg) => (
                      <li key={rg.id}>
                        <Link
                          href={`/release-group/${rg.id}`}
                          className="group inline-flex items-baseline gap-2 hover:text-accent"
                        >
                          <span className="text-[10px] font-mono uppercase tracking-wider text-muted group-hover:text-accent/70 w-12 shrink-0">
                            {rg.primaryType ?? "—"}
                          </span>
                          <span className="text-sm">{rg.title}</span>
                          {rg.disambiguation && (
                            <span className="text-xs text-muted italic">{rg.disambiguation}</span>
                          )}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </section>
      </article>

      <aside className="space-y-4 md:border-l md:border-panel-border md:pl-6">
        <section>
          <h2 className="text-xs uppercase tracking-widest text-muted mb-3">Related artists</h2>
          {artist.relations.length === 0 ? (
            <p className="text-muted text-sm">No catalogued relations.</p>
          ) : (
            <ul className="space-y-1.5">
              {artist.relations.slice(0, 25).map((r, i) => (
                <li key={`${r.artist.id}-${i}`}>
                  <Link
                    href={`/artist/${r.artist.id}`}
                    className="block hover:text-accent"
                  >
                    <span className="text-sm">{r.artist.name}</span>
                    <span className="block text-xs text-muted">
                      {r.type}
                      {r.beginYear && ` · ${r.beginYear}${r.endYear ? `–${r.endYear}` : ""}`}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
}

function groupByYear(rgs: ReleaseGroup[]): Map<number, ReleaseGroup[]> {
  const m = new Map<number, ReleaseGroup[]>();
  for (const rg of rgs) {
    const y = rg.firstReleaseYear ?? 9999;
    const arr = m.get(y) ?? [];
    arr.push(rg);
    m.set(y, arr);
  }
  return m;
}
