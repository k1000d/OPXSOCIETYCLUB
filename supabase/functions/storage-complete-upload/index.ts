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

async function isRoleSessionStillValid(supabase: SupabaseClient, session: SessionPayload): Promise<boolean> {
  const scopeKey = session.role === "admin" ? "admin" : session.role === "contributor" ? "contributor" : null;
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
      return errorResponse("Unauthorized", 401);
    }

    const supabase = getServiceClient();
    const validVersion = await isRoleSessionStillValid(supabase, session);
    if (!validVersion) {
      return errorResponse("Session invalidated because access credentials changed.", 401);
    }

    const body = await req.json();
    const fileId = String(body?.fileId || "");
    const aborted = Boolean(body?.aborted);
    if (!fileId) return errorResponse("Missing fileId", 400);

    const { data: fileRow, error: fetchErr } = await supabase
      .from("files")
      .select("*")
      .eq("id", fileId)
      .single();

    if (fetchErr || !fileRow) {
      return errorResponse("File record not found", 404);
    }

    if (aborted) {
      await supabase.storage.from(fileRow.storage_bucket).remove(
        [fileRow.storage_path, fileRow.preview_storage_path].filter(Boolean) as string[],
      );
      await supabase.from("files").delete().eq("id", fileId);
      const { data: stats } = await supabase.rpc("get_storage_stats");
      return jsonResponse({ aborted: true, stats });
    }

    const folderPrefix = fileRow.storage_path.split("/").slice(0, -1).join("/");
    const { data: objects, error: listErr } = await supabase.storage
      .from(fileRow.storage_bucket)
      .list(folderPrefix);

    if (listErr || !objects || objects.length === 0) {
      return errorResponse("Uploaded object not found in storage bucket", 400);
    }

    const uploadedObj = objects.find((o) => o.name === fileRow.file_name);
    if (!uploadedObj) {
      return errorResponse("Uploaded file missing from storage", 400);
    }

    const realSize = Number(uploadedObj.metadata?.size ?? fileRow.size_bytes);
    let realPreviewSize = Number(fileRow.preview_size_bytes ?? 0);

    if (fileRow.preview_storage_path) {
      const previewPrefix = fileRow.preview_storage_path.split("/").slice(0, -1).join("/");
      const previewFileName = fileRow.preview_storage_path.split("/").pop();
      const { data: previewObjs } = await supabase.storage
        .from(fileRow.storage_bucket)
        .list(previewPrefix);
      const pObj = previewObjs?.find((o) => o.name === previewFileName);
      if (pObj?.metadata?.size !== undefined) {
        realPreviewSize = Number(pObj.metadata.size);
      }
    }

    const { error: upErr } = await supabase
      .from("files")
      .update({
        status: "active",
        size_bytes: realSize,
        preview_size_bytes: realPreviewSize,
        updated_at: new Date().toISOString(),
      })
      .eq("id", fileId);

    if (upErr) {
      return errorResponse(upErr.message, 500);
    }

    await supabase.from("quota_reservations").delete().eq("file_id", fileId);

    const { data: stats } = await supabase.rpc("get_storage_stats");
    const { data: updatedFile } = await supabase.from("files").select("*").eq("id", fileId).single();

    return jsonResponse({ file: updatedFile, stats });
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "Completion error", 500);
  }
});
