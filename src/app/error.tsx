"use client";

// Route-level error boundary. MusicBrainz throttles to 1 req/sec on the
// free tier and occasionally just times out, so any data-fetch error
// lands here instead of crashing the page. Static or build-time errors
// land in the global error.tsx.

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="space-y-4 py-8">
      <h1 className="text-2xl font-bold">Something went wrong.</h1>
      <p className="text-muted max-w-prose">
        MusicBrainz didn&apos;t respond cleanly. Could be a rate-limit or a
        slow response. Try again in a moment.
      </p>
      {error.message && (
        <pre className="text-xs text-muted font-mono border border-panel-border rounded p-3 overflow-x-auto">
          {error.message}
        </pre>
      )}
      <button
        onClick={() => reset()}
        className="text-sm font-mono px-3 py-1.5 rounded border border-accent/40 text-accent hover:bg-accent/10"
      >
        Try again
      </button>
    </div>
  );
}
