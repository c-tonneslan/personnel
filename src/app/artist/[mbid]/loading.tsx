// MusicBrainz on the free tier is 1 req/sec, so an artist page can take
// 2-3 seconds while the artist record and its related-artist URL roundtrip
// resolve. A skeleton keeps the layout from shifting in.

export default function Loading() {
  return (
    <div className="grid grid-cols-1 md:grid-cols-[1fr_280px] gap-8 animate-pulse">
      <div className="space-y-6">
        <div className="space-y-2">
          <div className="h-9 bg-panel rounded w-2/3" />
          <div className="h-3 bg-panel rounded w-1/3" />
        </div>
        <div className="space-y-3 pt-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-4 bg-panel rounded" style={{ width: `${50 + (i * 7) % 40}%` }} />
          ))}
        </div>
      </div>
      <div className="space-y-3">
        <div className="h-3 bg-panel rounded w-2/3" />
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="h-3 bg-panel rounded" style={{ width: `${60 + (i * 11) % 35}%` }} />
        ))}
      </div>
    </div>
  );
}
