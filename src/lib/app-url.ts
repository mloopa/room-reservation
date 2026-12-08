export function appBaseUrl(): string {
  const raw = process.env.APP_BASE_URL?.trim() ?? "";
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("base-url");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") throw new Error("base-url");
  if (url.username || url.password || url.search || url.hash) throw new Error("base-url");
  const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  if (process.env.NODE_ENV === "production" && !local && url.protocol !== "https:") {
    throw new Error("base-url");
  }
  return url.origin;
}
