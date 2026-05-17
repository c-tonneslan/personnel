import Link from "next/link";

const STARTERS = [
  { name: "John Coltrane", mbid: "b625448e-bf4a-41c3-a421-72ad46cdb831" },
  { name: "Miles Davis", mbid: "561d854a-6a28-4aa7-8c99-323e6ce46c2a" },
  { name: "Joni Mitchell", mbid: "c41a8c5f-15fa-4055-8b34-5edd4d49d11d" },
  { name: "Brian Eno", mbid: "84eac621-1c5a-49a1-9500-555099c6e184" },
  { name: "D'Angelo", mbid: "8a6db98a-2cdb-4ab9-bcdb-5e76b8c54d27" },
  { name: "Stevie Wonder", mbid: "5be4c609-9afd-489d-90c8-eaceeb1e7ee9" },
  { name: "James Jamerson", mbid: "0a4e9efd-c63b-4c0d-a91b-37b4ae0b7e9c" },
  { name: "Bernard Purdie", mbid: "44c45f37-9b53-44ef-a541-cf3a93207024" },
];

export default function Home() {
  return (
    <div className="space-y-8 py-8">
      <div className="space-y-4">
        <h1 className="text-3xl font-bold">Trace who played on what.</h1>
        <p className="text-muted leading-relaxed max-w-prose">
          Search any musician. Walk their discography. Click any collaborator on any track to land
          on their page. The whole point: see how the room moves between records, and how every
          musician you love is connected to every other one.
        </p>
      </div>
      <div>
        <h2 className="text-xs uppercase tracking-widest text-muted mb-3">Or start with</h2>
        <div className="flex flex-wrap gap-2">
          {STARTERS.map((s) => (
            <Link
              key={s.mbid}
              href={`/artist/${s.mbid}`}
              className="px-3 py-1.5 text-sm rounded border border-panel-border hover:border-accent/40 hover:bg-panel"
            >
              {s.name}
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
