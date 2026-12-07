import crypto from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdminClient } from "./supabase";

export function newId(): string {
  return crypto.randomUUID();
}

export function getAdminDb(): SupabaseClient {
  return getSupabaseAdminClient();
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  try {
    const sb = getAdminDb();
    const { data, error } = await sb
      .from("application_settings")
      .select("value")
      .eq("key", key)
      .maybeSingle();
    if (error || !data || data.value === undefined || data.value === null) {
      return fallback;
    }
    return data.value as T;
  } catch {
    return fallback;
  }
}

export async function logAudit(
  actorId: string | null,
  action: string,
  entityType: string,
  entityId: string | null,
  metadata: Record<string, unknown> = {}
) {
  try {
    const sb = getAdminDb();
    await sb.from("audit_logs").insert({
      actor_id: actorId,
      action,
      entity_type: entityType,
      entity_id: entityId,
      metadata,
    });
  } catch {
    // non-fatal audit failure
  }
}
