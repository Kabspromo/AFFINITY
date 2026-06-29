import { updateProfileFn, insertWheelSpinFn } from "./db.functions";
import { fmt } from "./number-format";
import type { AppSettings, ViewerProfile, WheelSpin } from "./types";
import { getProfile } from "./royalty-engine";

// 16-segment wheel: BLANK (0) + 2,4,6,...,30
export const BASE_SEGMENT_VALUES: number[] = [
  0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30,
];
export const SEGMENT_COUNT = BASE_SEGMENT_VALUES.length;

export type WheelSegment = {
  label: string;
  value: number;
  isBlank: boolean;
};

export function buildSegments(multiplier: number): WheelSegment[] {
  return BASE_SEGMENT_VALUES.map((v) => ({
    label: v === 0 ? "BLANK" : fmt(v * multiplier),
    value: v * multiplier,
    isBlank: v === 0,
  }));
}

export type SpinValidation =
  | { ok: true; amount: number; multiplier: number; cost: number }
  | { ok: false; reason: string };

export function validateSpinAmount(
  amount: number | undefined,
  settings: AppSettings,
): SpinValidation {
  const min = 10;
  const max = settings.wheelMaxSpin;
  const cost = amount ?? settings.wheelDefaultCost;
  if (!Number.isFinite(cost) || cost <= 0) {
    return {
      ok: false,
      reason: `Producer Spins must be between ${min} and ${max.toLocaleString("en-US")} Royalties, in multiples of 10.`,
    };
  }
  if (amount === undefined) {
    return { ok: true, amount: settings.wheelDefaultCost, multiplier: 1, cost: settings.wheelDefaultCost };
  }
  if (amount < min || amount > max || amount % 10 !== 0) {
    return {
      ok: false,
      reason: `Producer Spins must be between ${min} and ${max.toLocaleString("en-US")} Royalties, in multiples of 10.`,
    };
  }
  return { ok: true, amount, multiplier: amount / 10, cost: amount };
}

export function checkCooldown(profile: ViewerProfile, cooldownSec: number): boolean {
  if (!profile.lastSpinTime) return true;
  return Date.now() - profile.lastSpinTime >= cooldownSec * 1000;
}

export function resolveSpin(
  multiplier: number,
  forcedSegmentIndex?: number | null,
): { segmentIndex: number; base: number; reward: number } {
  const segmentIndex =
    forcedSegmentIndex != null && forcedSegmentIndex >= 0 && forcedSegmentIndex < SEGMENT_COUNT
      ? forcedSegmentIndex
      : Math.floor(Math.random() * SEGMENT_COUNT);
  const base = BASE_SEGMENT_VALUES[segmentIndex];
  return { segmentIndex, base, reward: base * multiplier };
}

export async function commitSpin(
  username: string,
  amount: number,
  multiplier: number,
  base: number,
  reward: number,
): Promise<void> {
  const p = await getProfile(username);
  if (!p) return;
  await updateProfileFn({
    data: {
      username,
      patch: {
        royalty_balance: p.royaltyBalance - amount + reward,
        total_spins: p.totalSpins + 1,
        total_royalties_won: p.totalRoyaltiesWon + reward,
        total_royalties_spent: p.totalRoyaltiesSpent + amount,
        biggest_win: Math.max(p.biggestWin, reward),
        last_spin_time: Date.now(),
        last_seen: new Date().toISOString(),
      },
    },
  });
  await insertWheelSpinFn({
    data: { username, amount, multiplier, base, reward },
  });
}

export type SpinQueueItem = WheelSpin;