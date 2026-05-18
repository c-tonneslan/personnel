import type { Metadata } from "next";
import Link from "next/link";
import SearchBar from "@/components/SearchBar";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://personnel-iota.vercel.app"),
  title: "personnel",
  description:
    "Trace who played on what record. Walk the network from any musician to any other.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="h-full" suppressHydrationWarning>
      <body className="min-h-full flex flex-col" suppressHydrationWarning>
        <header className="border-b border-panel-border">
          <div className="max-w-5xl mx-auto px-4 py-3 flex items-center gap-6">
            <Link href="/" className="font-mono text-sm font-bold tracking-tight hover:text-accent">
              personnel
            </Link>
            <SearchBar />
          </div>
        </header>
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-6">{children}</main>
        <footer className="border-t border-panel-border text-xs text-muted">
          <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between flex-wrap gap-2">
            <span>
              Data from{" "}
              <a
                href="https://musicbrainz.org"
                target="_blank"
                rel="noopener noreferrer"
                className="underline decoration-muted/40 hover:decoration-foreground hover:text-foreground"
              >
                MusicBrainz
              </a>
              , licensed CC0 / CC-BY-NC-SA.
            </span>
            <a
              href="https://github.com/c-tonneslan/personnel"
              target="_blank"
              rel="noopener noreferrer"
              className="underline decoration-muted/40 hover:decoration-foreground hover:text-foreground"
            >
              source
            </a>
          </div>
        </footer>
      </body>
    </html>
  );
}
