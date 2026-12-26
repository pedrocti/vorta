// The site address used in email links. APP_BASE_URL on Railway wins; without it
// links fall back to the live domain, never to a bare path that can't be clicked.
export function appBaseUrl(): string {
  return (process.env["APP_BASE_URL"] || "https://vortahive.com").replace(/\/$/, "");
}
