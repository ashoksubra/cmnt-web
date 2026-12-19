/**
 * The 72 melakarta ragas (standard katapayadi-numbered reference list), plus janya raga
 * tables loaded from bundled data derived from Dr. M. N. Dhandapani and
 * Smt. D. Pattammal's Raga Pravaham (including S. Kalyanaraman's dwi-madhyama ragas),
 * with formatting helpers to auto-generate a displayable Aro/Avarohanam heading from
 * just a raga name.
 *
 * Ported from CMNT-Notation-Studio-source/src/cmnt/core/Ragas.java
 */
import { melakartaVariantNumbers, VARIANT_SEMITONE } from "./Melakarta.js";
import {
  janyasDwijaTsv,
  janyasTsv,
  ragaCorrectionsJson,
  ragaDisplaysJson,
  ragaExceptionsJson,
  sriRagamTsv,
} from "./ragasTables.js";

/** Index 0 is unused so melakarta numbers (1-72) index directly. */
export const MELAKARTA_NAMES: readonly (string | null)[] = [
  null,
  "Kanakangi",
  "Ratnangi",
  "Ganamurti",
  "Vanaspati",
  "Manavati",
  "Tanarupi",
  "Senavati",
  "Hanumatodi",
  "Dhenuka",
  "Natakapriya",
  "Kokilapriya",
  "Rupavati",
  "Gayakapriya",
  "Vakulabharanam",
  "Mayamalavagowla",
  "Chakravakam",
  "Suryakantam",
  "Hatakambari",
  "Jhankaradhwani",
  "Natabhairavi",
  "Keeravani",
  "Kharaharapriya",
  "Gourimanohari",
  "Varunapriya",
  "Mararanjani",
  "Charukesi",
  "Sarasangi",
  "Harikambhoji",
  "Dheerashankarabharanam",
  "Naganandini",
  "Yagapriya",
  "Ragavardhini",
  "Gangeyabhushani",
  "Vagadheeswari",
  "Sulini",
  "Chalanattai",
  "Salagam",
  "Jalarnavam",
  "Jhalavarali",
  "Navaneetam",
  "Pavani",
  "Raghupriya",
  "Gavambodhi",
  "Bhavapriya",
  "Shubhapantuvarali",
  "Shadvidhamargini",
  "Suvarnangi",
  "Divyamani",
  "Dhavalambari",
  "Namanarayani",
  "Kamavardhini",
  "Ramapriya",
  "Gamanasrama",
  "Vishwambhari",
  "Syamalangi",
  "Shanmukhapriya",
  "Simhendramadhyamam",
  "Hemavati",
  "Dharmavati",
  "Nitimati",
  "Kantamani",
  "Rishabhapriya",
  "Latangi",
  "Vachaspati",
  "Mechakalyani",
  "Chitrambari",
  "Sucharitra",
  "Jyotiswarupini",
  "Dhatuvardhini",
  "Nasikabhushani",
  "Kosalam",
  "Rasikapriya",
];

const NAME_TO_NUMBER = new Map<string, number>();
for (let i = 1; i <= 72; i++) {
  const name = MELAKARTA_NAMES[i];
  if (name !== null) NAME_TO_NUMBER.set(normalize(name), i);
}
const ALIASES: readonly (readonly [string, number])[] = [
  ["Dheera Shankarabharanam", 29],
  ["Shankarabharanam", 29],
  ["Sankarabharanam", 29],
  ["Dheerasankarabharanam", 29],
  ["Kalyani", 65],
  ["Mecha Kalyani", 65],
  ["Todi", 8],
  ["Hanumatodi", 8],
  ["Pantuvarali", 51],
  ["Kamavardani", 51],
  ["Thanarupi", 6],
  ["Mayamalavagaula", 15],
  ["Jhankaradhvani", 19],
  ["Kiravani", 21],
  ["Vagadheesvari", 34],
  ["Chalanata", 36],
  ["Gavambhodi", 43],
  ["Subhapantuvarali", 45],
  ["Visvambhari", 54],
  ["Neetimati", 60],
  ["Jyotisvarupini", 68],
  ["Dhatuvardhani", 69],
];
for (const [alias, number] of ALIASES) NAME_TO_NUMBER.set(normalize(alias), number);

export type JanyaRaga = { name: string; melakarta: number; aro: string; ava: string };

/** Where an anya swara is allowed. `both` means the phrase itself is the condition. */
export type AnyaWhen = "aro" | "ava" | "both";

/**
 * A foreign note that the parent mēḷakarta does not have, allowed only between
 * the two neighbor notes. Sowrashtram: avarohana `d n2 d`.
 */
export type AnyaRule = {
  when: AnyaWhen;
  before: string;
  note: string;
  variant: number;
  after: string;
};

const ANYA_BY_NAME = new Map<string, AnyaRule[]>();
const BASE_ANYA = new Map<string, AnyaRule[]>();
/** CMNT-roman spelling used on Indic scores. The map key is the catalogue name. */
const DISPLAY_BY_NAME = new Map<string, string>();
const BASE_DISPLAY = new Map<string, string>();

const JANYA_BY_NAME = new Map<string, JanyaRaga>();
const DWIJA_BY_NAME = new Map<string, JanyaRaga>();

loadTable(janyasTsv, JANYA_BY_NAME);
loadTable(janyasDwijaTsv, DWIJA_BY_NAME);
loadTable(sriRagamTsv, DWIJA_BY_NAME);

/** Bundled tables, before any approved correction is laid on top. */
const BASE_JANYA = new Map(JANYA_BY_NAME);
const BASE_DWIJA = new Map(DWIJA_BY_NAME);
/** Per-name replacements for a melakarta's formula scale. */
const MEL_OVERRIDE = new Map<string, JanyaRaga>();

/** Browser persistence for user corrections (mirrors JAR raga_corrections*.tsv). */
const LS_JANYA = "cmnt.raga_corrections";
const LS_DWIJA = "cmnt.raga_corrections_dwija";
const LS_MEL = "cmnt.raga_corrections_melakarta";
const LS_JSON = "cmnt.raga_corrections.json";

type StoredCorrection = {
  name: string;
  melakarta: number;
  aro: string;
  ava: string;
  dwija: boolean;
  /** The name is gone from the live catalogue, including a bundled janya. */
  deleted?: boolean;
  /**
   * Anya-swara phrases. `null` means this record does not change them.
   * An empty list clears them.
   */
  exceptions: AnyaRule[] | null;
  /**
   * CMNT-roman display spelling. `null` means this record does not change it.
   * An empty string clears it.
   */
  display: string | null;
};

let correctionsLoaded = 0;

function storageGet(key: string): string | null {
  try {
    // Avoid Node's experimental localStorage stub (warns without --localstorage-file).
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function storageSet(key: string, value: string): void {
  try {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(key, value);
  } catch {
    /* private mode / quota */
  }
}

function loadCorrectionsFromStorage(): void {
  correctionsLoaded += loadCorrectionTsv(storageGet(LS_JANYA), JANYA_BY_NAME);
  correctionsLoaded += loadCorrectionTsv(storageGet(LS_DWIJA), DWIJA_BY_NAME);
}

function loadCorrectionTsv(text: string | null, into: Map<string, JanyaRaga>): number {
  if (text == null || text.trim() === "") return 0;
  let n = 0;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.length === 0 || trimmed.startsWith("#")) continue;
    const parts = trimmed.split("\t");
    if (parts.length !== 4) continue;
    const mel = Number.parseInt(parts[0]!, 10);
    if (Number.isNaN(mel) || mel < 1 || mel > 72) continue;
    const name = parts[1]!.trim();
    const aro = encodeUserSequence(parts[2]);
    const ava = encodeUserSequence(parts[3]);
    if (name === "" || aro === "" || ava === "") continue;
    into.set(normalize(name), { name, melakarta: mel, aro, ava });
    n++;
  }
  return n;
}

function persistCorrectionTable(key: string, name: string, entry: JanyaRaga): void {
  const lines: string[] = [];
  const existing = storageGet(key);
  if (existing != null) {
    for (const line of existing.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed.length === 0) continue;
      if (trimmed.startsWith("#")) {
        lines.push(trimmed);
        continue;
      }
      const parts = trimmed.split("\t");
      if (parts.length === 4 && normalize(parts[1]) === normalize(name)) continue;
      lines.push(trimmed);
    }
  }
  lines.push(`${entry.melakarta}\t${entry.name}\t${entry.aro}\t${entry.ava}`);
  storageSet(key, lines.join("\n") + "\n");
}

export function correctionsLoadedCount(): number {
  return correctionsLoaded;
}

export type ScaleApproval = {
  name: string;
  melakarta: number;
  /** Compact internal encoding (S R G …, X/Y for the two madhyamas). */
  aro: string;
  ava: string;
  dwija: boolean;
  /** Easy phrases, such as `ava: d n2 d`. Empty when the raga has none. */
  exceptions: string;
  /** CMNT-roman spelling for local-language scores. Empty when none is stored. */
  display: string;
  /** True when the approved scale is the bundled one, so the correction was dropped. */
  removed: boolean;
};

/**
 * Fix or add a raga scale in the live tables and persist it in this browser.
 * A melakarta name replaces that name's formula line. Approving the bundled
 * scale again drops the correction.
 */
export function applyCorrection(
  name: string,
  melakarta: number,
  aroInput: string,
  avaInput: string,
  dwija: boolean,
  exceptionsInput?: string | null,
  displayInput?: string | null,
): ScaleApproval {
  const aro = encodeUserSequence(aroInput);
  const ava = encodeUserSequence(avaInput);
  const trimmed = name?.trim() ?? "";
  if (trimmed === "") throw new Error("Raga name can't be empty.");
  if (aro === "" || ava === "") throw new Error("Arohana/Avarohana can't be empty.");
  const melNumber = melakartaNumberForName(trimmed);
  const isMel = melNumber != null;
  const parent = isMel ? melNumber : melakarta;
  if (parent < 1 || parent > 72) throw new Error("Melakarta number must be 1-72.");
  const useDwija = !isMel && (dwija || aro.includes("X") || aro.includes("Y") || ava.includes("X") || ava.includes("Y"));
  const exceptions =
    exceptionsInput === undefined ? exceptionsForName(trimmed) : parseAnyaExceptions(exceptionsInput ?? "");
  const display = displayInput === undefined ? displayForName(trimmed) : normalizeDisplay(displayInput ?? "");
  const stored: StoredCorrection = {
    name: trimmed,
    melakarta: parent,
    aro,
    ava,
    dwija: useDwija,
    exceptions,
    display,
  };
  if (matchesBundled(stored)) {
    restoreBundled(trimmed);
    forgetStored(trimmed);
    invalidateRagaIndex();
    correctionsLoaded++;
    return {
      ...stored,
      dwija: useDwija,
      exceptions: formatAnyaExceptions(exceptions),
      display,
      removed: true,
    };
  }
  installCorrection(stored, true);
  invalidateRagaIndex();
  correctionsLoaded++;
  return { ...stored, exceptions: formatAnyaExceptions(exceptions), display, removed: false };
}

function persistRemoveFromStorage(key: string, name: string): void {
  const existing = storageGet(key);
  if (existing == null) return;
  const lines: string[] = [];
  let changed = false;
  for (const line of existing.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.length === 0) continue;
    if (trimmed.startsWith("#")) {
      lines.push(trimmed);
      continue;
    }
    const parts = trimmed.split("\t");
    if (parts.length === 4 && normalize(parts[1]) === normalize(name)) {
      changed = true;
      continue;
    }
    lines.push(trimmed);
  }
  if (changed) storageSet(key, lines.length ? lines.join("\n") + "\n" : "");
}

function asStored(value: unknown): StoredCorrection | null {
  if (value == null || typeof value !== "object") return null;
  const o = value as Record<string, unknown>;
  const name = typeof o.name === "string" ? o.name.trim() : "";
  const melakarta = typeof o.melakarta === "number" ? o.melakarta : Number.NaN;
  const aro = typeof o.aro === "string" ? o.aro.trim() : "";
  const ava = typeof o.ava === "string" ? o.ava.trim() : "";
  if (name === "") return null;
  if (o.deleted === true) {
    const parent = Number.isInteger(melakarta) && melakarta >= 1 && melakarta <= 72 ? melakarta : 1;
    return { name, melakarta: parent, aro: "S", ava: "S", dwija: false, deleted: true, exceptions: null, display: null };
  }
  if (!Number.isInteger(melakarta) || melakarta < 1 || melakarta > 72) return null;
  if (!/^[SRGMPDNXY]+$/.test(aro) || !/^[SRGMPDNXY]+$/.test(ava)) return null;
  let exceptions: AnyaRule[] | null = null;
  if (o.exceptions !== undefined) {
    try {
      exceptions = readStoredExceptions(o.exceptions);
    } catch {
      return null;
    }
  }
  let display: string | null = null;
  if (typeof o.display === "string") display = normalizeDisplay(o.display);
  return { name, melakarta, aro, ava, dwija: o.dwija === true, exceptions, display };
}

function readJsonDocument(text: string | null): StoredCorrection[] {
  if (text == null || text.trim() === "") return [];
  try {
    const parsed = JSON.parse(text) as { entries?: unknown };
    if (!Array.isArray(parsed.entries)) return [];
    const out: StoredCorrection[] = [];
    for (const item of parsed.entries) {
      const stored = asStored(item);
      if (stored != null) out.push(stored);
    }
    return out;
  } catch {
    return [];
  }
}

function loadBundledExceptions(): void {
  for (const entry of readExceptionDocument(ragaExceptionsJson)) {
    const rules = entry.exceptions ?? [];
    BASE_ANYA.set(normalize(entry.name), rules);
    ANYA_BY_NAME.set(normalize(entry.name), rules);
  }
}

function normalizeDisplay(input: string): string {
  return input.trim().replace(/\s+/g, " ");
}

/** CMNT-roman spelling stored for this catalogue name, or "" when none is stored. */
export function displayForName(name: string): string {
  const direct = DISPLAY_BY_NAME.get(normalize(name));
  if (direct != null) return direct;
  const n = normalize(name);
  if (n === "hamsadhwani" || n === "hamsadhvani") return DISPLAY_BY_NAME.get(normalize("Hamsadwani")) ?? "";
  return "";
}

function loadBundledDisplays(): void {
  try {
    const parsed = JSON.parse(ragaDisplaysJson) as { entries?: unknown };
    if (!Array.isArray(parsed.entries)) return;
    for (const item of parsed.entries) {
      if (item == null || typeof item !== "object") continue;
      const o = item as Record<string, unknown>;
      const name = typeof o.name === "string" ? o.name.trim() : "";
      const display = typeof o.display === "string" ? normalizeDisplay(o.display) : "";
      if (name === "" || display === "") continue;
      const key = normalize(name);
      BASE_DISPLAY.set(key, display);
      DISPLAY_BY_NAME.set(key, display);
    }
  } catch {
    /* a broken display table leaves catalogue names on the score */
  }
}

function loadBundledCorrections(): void {
  for (const entry of readJsonDocument(ragaCorrectionsJson)) installCorrection(entry, false);
}

function loadJsonCorrections(): void {
  const entries = readJsonDocument(storageGet(LS_JSON));
  correctionsLoaded += entries.length;
  for (const entry of entries) installCorrection(entry, false);
}

function upsertJson(entry: StoredCorrection | null, name: string): void {
  const key = normalize(name);
  const entries = readJsonDocument(storageGet(LS_JSON)).filter((e) => normalize(e.name) !== key);
  if (entry != null) entries.push(entry);
  storageSet(LS_JSON, JSON.stringify({ entries }, null, 2));
}

function forgetStored(name: string): void {
  persistRemoveFromStorage(LS_JANYA, name);
  persistRemoveFromStorage(LS_DWIJA, name);
  persistRemoveFromStorage(LS_MEL, name);
  upsertJson(null, name);
}

function matchesBundled(entry: StoredCorrection): boolean {
  const sameExceptions =
    formatAnyaExceptions(entry.exceptions ?? []) === formatAnyaExceptions(BASE_ANYA.get(normalize(entry.name)) ?? []);
  if (!sameExceptions) return false;
  const sameDisplay = (entry.display ?? "") === (BASE_DISPLAY.get(normalize(entry.name)) ?? "");
  if (!sameDisplay) return false;
  if (melakartaNumberForName(entry.name) != null) {
    return entry.aro === "SRGMPDNS" && entry.ava === "SNDPMGRS";
  }
  const key = normalize(entry.name);
  const base = entry.dwija ? BASE_DWIJA.get(key) : BASE_JANYA.get(key);
  if (base == null) return false;
  return base.melakarta === entry.melakarta && base.aro === entry.aro && base.ava === entry.ava;
}

function restoreBundled(name: string): void {
  const key = normalize(name);
  const baseAnya = BASE_ANYA.get(key);
  if (baseAnya != null) ANYA_BY_NAME.set(key, baseAnya);
  else ANYA_BY_NAME.delete(key);
  const baseDisplay = BASE_DISPLAY.get(key);
  if (baseDisplay != null) DISPLAY_BY_NAME.set(key, baseDisplay);
  else DISPLAY_BY_NAME.delete(key);
  MEL_OVERRIDE.delete(key);
  const baseJ = BASE_JANYA.get(key);
  const baseD = BASE_DWIJA.get(key);
  if (baseJ != null) JANYA_BY_NAME.set(key, baseJ);
  else JANYA_BY_NAME.delete(key);
  if (baseD != null) DWIJA_BY_NAME.set(key, baseD);
  else DWIJA_BY_NAME.delete(key);
}

function dropRaga(name: string): void {
  const key = normalize(name);
  JANYA_BY_NAME.delete(key);
  DWIJA_BY_NAME.delete(key);
  MEL_OVERRIDE.delete(key);
  ANYA_BY_NAME.delete(key);
  DISPLAY_BY_NAME.delete(key);
}

/**
 * Remove a janya from the live catalogue. A bundled name stays out until it is
 * added again. One of the 72 mēḷakarta names cannot be removed.
 */
export function removeRaga(name: string): { name: string; melakarta: number; bundled: boolean } {
  const trimmed = name?.trim() ?? "";
  if (trimmed === "") throw new Error("Raga name can't be empty.");
  if (melakartaNumberForName(trimmed) != null) {
    throw new Error("A mēḷakarta is one of the 72. It can't be deleted.");
  }
  const scale = scaleForName(trimmed);
  if (scale == null) throw new Error(`“${trimmed}” is not in the catalogue.`);
  const key = normalize(trimmed);
  const bundled = BASE_JANYA.has(key) || BASE_DWIJA.has(key);
  dropRaga(trimmed);
  persistRemoveFromStorage(LS_JANYA, trimmed);
  persistRemoveFromStorage(LS_DWIJA, trimmed);
  persistRemoveFromStorage(LS_MEL, trimmed);
  if (bundled) {
    upsertJson(
      {
        name: trimmed,
        melakarta: scale.melakarta,
        aro: "S",
        ava: "S",
        dwija: false,
        deleted: true,
        exceptions: null,
        display: null,
      },
      trimmed,
    );
  } else {
    upsertJson(null, trimmed);
  }
  invalidateRagaIndex();
  correctionsLoaded++;
  return { name: trimmed, melakarta: scale.melakarta, bundled };
}

/**
 * Rename a janya and store the scale and parent under the new name.
 * The previous name leaves the catalogue.
 */
export function renameRaga(
  from: string,
  to: string,
  melakarta: number,
  aroInput: string,
  avaInput: string,
  dwija: boolean,
  exceptionsInput?: string | null,
  displayInput?: string | null,
): { saved: ScaleApproval; removed: string | null; bundled: boolean } {
  const prev = from?.trim() ?? "";
  const next = to?.trim() ?? "";
  if (prev === "" || next === "") throw new Error("Raga name can't be empty.");
  if (melakartaNumberForName(prev) != null || melakartaNumberForName(next) != null) {
    throw new Error("A mēḷakarta name can't be renamed.");
  }
  if (scaleForName(prev) == null) throw new Error(`“${prev}” is not in the catalogue.`);
  if (normalize(prev) !== normalize(next) && scaleForName(next) != null) {
    throw new Error(`“${next}” is already in the catalogue.`);
  }
  const carried = exceptionsInput === undefined ? formatAnyaExceptions(exceptionsForName(prev)) : exceptionsInput;
  const carriedDisplay = displayInput === undefined ? displayForName(prev) : displayInput;
  const saved = applyCorrection(next, melakarta, aroInput, avaInput, dwija, carried, carriedDisplay);
  if (normalize(prev) === normalize(next)) return { saved, removed: null, bundled: false };
  const dropped = removeRaga(prev);
  return { saved, removed: prev, bundled: dropped.bundled };
}

function installCorrection(entry: StoredCorrection, persist: boolean): void {
  if (entry.deleted) {
    dropRaga(entry.name);
    if (persist) {
      persistRemoveFromStorage(LS_JANYA, entry.name);
      persistRemoveFromStorage(LS_DWIJA, entry.name);
      persistRemoveFromStorage(LS_MEL, entry.name);
      upsertJson(entry, entry.name);
    }
    return;
  }
  const key = normalize(entry.name);
  const row: JanyaRaga = { name: entry.name, melakarta: entry.melakarta, aro: entry.aro, ava: entry.ava };
  if (entry.exceptions != null) ANYA_BY_NAME.set(key, entry.exceptions);
  if (entry.display != null) {
    if (entry.display === "") DISPLAY_BY_NAME.delete(key);
    else DISPLAY_BY_NAME.set(key, entry.display);
  }
  if (melakartaNumberForName(entry.name) != null) {
    const mel = melakartaNumberForName(entry.name)!;
    const fixed: JanyaRaga = { ...row, melakarta: mel };
    MEL_OVERRIDE.set(key, fixed);
    if (persist) {
      persistCorrectionTable(LS_MEL, entry.name, fixed);
      persistRemoveFromStorage(LS_JANYA, entry.name);
      persistRemoveFromStorage(LS_DWIJA, entry.name);
      upsertJson({ ...entry, melakarta: mel, dwija: false }, entry.name);
    }
    return;
  }
  MEL_OVERRIDE.delete(key);
  const table = entry.dwija ? DWIJA_BY_NAME : JANYA_BY_NAME;
  const other = entry.dwija ? JANYA_BY_NAME : DWIJA_BY_NAME;
  other.delete(key);
  table.set(key, row);
  if (persist) {
    persistCorrectionTable(entry.dwija ? LS_DWIJA : LS_JANYA, entry.name, row);
    persistRemoveFromStorage(entry.dwija ? LS_JANYA : LS_DWIJA, entry.name);
    persistRemoveFromStorage(LS_MEL, entry.name);
    upsertJson(entry, entry.name);
  }
}

function loadTable(text: string, into: Map<string, JanyaRaga>): void {
  for (const line of text.split(/\r?\n/)) {
    if (line.length === 0) continue;
    const parts = line.split("\t");
    if (parts.length !== 4) continue;
    try {
      const mel = Number.parseInt(parts[0]!, 10);
      if (Number.isNaN(mel)) continue;
      const key = normalize(parts[1]!);
      if (!into.has(key)) {
        into.set(key, { name: parts[1]!, melakarta: mel, aro: parts[2]!, ava: parts[3]! });
      }
    } catch {
      /* skip malformed line */
    }
  }
}

function normalize(s: string | null | undefined): string {
  return s == null ? "" : s.toLowerCase().replace(/[^a-z]/g, "");
}

export function melakartaNumberForName(name: string): number | null {
  return NAME_TO_NUMBER.get(normalize(name)) ?? null;
}

export function melakartaName(number: number): string | null {
  return number < 1 || number > 72 ? null : (MELAKARTA_NAMES[number] ?? null);
}

export function janyaForName(name: string): JanyaRaga | null {
  const direct = JANYA_BY_NAME.get(normalize(name));
  if (direct !== undefined) return direct;
  const n = normalize(name);
  if (n === "hamsadhwani" || n === "hamsadhvani") {
    return JANYA_BY_NAME.get(normalize("Hamsadwani")) ?? null;
  }
  return null;
}

export function dwijaForName(name: string): JanyaRaga | null {
  return DWIJA_BY_NAME.get(normalize(name)) ?? null;
}

export function janyaCount(): number {
  return JANYA_BY_NAME.size;
}

export function dwijaCount(): number {
  return DWIJA_BY_NAME.size;
}

export type RagaKind = "MELAKARTA" | "JANYA" | "DWIJA" | "UNKNOWN";

export type RagaLookup = {
  kind: RagaKind;
  melakarta: number;
  aro: string;
  ava: string;
};

export function lookupAny(name: string): RagaLookup {
  const mel = melakartaNumberForName(name);
  if (mel !== null) {
    const over = MEL_OVERRIDE.get(normalize(name));
    if (over != null) return { kind: "MELAKARTA", melakarta: mel, aro: over.aro, ava: over.ava };
    return { kind: "MELAKARTA", melakarta: mel, aro: "SRGMPDNS", ava: "SNDPMGRS" };
  }
  const j = janyaForName(name);
  if (j !== null) return { kind: "JANYA", melakarta: j.melakarta, aro: j.aro, ava: j.ava };
  const d = dwijaForName(name);
  if (d !== null) return { kind: "DWIJA", melakarta: d.melakarta, aro: d.aro, ava: d.ava };
  return { kind: "UNKNOWN", melakarta: 0, aro: "", ava: "" };
}

export type RagaHit = {
  name: string;
  kind: Exclude<RagaKind, "UNKNOWN">;
  melakarta: number;
};

type IndexedRaga = RagaHit & { key: string };

let ragaIndex: IndexedRaga[] | null = null;

function invalidateRagaIndex(): void {
  ragaIndex = null;
}

function ragaCatalogue(): IndexedRaga[] {
  if (ragaIndex != null) return ragaIndex;
  const byKey = new Map<string, IndexedRaga>();
  const put = (name: string, kind: IndexedRaga["kind"], melakarta: number, key = normalize(name)) => {
    if (key === "" || byKey.has(key)) return;
    byKey.set(key, { name, kind, melakarta, key });
  };
  for (let i = 1; i <= 72; i++) {
    const name = MELAKARTA_NAMES[i];
    if (name != null && name !== "") put(name, "MELAKARTA", i);
  }
  for (const [alias, number] of ALIASES) put(alias, "MELAKARTA", number);
  for (const j of JANYA_BY_NAME.values()) put(j.name, "JANYA", j.melakarta);
  const hamsa = JANYA_BY_NAME.get(normalize("Hamsadwani"));
  if (hamsa != null) {
    put(hamsa.name, "JANYA", hamsa.melakarta, normalize("Hamsadhwani"));
    put(hamsa.name, "JANYA", hamsa.melakarta, normalize("Hamsadhvani"));
  }
  for (const j of DWIJA_BY_NAME.values()) put(j.name, "DWIJA", j.melakarta);
  ragaIndex = [...byKey.values()];
  return ragaIndex;
}

/** Names matching the letters typed, prefix hits first. Empty query returns nothing. */
export function searchRagas(query: string, limit = 8): RagaHit[] {
  const q = normalize(query);
  if (q === "" || limit <= 0) return [];
  const starts: RagaHit[] = [];
  const rest: RagaHit[] = [];
  for (const row of ragaCatalogue()) {
    const hit: RagaHit = { name: row.name, kind: row.kind, melakarta: row.melakarta };
    if (row.key.startsWith(q)) starts.push(hit);
    else if (row.key.includes(q)) rest.push(hit);
  }
  const byName = (a: RagaHit, b: RagaHit) => a.name.localeCompare(b.name);
  starts.sort(byName);
  rest.sort(byName);
  return starts.concat(rest).slice(0, limit);
}

/**
 * Score line for a raga name, including an approved replacement for a melakarta.
 * `parent` is a song's chosen mēḷakarta. It replaces the catalogue parent of a
 * janya so the subscripts follow that choice. A mēḷakarta name keeps its own number.
 */
export function headingAroAva(name: string, parent?: number): string | null {
  const chosen = parent != null && parent >= 1 && parent <= 72 ? parent : null;
  const own = melakartaNumberForName(name);
  const over = MEL_OVERRIDE.get(normalize(name));
  if (own != null) {
    if (over != null) return janyaAroAva(over);
    return melakartaAroAva(own);
  }
  if (over != null) return janyaAroAva(chosen == null ? over : { ...over, melakarta: chosen });
  const dwija = dwijaForName(name);
  if (dwija !== null) return dwijaAroAva(chosen == null ? dwija : { ...dwija, melakarta: chosen });
  const janya = janyaForName(name);
  if (janya !== null) return janyaAroAva(chosen == null ? janya : { ...janya, melakarta: chosen });
  return null;
}

export type RagaScale = {
  name: string;
  kind: Exclude<RagaKind, "UNKNOWN">;
  melakarta: number;
  /** Spaced notes for the editor. */
  aro: string;
  ava: string;
  /** Line the score prints, with variant subscripts. */
  rendered: string;
  dwija: boolean;
  /** Easy phrases for the editor, such as `ava: d n2 d`. */
  exceptions: string;
  /** CMNT-roman spelling for local-language scores. */
  display: string;
};

export function scaleForName(name: string): RagaScale | null {
  const trimmed = name.trim();
  const looked = lookupAny(trimmed);
  if (looked.kind === "UNKNOWN") return null;
  return {
    name: trimmed,
    kind: looked.kind,
    melakarta: looked.melakarta,
    aro: decodeForEditing(looked.aro),
    ava: decodeForEditing(looked.ava),
    rendered: headingAroAva(trimmed) ?? "",
    dwija: looked.kind === "DWIJA",
    exceptions: formatAnyaExceptions(exceptionsForName(trimmed)),
    display: displayForName(trimmed),
  };
}

/** Preview line for notes the user is still editing. */
export function previewAroAva(
  melakarta: number,
  aroInput: string,
  avaInput: string,
  exceptionsInput?: string,
): string | null {
  if (melakarta < 1 || melakarta > 72) return null;
  const aro = encodeUserSequence(aroInput);
  const ava = encodeUserSequence(avaInput);
  if (aro === "" || ava === "") return null;
  let rules: AnyaRule[] = [];
  if (exceptionsInput != null && exceptionsInput.trim() !== "") {
    try {
      rules = parseAnyaExceptions(exceptionsInput);
    } catch {
      return null;
    }
  }
  return janyaAroAva({ name: "", melakarta, aro, ava }, rules);
}

const SUBSCRIPT = "₀₁₂₃₄₅₆₇₈₉";

function withVariant(upperLetter: string, variant: number | undefined): string {
  if (variant === undefined) return upperLetter;
  return upperLetter + SUBSCRIPT.charAt(variant);
}

export function melakartaAroAva(number: number): string | null {
  if (number < 1 || number > 72) return null;
  const v = melakartaVariantNumbers(number);
  const r = withVariant("R", v.r);
  const g = withVariant("G", v.g);
  const m = withVariant("M", v.m);
  const d = withVariant("D", v.d);
  const n = withVariant("N", v.n);
  // ArO / avarO are CMNT-roman forms that Tamil-transliterate cleanly (ஆரோ / அவரோ);
  // legacy "Aro"/"Ava" garbled under syllable translit.
  return `ArO: S ${r} ${g} ${m} P ${d} ${n} S' - avarO: S' ${n} ${d} P ${m} ${g} ${r} S`;
}

export function janyaAroAva(j: JanyaRaga, rules?: readonly AnyaRule[]): string | null {
  const v = melakartaVariantNumbers(j.melakarta);
  const anya = rules ?? exceptionsForName(j.name);
  return `ArO: ${formatSequence(j.aro, v, true, anya)} - avarO: ${formatSequence(j.ava, v, false, anya)}`;
}

export function dwijaAroAva(j: JanyaRaga, rules?: readonly AnyaRule[]): string | null {
  const v = melakartaVariantNumbers(j.melakarta);
  const anya = rules ?? exceptionsForName(j.name);
  return `ArO: ${formatSequence(j.aro, v, true, anya)} - avarO: ${formatSequence(j.ava, v, false, anya)}`;
}

function formatSequence(
  seq: string,
  variants: Readonly<Partial<Record<"r" | "g" | "m" | "d" | "n", number>>>,
  isArohana: boolean,
  rules: readonly AnyaRule[] = [],
): string {
  const sb: string[] = [];
  const direction: AnyaWhen = isArohana ? "aro" : "ava";
  for (let i = 0; i < seq.length; i++) {
    const c = seq.charAt(i);
    const letter = scaleLetter(c);
    const foreign =
      i > 0 && i < seq.length - 1
        ? anyaVariant(rules, scaleLetter(seq.charAt(i - 1)), letter, scaleLetter(seq.charAt(i + 1)), direction)
        : null;
    let token: string;
    switch (c) {
      case "S":
        token = "S";
        break;
      case "P":
        token = "P";
        break;
      case "R":
        token = withVariant("R", foreign ?? variants.r);
        break;
      case "G":
        token = withVariant("G", foreign ?? variants.g);
        break;
      case "M":
        token = withVariant("M", foreign ?? variants.m);
        break;
      case "D":
        token = withVariant("D", foreign ?? variants.d);
        break;
      case "N":
        token = withVariant("N", foreign ?? variants.n);
        break;
      case "Y":
        token = "M₁";
        break;
      case "X":
        token = "M₂";
        break;
      default:
        token = c;
        break;
    }
    const edgeSa =
      c === "S" &&
      seq.length > 1 &&
      ((isArohana && i === seq.length - 1) || (!isArohana && i === 0));
    if (edgeSa) token += "'";
    sb.push(token);
  }
  return sb.join(" ");
}

/** Cleans user-typed Aro/Ava into compact internal encoding (S R G M P D N, plus X/Y for dwi-madhyama). */
export function encodeUserSequence(input: string | null | undefined): string {
  if (input == null) return "";
  const s = input.toUpperCase().replace(/M1/g, "Y").replace(/M2/g, "X");
  let out = "";
  for (const c of s) {
    if ("SRGMPDNXY".includes(c)) out += c;
  }
  return out;
}

/** Reverse of encodeUserSequence for editable fields (spaced out, M1/M2 spelled out). */
export function decodeForEditing(encoded: string | null | undefined): string {
  if (encoded == null) return "";
  const parts: string[] = [];
  for (const c of encoded) {
    switch (c) {
      case "Y":
        parts.push("M1");
        break;
      case "X":
        parts.push("M2");
        break;
      default:
        parts.push(c);
        break;
    }
  }
  return parts.join(" ");
}

const ANYA_LETTERS = new Set(["s", "r", "g", "m", "p", "d", "n"]);

function scaleLetter(c: string): string {
  if (c === "X" || c === "Y" || c === "x" || c === "y") return "m";
  return c.toLowerCase();
}

/** Rules stored for this raga name. Empty when the raga has no anya swara. */
export function exceptionsForName(name: string): AnyaRule[] {
  return ANYA_BY_NAME.get(normalize(name)) ?? [];
}

/** Editor text, one phrase per comma. Example: `ava: d n2 d`. */
export function formatAnyaExceptions(rules: readonly AnyaRule[]): string {
  return rules
    .map((rule) => {
      const phrase = `${rule.before} ${rule.note}${rule.variant} ${rule.after}`;
      return rule.when === "both" ? phrase : `${rule.when}: ${phrase}`;
    })
    .join(", ");
}

/**
 * Read the easy exception text. Each phrase is three notes, and the foreign
 * note carries its number: `ava: d n2 d`. Commas or new lines separate phrases.
 * A phrase with no `aro:` or `ava:` applies in both directions.
 */
export function parseAnyaExceptions(input: string | null | undefined): AnyaRule[] {
  if (input == null || input.trim() === "") return [];
  const rules: AnyaRule[] = [];
  for (const raw of input.split(/[,;\n]+/)) {
    const piece = raw.trim();
    if (piece === "") continue;
    rules.push(parseAnyaPhrase(piece));
  }
  return rules;
}

function parseAnyaPhrase(piece: string): AnyaRule {
  let when: AnyaWhen = "both";
  let body = piece;
  const prefixed = /^(aro|ava|arohana|avarohana|arohanam|avarohanam)\s*:\s*(.+)$/i.exec(piece);
  if (prefixed) {
    const tag = prefixed[1]!.toLowerCase();
    when = tag.startsWith("ava") ? "ava" : "aro";
    body = prefixed[2]!.trim();
  }
  const tokens = body.split(/\s+/).filter((token) => token !== "");
  if (tokens.length !== 3) {
    throw new Error(`Write three notes, with the number on the foreign one. Example: ava: d n2 d`);
  }
  const parsed = tokens.map(parseAnyaToken);
  const numbered = parsed.filter((token) => token.variant != null);
  if (numbered.length !== 1 || parsed[1]!.variant == null) {
    throw new Error(`Put the number on the middle note. Example: ava: d n2 d`);
  }
  const note = parsed[1]!.letter;
  const variant = parsed[1]!.variant!;
  if (note === "s" || note === "p") throw new Error("Sa and Pa have no foreign variant.");
  const max = note === "m" ? 2 : 3;
  if (variant < 1 || variant > max) {
    throw new Error(`${note.toUpperCase()} variant must be 1–${max}.`);
  }
  return { when, before: parsed[0]!.letter, note, variant, after: parsed[2]!.letter };
}

function parseAnyaToken(token: string): { letter: string; variant: number | null } {
  const m = /^([srgmpdn])([1-3])?$/i.exec(token.trim());
  if (m == null) throw new Error(`“${token}” is not a note. Use s r g m p d n, and a number on the foreign note.`);
  const letter = m[1]!.toLowerCase();
  if (!ANYA_LETTERS.has(letter)) throw new Error(`“${token}” is not a note.`);
  return { letter, variant: m[2] == null ? null : Number.parseInt(m[2], 10) };
}

function readStoredExceptions(value: unknown): AnyaRule[] {
  if (typeof value === "string") return parseAnyaExceptions(value);
  if (!Array.isArray(value)) throw new Error("exceptions");
  const rules: AnyaRule[] = [];
  for (const item of value) {
    if (typeof item === "string") {
      rules.push(...parseAnyaExceptions(item));
      continue;
    }
    if (item == null || typeof item !== "object") throw new Error("exceptions");
    const o = item as Record<string, unknown>;
    const whenRaw = typeof o.when === "string" ? o.when : "both";
    const prefix = whenRaw === "both" || whenRaw === "" ? "" : `${whenRaw}: `;
    let phrase = typeof o.phrase === "string" ? o.phrase : "";
    if (phrase === "" && typeof o.before === "string" && typeof o.note === "string" && typeof o.after === "string") {
      const variant = typeof o.variant === "number" ? String(o.variant) : "";
      phrase = `${o.before} ${o.note}${variant} ${o.after}`;
    }
    rules.push(...parseAnyaExceptions(prefix + phrase));
  }
  return rules;
}

function readExceptionDocument(text: string): { name: string; exceptions: AnyaRule[] }[] {
  try {
    const parsed = JSON.parse(text) as { entries?: unknown };
    if (!Array.isArray(parsed.entries)) return [];
    const out: { name: string; exceptions: AnyaRule[] }[] = [];
    for (const item of parsed.entries) {
      if (item == null || typeof item !== "object") continue;
      const o = item as Record<string, unknown>;
      const name = typeof o.name === "string" ? o.name.trim() : "";
      if (name === "") continue;
      try {
        out.push({ name, exceptions: readStoredExceptions(o.exceptions ?? []) });
      } catch {
        /* skip a malformed bundled phrase */
      }
    }
    return out;
  } catch {
    return [];
  }
}

/**
 * Variant for a note sitting between `before` and `after`, or null when the
 * parent mēḷakarta's own variant should stay. `direction` is the scale line
 * or, in a song, the local contour.
 */
export function anyaVariant(
  rules: readonly AnyaRule[],
  before: string | null,
  note: string,
  after: string | null,
  direction: AnyaWhen | null,
): number | null {
  if (before == null || after == null || rules.length === 0) return null;
  const hits = rules.filter(
    (rule) => rule.before === before && rule.note === note && rule.after === after && ruleApplies(rule, direction),
  );
  if (hits.length === 0) return null;
  if (direction === "aro" || direction === "ava") {
    const exact = hits.find((rule) => rule.when === direction);
    if (exact) return exact.variant;
  }
  return hits[0]!.variant;
}

function ruleApplies(rule: AnyaRule, direction: AnyaWhen | null): boolean {
  if (rule.when === "both" || direction == null || direction === "both") return true;
  return rule.when === direction;
}

/** Semitone for an anya swara in this phrase, or null to keep the raga's usual pitch. */
export function anyaSemitone(
  name: string,
  before: string | null,
  note: string,
  after: string | null,
  direction: AnyaWhen | null,
): number | null {
  const variant = anyaVariant(exceptionsForName(name), before, note, after, direction);
  if (variant == null) return null;
  return VARIANT_SEMITONE[`${note}${variant}`] ?? null;
}

loadBundledExceptions();
loadBundledDisplays();
loadBundledCorrections();
loadCorrectionsFromStorage();
correctionsLoaded += loadCorrectionTsv(storageGet(LS_MEL), MEL_OVERRIDE);
loadJsonCorrections();
