// Rate limit sederhana per instance edge. Cukup untuk mencegah tebak kode berulang.

const hits = new Map<string, { count: number; resetAt: number }>();

export function rateLimited(key: string, max = 10, windowMs = 60_000) {
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || now > entry.resetAt) {
    hits.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  if (entry.count >= max) return true;
  entry.count++;
  return false;
}

export function clientIp(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0] ?? "";
  return (request.headers.get("cf-connecting-ip") ?? forwarded ?? "unknown").trim() || "unknown";
}
