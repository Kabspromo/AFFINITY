// Ephemeral in-memory state shared between admin tab UI pieces.
// Used for: wheel queue/animation state, now-playing snapshot, TikFinity status display.

import { create } from "zustand";
import type { TikFinityState } from "./tikfinity-client";
import type { Track, WheelSpin } from "./types";

export type SpotifyStatus = {
  connected: boolean;
  hasCredentials: boolean;
  mockMode: boolean;
};

type EphemeralState = {
  tikfinity: TikFinityState;
  spotify: SpotifyStatus;
  currentTrack: Track | null;
  currentRequester: {
    username: string;
    profilePicture?: string;
    nickname?: string;
  } | null;
  wheelQueue: WheelSpin[];
  wheelCurrent: (WheelSpin & { phase: "spinning" | "result" }) | null;
  forcedSegmentIndex: number | null;
  setTikFinity: (s: TikFinityState) => void;
  setSpotify: (s: SpotifyStatus) => void;
  setCurrentTrack: (t: Track | null, requester?: EphemeralState["currentRequester"]) => void;
  enqueueSpin: (s: WheelSpin) => void;
  startNextSpin: () => WheelSpin | null;
  setWheelCurrent: (s: EphemeralState["wheelCurrent"]) => void;
  setForcedSegment: (i: number | null) => void;
  clearWheel: () => void;
};


export const useEphemeral = create<EphemeralState>((set, get) => ({
  tikfinity: {
    url: "ws://localhost:21213/",
    status: "disconnected",
    counts: {
      chat: 0,
      gift: 0,
      follow: 0,
      share: 0,
      like: 0,
      roomUser: 0,
      subscribe: 0,
      unknown: 0,
    },
  },
  spotify: { connected: false, hasCredentials: false, mockMode: true },
  currentTrack: null,
  currentRequester: null,
  wheelQueue: [],
  wheelCurrent: null,
  forcedSegmentIndex: null,
  setTikFinity: (s) => set({ tikfinity: s }),
  setSpotify: (s) => set({ spotify: s }),
  setCurrentTrack: (t, requester) =>
    set((state) => ({
      currentTrack: t,
      currentRequester:
        requester !== undefined
          ? requester
          : t && state.currentTrack?.id === t.id
            ? state.currentRequester
            : null,
    })),
  enqueueSpin: (s) => set({ wheelQueue: [...get().wheelQueue, s] }),
  startNextSpin: () => {
    const queue = get().wheelQueue;
    if (queue.length === 0 || get().wheelCurrent) return null;
    const [next, ...rest] = queue;
    set({ wheelQueue: rest, wheelCurrent: { ...next, phase: "spinning" } });
    return next;
  },
  setWheelCurrent: (s) => set({ wheelCurrent: s }),
  setForcedSegment: (i) => set({ forcedSegmentIndex: i }),
  clearWheel: () => set({ wheelQueue: [], wheelCurrent: null }),

}));
