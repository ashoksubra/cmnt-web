import { readFileSync, writeFileSync } from "node:fs";
import { defineConfig, type Plugin } from "vite";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const root = dirname(fileURLToPath(import.meta.url));
const ragasTablesVite = resolve(root, "src/core/ragasTables.vite.ts");

type CatalogueEntry = {
  name: string;
  melakarta: number;
  aro: string;
  ava: string;
  dwija: boolean;
  deleted?: boolean;
  exceptions?: { when: string; phrase: string }[];
  display?: string;
};

/** Dev-server only: Approve writes resources/ragas/corrections.json. */
function ragaCorrectionWriter(): Plugin {
  const file = resolve(root, "resources/ragas/corrections.json");
  return {
    name: "raga-correction-writer",
    configureServer(server) {
      server.middlewares.use("/__cmnt/raga-correction", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        req.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > 8192) {
            res.statusCode = 413;
            res.end();
            req.destroy();
          } else {
            chunks.push(chunk);
          }
        });
        req.on("end", () => {
          if (res.writableEnded) return;
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
            const name = typeof body.name === "string" ? body.name.trim() : "";
            if (name === "" || name.length > 80) throw new Error("name");
            const key = name.toLowerCase().replace(/[^a-z]/g, "");
            const doc = readCatalogue(file);
            doc.entries = doc.entries.filter((entry) => entry.name.toLowerCase().replace(/[^a-z]/g, "") !== key);
            if (body.remove === true && body.deleted === true) {
              doc.entries.push({ name, melakarta: 1, aro: "S", ava: "S", dwija: false, deleted: true });
            } else if (body.remove !== true) {
              const melakarta = typeof body.melakarta === "number" ? body.melakarta : Number.NaN;
              const aro = typeof body.aro === "string" ? body.aro : "";
              const ava = typeof body.ava === "string" ? body.ava : "";
              if (!Number.isInteger(melakarta) || melakarta < 1 || melakarta > 72) throw new Error("melakarta");
              if (!/^[SRGMPDNXY]+$/.test(aro) || !/^[SRGMPDNXY]+$/.test(ava)) throw new Error("scale");
              const exceptions = readExceptions(body.exceptions);
              const display = typeof body.display === "string" ? body.display.trim() : "";
              doc.entries.push({ name, melakarta, aro, ava, dwija: body.dwija === true, exceptions, display });
            }
            doc.entries.sort((a, b) => a.name.localeCompare(b.name));
            writeFileSync(file, JSON.stringify(doc, null, 2) + "\n");
            res.statusCode = 204;
            res.end();
          } catch {
            res.statusCode = 400;
            res.end();
          }
        });
      });
    },
  };
}

function readExceptions(value: unknown): { when: string; phrase: string }[] {
  if (value == null) return [];
  if (!Array.isArray(value)) throw new Error("exceptions");
  const out: { when: string; phrase: string }[] = [];
  for (const item of value) {
    if (item == null || typeof item !== "object") throw new Error("exceptions");
    const o = item as Record<string, unknown>;
    const when = o.when === "aro" || o.when === "ava" || o.when === "both" ? o.when : "";
    const phrase = typeof o.phrase === "string" ? o.phrase.trim() : "";
    if (when === "" || !/^[srgmpdn] [srgmpdn][1-3] [srgmpdn]$/.test(phrase)) throw new Error("exceptions");
    out.push({ when, phrase });
  }
  return out;
}

function readCatalogue(file: string): { entries: CatalogueEntry[] } {
  try {
    const parsed = JSON.parse(readFileSync(file, "utf8")) as { entries?: unknown };
    if (!Array.isArray(parsed.entries)) return { entries: [] };
    const entries: CatalogueEntry[] = [];
    for (const item of parsed.entries) {
      if (item == null || typeof item !== "object") continue;
      const o = item as Record<string, unknown>;
      if (typeof o.name !== "string" || o.name.trim() === "") continue;
      if (o.deleted === true) {
        entries.push({ name: o.name.trim(), melakarta: 1, aro: "S", ava: "S", dwija: false, deleted: true });
        continue;
      }
      if (typeof o.melakarta !== "number") continue;
      if (typeof o.aro !== "string" || typeof o.ava !== "string") continue;
      entries.push({
        name: o.name,
        melakarta: o.melakarta,
        aro: o.aro,
        ava: o.ava,
        dwija: o.dwija === true,
        exceptions: readExceptions(o.exceptions),
        display: typeof o.display === "string" ? o.display : "",
      });
    }
    return { entries };
  } catch {
    return { entries: [] };
  }
}

function ragasTablesBrowserPlugin(): Plugin {
  return {
    name: "ragas-tables-browser",
    enforce: "pre",
    resolveId(source) {
      if (
        source === "./ragasTables.js" ||
        source.endsWith("/core/ragasTables.ts") ||
        source.endsWith("/core/ragasTables.js") ||
        source.endsWith("\\core\\ragasTables.ts") ||
        source.endsWith("\\core\\ragasTables.js")
      ) {
        return ragasTablesVite;
      }
      return null;
    },
  };
}

export default defineConfig({
  root: "web",
  base: "./",
  publicDir: false,
  plugins: [ragasTablesBrowserPlugin(), ragaCorrectionWriter()],
  resolve: {
    alias: {
      "@cmnt": resolve(root, "src"),
    },
  },
  server: {
    fs: {
      allow: [root],
    },
    watch: {
      // Approve writes this file. Reloading would discard the open song.
      ignored: ["**/resources/ragas/corrections.json"],
    },
  },
  build: {
    outDir: resolve(root, "dist-web"),
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(root, "web/index.html"),
        gamaka: resolve(root, "web/gamaka.html"),
      },
    },
  },
});
