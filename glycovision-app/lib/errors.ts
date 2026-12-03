// lib/errors.ts
//
// Turns a server error into one plain sentence for a pop-up. People never see
// status codes or JSON such as `{"detail": ...}`.

/** The server's own explanation, when it gave one in plain words. */
function detailOf(body: string): string | null {
  try {
    const d = JSON.parse(body)?.detail;
    if (typeof d === 'string' && d.trim()) return d.trim();
    // A form check from the server: a list of fields that were wrong.
    if (Array.isArray(d) && d.length) return 'Some of the values you entered are not valid. Please check them.';
  } catch {
    // Not JSON: an HTML error page or empty. Never shown.
  }
  return null;
}

export function friendly(status: number, body: string, what = 'This'): string {
  if (status === 401 || status === 403) return 'Your sign-in has expired. Please log out and sign in again.';
  if (status === 429) return 'Too many tries in a short time. Please wait a minute and try again.';
  const detail = detailOf(body);
  if (detail && status < 500) return detail;
  if (status === 503 && detail) return detail;
  if (status >= 500) return `${what} isn't working right now. Please try again in a minute.`;
  return `${what} didn't work. Please try again.`;
}

/** An Error carrying the plain sentence, from a failed response. */
export async function problem(res: Response, what: string): Promise<Error> {
  return new Error(friendly(res.status, await res.text().catch(() => ''), what));
}

/**
 * What to show for any caught error. Messages that still look technical
 * (a status code, JSON, a stack) are replaced by the fallback.
 */
export function plainMessage(e: unknown, fallback = 'Something went wrong. Please try again.'): string {
  const m = e instanceof Error ? e.message : typeof e === 'string' ? e : '';
  if (!m.trim()) return fallback;
  const fromJson = m.match(/\{.*"detail"\s*:\s*"([^"]+)".*\}/s);
  if (fromJson) return fromJson[1];
  if (/[{}<>]|\(\d{3}\)|\bat \w+ \(|TypeError|undefined|null/.test(m)) return fallback;
  return m;
}
