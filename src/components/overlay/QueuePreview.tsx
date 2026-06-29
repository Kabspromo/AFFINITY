import type { SongRow } from "@/lib/song-store";
import { DjAvatar } from "./DjAvatar";

export function QueuePreview({ rows }: { rows: SongRow[] }) {
  const upcoming = rows.filter((r) => r.status === "queued" || r.status === "pending" || r.status === "playing").slice(0, 3);
  if (upcoming.length === 0) return null;
  return (
    <div className="glass-premium relative overflow-hidden rounded-2xl p-4">
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-gold/60 to-transparent" />
      <div className="mb-3 flex items-center justify-between">
        <div className="text-[10px] uppercase tracking-[0.25em] text-gold">DJ Queue</div>
        <div className="text-[10px] uppercase tracking-[0.18em] text-cream/40">Next {upcoming.length}</div>
      </div>
      <div className="grid gap-2">
        {upcoming.map((r, index) => (
          <div key={r.id} className="flex items-center gap-3 rounded-xl border border-gold/10 bg-noir/25 px-3 py-2">
            <div className="w-5 text-center font-display text-sm text-gold/80">{index + 1}</div>
            <DjAvatar src={r.profile_picture ?? undefined} username={r.username} size={38} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium text-cream">
                {r.track?.name ?? r.query}
              </div>
              <div className="truncate text-xs text-cream/58">
                {r.track?.artists?.join(", ") ?? "Mock queue"} - @{r.username}
              </div>
            </div>
            <span className="rounded-full border border-gold/20 px-2 py-0.5 text-[9px] uppercase tracking-[0.16em] text-gold/75">
              {r.status}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
