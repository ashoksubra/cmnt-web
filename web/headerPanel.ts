/**
 * Score header form. Reads the open song into the fields and writes a YAML
 * header back when the user edits one. The source editor stays the file.
 */

import { MELAKARTA_NAMES } from "@cmnt/core/Ragas";
import { applyScoreHeader, readScoreHeader, type InkStyle, type ScoreHeader } from "@cmnt/core/ScoreHeader";
import { TALA_NAMES } from "@cmnt/core/Talas";

const OPEN_KEY = "cmnt.headerPanelOpen";

const LANGUAGES = ["English", "Tamil", "Telugu", "Kannada", "Sanskrit"] as const;

const SIZES = ["10", "11", "12", "13", "14", "16", "18", "20", "24"] as const;

const FONTS = [
  "Georgia",
  "Times New Roman",
  "Noto Serif Tamil",
  "Noto Sans",
  "Noto Sans Tamil",
  "Noto Sans Telugu",
  "Noto Sans Kannada",
  "Noto Sans Devanagari",
] as const;

const SWATCHES: { color: string; hex: string; label: string }[] = [
  { color: "", hex: "", label: "School color" },
  { color: "black", hex: "#111827", label: "Black" },
  { color: "blue", hex: "#1d4ed8", label: "Blue" },
  { color: "red", hex: "#b91c1c", label: "Red" },
  { color: "green", hex: "#15803d", label: "Green" },
  { color: "brown", hex: "#7c4a1e", label: "Brown" },
  { color: "purple", hex: "#6d28d9", label: "Purple" },
  { color: "gray", hex: "#4b5563", label: "Gray" },
];

const NAMED_HEX: Record<string, string> = Object.fromEntries(
  SWATCHES.filter((s) => s.color !== "").map((s) => [s.color, s.hex]),
);

export type HeaderPanelController = {
  /** Refresh fields from the editor, unless the user is still in the panel. */
  sync: () => void;
};

export function mountHeaderPanel(opts: {
  getSource: () => string;
  /** Replace the editor text. The caller re-renders; this does not. */
  setSource: (text: string) => void;
  /** Panel open/closed changed. Used to yield room to the source tip. */
  onToggle?: () => void;
}): HeaderPanelController {
  const panel = document.querySelector<HTMLElement>("#header-panel")!;
  const body = document.querySelector<HTMLElement>("#header-panel-body")!;
  const toggle = document.querySelector<HTMLButtonElement>("#header-panel-toggle")!;
  const title = document.querySelector<HTMLInputElement>("#hdr-title")!;
  const composer = document.querySelector<HTMLInputElement>("#hdr-composer")!;
  const raga = document.querySelector<HTMLInputElement>("#hdr-raga")!;
  const ragaList = document.querySelector<HTMLDataListElement>("#hdr-raga-list")!;
  const tala = document.querySelector<HTMLSelectElement>("#hdr-tala")!;
  const language = document.querySelector<HTMLSelectElement>("#hdr-language")!;
  const speed = document.querySelector<HTMLSelectElement>("#hdr-speed")!;
  const swaraColor = document.querySelector<HTMLElement>("#hdr-swara-color")!;
  const lyricColor = document.querySelector<HTMLElement>("#hdr-lyric-color")!;
  const swaraSize = document.querySelector<HTMLSelectElement>("#hdr-swara-size")!;
  const lyricSize = document.querySelector<HTMLSelectElement>("#hdr-lyric-size")!;
  const swaraFont = document.querySelector<HTMLSelectElement>("#hdr-swara-font")!;
  const lyricFont = document.querySelector<HTMLSelectElement>("#hdr-lyric-font")!;

  fillRagaList(ragaList);
  buildSwatches(swaraColor, "Note");
  buildSwatches(lyricColor, "Lyric");
  fillChoice(speed, [
    ["", "Default"],
    ["0", "0 · 1st"],
    ["1", "1 · 2nd"],
    ["2", "2 · 3rd"],
  ]);
  fillChoice(swaraSize, sizeChoices());
  fillChoice(lyricSize, sizeChoices());
  fillChoice(swaraFont, fontChoices());
  fillChoice(lyricFont, fontChoices());

  let timer: ReturnType<typeof setTimeout> | undefined;
  let syncedFrom = "";

  function panelFocused(): boolean {
    return panel.contains(document.activeElement);
  }

  function commit(): void {
    if (timer != null) {
      clearTimeout(timer);
      timer = undefined;
    }
    const next = readForm();
    const written = applyScoreHeader(opts.getSource(), next);
    if (written === opts.getSource()) return;
    syncedFrom = written;
    opts.setSource(written);
  }

  function schedule(): void {
    if (timer != null) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      commit();
    }, 180);
  }

  function sync(force = false): void {
    if (!force && panelFocused()) return;
    const src = opts.getSource();
    if (!force && src === syncedFrom) return;
    syncedFrom = src;
    fillForm(readScoreHeader(src));
  }

  function fillForm(header: ScoreHeader): void {
    setText(title, header.title);
    setText(composer, header.composer);
    setText(raga, header.raga);
    fillTala(tala, header.tala);
    fillLanguage(language, header.language);
    ensureValue(speed, header.speed, header.speed === "" ? "Default" : header.speed);
    speed.value = header.speed;
    paintInk(swaraColor, swaraSize, swaraFont, header.swara);
    paintInk(lyricColor, lyricSize, lyricFont, header.lyric);
  }

  function readForm(): ScoreHeader {
    return {
      title: title.value.trim(),
      composer: composer.value.trim(),
      raga: raga.value.trim(),
      tala: tala.value.trim(),
      language: language.value.trim(),
      speed: speed.value.trim(),
      swara: readInk(swaraColor, swaraSize, swaraFont),
      lyric: readInk(lyricColor, lyricSize, lyricFont),
    };
  }

  for (const input of [title, composer, raga]) {
    input.addEventListener("input", schedule);
    input.addEventListener("change", commit);
  }
  for (const select of [tala, language, speed, swaraSize, lyricSize, swaraFont, lyricFont]) {
    select.addEventListener("change", commit);
  }
  for (const group of [swaraColor, lyricColor]) {
    group.addEventListener("click", (ev) => {
      const button = (ev.target as HTMLElement).closest<HTMLButtonElement>("button.swatch");
      if (!button || !group.contains(button)) return;
      selectSwatch(group, button.dataset.color ?? "");
      commit();
    });
    group.querySelector<HTMLInputElement>('input[type="color"]')!.addEventListener("input", () => {
      markCustom(group);
      schedule();
    });
  }

  panel.addEventListener("focusout", () => {
    window.setTimeout(() => {
      if (panelFocused()) return;
      if (timer != null) commit();
      else sync(true);
    }, 0);
  });

  const open = readOpen();
  panel.classList.toggle("collapsed", !open);
  body.hidden = !open;
  toggle.setAttribute("aria-expanded", open ? "true" : "false");
  toggle.textContent = open ? "Hide" : "Show";
  toggle.addEventListener("click", () => {
    const next = panel.classList.contains("collapsed");
    panel.classList.toggle("collapsed", !next);
    body.hidden = !next;
    toggle.setAttribute("aria-expanded", next ? "true" : "false");
    toggle.textContent = next ? "Hide" : "Show";
    try {
      localStorage.setItem(OPEN_KEY, next ? "1" : "0");
    } catch {
      /* private mode */
    }
    opts.onToggle?.();
  });

  return { sync: () => sync(false) };
}

function readOpen(): boolean {
  try {
    return localStorage.getItem(OPEN_KEY) !== "0";
  } catch {
    return true;
  }
}

function setText(input: HTMLInputElement, value: string): void {
  if (document.activeElement === input) return;
  if (input.value !== value) input.value = value;
}

function fillRagaList(list: HTMLDataListElement): void {
  list.innerHTML = "";
  for (const name of MELAKARTA_NAMES) {
    if (name == null || name === "") continue;
    const opt = document.createElement("option");
    opt.value = name;
    list.appendChild(opt);
  }
}

function fillTala(select: HTMLSelectElement, raw: string): void {
  if (document.activeElement === select) return;
  const options: [string, string][] = [["", "—"]];
  const known = TALA_NAMES.find((n) => n.toLowerCase() === raw.toLowerCase());
  if (raw !== "" && known !== raw) options.push([raw, raw]);
  for (const name of TALA_NAMES) options.push([name, name]);
  replaceOptions(select, options);
  select.value = raw;
}

function fillLanguage(select: HTMLSelectElement, raw: string): void {
  if (document.activeElement === select) return;
  const options: [string, string][] = [["", "—"]];
  const base = raw.split(":")[0] ?? "";
  const known = LANGUAGES.find((l) => l.toLowerCase() === base.toLowerCase());
  const canonical = known != null && !raw.includes(":") ? known : null;
  if (raw !== "" && canonical == null) options.push([raw, raw]);
  for (const name of LANGUAGES) options.push([name, name]);
  replaceOptions(select, options);
  select.value = canonical ?? raw;
}

function sizeChoices(): [string, string][] {
  return [["", "Auto"], ...SIZES.map((n): [string, string] => [n, n])];
}

function fontChoices(): [string, string][] {
  return [["", "School"], ...FONTS.map((n): [string, string] => [n, n])];
}

function fillChoice(select: HTMLSelectElement, options: [string, string][]): void {
  replaceOptions(select, options);
}

function ensureValue(select: HTMLSelectElement, value: string, label: string): void {
  if (value === "" || [...select.options].some((o) => o.value === value)) return;
  const opt = document.createElement("option");
  opt.value = value;
  opt.textContent = label;
  select.appendChild(opt);
}

function replaceOptions(select: HTMLSelectElement, options: [string, string][]): void {
  select.innerHTML = "";
  for (const [value, label] of options) {
    const opt = document.createElement("option");
    opt.value = value;
    opt.textContent = label;
    select.appendChild(opt);
  }
}

function buildSwatches(group: HTMLElement, kind: string): void {
  group.innerHTML = "";
  for (const sw of SWATCHES) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = sw.color === "" ? "swatch swatch-default" : "swatch";
    button.dataset.color = sw.color;
    button.title = sw.label;
    button.setAttribute("aria-label", `${kind} ${sw.label}`);
    button.setAttribute("aria-pressed", sw.color === "" ? "true" : "false");
    if (sw.hex) button.style.setProperty("--swatch", sw.hex);
    group.appendChild(button);
  }
  const custom = document.createElement("label");
  custom.className = "swatch swatch-custom";
  custom.title = "Custom color";
  const input = document.createElement("input");
  input.type = "color";
  input.value = "#1d4ed8";
  input.setAttribute("aria-label", `Custom ${kind.toLowerCase()} color`);
  custom.appendChild(input);
  group.appendChild(custom);
}

function paintInk(group: HTMLElement, size: HTMLSelectElement, font: HTMLSelectElement, ink: InkStyle): void {
  selectSwatch(group, ink.color);
  if (document.activeElement !== size) {
    ensureValue(size, ink.size, ink.size);
    size.value = ink.size;
  }
  if (document.activeElement !== font) {
    ensureValue(font, ink.font, ink.font);
    font.value = ink.font;
  }
}

function readInk(group: HTMLElement, size: HTMLSelectElement, font: HTMLSelectElement): InkStyle {
  return {
    color: currentColor(group),
    size: size.value.trim(),
    font: font.value.trim(),
  };
}

function currentColor(group: HTMLElement): string {
  const custom = group.querySelector<HTMLElement>(".swatch-custom");
  if (custom?.classList.contains("is-selected")) {
    return group.querySelector<HTMLInputElement>('input[type="color"]')!.value.toLowerCase();
  }
  const pressed = group.querySelector<HTMLButtonElement>('button.swatch[aria-pressed="true"]');
  return pressed?.dataset.color ?? "";
}

function selectSwatch(group: HTMLElement, color: string): void {
  const wanted = color.toLowerCase() === "grey" ? "gray" : color.toLowerCase();
  let matched = false;
  for (const button of group.querySelectorAll<HTMLButtonElement>("button.swatch")) {
    const on = (button.dataset.color ?? "").toLowerCase() === wanted;
    button.setAttribute("aria-pressed", on ? "true" : "false");
    if (on) matched = true;
  }
  const custom = group.querySelector<HTMLElement>(".swatch-custom")!;
  const input = group.querySelector<HTMLInputElement>('input[type="color"]')!;
  if (!matched && color.trim() !== "") {
    const hex = toHex(color);
    if (hex) input.value = hex;
    custom.classList.add("is-selected");
    return;
  }
  custom.classList.remove("is-selected");
  const named = NAMED_HEX[wanted];
  if (named) input.value = named;
}

function markCustom(group: HTMLElement): void {
  for (const button of group.querySelectorAll<HTMLButtonElement>("button.swatch")) {
    button.setAttribute("aria-pressed", "false");
  }
  group.querySelector<HTMLElement>(".swatch-custom")!.classList.add("is-selected");
}

function toHex(color: string): string | null {
  const named = NAMED_HEX[color.toLowerCase()] ?? (color.toLowerCase() === "grey" ? NAMED_HEX.gray : undefined);
  if (named) return named;
  if (/^#[0-9a-f]{6}$/i.test(color)) return color.toLowerCase();
  return null;
}
