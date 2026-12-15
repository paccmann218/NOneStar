import { Readable } from "node:stream";
import { defineConfig, loadEnv, type Plugin } from "vite";

/** Serves server/app.ts under /api during development and preview, so there is one process to run. */
function api(): Plugin {
  const use = (server: { middlewares: { use(fn: (req: any, res: any, next: () => void) => void): void } }) => {
    // Vite calls anything returned from here as a second hook, so return nothing.
    server.middlewares.use(async (req, res, next) => {
      if (!req.url?.startsWith("/api/")) return next();
      const { handle } = await import("./server/app.ts");
      const gone = new AbortController();
      res.on("close", () => gone.abort());
      const body = req.method === "GET" ? undefined : (Readable.toWeb(req) as ReadableStream);
      const r = await handle(
        new Request(`http://${req.headers.host}${req.url}`, { method: req.method, headers: req.headers, body, signal: gone.signal, duplex: "half" } as RequestInit),
      );
      res.writeHead(r.status, Object.fromEntries(r.headers));
      if (r.body) for await (const chunk of r.body as unknown as AsyncIterable<Uint8Array>) if (!res.write(chunk) && !res.closed) await new Promise((ok) => res.once("drain", ok).once("close", ok));
      res.end();
    });
  };
  return { name: "api", configureServer: use, configurePreviewServer: use };
}

export default defineConfig(({ mode }) => {
  Object.assign(process.env, loadEnv(mode, process.cwd(), ""));
  return { plugins: [api()], build: { target: "es2023", chunkSizeWarningLimit: 900 } };
});
