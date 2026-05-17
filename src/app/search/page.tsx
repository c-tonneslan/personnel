import Link from "next/link";
import { searchArtists } from "@/lib/musicbrainz";

export const revalidate = 300;

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const query = q?.trim() ?? "";
  const results = query ? await searchArtists(query, 20) : [];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold">
          {query ? `Search: ${query}` : "Search"}
        </h1>
        <p className="text-muted text-sm">
          {query
            ? `${results.length} result${results.length === 1 ? "" : "s"} from MusicBrainz`
            : "Enter a query above."}
        </p>
      </header>

      {results.length > 0 && (
        <ol className="space-y-2">
          {results.map((a) => (
            <li key={a.id}>
              <Link
                href={`/artist/${a.id}`}
                className="block border border-panel-border rounded p-3 hover:border-accent/40 hover:bg-panel"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-medium">{a.name}</span>
                  <span className="text-xs font-mono text-muted">{a.score}%</span>
                </div>
                <div className="text-xs text-muted mt-0.5 flex flex-wrap gap-x-3">
                  {a.type && <span>{a.type}</span>}
                  {a.country && <span>{a.country}</span>}
                  {a.beginYear && (
                    <span>
                      {a.beginYear}
                      {a.endYear ? `–${a.endYear}` : ""}
                    </span>
                  )}
                  {a.disambiguation && <span className="italic">{a.disambiguation}</span>}
                </div>
              </Link>
            </li>
          ))}
        </ol>
      )}

      {query && results.length === 0 && (
        <p className="text-muted text-sm">
          MusicBrainz couldn&apos;t find anything matching that. Try a different spelling or
          the artist&apos;s full name.
        </p>
      )}
    </div>
  );
}
