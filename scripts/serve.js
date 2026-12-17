// Small static server: npm run dev, then open the printed address.
// Set HOST=0.0.0.0 to open it from a phone on the same network.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };

export function serve(port = 5173, host = "127.0.0.1") {
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
      const file = resolve(root, "." + (path === "/" ? "/index.html" : path));
      if (!file.startsWith(root + sep)) throw new Error("outside project");
      const body = await readFile(file);
      res.writeHead(200, {
        "content-type": (types[extname(file)] || "application/octet-stream") + "; charset=utf-8",
        "cache-control": "no-store",
      });
      res.end(body);
    } catch {
      res.writeHead(404).end("Not found");
    }
  });
  return new Promise((ok, fail) => server.once("error", fail).listen(port, host, () => ok(server)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const server = await serve(Number(process.env.PORT) || 5173, process.env.HOST);
  console.log(`Postcard tumble: http://localhost:${server.address().port}`);
}
