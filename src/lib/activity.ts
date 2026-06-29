import { insertActivityFn } from "./db.functions";
import type { ActivityItem } from "./types";

export async function pushActivity(
  kind: ActivityItem["kind"],
  message: string,
  payload?: unknown,
) {
  await insertActivityFn({ data: { kind, message, payload } });
}

export function rowToActivity(row: any): ActivityItem {
  return {
    id: row.id,
    kind: row.kind,
    message: row.message,
    createdAt: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    payload: row.payload ?? undefined,
  };
}
