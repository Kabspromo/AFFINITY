import { motion, AnimatePresence } from "framer-motion";
import { useMemo } from "react";
import type { WheelSpin } from "@/lib/types";
import { fmt } from "@/lib/number-format";
import { DjAvatar } from "./DjAvatar";
import { buildSegments, SEGMENT_COUNT, BASE_SEGMENT_VALUES } from "@/lib/wheel-engine";

const SLICE_DEG = 360 / SEGMENT_COUNT; // 22.5

// Wheel geometry
const SIZE = 460;
const CX = SIZE / 2;
const CY = SIZE / 2;
const R_OUTER = 215;
const R_INNER = 70;
const R_LABEL = 158;

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = ((deg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function segmentPath(i: number) {
  const start = i * SLICE_DEG;
  const end = (i + 1) * SLICE_DEG;
  const p1 = polar(CX, CY, R_OUTER, start);
  const p2 = polar(CX, CY, R_OUTER, end);
  const p3 = polar(CX, CY, R_INNER, end);
  const p4 = polar(CX, CY, R_INNER, start);
  const largeArc = SLICE_DEG > 180 ? 1 : 0;
  return [
    `M ${p1.x} ${p1.y}`,
    `A ${R_OUTER} ${R_OUTER} 0 ${largeArc} 1 ${p2.x} ${p2.y}`,
    `L ${p3.x} ${p3.y}`,
    `A ${R_INNER} ${R_INNER} 0 ${largeArc} 0 ${p4.x} ${p4.y}`,
    "Z",
  ].join(" ");
}

// Luxury alternating palette. BLANK gets its own dark slot.
const SEG_FILL = [
  "var(--noir)", // BLANK distinct
  "var(--gold)",
  "var(--deep-red)",
  "var(--cream)",
  "var(--gold)",
  "var(--royal-blue)",
  "var(--cream)",
  "var(--deep-red)",
  "var(--gold)",
  "var(--noir)",
  "var(--cream)",
  "var(--deep-red)",
  "var(--gold)",
  "var(--royal-blue)",
  "var(--cream)",
  "var(--gold)",
];

const TEXT_DARK = new Set(["var(--gold)", "var(--cream)"]);

export function RoyaltyWheel({
  current,
}: {
  current: (WheelSpin & { phase: "spinning" | "result" }) | null;
}) {
  return (
    <AnimatePresence>
      {current && (
        <motion.div
          key={current.id}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[9999] flex items-center justify-center pointer-events-none"
        >
          <div className="absolute inset-0 bg-noir/20 backdrop-blur-[2px]" />
          <motion.div
            className="absolute inset-0"
            animate={{ opacity: [0.4, 0.75, 0.4] }}
            transition={{ duration: 3, repeat: Infinity }}
            style={{
              background:
                "radial-gradient(circle at center, oklch(0.82 0.14 85 / 0.24), transparent 58%)",
            }}
          />

          <motion.div
            initial={{ scale: 0.85, y: 24, opacity: 0 }}
            animate={{ scale: 1, y: 0, opacity: 1 }}
            exit={{ scale: 0.85, opacity: 0 }}
            transition={{ type: "spring", stiffness: 220, damping: 22 }}
            className="glass-premium relative w-[94%] max-w-[680px] overflow-hidden rounded-[2rem] p-8 text-center"
            style={{ boxShadow: "0 30px 80px -20px oklch(0.82 0.14 85 / 0.5)" }}
          >
            <div
              className="absolute inset-0 rounded-[2rem] opacity-25"
              style={{ background: "var(--grad-luxe)" }}
            />
            <div className="relative">
              <div className="flex items-center justify-center gap-3 mb-4">
                <DjAvatar src={current.profilePicture} username={current.username} size={52} />
                <div className="text-left">
                  <div className="text-[10px] uppercase tracking-[0.3em] text-gold">
                    Royalty Wheel · LIVE
                  </div>
                  <div className="text-cream font-display text-lg leading-tight">
                    @{current.username}
                  </div>
                </div>
              </div>

              <WheelDial spin={current} />

              <div className="grid grid-cols-3 gap-2 mt-6 text-[11px]">
                <Stat label="Producer Spin" value={fmt(current.amount)} />
                <Stat label="Multiplier" value={`×${fmt(current.multiplier)}`} />
                <Stat label="Royalty Range" value={`0 — ${fmt(30 * current.multiplier)}`} />
              </div>

              <AnimatePresence mode="wait">
                {current.phase === "result" && (
                  <motion.div
                    key="result"
                    initial={{ opacity: 0, scale: 0.85, y: 12 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ type: "spring", stiffness: 240, damping: 18 }}
                    className="mt-6"
                  >
                    {current.reward > 0 ? (
                      <>
                        <div className="text-[10px] uppercase tracking-[0.3em] text-gold">
                          Spin Result · VIP Reward
                        </div>
                        <motion.div
                          className="gold-text font-display text-5xl font-bold mt-1"
                          animate={{
                            textShadow: [
                              "0 0 0px oklch(0.82 0.14 85 / 0)",
                              "0 0 28px oklch(0.82 0.14 85 / 0.85)",
                              "0 0 0px oklch(0.82 0.14 85 / 0)",
                            ],
                          }}
                          transition={{ duration: 1.6, repeat: Infinity }}
                        >
                          {fmt(current.reward)}
                        </motion.div>
                        <div className="text-cream/80 text-sm mt-1">
                          Royalties added to @{current.username}
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-cream/85 text-lg font-display">
                          No Royalties won this time.
                        </div>
                        <div className="text-cream/50 text-xs mt-1">
                          The wheel rests. Spin again soon, DJ.
                        </div>
                      </>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-gold/30 bg-noir/45 px-3 py-2">
      <div className="text-[9px] uppercase tracking-[0.2em] text-gold/80">{label}</div>
      <div className="text-cream font-semibold mt-0.5">{value}</div>
    </div>
  );
}

function WheelDial({ spin }: { spin: WheelSpin & { phase: "spinning" | "result" } }) {
  const segments = useMemo(() => buildSegments(spin.multiplier), [spin.multiplier]);

  // Land the winning segment's center exactly under the top pointer.
  // With wheel rotation R, segment i's center sits at angle (i*SLICE + SLICE/2 + R).
  // Pointer is at angle 0 (top). Solve for R such that center -> 0 (mod 360), then add full turns.
  const targetCenter = spin.segmentIndex * SLICE_DEG + SLICE_DEG / 2;
  const baseLand = (360 - targetCenter) % 360;
  const landingAngle = 360 * 7 + baseLand; // 7 full rotations + landing

  return (
    <div className="relative mx-auto w-[420px] h-[420px] max-w-full">
      {/* outer glow */}
      <motion.div
        aria-hidden
        className="absolute -inset-4 rounded-full"
        animate={{ opacity: [0.35, 0.7, 0.35] }}
        transition={{ duration: 1.8, repeat: Infinity }}
        style={{
          background:
            "conic-gradient(from 0deg, oklch(0.82 0.14 85 / 0.6), transparent 50%, oklch(0.82 0.14 85 / 0.6))",
          filter: "blur(18px)",
        }}
      />

      {/* fixed pointer at top, pointing DOWN at the wheel */}
      <div
        className="absolute left-1/2 -translate-x-1/2 -top-1 z-20"
        style={{ filter: "drop-shadow(0 4px 10px oklch(0.82 0.14 85 / 0.9))" }}
      >
        <svg width="46" height="54" viewBox="0 0 46 54">
          <defs>
            <linearGradient id="ptr-grad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="oklch(0.94 0.08 90)" />
              <stop offset="55%" stopColor="oklch(0.82 0.14 85)" />
              <stop offset="100%" stopColor="oklch(0.62 0.16 60)" />
            </linearGradient>
          </defs>
          <path
            d="M 23 52 L 4 18 Q 4 6 14 4 L 32 4 Q 42 6 42 18 Z"
            fill="url(#ptr-grad)"
            stroke="var(--noir)"
            strokeWidth="1.5"
          />
          <circle cx="23" cy="14" r="3.5" fill="var(--noir)" />
        </svg>
      </div>

      {/* Wheel SVG */}
      <motion.svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        className="relative w-full h-full"
        initial={{ rotate: 0 }}
        animate={{ rotate: spin.phase === "spinning" || spin.phase === "result" ? landingAngle : 0 }}
        transition={{ duration: 5.5, ease: [0.08, 0.7, 0.12, 1] }}
        style={{
          filter: "drop-shadow(0 0 30px oklch(0.82 0.14 85 / 0.4))",
        }}
      >
        {/* outer ring */}
        <circle cx={CX} cy={CY} r={R_OUTER + 8} fill="var(--noir)" />
        <circle
          cx={CX}
          cy={CY}
          r={R_OUTER + 4}
          fill="none"
          stroke="var(--gold)"
          strokeWidth="2.5"
          opacity="0.9"
        />

        {segments.map((seg, i) => {
          const isWinner = spin.phase === "result" && i === spin.segmentIndex;
          const fill = seg.isBlank ? "var(--noir)" : SEG_FILL[i];
          const textCenterAngle = i * SLICE_DEG + SLICE_DEG / 2;
          const labelPos = polar(CX, CY, R_LABEL, textCenterAngle);
          const textRotate = textCenterAngle; // align along radial direction
          const useDark = TEXT_DARK.has(fill) && !seg.isBlank;
          const textColor = seg.isBlank
            ? "var(--gold)"
            : useDark
              ? "var(--noir)"
              : "var(--cream)";
          return (
            <g key={i}>
              <path
                d={segmentPath(i)}
                fill={fill}
                stroke="var(--noir)"
                strokeWidth="1.5"
                opacity={seg.isBlank ? 0.95 : 1}
              />
              {seg.isBlank && (
                // diagonal texture pattern for BLANK so it stands out
                <path
                  d={segmentPath(i)}
                  fill="url(#blank-pattern)"
                  opacity="0.55"
                />
              )}
              {isWinner && (
                <path
                  d={segmentPath(i)}
                  fill="oklch(0.82 0.14 85 / 0.35)"
                  stroke="var(--gold)"
                  strokeWidth="4"
                  style={{ filter: "drop-shadow(0 0 14px oklch(0.82 0.14 85 / 0.95))" }}
                />
              )}
              <text
                x={labelPos.x}
                y={labelPos.y}
                textAnchor="middle"
                dominantBaseline="middle"
                fill={textColor}
                fontSize={seg.label.length > 6 ? 11 : seg.label.length > 4 ? 13 : 16}
                fontWeight="800"
                fontFamily="ui-sans-serif, system-ui"
                style={{ letterSpacing: "0.02em" }}
                transform={`rotate(${textRotate} ${labelPos.x} ${labelPos.y})`}
              >
                {seg.label}
              </text>
            </g>
          );
        })}

        {/* center hub */}
        <circle cx={CX} cy={CY} r={R_INNER} fill="var(--noir)" stroke="var(--gold)" strokeWidth="2.5" />
        <text
          x={CX}
          y={CY - 8}
          textAnchor="middle"
          fill="var(--gold)"
          fontSize="9"
          fontWeight="700"
          style={{ letterSpacing: "0.3em" }}
        >
          ROYALTY
        </text>
        <text
          x={CX}
          y={CY + 10}
          textAnchor="middle"
          fill="var(--cream)"
          fontSize="18"
          fontWeight="800"
          fontFamily="ui-serif, Georgia, serif"
        >
          WHEEL
        </text>
        <text
          x={CX}
          y={CY + 26}
          textAnchor="middle"
          fill="oklch(0.95 0.02 80 / 0.5)"
          fontSize="7"
          style={{ letterSpacing: "0.22em" }}
        >
          VIRTUAL POINTS
        </text>

        <defs>
          <pattern id="blank-pattern" patternUnits="userSpaceOnUse" width="8" height="8" patternTransform="rotate(45)">
            <rect width="8" height="8" fill="transparent" />
            <line x1="0" y1="0" x2="0" y2="8" stroke="var(--gold)" strokeWidth="1" opacity="0.4" />
          </pattern>
        </defs>
      </motion.svg>

      {/* central hub dot */}
      <div
        className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 rounded-full bg-gold ring-2 ring-noir z-10"
        style={{ boxShadow: "0 0 14px oklch(0.82 0.14 85 / 0.95)" }}
      />
    </div>
  );
}

// keep referenced so tree-shaking doesn't drop the export when unused
void BASE_SEGMENT_VALUES;

