export function Equalizer({ playing = true, bars = 16 }: { playing?: boolean; bars?: number }) {
  return (
    <div className="flex h-10 items-end gap-[3px]">
      {Array.from({ length: bars }).map((_, i) => (
        <span
          key={i}
          className="eq-bar h-full"
          style={{
            animationPlayState: playing ? "running" : "paused",
            animationDelay: `${(i * 73) % 900}ms`,
            animationDuration: `${playing ? 520 + ((i * 137) % 520) : 1200 + ((i * 91) % 900)}ms`,
            opacity: playing ? 1 : 0.62,
          }}
        />
      ))}
    </div>
  );
}
