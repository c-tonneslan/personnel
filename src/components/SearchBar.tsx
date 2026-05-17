"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function SearchBar() {
  const router = useRouter();
  const [q, setQ] = useState("");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const trimmed = q.trim();
        if (trimmed) router.push(`/search?q=${encodeURIComponent(trimmed)}`);
      }}
      className="flex-1 max-w-md"
    >
      <input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search any musician…"
        className="w-full bg-panel border border-panel-border rounded px-3 py-1.5 text-sm placeholder:text-muted focus:outline-none focus:border-accent"
        aria-label="Search for a musician"
      />
    </form>
  );
}
