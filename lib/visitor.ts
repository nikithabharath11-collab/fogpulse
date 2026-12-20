const COOKIE = "fogpulse_vid";
const MAX_AGE = 60 * 60 * 24;

export function readVisitorId(request: Request): string | null {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === COOKIE) {
      const value = decodeURIComponent(rest.join("="));
      if (/^[a-f0-9-]{16,80}$/i.test(value)) return value;
    }
  }
  return null;
}

export function newVisitorId(): string {
  return crypto.randomUUID();
}

export function visitorCookie(id: string, secure: boolean): string {
  const flags = [`${COOKIE}=${encodeURIComponent(id)}`, "Path=/", "HttpOnly", "SameSite=Lax", `Max-Age=${MAX_AGE}`];
  if (secure) flags.push("Secure");
  return flags.join("; ");
}

export function requestIsSecure(request: Request): boolean {
  return new URL(request.url).protocol === "https:";
}
