/**
 * Score header form. Reads the open song into the fields and writes a YAML
 * header back when the user edits one. The source editor stays the file.
 * An approved arohana/avarohana is kept in the raga catalogue.
 */

import {
  applyCorrection,
  melakartaName,
  MELAKARTA_NAMES,
  previewAroAva,
  parseAnyaExceptions,
  removeRaga,
  renameRaga,
  scaleForName,
  searchRagas,
  type RagaHit,
  type ScaleApproval,
} from "@cmnt/core/Ragas";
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

const COLORS: { value: string; label: string; hex?: string }[] = [
  { value: "", label: "School" },
  { value: "black", label: "Black", hex: "#111827" },
  { value: "blue", label: "Blue", hex: "#1d4ed8" },
  { value: "red", label: "Red", hex: "#b91c1c" },
  { value: "green", label: "Green", hex: "#15803d" },
  { value: "brown", label: "Brown", hex: "#7c4a1e" },
  { value: "purple", label: "Purple", hex: "#6d28d9" },
  { value: "gray", label: "Gray", hex: "#4b5563" },
  { value: "orange", label: "Orange", hex: "#c2410c" },
  { value: "yellow", label: "Yellow", hex: "#a16207" },
  { value: "cyan", label: "Cyan", hex: "#0e7490" },
  { value: "magenta", label: "Magenta", hex: "#a21caf" },
  { value: "white", label: "White", hex: "#ffffff" },
  { value: "custom", label: "Custom…" },
];

const NAMED_HEX: Record<string, string> = Object.fromEntries(
  COLORS.filter((c) => c.hex).map((c) => [c.value, c.hex!]),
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
  /** A raga was added or saved, including a rename. */
  onScaleApproved?: (info: {
    name: string;
    filed: boolean;
    removed: boolean;
    melakarta: number;
    action: "add" | "save";
    previousName?: string;
  }) => void;
  onRagaDeleted?: (info: { name: string; filed: boolean }) => void;
  onScaleError?: (message: string) => void;
}): HeaderPanelController {
  const panel = document.querySelector<HTMLElement>("#header-panel")!;
  const body = document.querySelector<HTMLElement>("#header-panel-body")!;
  const toggle = document.querySelector<HTMLButtonElement>("#header-panel-toggle")!;
  const title = document.querySelector<HTMLInputElement>("#hdr-title")!;
  const composer = document.querySelector<HTMLInputElement>("#hdr-composer")!;
  const raga = document.querySelector<HTMLInputElement>("#hdr-raga")!;
  const ragaMenu = document.querySelector<HTMLElement>("#hdr-raga-menu")!;
  const tala = document.querySelector<HTMLSelectElement>("#hdr-tala")!;
  const language = document.querySelector<HTMLSelectElement>("#hdr-language")!;
  const speed = document.querySelector<HTMLSelectElement>("#hdr-speed")!;
  const swaraColor = document.querySelector<HTMLSelectElement>("#hdr-swara-color")!;
  const lyricColor = document.querySelector<HTMLSelectElement>("#hdr-lyric-color")!;
  const swaraCustom = document.querySelector<HTMLInputElement>("#hdr-swara-custom")!;
  const lyricCustom = document.querySelector<HTMLInputElement>("#hdr-lyric-custom")!;
  const swaraSize = document.querySelector<HTMLSelectElement>("#hdr-swara-size")!;
  const lyricSize = document.querySelector<HTMLSelectElement>("#hdr-lyric-size")!;
  const swaraFont = document.querySelector<HTMLSelectElement>("#hdr-swara-font")!;
  const lyricFont = document.querySelector<HTMLSelectElement>("#hdr-lyric-font")!;
  const scaleMeta = document.querySelector<HTMLElement>("#hdr-scale-meta")!;
  const aro = document.querySelector<HTMLInputElement>("#hdr-aro")!;
  const ava = document.querySelector<HTMLInputElement>("#hdr-ava")!;
  const anya = document.querySelector<HTMLInputElement>("#hdr-anya")!;
  const display = document.querySelector<HTMLInputElement>("#hdr-display")!;
  const addBtn = document.querySelector<HTMLButtonElement>("#hdr-add-raga")!;
  const saveBtn = document.querySelector<HTMLButtonElement>("#hdr-save-raga")!;
  const deleteBtn = document.querySelector<HTMLButtonElement>("#hdr-delete-raga")!;
  const melField = document.querySelector<HTMLElement>("#hdr-scale-mel-field")!;
  const melSelect = document.querySelector<HTMLSelectElement>("#hdr-scale-mel")!;
  const preview = document.querySelector<HTMLElement>("#hdr-scale-preview")!;

  fillColors(swaraColor);
  fillColors(lyricColor);
  fillMelakarta(melSelect);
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
  let scaleDirty = false;
  let menuIndex = -1;
  /** Catalogue identity last copied into the melakarta menu. */
  let boundScale = "";
  /** Catalogue name loaded into the form. Save renames this when the text changes. */
  let editingName = "";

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
    scaleDirty = false;
    boundScale = "";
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
    paintInk(swaraColor, swaraCustom, swaraSize, swaraFont, header.swara);
    paintInk(lyricColor, lyricCustom, lyricSize, lyricFont, header.lyric);
    const known = scaleForName(header.raga);
    editingName = known ? header.raga.trim() : "";
    showScale(header.raga, header.melakarta);
  }

  function readForm(): ScoreHeader {
    return {
      title: title.value.trim(),
      composer: composer.value.trim(),
      raga: raga.value.trim(),
      melakarta: headerMelakarta(),
      tala: tala.value.trim(),
      language: language.value.trim(),
      speed: speed.value.trim(),
      swara: readInk(swaraColor, swaraCustom, swaraSize, swaraFont),
      lyric: readInk(lyricColor, lyricCustom, lyricSize, lyricFont),
    };
  }

  function scaleIdentity(name: string): string {
    const trimmed = name.trim();
    if (trimmed === "") return "";
    const scale = scaleForName(trimmed);
    if (scale == null) return "unknown";
    return `${scale.kind}:${scale.name.toLowerCase()}:${scale.melakarta}`;
  }

  function chosenMelakarta(): number {
    const locked = scaleForName(raga.value);
    if (locked?.kind === "MELAKARTA") return locked.melakarta;
    const n = Number(melSelect.value);
    return Number.isInteger(n) && n >= 1 && n <= 72 ? n : 0;
  }

  /** Written into the score only when it differs from the catalogue parent. */
  function headerMelakarta(): string {
    const name = raga.value.trim();
    if (name === "" || melField.hidden) return "";
    const chosen = chosenMelakarta();
    if (chosen < 1) return "";
    const scale = scaleForName(name);
    if (scale?.kind === "MELAKARTA") return "";
    if (scale != null && scale.melakarta === chosen) return "";
    return String(chosen);
  }

  function showScale(name: string, explicitMel?: string): void {
    const trimmed = name.trim();
    const ident = scaleIdentity(trimmed);
    const identChanged = ident !== boundScale;
    if (identChanged) boundScale = ident;
    if (trimmed === "") {
      editingName = "";
      scaleMeta.textContent = "Type a raga name to see its ārohaṇam and avarohaṇam.";
      setText(aro, "");
      setText(ava, "");
      setText(anya, "");
      setText(display, "");
      melField.hidden = true;
      melSelect.disabled = false;
      melSelect.value = "";
      preview.textContent = "";
      updateActions();
      return;
    }
    const scale = scaleForName(trimmed);
    const renaming =
      scale == null &&
      editingName !== "" &&
      editingName.toLowerCase().replace(/[^a-z]/g, "") !== trimmed.toLowerCase().replace(/[^a-z]/g, "");
    melField.hidden = false;
    const explicit = explicitMel != null && /^[1-9][0-9]?$/.test(explicitMel.trim()) ? explicitMel.trim() : "";
    if (scale?.kind === "MELAKARTA") {
      melSelect.disabled = true;
      if (identChanged) melSelect.value = String(scale.melakarta);
    } else {
      melSelect.disabled = false;
      if (identChanged && !renaming) {
        melSelect.value = explicit !== "" ? explicit : scale ? String(scale.melakarta) : "";
      }
    }
    if (identChanged && scale) {
      if (document.activeElement !== aro) aro.value = scale.aro;
      if (document.activeElement !== ava) ava.value = scale.ava;
      if (document.activeElement !== anya) anya.value = scale.exceptions;
      if (document.activeElement !== display) display.value = scale.display;
    } else if (identChanged && !renaming) {
      if (document.activeElement !== anya) anya.value = "";
      if (document.activeElement !== display) display.value = "";
    }
    const mel = chosenMelakarta();
    const parent = melakartaName(mel);
    if (scale?.kind === "MELAKARTA") {
      scaleMeta.textContent = `Mēḷakarta ${mel} · ${parent ?? scale.name}`;
    } else if (parent == null) {
      scaleMeta.textContent = "Choose the mēḷakarta. Its number is shown beside the raga, and its variants set R₁, R₂, and the rest.";
    } else if (scale == null && renaming && parent != null) {
      scaleMeta.textContent = `Renaming “${editingName}”. Save keeps it under mēḷakarta ${mel} ${parent}.`;
    } else if (scale == null) {
      scaleMeta.textContent = `New raga. Add files it under mēḷakarta ${mel} ${parent}.`;
    } else {
      const kind = scale.kind === "DWIJA" ? "Dwi-madhyama" : "Janya";
      scaleMeta.textContent = `${kind} · mēḷakarta ${mel} ${parent}`;
    }
    refreshPreview();
    updateActions();
  }

  function updateActions(): void {
    const name = raga.value.trim();
    const scale = name === "" ? null : scaleForName(name);
    const renaming =
      scale == null &&
      editingName !== "" &&
      name !== "" &&
      editingName.toLowerCase().replace(/[^a-z]/g, "") !== name.toLowerCase().replace(/[^a-z]/g, "");
    addBtn.disabled = name === "" || scale != null || renaming;
    saveBtn.disabled = name === "" || (scale == null && editingName === "");
    const target = editingName !== "" ? editingName : scale != null && scale.kind !== "MELAKARTA" ? name : "";
    deleteBtn.disabled = target === "" || scaleForName(target)?.kind === "MELAKARTA";
  }

  function notesForSave(): { aro: string; ava: string } {
    if (aro.value.trim() !== "" && ava.value.trim() !== "") return { aro: aro.value, ava: ava.value };
    const scale = scaleForName(editingName || raga.value);
    if (scale != null && aro.value.trim() === "" && ava.value.trim() === "") return { aro: scale.aro, ava: scale.ava };
    return { aro: "S R G M P D N S", ava: "S N D P M G R S" };
  }

  function refreshPreview(): void {
    const mel = chosenMelakarta();
    if (mel === 0) {
      preview.textContent = aro.value.trim() || ava.value.trim() ? "Choose a mēḷakarta to place the note variants." : "";
      return;
    }
    try {
      parseAnyaExceptions(anya.value);
    } catch (err) {
      preview.textContent = err instanceof Error ? err.message : String(err);
      return;
    }
    const line = previewAroAva(mel, aro.value, ava.value, anya.value);
    preview.textContent = line ?? "";
  }

  function closeMenu(): void {
    ragaMenu.hidden = true;
    ragaMenu.innerHTML = "";
    raga.setAttribute("aria-expanded", "false");
    raga.removeAttribute("aria-activedescendant");
    menuIndex = -1;
  }

  function placeMenu(): void {
    const rect = raga.getBoundingClientRect();
    ragaMenu.style.left = `${rect.left}px`;
    ragaMenu.style.top = `${rect.bottom + 4}px`;
    ragaMenu.style.width = `${Math.min(Math.max(rect.width, 320), window.innerWidth - 16)}px`;
  }

  function setMenuActive(index: number): void {
    const items = [...ragaMenu.querySelectorAll<HTMLElement>('[role="option"]')];
    if (items.length === 0) return;
    menuIndex = (index + items.length) % items.length;
    items.forEach((item, i) => {
      const on = i === menuIndex;
      item.setAttribute("aria-selected", on ? "true" : "false");
      if (on) {
        raga.setAttribute("aria-activedescendant", item.id);
        item.scrollIntoView({ block: "nearest" });
      }
    });
  }

  function openMenu(hits: RagaHit[]): void {
    ragaMenu.innerHTML = "";
    if (hits.length === 0) {
      closeMenu();
      return;
    }
    hits.forEach((hit, i) => {
      const li = document.createElement("li");
      li.id = `hdr-raga-opt-${i}`;
      li.setAttribute("role", "option");
      li.dataset.name = hit.name;
      const label = document.createElement("span");
      label.className = "raga-hit-name";
      label.textContent = hit.name;
      const meta = document.createElement("span");
      meta.className = "raga-hit-meta";
      const parent = melakartaName(hit.melakarta) ?? String(hit.melakarta);
      const kind = hit.kind === "MELAKARTA" ? "Mēḷakarta" : hit.kind === "DWIJA" ? "Dwi-madhyama" : "Janya";
      meta.textContent = hit.kind === "MELAKARTA" ? `${kind} ${hit.melakarta}` : `${kind} · ${parent}`;
      li.append(label, meta);
      li.addEventListener("mousedown", (ev) => {
        ev.preventDefault();
        chooseRaga(hit.name);
      });
      ragaMenu.appendChild(li);
    });
    ragaMenu.hidden = false;
    raga.setAttribute("aria-expanded", "true");
    placeMenu();
    setMenuActive(0);
  }

  function chooseRaga(name: string): void {
    raga.value = name;
    editingName = name;
    closeMenu();
    scaleDirty = false;
    showScale(name);
    commit();
  }

  function typedHits(): void {
    const q = raga.value.trim();
    if (q === "") {
      closeMenu();
      showScale("");
      return;
    }
    const hits = searchRagas(q, 8);
    openMenu(hits);
    if (scaleForName(q) != null) editingName = q;
    if (scaleDirty) return;
    if (scaleForName(q) != null || hits.length === 0) showScale(q);
  }

  function requireParent(): number | null {
    const known = scaleForName(raga.value);
    const mel = known?.kind === "MELAKARTA" ? known.melakarta : chosenMelakarta();
    if (mel < 1 || mel > 72) {
      opts.onScaleError?.("Choose the mēḷakarta this raga is derived from.");
      return null;
    }
    return mel;
  }

  async function addRaga(): Promise<void> {
    const name = raga.value.trim();
    if (name === "") {
      opts.onScaleError?.("Type a raga name first.");
      return;
    }
    if (scaleForName(name) != null) {
      opts.onScaleError?.(`“${name}” is already in the catalogue. Save changes it, or Delete removes it.`);
      return;
    }
    const mel = requireParent();
    if (mel == null) return;
    const notes = notesForSave();
    if (aro.value.trim() === "") aro.value = notes.aro;
    if (ava.value.trim() === "") ava.value = notes.ava;
    commit();
    let result: ScaleApproval;
    try {
      result = applyCorrection(name, mel, notes.aro, notes.ava, false, anya.value, display.value);
    } catch (err) {
      opts.onScaleError?.(err instanceof Error ? err.message : String(err));
      return;
    }
    editingName = result.name;
    scaleDirty = false;
    boundScale = "";
    showScale(name);
    const filed = await registerCorrection(result);
    opts.onScaleApproved?.({
      name: result.name,
      filed,
      removed: result.removed,
      melakarta: result.melakarta,
      action: "add",
    });
  }

  async function saveRaga(): Promise<void> {
    const name = raga.value.trim();
    if (name === "") {
      opts.onScaleError?.("Type a raga name first.");
      return;
    }
    const mel = requireParent();
    if (mel == null) return;
    const known = scaleForName(name);
    const notes = notesForSave();
    const renaming =
      editingName !== "" &&
      known?.kind !== "MELAKARTA" &&
      editingName.toLowerCase().replace(/[^a-z]/g, "") !== name.toLowerCase().replace(/[^a-z]/g, "");
    commit();
    let result: ScaleApproval;
    let previousName: string | undefined;
    try {
      if (renaming) {
        const renamed = renameRaga(
          editingName,
          name,
          mel,
          notes.aro,
          notes.ava,
          known?.dwija ?? false,
          anya.value,
          display.value,
        );
        result = renamed.saved;
        previousName = renamed.removed ?? undefined;
        if (renamed.removed) await registerRemoval(renamed.removed, renamed.bundled);
      } else {
        result = applyCorrection(name, mel, notes.aro, notes.ava, known?.dwija ?? false, anya.value, display.value);
      }
    } catch (err) {
      opts.onScaleError?.(err instanceof Error ? err.message : String(err));
      return;
    }
    editingName = result.name;
    scaleDirty = false;
    boundScale = "";
    showScale(name);
    const filed = await registerCorrection(result);
    opts.onScaleApproved?.({
      name: result.name,
      filed,
      removed: result.removed,
      melakarta: result.melakarta,
      action: "save",
      previousName,
    });
  }

  async function deleteRaga(): Promise<void> {
    const target = (editingName || raga.value).trim();
    if (target === "") {
      opts.onScaleError?.("Type a raga name first.");
      return;
    }
    if (scaleForName(target)?.kind === "MELAKARTA") {
      opts.onScaleError?.("A mēḷakarta is one of the 72. It can't be deleted.");
      return;
    }
    if (!window.confirm(`Delete “${target}” and its mēḷakarta from the raga list?`)) return;
    let removed: { name: string; melakarta: number };
    try {
      removed = removeRaga(target);
    } catch (err) {
      opts.onScaleError?.(err instanceof Error ? err.message : String(err));
      return;
    }
    editingName = "";
    raga.value = "";
    aro.value = "";
    ava.value = "";
    melSelect.value = "";
    boundScale = "";
    showScale("");
    commit();
    const filed = await registerRemoval(removed.name, removed.bundled);
    opts.onRagaDeleted?.({ name: removed.name, filed });
  }

  for (const input of [title, composer]) {
    input.addEventListener("input", schedule);
    input.addEventListener("change", commit);
  }
  raga.addEventListener("input", () => {
    typedHits();
  });
  raga.addEventListener("change", () => {
    if (!scaleDirty) showScale(raga.value);
    commit();
  });
  raga.addEventListener("keydown", (ev) => {
    if (ragaMenu.hidden) {
      if (ev.key === "ArrowDown") {
        openMenu(searchRagas(raga.value.trim(), 8));
        ev.preventDefault();
      }
      return;
    }
    if (ev.key === "ArrowDown") {
      setMenuActive(menuIndex + 1);
      ev.preventDefault();
    } else if (ev.key === "ArrowUp") {
      setMenuActive(menuIndex - 1);
      ev.preventDefault();
    } else if (ev.key === "Enter") {
      const picked = ragaMenu.querySelector<HTMLElement>('[aria-selected="true"]')?.dataset.name;
      if (picked) {
        chooseRaga(picked);
        ev.preventDefault();
      }
    } else if (ev.key === "Escape") {
      closeMenu();
      ev.preventDefault();
    }
  });
  raga.addEventListener("blur", () => {
    window.setTimeout(() => closeMenu(), 0);
  });
  document.addEventListener(
    "scroll",
    () => {
      if (!ragaMenu.hidden) placeMenu();
    },
    true,
  );
  window.addEventListener("resize", () => {
    if (!ragaMenu.hidden) placeMenu();
  });

  for (const select of [tala, language, speed, swaraSize, lyricSize, swaraFont, lyricFont, swaraColor, lyricColor]) {
    select.addEventListener("change", () => {
      if (select === swaraColor) syncCustom(swaraColor, swaraCustom);
      if (select === lyricColor) syncCustom(lyricColor, lyricCustom);
      commit();
    });
  }
  for (const custom of [swaraCustom, lyricCustom]) {
    custom.addEventListener("input", schedule);
    custom.addEventListener("change", commit);
  }
  for (const input of [aro, ava, anya, display]) {
    input.addEventListener("input", () => {
      scaleDirty = true;
      refreshPreview();
    });
  }
  melSelect.addEventListener("change", () => {
    showScale(raga.value);
    commit();
  });
  addBtn.addEventListener("click", () => {
    void addRaga();
  });
  saveBtn.addEventListener("click", () => {
    void saveRaga();
  });
  deleteBtn.addEventListener("click", () => {
    void deleteRaga();
  });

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

async function registerCorrection(result: ScaleApproval): Promise<boolean> {
  return postCorrection({
    name: result.name,
    melakarta: result.melakarta,
    aro: result.aro,
    ava: result.ava,
    dwija: result.dwija,
    exceptions: exceptionRecords(result.exceptions),
    display: result.display,
    remove: result.removed,
  });
}

function exceptionRecords(text: string): { when: string; phrase: string }[] {
  return parseAnyaExceptions(text).map((rule) => ({
    when: rule.when,
    phrase: `${rule.before} ${rule.note}${rule.variant} ${rule.after}`,
  }));
}

async function registerRemoval(name: string, bundled: boolean): Promise<boolean> {
  return postCorrection({ name, remove: true, deleted: bundled });
}

async function postCorrection(body: Record<string, unknown>): Promise<boolean> {
  try {
    const res = await fetch(new URL("__cmnt/raga-correction", document.baseURI), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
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

function fillColors(select: HTMLSelectElement): void {
  replaceOptions(
    select,
    COLORS.map((c) => [c.value, c.label]),
  );
}

function fillMelakarta(select: HTMLSelectElement): void {
  const options: [string, string][] = [["", "Choose mēḷakarta"]];
  for (let i = 1; i <= 72; i++) {
    const name = MELAKARTA_NAMES[i];
    if (name == null || name === "") continue;
    options.push([String(i), `${i} · ${name}`]);
  }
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

function paintInk(
  color: HTMLSelectElement,
  custom: HTMLInputElement,
  size: HTMLSelectElement,
  font: HTMLSelectElement,
  ink: InkStyle,
): void {
  paintColor(color, custom, ink.color);
  if (document.activeElement !== size) {
    ensureValue(size, ink.size, ink.size);
    size.value = ink.size;
  }
  if (document.activeElement !== font) {
    ensureValue(font, ink.font, ink.font);
    font.value = ink.font;
  }
}

function readInk(
  color: HTMLSelectElement,
  custom: HTMLInputElement,
  size: HTMLSelectElement,
  font: HTMLSelectElement,
): InkStyle {
  return {
    color: readColor(color, custom),
    size: size.value.trim(),
    font: font.value.trim(),
  };
}

function readColor(select: HTMLSelectElement, custom: HTMLInputElement): string {
  if (select.value === "custom") return custom.value.toLowerCase();
  return select.value;
}

function paintColor(select: HTMLSelectElement, custom: HTMLInputElement, color: string): void {
  if (document.activeElement === select || document.activeElement === custom) return;
  const wanted = color.toLowerCase() === "grey" ? "gray" : color.trim().toLowerCase();
  if (wanted === "") {
    select.value = "";
    custom.hidden = true;
    return;
  }
  const known = [...select.options].some((o) => o.value === wanted && wanted !== "custom");
  if (known) {
    select.value = wanted;
    custom.hidden = true;
    const hex = NAMED_HEX[wanted];
    if (hex) custom.value = hex;
    return;
  }
  ensureValue(select, "custom", "Custom…");
  select.value = "custom";
  custom.hidden = false;
  const hex = toHex(wanted);
  if (hex) custom.value = hex;
}

function syncCustom(select: HTMLSelectElement, custom: HTMLInputElement): void {
  custom.hidden = select.value !== "custom";
  if (select.value !== "custom" && select.value !== "") {
    const hex = NAMED_HEX[select.value];
    if (hex) custom.value = hex;
  }
}

function toHex(color: string): string | null {
  const named = NAMED_HEX[color.toLowerCase()] ?? (color.toLowerCase() === "grey" ? NAMED_HEX.gray : undefined);
  if (named) return named;
  if (/^#[0-9a-f]{6}$/i.test(color)) return color.toLowerCase();
  return null;
}
