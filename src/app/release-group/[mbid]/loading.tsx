// Release-group pages chain three MusicBrainz queries plus an optional
// Discogs fetch, so 3-5 seconds is normal. Stand in a skeleton so the
// page doesn't look broken while it loads.

export default function Loading() {
  return (
    <div className="space-y-8 animate-pulse">
      <div className="space-y-2">
        <div className="h-3 bg-panel rounded w-1/4" />
        <div className="h-9 bg-panel rounded w-3/4" />
        <div className="h-5 bg-panel rounded w-1/2" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-[1fr_300px] gap-8">
        <div className="space-y-3">
          {Array.from({ length: 10 }).map((_, i) => (
            <div key={i} className="h-5 bg-panel rounded" style={{ width: `${55 + (i * 13) % 40}%` }} />
          ))}
        </div>
        <div className="space-y-3">
          <div className="h-3 bg-panel rounded w-1/2" />
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-4 bg-panel rounded" />
          ))}
        </div>
      </div>
    </div>
  );
}
