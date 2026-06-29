import { getSafeSupabaseErrorMessage, logSupabaseAdminError } from "./supabase-admin";

export async function readJsonBody(request: Request) {
  try {
    return await request.json();
  } catch {
    return {};
  }
}

export function okJson(data: Record<string, unknown> = {}) {
  return Response.json({ ok: true, ...data });
}

export function errorJson(route: string, table: string, error: unknown, status = 500) {
  logSupabaseAdminError(route, table, error);
  return Response.json(
    {
      ok: false,
      error: getSafeSupabaseErrorMessage(error),
    },
    { status },
  );
}