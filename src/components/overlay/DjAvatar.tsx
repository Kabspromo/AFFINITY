import { motion } from "framer-motion";

export function DjAvatar({
  src,
  username,
  size = 64,
}: {
  src?: string | null;
  username: string;
  size?: number;
}) {
  const initials = username
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 2)
    .toUpperCase() || "DJ";
  return (
    <div
      className="relative rounded-full ring-gold overflow-hidden shrink-0"
      style={{ width: size, height: size }}
    >
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
        className="absolute inset-0 rounded-full"
        style={{ background: "conic-gradient(from 0deg, var(--gold), var(--deep-red), var(--royal-blue), var(--gold))", padding: 2 }}
      >
        <div className="w-full h-full rounded-full bg-noir" />
      </motion.div>
      <div
        className="absolute inset-1 rounded-full overflow-hidden flex items-center justify-center bg-noir"
        style={{ width: size - 8, height: size - 8 }}
      >
        {src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={username} className="w-full h-full object-cover" />
        ) : (
          <span className="font-display font-bold text-cream tracking-tight" style={{ fontSize: size * 0.32 }}>
            {initials}
          </span>
        )}
      </div>
    </div>
  );
}