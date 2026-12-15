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

function toBase64Url(bytes: Uint8Array): string {
  let str = "";
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function signSessionToken(payload: SessionPayload): Promise<string> {
  const secretBytes = new TextEncoder().encode(getSigningSecret());
  const key = await crypto.subtle.importKey(
    "raw",
    secretBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const data = toBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return `${data}.${toBase64Url(new Uint8Array(sig))}`;
}

async function resolveActiveSession(
  supabase: SupabaseClient,
  rawSession: SessionPayload | null,
): Promise<{ session: SessionPayload | null; invalidated: boolean; changed: boolean; verMap: Map<string, number> }> {
  const verMap = new Map<string, number>();
  if (!rawSession) return { session: null, invalidated: false, changed: false, verMap };

  const { data: verRows, error } = await supabase.from("access_versions").select("scope_key, version");
  if (error || !Array.isArray(verRows)) {
    return { session: rawSession, invalidated: false, changed: false, verMap };
  }
  for (const r of verRows) {
    verMap.set(String(r.scope_key), Number(r.version ?? 1));
  }

  let role = rawSession.role;
  let invalidated = false;
  let changed = false;

  if (role === "admin") {
    const dbVer = verMap.get("admin") ?? 1;
    const tokVer = rawSession.versions?.admin !== undefined ? Number(rawSession.versions.admin) : 1;
    if (dbVer > tokVer) {
      role = "public";
      invalidated = true;
      changed = true;
    }
  } else if (role === "contributor") {
    const dbVer = verMap.get("contributor") ?? 1;
    const tokVer =
      rawSession.versions?.contributor !== undefined ? Number(rawSession.versions.contributor) : 1;
    if (dbVer > tokVer) {
      role = "public";
      invalidated = true;
      changed = true;
    }
  }

  const unlockedWorkshops = (rawSession.unlockedWorkshops ?? []).filter((wId) => {
    const dbVer = verMap.get(`workshop:${wId}`) ?? 0;
    const tokVer =
      rawSession.versions?.workshops?.[wId] !== undefined
        ? Number(rawSession.versions.workshops[wId])
        : 1;
    if (dbVer > tokVer) {
      changed = true;
      if (role === "workshop") invalidated = true;
      return false;
    }
    return true;
  });

  const unlockedFolders = (rawSession.unlockedFolders ?? []).filter((fId) => {
    const dbVer = verMap.get(`folder:${fId}`) ?? 0;
    const tokVer =
      rawSession.versions?.folders?.[fId] !== undefined
        ? Number(rawSession.versions.folders[fId])
        : 1;
    if (dbVer > tokVer) {
      changed = true;
      if (role === "workshop") invalidated = true;
      return false;
    }
    return true;
  });

  if (role === "public" && unlockedWorkshops.length === 0 && unlockedFolders.length === 0) {
    return { session: null, invalidated, changed: true, verMap };
  }

  return {
    session: {
      ...rawSession,
      role: role === "public" ? "workshop" : role,
      unlockedWorkshops,
      unlockedFolders,
    },
    invalidated,
    changed,
    verMap,
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return errorResponse("Method not allowed", 405);
  }

  try {
    const supabase = getServiceClient();
    const rawSession = await verifySessionToken(req.headers.get("x-collective-session"));
    const { session, invalidated, changed, verMap } = await resolveActiveSession(supabase, rawSession);

    const isPrivileged = session?.role === "admin" || session?.role === "contributor";
    const unlockedWorkshops = new Set(session?.unlockedWorkshops ?? []);
    const unlockedFolders = new Set(session?.unlockedFolders ?? []);

    const [
      { data: workshops, error: wsErr },
      { data: folders, error: fErr },
      { data: files, error: flErr },
      { data: labProjects, error: lpErr },
      { data: wsCodes },
      { data: folderCodes },
    ] = await Promise.all([
      supabase.from("workshops").select("*").order("created_at", { ascending: false }),
      supabase.from("folders").select("*").order("sort_order", { ascending: true }).order("name", { ascending: true }),
      supabase.from("files").select("*").eq("status", "active").order("created_at", { ascending: false }),
      supabase.from("lab_projects").select("*").order("created_at", { ascending: false }),
      supabase.from("workshop_access_codes").select("workshop_id"),
      supabase.from("folder_access_codes").select("folder_id"),
    ]);

    if (wsErr || fErr || flErr || lpErr) {
      return errorResponse(
        wsErr?.message || fErr?.message || flErr?.message || lpErr?.message || "Database read failed",
        500,
      );
    }

    const workshopMap = new Map((workshops ?? []).map((w) => [w.id as string, w]));
    const folderMap = new Map((folders ?? []).map((f) => [f.id as string, f]));

    const isEffectivelyPublicFolder = (folderId: string): boolean => {
      let cursor = folderMap.get(folderId);
      if (!cursor) return false;
      const seen = new Set<string>();
      while (cursor && !seen.has(cursor.id)) {
        seen.add(cursor.id);
        if (!cursor.is_public) return false;
        if (cursor.workshop_id) {
          const ws = workshopMap.get(cursor.workshop_id);
          if (ws && !ws.is_public) return false;
        }
        cursor = cursor.parent_id ? folderMap.get(cursor.parent_id) : undefined;
      }
      return true;
    };

    const hasFolderUnlock = (folderId: string): boolean => {
      if (isPrivileged) return true;
      let cursor = folderMap.get(folderId);
      const seen = new Set<string>();
      while (cursor && !seen.has(cursor.id)) {
        seen.add(cursor.id);
        if (unlockedFolders.has(cursor.id)) return true;
        if (cursor.workshop_id && unlockedWorkshops.has(cursor.workshop_id)) return true;
        cursor = cursor.parent_id ? folderMap.get(cursor.parent_id) : undefined;
      }
      return false;
    };

    const visibleWorkshops = (workshops ?? []).filter(
      (w) => w.is_public || isPrivileged || unlockedWorkshops.has(w.id),
    );

    const visibleFolders = (folders ?? []).filter(
      (f) => isEffectivelyPublicFolder(f.id) || hasFolderUnlock(f.id),
    );

    const visibleFolderIds = new Set(visibleFolders.map((f) => f.id));

    const visibleFiles = (files ?? []).filter((fl) => {
      if (!visibleFolderIds.has(fl.folder_id)) return false;
      if (fl.is_public && isEffectivelyPublicFolder(fl.folder_id)) return true;
      return hasFolderUnlock(fl.folder_id);
    });

    const visibleLab = (labProjects ?? []).filter((lp) => lp.is_public || isPrivileged);

    let refreshedToken: string | null = null;
    let nextSession = session;
    if (session && changed) {
      const wsVers: Record<string, number> = {};
      for (const wId of session.unlockedWorkshops) wsVers[wId] = verMap.get(`workshop:${wId}`) ?? 1;
      const fVers: Record<string, number> = {};
      for (const fId of session.unlockedFolders) fVers[fId] = verMap.get(`folder:${fId}`) ?? 1;
      nextSession = {
        ...session,
        versions: {
          admin: session.role === "admin" ? (verMap.get("admin") ?? 1) : undefined,
          contributor: session.role === "contributor" ? (verMap.get("contributor") ?? 1) : undefined,
          workshops: wsVers,
          folders: fVers,
        },
      };
      refreshedToken = await signSessionToken(nextSession);
    }

    return jsonResponse({
      workshops: visibleWorkshops,
      folders: visibleFolders,
      files: visibleFiles,
      labProjects: visibleLab,
      protectedWorkshopIds: (wsCodes ?? []).map((c) => c.workshop_id),
      protectedFolderIds: (folderCodes ?? []).map((c) => c.folder_id),
      sessionInvalidated: invalidated,
      session: nextSession,
      refreshedToken,
    });
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "Browse error", 500);
  }
});
