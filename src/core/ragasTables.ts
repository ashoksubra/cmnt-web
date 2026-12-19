import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

function loadFromFs(filename: string): string {
  const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
  return readFileSync(join(root, "resources/ragas", filename), "utf-8");
}

/** Node/tsc build: load bundled tables from resources/ragas/ on disk. */
export const janyasTsv = loadFromFs("janyas.tsv");
export const janyasDwijaTsv = loadFromFs("janyas_dwija.tsv");
export const sriRagamTsv = loadFromFs("sri_ragam.tsv");
/** Approved scale corrections. Empty until a raga is approved. */
export const ragaCorrectionsJson = loadFromFs("corrections.json");
/** Bundled anya-swara phrases, such as Sowrashtram's avarohana d n2 d. */
export const ragaExceptionsJson = loadFromFs("exceptions.json");
/** CMNT-roman display spellings. The catalogue name stays the lookup key. */
export const ragaDisplaysJson = loadFromFs("displays.json");
