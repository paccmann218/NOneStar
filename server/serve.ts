/** npm start: serves the built game and its API from one Node process, on any host. */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { Readable } from "node:stream";
import { handle } from "./app.ts";

const ROOT = join(import.meta.dirname, "..", "dist");
const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".webp": "image/webp", ".svg": "image/svg+xml",
};
const port = Number(process.env.PORT) || 3000;

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  if (url.pathname.startsWith("/api/")) {
    const gone = new AbortController();
    res.on("close", () => gone.abort());
    const body = req.method === "GET" || req.method === "HEAD" ? undefined : (Readable.toWeb(req) as ReadableStream);
    const r = await handle(new Request(url, { method: req.method, headers: req.headers as Record<string, string>, body, signal: gone.signal, duplex: "half" } as RequestInit)).catch((e) => {
      console.error(e);
      return Response.json({ error: "Something broke on the server." }, { status: 500 });
    });
    res.writeHead(r.status, Object.fromEntries(r.headers));
    if (r.body) Readable.fromWeb(r.body as any).on("error", () => res.end()).pipe(res);
    else res.end();
    return;
  }
  const path = normalize(join(ROOT, decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname)));
  const file = path.startsWith(ROOT + sep) ? await readFile(path).catch(() => null) : null;
  if (!file) return void res.writeHead(404).end("Not found");
  res.writeHead(200, { "Content-Type": TYPES[extname(path)] ?? "application/octet-stream", "Cache-Control": url.pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache" });
  res.end(file);
}).listen(port, () => console.log(`ONE STAR is open at http://localhost:${port}`));
