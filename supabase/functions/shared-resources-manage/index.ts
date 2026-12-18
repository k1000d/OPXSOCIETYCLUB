import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

type SessionRole = "public" | "workshop" | "contributor" | "admin";

interface SessionVersions {
  admin?: number;
  contributor?: number;
  workshops?: Record<string, number>;
  folders?: Record<string, number>;
}

interface SessionPayload {
  role: SessionRole;
  unlockedWorkshops: string[];
  unlockedFolders: string[];
  exp: number;
  iat?: number;
  versions?: SessionVersions;
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-collective-session",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function errorResponse(message: string, status = 400) {
  return jsonResponse({ error: message }, status);
}

function getServiceClient(): SupabaseClient {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, key, { auth: { persistSession: false } });
}

function getSigningSecret(): string {
  const secret = Deno.env.get("SESSION_SIGNING_SECRET");
  if (!secret) throw new Error("Missing SESSION_SIGNING_SECRET");
  return secret;
}

function fromBase64Url(input: string): Uint8Array {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function verifySessionToken(token: string | null): Promise<SessionPayload | null> {
  if (!token || !token.includes(".")) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  if (!data || !sig) return null;

  const secretBytes = new TextEncoder().encode(getSigningSecret());
  const key = await crypto.subtle.importKey(
    "raw",
    secretBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const valid = await crypto.subtle.verify(
    "HMAC",
    key,
    fromBase64Url(sig).buffer as ArrayBuffer,
    new TextEncoder().encode(data),
  );
  if (!valid) return null;

  try {
    const parsed = JSON.parse(new TextDecoder().decode(fromBase64Url(data))) as SessionPayload;
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function isRoleSessionStillValid(
  supabase: SupabaseClient,
  session: SessionPayload,
): Promise<boolean> {
  const scopeKey =
    session.role === "admin" ? "admin" : session.role === "contributor" ? "contributor" : null;
  if (!scopeKey) return false;
  const { data, error } = await supabase
    .from("access_versions")
    .select("version")
    .eq("scope_key", scopeKey)
    .maybeSingle();
  if (error || !data) return true;
  const dbVer = Number(data.version ?? 1);
  const rawTokVer = scopeKey === "admin" ? session.versions?.admin : session.versions?.contributor;
  const tokVer = rawTokVer !== undefined ? Number(rawTokVer) : 1;
  return dbVer <= tokVer;
}

function sanitizeHttpUrl(raw: unknown): string | null {
  if (!raw) return null;
  const str = String(raw).trim();
  if (!str || str.length > 2048) return null;
  try {
    const parsed = new URL(str);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function isUuid(raw: unknown): raw is string {
  return (
    typeof raw === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw.trim())
  );
}

function cleanText(raw: unknown, maxLen: number): string {
  return String(raw ?? "").trim().slice(0, maxLen);
}

function cleanAscii(raw: unknown, maxLen = 2000): string {
  return String(raw ?? "")
    .replace(/\r\n/g, "\n")
    .slice(0, maxLen);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return errorResponse("Method not allowed", 405);
  }

  try {
    const session = await verifySessionToken(req.headers.get("x-collective-session"));
    if (!session || (session.role !== "contributor" && session.role !== "admin")) {
      return errorResponse("Contributor or Administrator access required", 401);
    }

    const supabase = getServiceClient();
    const validVersion = await isRoleSessionStillValid(supabase, session);
    if (!validVersion) {
      return errorResponse(
        "Session invalidated because access credentials changed. Sign in again.",
        401,
      );
    }

    const body = await req.json().catch(() => ({}));
    const op = String(body?.op || "").trim();
    const isAdmin = session.role === "admin";

    // ---- Contributor + Admin: Add Resource Link ----
    if (op === "create_resource") {
      const categoryId = body?.categoryId;
      if (!isUuid(categoryId)) {
        return errorResponse("Valid categoryId required", 400);
      }

      const title = cleanText(body?.title, 200);
      if (!title) return errorResponse("Link title is required", 400);

      const safeUrl = sanitizeHttpUrl(body?.url);
      if (!safeUrl) {
        return errorResponse("Resource URL must be a valid http:// or https:// address", 400);
      }

      const { data: catRow, error: catErr } = await supabase
        .from("shared_resource_categories")
        .select("id")
        .eq("id", categoryId)
        .maybeSingle();
      if (catErr || !catRow) {
        return errorResponse("Selected category does not exist", 404);
      }

      let sortOrder = Number.isFinite(Number(body?.sortOrder))
        ? Math.trunc(Number(body.sortOrder))
        : null;
      if (sortOrder === null) {
        const { data: lastItem } = await supabase
          .from("shared_resources")
          .select("sort_order")
          .eq("category_id", categoryId)
          .order("sort_order", { ascending: false })
          .limit(1)
          .maybeSingle();
        sortOrder = lastItem ? Number(lastItem.sort_order ?? 0) + 1 : 0;
      }

      const description = cleanText(body?.description, 1000);
      const contributorName = cleanText(body?.contributorName, 120) || null;

      const { data: inserted, error } = await supabase
        .from("shared_resources")
        .insert({
          category_id: categoryId,
          title,
          url: safeUrl,
          description,
          contributor_name: contributorName,
          sort_order: sortOrder,
          updated_at: new Date().toISOString(),
        })
        .select("*")
        .single();

      if (error) return errorResponse(error.message, 500);
      return jsonResponse({ ok: true, resource: inserted });
    }

    // ---- Contributor + Admin: Edit Resource Link ----
    if (op === "update_resource") {
      const resourceId = body?.resourceId;
      if (!isUuid(resourceId)) {
        return errorResponse("Valid resourceId required", 400);
      }

      const updates: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };

      if (body?.categoryId !== undefined) {
        if (!isUuid(body.categoryId)) {
          return errorResponse("Invalid categoryId", 400);
        }
        const { data: catRow } = await supabase
          .from("shared_resource_categories")
          .select("id")
          .eq("id", body.categoryId)
          .maybeSingle();
        if (!catRow) return errorResponse("Destination category not found", 404);
        updates.category_id = body.categoryId;
      }

      if (body?.title !== undefined) {
        const title = cleanText(body.title, 200);
        if (!title) return errorResponse("Link title cannot be empty", 400);
        updates.title = title;
      }

      if (body?.url !== undefined) {
        const safeUrl = sanitizeHttpUrl(body.url);
        if (!safeUrl) {
          return errorResponse("Resource URL must be a valid http:// or https:// address", 400);
        }
        updates.url = safeUrl;
      }

      if (body?.description !== undefined) {
        updates.description = cleanText(body.description, 1000);
      }

      if (body?.contributorName !== undefined) {
        updates.contributor_name = cleanText(body.contributorName, 120) || null;
      }

      if (body?.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))) {
        updates.sort_order = Math.trunc(Number(body.sortOrder));
      }

      const { data: updated, error } = await supabase
        .from("shared_resources")
        .update(updates)
        .eq("id", resourceId)
        .select("*")
        .single();

      if (error) return errorResponse(error.message, 500);
      return jsonResponse({ ok: true, resource: updated });
    }

    // ---- Contributor + Admin: Reorder Resource Links Within Category ----
    if (op === "reorder_resources") {
      const categoryId = body?.categoryId;
      const orderedIds = Array.isArray(body?.orderedIds) ? body.orderedIds : [];
      if (!isUuid(categoryId) || orderedIds.length === 0) {
        return errorResponse("categoryId and orderedIds are required", 400);
      }
      if (!orderedIds.every((id: unknown) => isUuid(id))) {
        return errorResponse("All orderedIds must be valid UUIDs", 400);
      }

      const { data: existingRows, error: fetchErr } = await supabase
        .from("shared_resources")
        .select("id")
        .eq("category_id", categoryId);
      if (fetchErr) return errorResponse(fetchErr.message, 500);

      const allowedSet = new Set((existingRows ?? []).map((r) => String(r.id)));
      const nowIso = new Date().toISOString();

      let orderIdx = 0;
      for (const id of orderedIds) {
        if (!allowedSet.has(id)) continue;
        const { error: updErr } = await supabase
          .from("shared_resources")
          .update({ sort_order: orderIdx, updated_at: nowIso })
          .eq("id", id)
          .eq("category_id", categoryId);
        if (updErr) return errorResponse(updErr.message, 500);
        orderIdx += 1;
      }

      return jsonResponse({ ok: true });
    }

    // ---- Administrator-Only Operations Below ----
    if (!isAdmin) {
      return errorResponse(
        "Administrator privileges required to delete resources or manage categories",
        403,
      );
    }

    if (op === "delete_resource") {
      const resourceId = body?.resourceId;
      if (!isUuid(resourceId)) return errorResponse("Valid resourceId required", 400);
      const { error } = await supabase.from("shared_resources").delete().eq("id", resourceId);
      if (error) return errorResponse(error.message, 500);
      return jsonResponse({ ok: true, deletedId: resourceId });
    }

    if (op === "update_directory") {
      const updates: Record<string, unknown> = {
        id: 1,
        updated_at: new Date().toISOString(),
      };
      if (body?.title !== undefined) {
        const title = cleanText(body.title, 120);
        if (!title) return errorResponse("Directory title cannot be empty", 400);
        updates.title = title;
      }
      if (body?.description !== undefined) {
        updates.description = cleanText(body.description, 1000);
      }
      if (body?.asciiArt !== undefined) {
        updates.ascii_art = cleanAscii(body.asciiArt, 2000);
      }

      const { data: saved, error } = await supabase
        .from("shared_resource_directory")
        .upsert(updates, { onConflict: "id" })
        .select("*")
        .single();
      if (error) return errorResponse(error.message, 500);
      return jsonResponse({ ok: true, directory: saved });
    }

    if (op === "create_category") {
      const title = cleanText(body?.title, 140);
      if (!title) return errorResponse("Category heading is required", 400);
      const description = cleanText(body?.description, 1000);
      const asciiArt = cleanAscii(body?.asciiArt, 2000);

      let sortOrder = Number.isFinite(Number(body?.sortOrder))
        ? Math.trunc(Number(body.sortOrder))
        : null;
      if (sortOrder === null) {
        const { data: lastCat } = await supabase
          .from("shared_resource_categories")
          .select("sort_order")
          .order("sort_order", { ascending: false })
          .limit(1)
          .maybeSingle();
        sortOrder = lastCat ? Number(lastCat.sort_order ?? 0) + 1 : 0;
      }

      const { data: inserted, error } = await supabase
        .from("shared_resource_categories")
        .insert({
          title,
          description,
          ascii_art: asciiArt,
          sort_order: sortOrder,
          updated_at: new Date().toISOString(),
        })
        .select("*")
        .single();

      if (error) return errorResponse(error.message, 500);
      return jsonResponse({ ok: true, category: inserted });
    }

    if (op === "update_category") {
      const categoryId = body?.categoryId;
      if (!isUuid(categoryId)) return errorResponse("Valid categoryId required", 400);

      const updates: Record<string, unknown> = {
        updated_at: new Date().toISOString(),
      };
      if (body?.title !== undefined) {
        const title = cleanText(body.title, 140);
        if (!title) return errorResponse("Category heading cannot be empty", 400);
        updates.title = title;
      }
      if (body?.description !== undefined) {
        updates.description = cleanText(body.description, 1000);
      }
      if (body?.asciiArt !== undefined) {
        updates.ascii_art = cleanAscii(body.asciiArt, 2000);
      }
      if (body?.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))) {
        updates.sort_order = Math.trunc(Number(body.sortOrder));
      }

      const { data: updated, error } = await supabase
        .from("shared_resource_categories")
        .update(updates)
        .eq("id", categoryId)
        .select("*")
        .single();

      if (error) return errorResponse(error.message, 500);
      return jsonResponse({ ok: true, category: updated });
    }

    if (op === "delete_category") {
      const categoryId = body?.categoryId;
      if (!isUuid(categoryId)) return errorResponse("Valid categoryId required", 400);
      const { error } = await supabase
        .from("shared_resource_categories")
        .delete()
        .eq("id", categoryId);
      if (error) return errorResponse(error.message, 500);
      return jsonResponse({ ok: true, deletedCategoryId: categoryId });
    }

    if (op === "reorder_categories") {
      const orderedIds = Array.isArray(body?.orderedIds) ? body.orderedIds : [];
      if (orderedIds.length === 0 || !orderedIds.every((id: unknown) => isUuid(id))) {
        return errorResponse("Valid orderedIds array required", 400);
      }
      const nowIso = new Date().toISOString();
      for (let i = 0; i < orderedIds.length; i++) {
        const { error } = await supabase
          .from("shared_resource_categories")
          .update({ sort_order: i, updated_at: nowIso })
          .eq("id", orderedIds[i]);
        if (error) return errorResponse(error.message, 500);
      }
      return jsonResponse({ ok: true });
    }

    return errorResponse(`Unsupported operation: ${op}`, 400);
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "Shared resources error", 500);
  }
});
