import type { ActivityItem } from "@/lib/types";

export function ActivityTicker({ items }: { items: ActivityItem[] }) {
  if (items.length === 0) {
    return (
      <div className="glass-premium rounded-full px-5 py-2 text-sm text-cream/62">
        Comments, gifts, requests, and spins appear here.
      </div>
    );
  }
  const text = items.slice(0, 20).map((i) => i.message).join("   /   ");
  return (
    <div className="glass-premium overflow-hidden rounded-full">
      <div className="ticker-track px-5 py-2 text-sm text-cream/90">
        / {text} / {text}
      </div>
    </div>
  );
}
