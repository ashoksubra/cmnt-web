/**
 * The score fields the composer panel edits: krithi, composer, raga, tala,
 * language, notation speed, and note/lyric ink. Writes them into a `---`
 * header when one exists, and opens one when the file is still classic
 * directives, leaving the notation body in place.
 */

import {
  joinFrontMatter,
  parseYamlMap,
  splitFrontMatter,
  type YamlMap,
  type YamlValue,
} from "./YamlFrontMatter.js";

export type InkStyle = {
  /** Named color (`blue`), `#rrggbb`, or "" to keep the school color. */
  color: string;
  /** Point size, or "" for the school size. */
  size: string;
  /** Family name, or "" for the school font. */
  font: string;
};

export type ScoreHeader = {
  title: string;
  composer: string;
  raga: string;
  /**
   * Parent mēḷakarta chosen for this song, `1`–`72`. Empty when the score
   * should use the catalogue parent of `raga`.
   */
  melakarta: string;
  tala: string;
  /** Full language token, including a suffix such as `Tamil:granthasa`. */
  language: string;
  /** Notation density `0` / `1` / `2`, or "" when the file does not set one. */
  speed: string;
  swara: InkStyle;
  lyric: InkStyle;
};

export function emptyInk(): InkStyle {
  return { color: "", size: "", font: "" };
}

export function emptyScoreHeader(): ScoreHeader {
  return {
    title: "",
    composer: "",
    raga: "",
    melakarta: "",
    tala: "",
    language: "",
    speed: "",
    swara: emptyInk(),
    lyric: emptyInk(),
  };
}

type Banner = {
  lineIndex: number;
  text: string;
  bold: boolean;
  italic: boolean;
  tight: boolean;
  align: string;
  size: string;
  sizeExplicit: boolean;
  color: string;
  font: string;
};

type ClassicExtract = {
  header: ScoreHeader;
  dropLines: Set<number>;
  title: Banner | null;
  composer: Banner | null;
};

const HEADING_RE = /^Heading:\s*"([^"]*)"(.*)$/i;
const LANGS = new Set(["english", "tamil", "kannada", "telugu", "sanskrit"]);
const NAMED_COLORS = new Set([
  "black",
  "white",
  "red",
  "green",
  "blue",
  "yellow",
  "orange",
  "purple",
  "gray",
  "grey",
  "brown",
  "cyan",
  "magenta",
]);

const SECTION_WORD =
  /^(pallavi|anupallavi|charanam|caranam|chittaswaram|chittaswara|samashti charanam|madhyama kalam|madyama kalam)\b/i;

export function readScoreHeader(source: string): ScoreHeader {
  const split = splitFrontMatter(source);
  if (split.present) return readYamlHeader(parseYamlMap(split.blockLines));
  return readClassic(source).header;
}

/**
 * Writes `next` into the source. An existing `---` block keeps every key the
 * panel does not edit (layout, phrase ends, composer bold/italic, …). A classic
 * file gains a header, and the preamble lines that header replaces are removed
 * so the score does not show two titles.
 */
export function applyScoreHeader(source: string, next: ScoreHeader): string {
  const split = splitFrontMatter(source);
  if (split.present) {
    const map = parseYamlMap(split.blockLines);
    overlay(map, next, null);
    return joinFrontMatter(split, serializeYamlMap(map));
  }
  const classic = readClassic(source);
  const map: YamlMap = {};
  overlay(map, next, classic);
  if (Object.keys(map).length === 0) return source;
  const body = stripLines(source, classic.dropLines).replace(/^\n+/, "");
  return joinFrontMatter(
    { present: true, leading: [], blockLines: [], rest: body.split("\n") },
    serializeYamlMap(map),
  );
}

function readYamlHeader(raw: YamlMap): ScoreHeader {
  const header = emptyScoreHeader();
  header.title = headingText(lookup(raw, "title"));
  header.composer = headingText(lookup(raw, "composer"));
  header.raga = scalar(raw, "raga", "ragam", "raagam") ?? "";
  header.melakarta = scalar(raw, "melakarta") ?? "";
  header.tala = scalar(raw, "tala", "talam") ?? "";
  header.language = scalar(raw, "language") ?? "";
  header.speed = scalar(raw, "speed", "defaultspeed") ?? "";
  const style = asMap(lookup(raw, "style"));
  if (style) {
    header.swara = readInk(style, "swara");
    header.lyric = readInk(style, "lyric");
  }
  return header;
}

function readClassic(source: string): ClassicExtract {
  const lines = source.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  let end = lines.length;
  for (let i = 0; i < lines.length; i++) {
    if (/^\s*S\s*:/i.test(lines[i]!)) {
      end = i;
      break;
    }
  }
  const header = emptyScoreHeader();
  const dropLines = new Set<number>();
  const banners: Banner[] = [];
  for (let i = 0; i < end; i++) {
    const line = lines[i]!.trim();
    if (line === "") continue;
    const heading = parseHeadingLine(line, i);
    if (heading) {
      if (!isSectionLabel(heading)) banners.push(heading);
      continue;
    }
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();
    if (key === "raagam" || key === "ragam") {
      if (header.raga === "") header.raga = val;
      dropLines.add(i);
    } else if (key === "melakarta") {
      if (header.melakarta === "") header.melakarta = val;
      dropLines.add(i);
    } else if (key === "tala" || key === "talam") {
      if (header.tala === "") header.tala = val;
      dropLines.add(i);
    } else if (key === "language") {
      if (header.language === "") header.language = val;
      dropLines.add(i);
    } else if (key === "defaultspeed") {
      if (header.speed === "") header.speed = val;
      dropLines.add(i);
    } else if (key === "swaraprefs") {
      if (!inkSet(header.swara)) header.swara = parsePrefs(val);
      dropLines.add(i);
    } else if (key === "lyricprefs") {
      if (!inkSet(header.lyric)) header.lyric = parsePrefs(val);
      dropLines.add(i);
    }
  }
  const title = banners[0] ?? null;
  const composer =
    banners[1] != null && (banners[1].italic || banners[1].tight || banners[1].align === "center")
      ? banners[1]
      : null;
  if (title) {
    header.title = title.text;
    dropLines.add(title.lineIndex);
  }
  if (composer) {
    header.composer = composer.text;
    dropLines.add(composer.lineIndex);
  }
  return { header, dropLines, title, composer };
}

function overlay(map: YamlMap, next: ScoreHeader, classic: ClassicExtract | null): void {
  assignHeading(
    map,
    "title",
    next.title,
    classic?.title ? styleOverrides(classic.title, { bold: true, italic: false, align: "center", size: "20" }) : null,
  );
  assignHeading(
    map,
    "composer",
    next.composer,
    classic?.composer
      ? styleOverrides(classic.composer, { bold: false, italic: true, align: "center", size: "16" })
      : null,
  );
  assignScalar(map, "language", [], next.language);
  assignScalar(map, "raga", ["ragam", "raagam"], next.raga);
  assignScalar(map, "melakarta", [], next.melakarta);
  assignScalar(map, "tala", ["talam"], next.tala);
  assignScalar(map, "speed", ["defaultspeed"], next.speed);
  assignInk(map, next.swara, next.lyric);
}

function assignHeading(map: YamlMap, key: string, text: string, freshStyle: YamlMap | null): void {
  const existingKey = findKey(map, key);
  if (text.trim() === "") {
    if (existingKey) delete map[existingKey];
    return;
  }
  const useKey = existingKey ?? key;
  const cur = map[useKey];
  if (isMap(cur)) {
    const textKey = findKey(cur, "text") ?? "text";
    cur[textKey] = text;
    return;
  }
  if (!existingKey && freshStyle && Object.keys(freshStyle).length > 0) {
    map[useKey] = { text, ...freshStyle };
    return;
  }
  map[useKey] = text;
}

function assignScalar(map: YamlMap, canonical: string, aliases: string[], value: string): void {
  const keys = Object.keys(map).filter((k) =>
    [canonical, ...aliases].some((a) => a.toLowerCase() === k.toLowerCase()),
  );
  const trimmed = value.trim();
  if (trimmed === "") {
    for (const k of keys) delete map[k];
    return;
  }
  if (keys.length === 0) {
    map[canonical] = trimmed;
    return;
  }
  map[keys[0]!] = trimmed;
  for (const k of keys.slice(1)) delete map[k];
}

function assignInk(map: YamlMap, swara: InkStyle, lyric: InkStyle): void {
  const styleKey = findKey(map, "style");
  let style = asMap(styleKey ? map[styleKey] : undefined);
  if (!style) style = {};
  writeInk(style, "swara", swara);
  writeInk(style, "lyric", lyric);
  const useKey = styleKey ?? "style";
  if (Object.keys(style).length === 0) {
    if (styleKey) delete map[styleKey];
    return;
  }
  map[useKey] = style;
}

function writeInk(style: YamlMap, name: string, ink: InkStyle): void {
  const key = findKey(style, name) ?? name;
  const cur = style[key];
  const node: YamlMap = isMap(cur) ? cur : {};
  setString(node, "color", ink.color);
  setString(node, "size", ink.size);
  setString(node, "font", ink.font);
  if (Object.keys(node).length === 0) delete style[key];
  else style[key] = node;
}

function setString(map: YamlMap, key: string, value: string): void {
  const existing = findKey(map, key);
  const trimmed = value.trim();
  if (trimmed === "") {
    if (existing) delete map[existing];
    return;
  }
  map[existing ?? key] = trimmed;
}

function styleOverrides(
  actual: Banner,
  defaults: { bold: boolean; italic: boolean; align: string; size: string },
): YamlMap | null {
  const out: YamlMap = {};
  const size = actual.sizeExplicit ? actual.size : "12";
  if (actual.bold !== defaults.bold) out.bold = actual.bold ? "true" : "false";
  if (actual.italic !== defaults.italic) out.italic = actual.italic ? "true" : "false";
  if (actual.align !== defaults.align) out.align = actual.align;
  if (size !== defaults.size) out.size = size;
  if (actual.color) out.color = actual.color;
  if (actual.font) out.font = actual.font;
  return Object.keys(out).length > 0 ? out : null;
}

const KEY_ORDER = [
  "title",
  "composer",
  "language",
  "raga",
  "ragam",
  "raagam",
  "ragadisplay",
  "ragamdisplay",
  "raagamdisplay",
  "melakarta",
  "tala",
  "talam",
  "taladisplay",
  "talamdisplay",
  "speed",
  "defaultspeed",
  "speedmarks",
  "phraseends",
  "cyclesperrow",
  "rowspacing",
  "cellspacing",
  "orientation",
  "layout",
  "style",
];

function serializeYamlMap(map: YamlMap): string[] {
  const lines: string[] = [];
  for (const key of orderedKeys(map)) {
    const val = map[key];
    if (val === undefined) continue;
    if (typeof val === "string") lines.push(`${key}: ${formatScalar(val)}`);
    else lines.push(...serializeNode(key, val, 0));
  }
  return lines;
}

function serializeNode(key: string, map: YamlMap, indent: number): string[] {
  const pad = " ".repeat(indent);
  const values = Object.values(map);
  const allScalar = values.every((v) => typeof v === "string");
  if (allScalar && key !== "layout" && key !== "style") {
    const inner = Object.entries(map)
      .map(([k, v]) => `${k}: ${formatScalar(v as string, true)}`)
      .join(", ");
    const line = `${pad}${key}: { ${inner} }`;
    if (line.length <= 110) return [line];
  }
  const lines = [`${pad}${key}:`];
  for (const [k, v] of Object.entries(map)) {
    if (typeof v === "string") lines.push(`${pad}  ${k}: ${formatScalar(v)}`);
    else lines.push(...serializeNode(k, v, indent + 2));
  }
  return lines;
}

function orderedKeys(map: YamlMap): string[] {
  return Object.keys(map).sort((a, b) => {
    const ra = KEY_ORDER.indexOf(a.toLowerCase());
    const rb = KEY_ORDER.indexOf(b.toLowerCase());
    return (ra === -1 ? 1000 : ra) - (rb === -1 ? 1000 : rb);
  });
}

function formatScalar(s: string, flow = false): string {
  if (s === "") return '""';
  if (/^(true|false|null)$/i.test(s) || /^-?[0-9]+(\.[0-9]+)?$/.test(s)) return s;
  const needsQuote = flow
    ? /[\s,:#{}[\]"'`]/.test(s)
    : /[#:{}[\]"'`]/.test(s) || /^\s|\s$/.test(s);
  if (!needsQuote) return s;
  return `"${s.replace(/"/g, "'")}"`;
}

function parseHeadingLine(line: string, lineIndex: number): Banner | null {
  const m = HEADING_RE.exec(line);
  if (!m) return null;
  const banner: Banner = {
    lineIndex,
    text: m[1] ?? "",
    bold: false,
    italic: false,
    tight: false,
    align: "left",
    size: "",
    sizeExplicit: false,
    color: "",
    font: "",
  };
  const split = (m[2] ?? "").split(",");
  for (let k = 1; k < split.length; k++) {
    const p = split[k]!.trim();
    if (p === "") continue;
    if (/^[1-9][0-9]*$/.test(p)) {
      banner.size = p;
      banner.sizeExplicit = true;
      continue;
    }
    const sl = p.toLowerCase();
    if (sl === "bold") banner.bold = true;
    else if (sl === "italic") banner.italic = true;
    else if (sl === "tight") banner.tight = true;
    else if (sl === "left" || sl === "right" || sl === "center") banner.align = sl;
    else if (/^rgb\s*\(/i.test(p) || NAMED_COLORS.has(sl) || /^#[0-9a-f]{6}$/i.test(p)) banner.color = p;
    else if (LANGS.has(sl.split(":")[0]!)) continue;
    else if (banner.font === "") banner.font = p;
  }
  return banner;
}

function isSectionLabel(h: Banner): boolean {
  const t = h.text.trim();
  if (SECTION_WORD.test(t)) return true;
  return h.align !== "center" && /:\s*$/.test(t);
}

function parsePrefs(val: string): InkStyle {
  const ink = emptyInk();
  for (const raw of val.split(",")) {
    const s = raw.trim();
    if (s === "") continue;
    if (/^[1-9][0-9]*$/.test(s)) ink.size = s;
    else if (s.toLowerCase() === "bold") continue;
    else if (/^rgb\s*\(/i.test(s) || NAMED_COLORS.has(s.toLowerCase()) || /^#[0-9a-f]{6}$/i.test(s)) ink.color = s;
    else if (ink.font === "") ink.font = s;
  }
  return ink;
}

function inkSet(ink: InkStyle): boolean {
  return ink.color !== "" || ink.size !== "" || ink.font !== "";
}

function headingText(v: YamlValue | undefined): string {
  if (typeof v === "string") return v;
  if (isMap(v)) {
    const t = lookup(v, "text");
    return typeof t === "string" ? t : "";
  }
  return "";
}

function readInk(style: YamlMap, name: string): InkStyle {
  const node = asMap(lookup(style, name));
  if (!node) return emptyInk();
  return {
    color: scalar(node, "color") ?? "",
    size: scalar(node, "size") ?? "",
    font: scalar(node, "font") ?? "",
  };
}

function scalar(map: YamlMap, ...keys: string[]): string | null {
  const v = lookup(map, ...keys);
  return typeof v === "string" ? v : null;
}

function lookup(map: YamlMap, ...keys: string[]): YamlValue | undefined {
  const key = findKey(map, ...keys);
  return key ? map[key] : undefined;
}

function findKey(map: YamlMap, ...keys: string[]): string | null {
  const want = new Set(keys.map((k) => k.toLowerCase()));
  for (const k of Object.keys(map)) {
    if (want.has(k.toLowerCase())) return k;
  }
  return null;
}

function asMap(v: YamlValue | undefined): YamlMap | null {
  return isMap(v) ? v : null;
}

function isMap(v: YamlValue | undefined): v is YamlMap {
  return typeof v === "object" && v !== null;
}

function stripLines(text: string, drop: Set<number>): string {
  const lines = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  return lines.filter((_, i) => !drop.has(i)).join("\n");
}
