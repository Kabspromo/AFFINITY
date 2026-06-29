import type { ParsedCommand } from "./types";

const SONG_PREFIXES = [
  "!play",
  "!song",
  "!request",
  "play",
  "request",
  "i play",
];

export function parseCommand(raw: string): ParsedCommand {
  const text = (raw ?? "").trim();
  if (!text) return { type: "unknown" };
  const lower = text.toLowerCase();

  // Simple keywords
  if (lower === "!skip" || lower === "skip") return { type: "skip" };
  if (lower === "!queue") return { type: "queue" };
  if (lower === "!nowplaying" || lower === "!np") return { type: "nowPlaying" };
  if (lower === "!balance" || lower === "!royalties") return { type: "balance" };

  // Spin: !spin, spin, I spin, with optional comma-formatted amount.
  const spinMatch = lower.match(/^(?:!spin|spin|i\s+spin)(?:\s+([\d,]+))?$/);
  if (spinMatch) {
    const rawAmount = spinMatch[1];
    if (!rawAmount) return { type: "spin" };
    const amt = parseInt(rawAmount.replace(/,/g, ""), 10);
    return { type: "spin", amount: Number.isFinite(amt) ? amt : undefined };
  }

  // Transfer: !send @user amount  /  !transfer @user amount
  const txMatch = text.match(/^!(?:send|transfer)\s+@?(\S+)\s+([\d,]+)$/i);
  if (txMatch) {
    const target = txMatch[1].replace(/^@/, "");
    const amount = parseInt(txMatch[2].replace(/,/g, ""), 10);
    if (target && Number.isFinite(amount)) {
      return { type: "transfer", target, amount };
    }
  }

  // Song requests
  for (const prefix of SONG_PREFIXES) {
    if (lower === prefix) return { type: "unknown" }; // no query
    if (lower.startsWith(prefix + " ")) {
      const query = text.slice(prefix.length).trim();
      if (query) return { type: "songRequest", query };
    }
  }

  return { type: "unknown" };
}
