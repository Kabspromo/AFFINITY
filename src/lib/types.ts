// Shared types for VIP Live Studio Control

export type InternalEvent =
  | {
      type: "comment";
      username: string;
      nickname?: string;
      userId?: string;
      profilePicture?: string;
      comment: string;
      raw?: unknown;
    }
  | {
      type: "gift";
      username: string;
      nickname?: string;
      userId?: string;
      profilePicture?: string;
      giftName: string;
      diamondCount: number;
      repeatCount: number;
      raw?: unknown;
    }
  | {
      type: "follow";
      username: string;
      nickname?: string;
      userId?: string;
      profilePicture?: string;
      raw?: unknown;
    }
  | {
      type: "share";
      username: string;
      nickname?: string;
      userId?: string;
      profilePicture?: string;
      raw?: unknown;
    }
  | {
      type: "like";
      username?: string;
      count?: number;
      raw?: unknown;
    }
  | {
      type: "roomUser";
      count?: number;
      raw?: unknown;
    }
  | {
      type: "subscribe";
      username: string;
      nickname?: string;
      userId?: string;
      profilePicture?: string;
      raw?: unknown;
    };

export type Track = {
  id: string;
  uri: string;
  name: string;
  artists: string[];
  albumName?: string;
  albumArt?: string;
  durationMs?: number;
  progressMs?: number;
  isPlaying?: boolean;
};

export type SongRequest = {
  id: string;
  username: string;
  nickname?: string;
  profilePicture?: string;
  query: string;
  track?: Track;
  status: "pending" | "queued" | "playing" | "skipped" | "failed";
  requestedAt: number;
  error?: string;
};

export type ViewerProfile = {
  username: string;
  nickname?: string;
  userId?: string;
  profilePicture?: string;
  royaltyBalance: number;
  comments: number;
  giftsReceived: number;
  follows: number;
  shares: number;
  songRequests: number;
  skipsUsed: number;
  totalSpins: number;
  totalRoyaltiesWon: number;
  totalRoyaltiesSpent: number;
  biggestWin: number;
  lastSpinTime?: number;
  lastSeen: number;
};

export type WheelSpin = {
  id: string;
  username: string;
  profilePicture?: string;
  amount: number;
  multiplier: number;
  base: number;
  reward: number;
  segmentIndex: number;
  startedAt: number;
};


export type ActivityItem = {
  id: string;
  kind:
    | "comment"
    | "song"
    | "skip"
    | "gift"
    | "royalty"
    | "spin"
    | "transfer"
    | "tikfinity"
    | "spotify"
    | "system"
    | "error";
  message: string;
  createdAt: number;
  payload?: unknown;
};

export type ParsedCommand =
  | { type: "songRequest"; query: string }
  | { type: "skip" }
  | { type: "queue" }
  | { type: "nowPlaying" }
  | { type: "spin"; amount?: number }
  | { type: "balance" }
  | { type: "transfer"; target: string; amount: number }
  | { type: "unknown" };

export type AppSettings = {
  songRequestsEnabled: boolean;
  songRequestCost: number;
  skipCost: number;
  starterRoyalties: number;
  followReward: number;
  shareReward: number;
  likeRewardEnabled: boolean;
  likeReward: number;
  wheelDefaultCost: number;
  wheelMaxSpin: number;
  wheelCooldownSeconds: number;
  boostedSpinsEnabled: boolean;
};

export const DEFAULT_SETTINGS: AppSettings = {
  songRequestsEnabled: true,
  songRequestCost: 20,
  skipCost: 50,
  starterRoyalties: 100,
  followReward: 20,
  shareReward: 25,
  likeRewardEnabled: false,
  likeReward: 1,
  wheelDefaultCost: 10,
  wheelMaxSpin: 1_000_000,
  wheelCooldownSeconds: 15,
  boostedSpinsEnabled: true,
};
