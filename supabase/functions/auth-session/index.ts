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

function toBase64Url(bytes: Uint8Array): string {
  let str = "";
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(input: string): Uint8Array {
  const pad = input.length % 4 === 0 ? "" : "=".repeat(4 - (input.length % 4));
  const b64 = input.replace(/-/g, "+").replace(/_/g, "/") + pad;
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function verifySecretHash(plain: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "pbkdf2") return false;
  const salt = fromBase64Url(parts[1]);
  const expected = fromBase64Url(parts[2]);
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(plain),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const derived = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt: salt.buffer as ArrayBuffer, iterations: 120000, hash: "SHA-256" },
    key,
    256,
  );
  return constantTimeEqual(new Uint8Array(derived), expected);
}

async function verifySecretPlaintext(input: string, envValue: string): Promise<boolean> {
  const enc = new TextEncoder();
  const a = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(input)));
  const b = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(envValue)));
  return constantTimeEqual(a, b);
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

async function loadVersionMap(supabase: SupabaseClient): Promise<Map<string, number>> {
  const { data, error } = await supabase.from("access_versions").select("scope_key, version");
  const map = new Map<string, number>();
  if (!error && Array.isArray(data)) {
    for (const row of data) {
      map.set(String(row.scope_key), Number(row.version ?? 1));
    }
  }
  return map;
}

function pruneSessionWithVersions(
  session: SessionPayload | null,
  verMap: Map<string, number>,
): { session: SessionPayload | null; invalidated: boolean; changed: boolean } {
  if (!session) return { session: null, invalidated: false, changed: false };

  let role = session.role;
  let invalidated = false;
  let changed = false;

  if (role === "admin") {
    const dbVer = verMap.get("admin") ?? 1;
    const tokVer = session.versions?.admin !== undefined ? Number(session.versions.admin) : 1;
    if (dbVer > tokVer) {
      role = "public";
      invalidated = true;
      changed = true;
    }
  } else if (role === "contributor") {
    const dbVer = verMap.get("contributor") ?? 1;
    const tokVer =
      session.versions?.contributor !== undefined ? Number(session.versions.contributor) : 1;
    if (dbVer > tokVer) {
      role = "public";
      invalidated = true;
      changed = true;
    }
  }

  const unlockedWorkshops = (session.unlockedWorkshops ?? []).filter((wId) => {
    const dbVer = verMap.get(`workshop:${wId}`) ?? 0;
    const tokVer =
      session.versions?.workshops?.[wId] !== undefined
        ? Number(session.versions.workshops[wId])
        : 1;
    if (dbVer > tokVer) {
      changed = true;
      if (role === "workshop") invalidated = true;
      return false;
    }
    return true;
  });

  const unlockedFolders = (session.unlockedFolders ?? []).filter((fId) => {
    const dbVer = verMap.get(`folder:${fId}`) ?? 0;
    const tokVer =
      session.versions?.folders?.[fId] !== undefined
        ? Number(session.versions.folders[fId])
        : 1;
    if (dbVer > tokVer) {
      changed = true;
      if (role === "workshop") invalidated = true;
      return false;
    }
    return true;
  });

  if (role === "public" && unlockedWorkshops.length === 0 && unlockedFolders.length === 0) {
    return { session: null, invalidated, changed: true };
  }

  return {
    session: {
      ...session,
      role: role === "public" ? "workshop" : role,
      unlockedWorkshops,
      unlockedFolders,
    },
    invalidated,
    changed,
  };
}

function buildVersionsSnapshot(
  role: SessionRole,
  unlockedWorkshops: string[],
  unlockedFolders: string[],
  verMap: Map<string, number>,
): SessionVersions {
  const workshops: Record<string, number> = {};
  for (const wId of unlockedWorkshops) {
    workshops[wId] = verMap.get(`workshop:${wId}`) ?? 1;
  }
  const folders: Record<string, number> = {};
  for (const fId of unlockedFolders) {
    folders[fId] = verMap.get(`folder:${fId}`) ?? 1;
  }
  return {
    admin: role === "admin" ? (verMap.get("admin") ?? 1) : undefined,
    contributor: role === "contributor" ? (verMap.get("contributor") ?? 1) : undefined,
    workshops,
    folders,
  };
}

async function checkAndRecordAuthAttempt(
  supabase: SupabaseClient,
  req: Request,
  scope: string,
): Promise<boolean> {
  const clientIp =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("cf-connecting-ip") ||
    "unknown";
  const windowStart = new Date(Date.now() - 15 * 60 * 1000).toISOString();

  const { count } = await supabase
    .from("auth_attempts")
    .select("*", { count: "exact", head: true })
    .eq("client_key", clientIp)
    .eq("scope", scope)
    .gte("attempted_at", windowStart);

  if ((count ?? 0) >= 12) {
    return false;
  }

  await supabase.from("auth_attempts").insert({ client_key: clientIp, scope });
  return true;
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
    const body = await req.json();
    const action = body?.action as string;

    const verMap = await loadVersionMap(supabase);
    const rawExisting = await verifySessionToken(req.headers.get("x-collective-session"));
    const { session: existing, invalidated, changed } = pruneSessionWithVersions(rawExisting, verMap);

    const current: SessionPayload = existing ?? {
      role: "public",
      unlockedWorkshops: [],
      unlockedFolders: [],
      exp: Date.now() + 4 * 60 * 60 * 1000,
    };

    if (action === "verify_session") {
      let refreshedToken: string | undefined;
      if (existing && changed) {
        const refreshed: SessionPayload = {
          ...existing,
          versions: buildVersionsSnapshot(
            existing.role,
            existing.unlockedWorkshops,
            existing.unlockedFolders,
            verMap,
          ),
        };
        refreshedToken = await signSessionToken(refreshed);
        return jsonResponse({ session: refreshed, invalidated, token: refreshedToken });
      }
      return jsonResponse({ session: existing, invalidated });
    }

    if (action === "unlock_admin") {
      const allowed = await checkAndRecordAuthAttempt(supabase, req, "admin");
      if (!allowed) {
        return errorResponse("Too many attempts. Wait 15 minutes before retrying.", 429);
      }
      const password = String(body?.password || "");
      if (!password) return errorResponse("Password required", 400);

      const { data: dbSecret } = await supabase
        .from("access_secrets")
        .select("secret_hash")
        .eq("key", "admin_password")
        .maybeSingle();

      const envPassword = Deno.env.get("ADMIN_PASSWORD") || "";
      let ok = false;
      if (dbSecret?.secret_hash) {
        ok = await verifySecretHash(password, dbSecret.secret_hash);
      } else if (envPassword) {
        ok = await verifySecretPlaintext(password, envPassword);
      } else {
        return errorResponse("ADMIN_PASSWORD secret is not configured on Supabase", 503);
      }

      if (!ok) return errorResponse("Invalid administrator password", 401);

      const next: SessionPayload = {
        role: "admin",
        unlockedWorkshops: current.unlockedWorkshops,
        unlockedFolders: current.unlockedFolders,
        iat: Date.now(),
        exp: Date.now() + 4 * 60 * 60 * 1000,
        versions: buildVersionsSnapshot("admin", current.unlockedWorkshops, current.unlockedFolders, verMap),
      };
      const token = await signSessionToken(next);
      return jsonResponse({ token, session: next });
    }

    if (action === "unlock_contributor") {
      const allowed = await checkAndRecordAuthAttempt(supabase, req, "contributor");
      if (!allowed) {
        return errorResponse("Too many attempts. Wait 15 minutes before retrying.", 429);
      }
      const code = String(body?.code || "");
      if (!code) return errorResponse("Access code required", 400);

      const { data: dbSecret } = await supabase
        .from("access_secrets")
        .select("secret_hash")
        .eq("key", "contributor_code")
        .maybeSingle();

      const envCode = Deno.env.get("CONTRIBUTOR_CODE") || "";
      let ok = false;
      if (dbSecret?.secret_hash) {
        ok = await verifySecretHash(code, dbSecret.secret_hash);
      } else if (envCode) {
        ok = await verifySecretPlaintext(code, envCode);
      } else {
        return errorResponse("CONTRIBUTOR_CODE secret is not configured on Supabase", 503);
      }

      if (!ok) return errorResponse("Invalid contributor access code", 401);

      const nextRole: SessionRole = current.role === "admin" ? "admin" : "contributor";
      const next: SessionPayload = {
        role: nextRole,
        unlockedWorkshops: current.unlockedWorkshops,
        unlockedFolders: current.unlockedFolders,
        iat: Date.now(),
        exp: Date.now() + 6 * 60 * 60 * 1000,
        versions: buildVersionsSnapshot(nextRole, current.unlockedWorkshops, current.unlockedFolders, verMap),
      };
      const token = await signSessionToken(next);
      return jsonResponse({ token, session: next });
    }

    if (action === "unlock_workshop") {
      const allowed = await checkAndRecordAuthAttempt(supabase, req, "workshop");
      if (!allowed) {
        return errorResponse("Too many attempts. Wait 15 minutes before retrying.", 429);
      }
      const workshopId = String(body?.workshopId || "");
      const code = String(body?.code || "");
      if (!workshopId || !code) return errorResponse("Workshop ID and code required", 400);

      const { data: codeRow } = await supabase
        .from("workshop_access_codes")
        .select("code_hash")
        .eq("workshop_id", workshopId)
        .maybeSingle();

      if (!codeRow?.code_hash) {
        return errorResponse("This workshop does not use an access code", 404);
      }

      const ok = await verifySecretHash(code, codeRow.code_hash);
      if (!ok) return errorResponse("Invalid workshop access code", 401);

      const unlockedWorkshops = Array.from(new Set([...current.unlockedWorkshops, workshopId]));
      const nextRole: SessionRole = current.role === "public" ? "workshop" : current.role;
      const next: SessionPayload = {
        role: nextRole,
        unlockedWorkshops,
        unlockedFolders: current.unlockedFolders,
        iat: Date.now(),
        exp: Date.now() + 6 * 60 * 60 * 1000,
        versions: buildVersionsSnapshot(nextRole, unlockedWorkshops, current.unlockedFolders, verMap),
      };
      const token = await signSessionToken(next);
      return jsonResponse({ token, session: next });
    }

    if (action === "unlock_folder") {
      const allowed = await checkAndRecordAuthAttempt(supabase, req, "folder");
      if (!allowed) {
        return errorResponse("Too many attempts. Wait 15 minutes before retrying.", 429);
      }
      const folderId = String(body?.folderId || "");
      const code = String(body?.code || "");
      if (!folderId || !code) return errorResponse("Folder ID and code required", 400);

      // Walk folder -> parent -> ... -> root to support both direct folder codes and inherited parent/workshop codes
      const { data: allFolders } = await supabase
        .from("folders")
        .select("id, parent_id, workshop_id");
      const folderMap = new Map((allFolders ?? []).map((f) => [f.id as string, f]));

      const ancestorChain: string[] = [];
      const linkedWorkshops: string[] = [];
      let cursor = folderMap.get(folderId);
      const seen = new Set<string>();
      while (cursor && !seen.has(cursor.id)) {
        seen.add(cursor.id);
        ancestorChain.push(cursor.id);
        if (cursor.workshop_id && !linkedWorkshops.includes(cursor.workshop_id)) {
          linkedWorkshops.push(cursor.workshop_id);
        }
        cursor = cursor.parent_id ? folderMap.get(cursor.parent_id) : undefined;
      }
      if (ancestorChain.length === 0) {
        ancestorChain.push(folderId);
      }

      const [{ data: folderCodes }, { data: wsCodes }] = await Promise.all([
        supabase
          .from("folder_access_codes")
          .select("folder_id, code_hash")
          .in("folder_id", ancestorChain),
        linkedWorkshops.length > 0
          ? supabase
              .from("workshop_access_codes")
              .select("workshop_id, code_hash")
              .in("workshop_id", linkedWorkshops)
          : Promise.resolve({ data: [] as { workshop_id: string; code_hash: string }[] }),
      ]);

      const folderCodeMap = new Map(
        (folderCodes ?? []).map((row) => [row.folder_id as string, row.code_hash as string]),
      );
      const wsCodeMap = new Map(
        (wsCodes ?? []).map((row) => [row.workshop_id as string, row.code_hash as string]),
      );

      let matchedFolderId: string | null = null;
      let matchedWorkshopId: string | null = null;
      let anyCodeConfigured = false;

      // Check closest folder first, then walk ancestors so a child code never unlocks its parent
      for (const candidateFolderId of ancestorChain) {
        const hash = folderCodeMap.get(candidateFolderId);
        if (hash) {
          anyCodeConfigured = true;
          if (await verifySecretHash(code, hash)) {
            matchedFolderId = candidateFolderId;
            break;
          }
        }
      }

      if (!matchedFolderId) {
        for (const candidateWsId of linkedWorkshops) {
          const hash = wsCodeMap.get(candidateWsId);
          if (hash) {
            anyCodeConfigured = true;
            if (await verifySecretHash(code, hash)) {
              matchedWorkshopId = candidateWsId;
              break;
            }
          }
        }
      }

      if (!anyCodeConfigured) {
        return errorResponse("This folder does not use an access code", 404);
      }
      if (!matchedFolderId && !matchedWorkshopId) {
        return errorResponse("Invalid folder access code", 401);
      }

      const unlockedWorkshops = matchedWorkshopId
        ? Array.from(new Set([...current.unlockedWorkshops, matchedWorkshopId]))
        : current.unlockedWorkshops;
      const unlockedFolders = matchedFolderId
        ? Array.from(new Set([...current.unlockedFolders, matchedFolderId]))
        : current.unlockedFolders;

      const nextRole: SessionRole = current.role === "public" ? "workshop" : current.role;
      const next: SessionPayload = {
        role: nextRole,
        unlockedWorkshops,
        unlockedFolders,
        iat: Date.now(),
        exp: Date.now() + 6 * 60 * 60 * 1000,
        versions: buildVersionsSnapshot(nextRole, unlockedWorkshops, unlockedFolders, verMap),
      };
      const token = await signSessionToken(next);
      return jsonResponse({ token, session: next });
    }

    return errorResponse("Unknown action", 400);
  } catch (err) {
    return errorResponse(err instanceof Error ? err.message : "Authentication error", 500);
  }
});
