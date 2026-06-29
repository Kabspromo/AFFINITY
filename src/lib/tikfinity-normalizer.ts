import type { InternalEvent } from "./types";

type Any = Record<string, any>;

function pick<T>(...vals: (T | undefined | null)[]): T | undefined {
  for (const v of vals) if (v !== undefined && v !== null && v !== "") return v as T;
  return undefined;
}

function extractUser(d: Any) {
  return {
    username: pick<string>(
      d?.uniqueId,
      d?.username,
      d?.user?.uniqueId,
      d?.user?.username,
      d?.userId && String(d.userId),
      d?.nickname,
      d?.user?.nickname,
    ) ?? "anonymous",
    nickname: pick<string>(d?.nickname, d?.user?.nickname, d?.uniqueId, d?.user?.uniqueId),
    userId: pick<string>(d?.userId && String(d.userId), d?.user?.userId && String(d.user.userId)),
    profilePicture: pick<string>(
      d?.profilePictureUrl,
      d?.avatar,
      d?.avatarUrl,
      d?.user?.profilePictureUrl,
      d?.user?.avatar,
      d?.user?.avatarThumb,
      d?.user?.avatarMedium,
      d?.user?.avatarLarger,
    ),
  };
}

export function normalize(event: string, data: Any): InternalEvent | null {
  const d = data ?? {};
  switch (event) {
    case "chat":
    case "comment": {
      const user = extractUser(d);
      const comment = pick<string>(d?.comment, d?.text, d?.msg, d?.message) ?? "";
      if (!comment) return null;
      return { type: "comment", ...user, comment, raw: d };
    }
    case "gift": {
      const user = extractUser(d);
      const giftName = pick<string>(d?.giftName, d?.gift?.name) ?? "Gift";
      const diamondCount =
        Number(pick<number>(d?.diamondCount, d?.gift?.diamondCount)) || 10;
      const repeatCount = Number(pick<number>(d?.repeatCount)) || 1;
      // Only count once per repeat cycle when streaming gifts
      if (d?.repeatEnd === false) return null;
      return {
        type: "gift",
        ...user,
        giftName,
        diamondCount,
        repeatCount,
        raw: d,
      };
    }
    case "follow":
      return { type: "follow", ...extractUser(d), raw: d };
    case "share":
      return { type: "share", ...extractUser(d), raw: d };
    case "like": {
      const u = extractUser(d);
      return {
        type: "like",
        username: u.username,
        count: Number(pick<number>(d?.likeCount, d?.count)) || 1,
        raw: d,
      };
    }
    case "roomUser":
      return {
        type: "roomUser",
        count: Number(pick<number>(d?.viewerCount, d?.count)) || 0,
        raw: d,
      };
    case "subscribe":
      return { type: "subscribe", ...extractUser(d), raw: d };
    default:
      return null;
  }
}
