import type { InternalEvent } from "./types";
import { normalize } from "./tikfinity-normalizer";

export type TikFinityStatus = "disconnected" | "connecting" | "connected" | "error";

export type TikFinityCounts = {
  chat: number;
  gift: number;
  follow: number;
  share: number;
  like: number;
  roomUser: number;
  subscribe: number;
  unknown: number;
};

export type TikFinityState = {
  url: string;
  status: TikFinityStatus;
  lastEvent?: string;
  lastEventTime?: string;
  lastError?: string;
  counts: TikFinityCounts;
};

type Listener = {
  onEvent: (e: InternalEvent) => void;
  onStatus: (s: TikFinityState) => void;
};

export class TikFinityClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private shouldReconnect = false;
  private state: TikFinityState;
  private listeners: Listener;

  constructor(url: string, listeners: Listener) {
    this.listeners = listeners;
    this.state = {
      url,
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
    };
  }

  getState() {
    return this.state;
  }

  setUrl(url: string) {
    this.state.url = url;
    this.emitStatus();
  }

  connect() {
    this.shouldReconnect = true;
    this.openSocket();
  }

  disconnect() {
    this.shouldReconnect = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.state.status = "disconnected";
    this.emitStatus();
  }

  private openSocket() {
    try {
      this.state.status = "connecting";
      this.state.lastError = undefined;
      this.emitStatus();
      const ws = new WebSocket(this.state.url);
      this.ws = ws;

      ws.onopen = () => {
        this.state.status = "connected";
        this.emitStatus();
      };
      ws.onclose = () => {
        this.state.status = "disconnected";
        this.emitStatus();
        this.scheduleReconnect();
      };
      ws.onerror = () => {
        this.state.status = "error";
        this.state.lastError =
          "TikFinity WebSocket disconnected. Open TikFinity Desktop and make sure WebSocket is enabled at " +
          this.state.url +
          ".";
        this.emitStatus();
      };
      ws.onmessage = (msg) => this.handleMessage(msg.data);
    } catch (err) {
      this.state.status = "error";
      this.state.lastError = String((err as Error)?.message ?? err);
      this.emitStatus();
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (!this.shouldReconnect || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.shouldReconnect) this.openSocket();
    }, 3000);
  }

  private handleMessage(raw: unknown) {
    let parsed: any;
    try {
      parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    } catch {
      return;
    }
    if (!parsed || typeof parsed !== "object") return;
    const event = String(parsed.event ?? "");
    const data = parsed.data ?? {};
    this.state.lastEvent = event || "unknown";
    this.state.lastEventTime = new Date().toISOString();

    const internal = normalize(event, data);
    if (!internal) {
      this.state.counts.unknown += 1;
      this.emitStatus();
      return;
    }
    // bump counter
    const key = internal.type as keyof TikFinityCounts;
    if (key in this.state.counts) {
      this.state.counts[key] += 1;
    }
    this.emitStatus();
    this.listeners.onEvent(internal);
  }

  private emitStatus() {
    this.listeners.onStatus({ ...this.state, counts: { ...this.state.counts } });
  }
}
