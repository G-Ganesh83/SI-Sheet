const STATIC_TRUSTED_ORIGINS = new Set([
  "https://si-sheet.vercel.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
]);

const VERCEL_PREVIEW_ORIGIN_RE =
  /^https:\/\/si-sheet-[a-z0-9]+-giriganesh1304-4907s-projects\.vercel\.app$/;

function getConfiguredExtraOrigins(): Set<string> {
  const raw = Deno.env.get("ALLOWED_ORIGINS") ?? "";
  const extra = new Set<string>();
  for (const entry of raw.split(",")) {
    const trimmed = entry.trim();
    if (trimmed) extra.add(trimmed);
  }
  return extra;
}

export function isTrustedOrigin(origin: string | null): boolean {
  if (!origin) return false;
  if (STATIC_TRUSTED_ORIGINS.has(origin)) return true;
  if (VERCEL_PREVIEW_ORIGIN_RE.test(origin)) return true;
  return getConfiguredExtraOrigins().has(origin);
}

export function buildCorsHeaders(
  req: Request,
  allowedMethods = "POST, OPTIONS"
): { headers: Record<string, string>; originTrusted: boolean; origin: string | null } {
  const origin = req.headers.get("Origin");
  const originTrusted = isTrustedOrigin(origin);

  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": allowedMethods,
    Vary: "Origin",
  };

  if (origin && originTrusted) {
    headers["Access-Control-Allow-Origin"] = origin;
  }

  return { headers, originTrusted, origin };
}
