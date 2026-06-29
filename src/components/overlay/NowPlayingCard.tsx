import { motion, AnimatePresence } from "framer-motion";
import type { Track } from "@/lib/types";
import { DjAvatar } from "./DjAvatar";
import { Equalizer } from "./Equalizer";

 type Requester = { username: string; profilePicture?: string; nickname?: string } | null;

export function NowPlayingCard({
  track,
  requester,
  skipCost,
  songCost,
}: {
  track: Track | null;
  requester: Requester;
  skipCost: number;
  songCost: number;
}) {
  const progress = track?.durationMs ? Math.min(100, Math.max(0, ((track.progressMs ?? 0) / track.durationMs) * 100)) : 18;
  return (
    <motion.section
      className="glass-premium breathe-glow relative overflow-hidden rounded-3xl p-5 sm:p-6"
      animate={{ y: [0, -4, 0] }}
      transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
    >
      <div className="absolute inset-0 opacity-35 pointer-events-none" style={{ background: "var(--grad-luxe)" }} />
      <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-3xl">
        <motion.div
          className="absolute -inset-y-16 w-1/2 bg-gradient-to-r from-transparent via-cream/10 to-transparent"
          animate={{ x: ["-120%", "240%"] }}
          transition={{ duration: 7, repeat: Infinity, ease: "easeInOut" }}
          style={{ rotate: 12 }}
        />
      </div>

      <div className="relative">
        <div className="mb-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className={`h-2 w-2 rounded-full ${track ? "bg-emerald-400" : "bg-gold"}`} />
            <span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-gold">
              {track ? "Now Playing" : "Spotify DJ"}
            </span>
          </div>
          <span className="text-[10px] uppercase tracking-[0.2em] text-cream/55">
            {track ? "Live request" : "Idle mix"}
          </span>
        </div>

        <AnimatePresence mode="wait">
          {track ? (
            <motion.div
              key={track.id}
              initial={{ opacity: 0, y: 14, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -12, scale: 0.985 }}
              transition={{ duration: 0.4 }}
              className="grid grid-cols-[minmax(128px,220px)_1fr] gap-5"
            >
              <AlbumArt track={track} />

              <div className="flex min-w-0 flex-col justify-center">
                <div className="min-w-0 overflow-hidden">
                  <h2 className="gold-text font-display text-3xl font-bold leading-tight sm:text-4xl">
                    <ScrollingText text={track.name} />
                  </h2>
                  <p className="mt-1 truncate text-base text-cream/82 sm:text-lg">{track.artists.join(", ")}</p>
                  {track.albumName && <p className="mt-0.5 truncate text-xs text-cream/45">{track.albumName}</p>}
                </div>

                <div className="mt-5 flex items-center gap-3">
                  <DjAvatar src={requester?.profilePicture} username={requester?.username ?? "VIP DJ"} size={54} />
                  <div className="min-w-0">
                    <div className="text-[10px] uppercase tracking-[0.2em] text-gold/80">Current DJ</div>
                    <div className="truncate font-semibold text-cream">
                      {requester ? `@${requester.username}` : "@studio_dj"}
                    </div>
                    {requester?.nickname && <div className="truncate text-xs text-cream/50">{requester.nickname}</div>}
                  </div>
                </div>

                <div className="mt-5">
                  <div className="h-1.5 overflow-hidden rounded-full bg-noir/60 ring-1 ring-gold/20">
                    <motion.div
                      className="h-full rounded-full bg-gradient-to-r from-gold via-cream to-deep-red"
                      initial={{ width: "4%" }}
                      animate={{ width: `${progress}%` }}
                      transition={{ duration: 0.8, ease: "easeOut" }}
                    />
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-2 text-[11px]">
                  <Chip>!play - {songCost} Royalties</Chip>
                  <Chip>!skip - {skipCost} Royalties</Chip>
                </div>
              </div>
            </motion.div>
          ) : (
            <EmptyDj key="empty" songCost={songCost} />
          )}
        </AnimatePresence>
      </div>
    </motion.section>
  );
}

function AlbumArt({ track }: { track: Track }) {
  return (
    <motion.div
      className="relative aspect-square w-full min-w-[128px] overflow-hidden rounded-2xl ring-gold"
      animate={{ scale: [1, 1.015, 1] }}
      transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
    >
      {track.albumArt ? (
        <img src={track.albumArt} alt="" className="h-full w-full object-cover" />
      ) : (
        <PlaceholderArt />
      )}
      <motion.div
        className="absolute inset-0"
        animate={{ opacity: [0.2, 0.45, 0.2] }}
        transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
        style={{ background: "radial-gradient(circle at 35% 25%, oklch(0.82 0.14 85 / 0.38), transparent 58%)" }}
      />
      <div className="absolute inset-x-3 bottom-3">
        <Equalizer playing={track.isPlaying ?? true} bars={18} />
      </div>
    </motion.div>
  );
}

function ScrollingText({ text }: { text: string }) {
  if (text.length < 22) return <span className="block truncate">{text}</span>;
  return (
    <span className="block overflow-hidden whitespace-nowrap">
      <span className="marquee-track gap-10 pr-10">
        <span>{text}</span>
        <span>{text}</span>
      </span>
    </span>
  );
}

function PlaceholderArt() {
  return (
    <div className="flex h-full w-full items-center justify-center" style={{ background: "var(--grad-luxe)" }}>
      <motion.span
        className="gold-text font-display text-6xl"
        animate={{ scale: [1, 1.08, 1], opacity: [0.75, 1, 0.75] }}
        transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
      >
        DJ
      </motion.span>
    </div>
  );
}

function EmptyDj({ songCost }: { songCost: number }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="flex flex-col items-center justify-center py-12 text-center"
    >
      <motion.div
        className="mb-5 flex h-32 w-32 items-center justify-center rounded-full ring-gold"
        animate={{ scale: [1, 1.035, 1], rotate: [0, 1.5, 0, -1.5, 0] }}
        transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
        style={{ background: "var(--grad-luxe)" }}
      >
        <span className="font-display text-5xl text-cream">DJ</span>
      </motion.div>
      <h3 className="gold-text font-display text-3xl">Waiting for the next DJ</h3>
      <p className="mt-2 text-sm text-cream/72">
        Comment <span className="font-semibold text-gold">!play song name</span> to request - {songCost} Royalties
      </p>
      <div className="mt-5 w-56 opacity-80">
        <Equalizer playing={true} bars={14} />
      </div>
    </motion.div>
  );
}

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-gold/30 bg-noir/45 px-3 py-1 text-cream/80">
      {children}
    </span>
  );
}
