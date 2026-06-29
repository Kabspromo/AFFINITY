// Realtime broadcast helpers for wheel events between admin and overlay tabs.
// Listeners are attached BEFORE subscribe(); outbound sends are queued until SUBSCRIBED.

import { supabase } from "@/integrations/supabase/client";
import type { WheelSpin } from "./types";

const CHANNEL_NAME = "vip-live-studio";
const WHEEL_EVENTS = ["wheel:queued", "wheel:start", "wheel:result", "wheel:complete", "wheel:balance"] as const;

export type WheelBroadcast =
  | { kind: "queued"; spin: WheelSpin }
  | { kind: "start"; spin: WheelSpin }
  | { kind: "result"; spin: WheelSpin }
  | { kind: "complete"; id: string }
  | { kind: "balance"; username: string; balance: number };

export type RealtimeStatus = {
  connected: boolean;
  lastSent: string | null;
  lastReceived: string | null;
};

type Channel = ReturnType<typeof supabase.channel>;
let channel: Channel | null = null;
let subscribed = false;
const handlers = new Set<(p: WheelBroadcast) => void>();
const statusHandlers = new Set<(s: RealtimeStatus) => void>();
const pending: WheelBroadcast[] = [];
let lastSent: string | null = null;
let lastReceived: string | null = null;
let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

function eventLabel(payload: WheelBroadcast) {
  return `wheel:${payload.kind}`;
}

function emitStatus() {
  const snapshot: RealtimeStatus = { connected: subscribed, lastSent, lastReceived };
  for (const h of statusHandlers) h(snapshot);
}

function shouldKeepChannelAlive() {
  return handlers.size > 0 || statusHandlers.size > 0 || pending.length > 0;
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (shouldKeepChannelAlive()) ensureChannel();
  }, 1000);
}

function emitWheel(payload: WheelBroadcast, eventName = eventLabel(payload)) {
  lastReceived = eventName;
  console.info("[vip realtime] received", eventName, payload);
  emitStatus();
  for (const h of handlers) {
    try {
      h(payload);
    } catch (e) {
      console.error("wheel handler", e);
    }
  }
}

function sendWheel(ch: Channel, payload: WheelBroadcast) {
  const event = eventLabel(payload);
  lastSent = event;
  console.info("[vip realtime] send", event, payload);
  emitStatus();
  void ch.send({ type: "broadcast", event, payload });
}

function ensureChannel() {
  if (channel) return channel;
  const ch = supabase.channel(CHANNEL_NAME, {
    config: { broadcast: { self: true, ack: false } },
  });

  // Attach broadcast listeners BEFORE subscribing - required for reliable delivery.
  for (const event of WHEEL_EVENTS) {
    ch.on("broadcast", { event }, ({ payload }) => emitWheel(payload as WheelBroadcast, event));
  }
  // Legacy fallback for tabs still sending the old generic event name.
  ch.on("broadcast", { event: "wheel" }, ({ payload }) => emitWheel(payload as WheelBroadcast));

  ch.subscribe((status) => {
    if (status === "SUBSCRIBED") {
      subscribed = true;
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      console.info("[vip realtime] connected");
      emitStatus();
      while (pending.length) sendWheel(ch, pending.shift()!);
    } else if (status === "CHANNEL_ERROR" || status === "CLOSED") {
      subscribed = false;
      if (channel === ch) channel = null;
      console.info("[vip realtime] disconnected", status);
      emitStatus();
      void supabase.removeChannel(ch);
      scheduleReconnect();
    }
  });
  channel = ch;
  return ch;
}

export function broadcastWheel(payload: WheelBroadcast) {
  const ch = ensureChannel();
  lastSent = eventLabel(payload);
  console.info("[vip realtime] queue/send", lastSent, payload);
  emitStatus();
  if (!subscribed) {
    pending.push(payload);
    return;
  }
  sendWheel(ch, payload);
}

export function subscribeWheel(handler: (p: WheelBroadcast) => void) {
  ensureChannel();
  handlers.add(handler);
  return () => {
    handlers.delete(handler);
  };
}

export function subscribeRealtimeStatus(handler: (s: RealtimeStatus) => void) {
  ensureChannel();
  statusHandlers.add(handler);
  handler({ connected: subscribed, lastSent, lastReceived });
  return () => {
    statusHandlers.delete(handler);
  };
}