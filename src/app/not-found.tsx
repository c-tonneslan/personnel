import Link from "next/link";

export default function NotFound() {
  return (
    <div className="space-y-4 py-8">
      <h1 className="text-2xl font-bold">Not in MusicBrainz.</h1>
      <p className="text-muted max-w-prose">
        Either the ID is wrong or this artist or release simply isn&apos;t in
        the database. MusicBrainz is volunteer-edited so coverage thins out
        below the most prominent acts.
      </p>
      <Link
        href="/"
        className="text-sm font-mono px-3 py-1.5 rounded border border-accent/40 text-accent hover:bg-accent/10 inline-block"
      >
        Back to start
      </Link>
    </div>
  );
}
