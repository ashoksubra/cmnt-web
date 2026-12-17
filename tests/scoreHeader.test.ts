import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "@cmnt/core/CmntParser";
import { preprocess } from "@cmnt/core/YamlFrontMatter";
import { applyScoreHeader, readScoreHeader } from "@cmnt/core/ScoreHeader";
import { Heading } from "@cmnt/model/Heading";
import { SongBlock } from "@cmnt/model/SongBlock";

const fixtures = resolve(import.meta.dirname, "../fixtures");

function headings(text: string): Heading[] {
  return parse(text).parts.filter((p): p is Heading => p instanceof Heading);
}

describe("readScoreHeader", () => {
  it("reads a classic preamble without rewriting it", () => {
    const text = readFileSync(resolve(fixtures, "smoke_adi.txt"), "utf8");
    expect(readScoreHeader(text)).toMatchObject({
      title: "smoke test",
      composer: "",
      raga: "",
      tala: "Adi",
      speed: "0",
    });
  });

  it("reads YAML fields, including a composer block and a language suffix", () => {
    const text = readFileSync(resolve(fixtures, "sankachakra.txt"), "utf8");
    const header = readScoreHeader(text);
    expect(header.title).toBe("Sangkha cakra gadA pANim");
    expect(header.composer).toBe("muddu swAmi dIkshitar");
    expect(header.raga).toBe("Purnachandrika");
    expect(header.melakarta).toBe("");
    expect(header.tala).toBe("rupaka");
    expect(header.language).toBe("Tamil:granthasa");
    expect(header.speed).toBe("0");
    expect(header.swara).toEqual({ color: "blue", size: "12", font: "" });
    expect(header.lyric).toEqual({ color: "black", size: "12", font: "" });
  });
});

describe("applyScoreHeader", () => {
  it("turns a classic file into a YAML header and keeps the notation body", () => {
    const text = readFileSync(resolve(fixtures, "smoke_adi.txt"), "utf8");
    const header = readScoreHeader(text);
    header.title = "Smoke";
    const out = applyScoreHeader(text, header);
    expect(out.startsWith("---\n")).toBe(true);
    expect(out).toContain("PhraseEnds: hide");
    expect(out).toContain('S: "1)" s r g m');
    expect(out).not.toMatch(/^Tala:/m);
    expect(out).not.toMatch(/^Heading:/m);
    expect(out).not.toMatch(/^DefaultSpeed:/m);

    header.raga = "Bahudari";
    header.melakarta = "15";
    const withMel = applyScoreHeader(text, header);
    expect(withMel).toContain("melakarta: 15");
    expect(withMel).toContain("raga: Bahudari");
    const headed = parse(withMel);
    expect(headed.melakarta).toBe(15);
    const ragam = headings(withMel).find((h) => h.role === "ragamTalam");
    expect(ragam?.text).toContain("Bahudari (15)");
    expect(ragam?.text).toContain("D₁");

    const song = parse(out);
    expect(song.tala.name).toBe("Adi");
    expect(song.defaultSpeed).toBe(0);
    expect(song.phraseEndsStyle).toBe("hide");
    const title = headings(out).find((h) => h.text === "Smoke");
    expect(title?.bold).toBe(true);
    expect(title?.alignment).toBe("center");
    expect(title?.fontSize).toBe("12");
  });

  it("edits the YAML block and leaves layout keys and the composer style alone", () => {
    const text = readFileSync(resolve(fixtures, "sankachakra.txt"), "utf8");
    const header = readScoreHeader(text);
    header.title = "Sankha Chakra";
    const out = applyScoreHeader(text, header);
    expect(out).toContain("CyclesPerRow: 2");
    expect(out).toContain("title: Sankha Chakra");
    expect(out).toContain("tala: rupaka");
    expect(preprocess(out)).toContain("Language: Tamil:granthasa");
    expect(out).toContain("PhraseEnds: show, 20");
    expect(out).toContain('Heading: "pallavi:",left,bold,14');

    const composer = headings(out).find((h) => h.text === "muddu swAmi dIkshitar");
    expect(composer?.bold).toBe(true);
    expect(composer?.italic).toBe(false);
    const song = parse(out);
    expect(song.language).toBe("tamil");
    expect(song.cyclesPerRow).toBe(2);
    expect(song.tala.predefName?.toLowerCase()).toContain("rupaka");
  });

  it("is stable once the header has been rewritten", () => {
    const text = readFileSync(resolve(fixtures, "sankachakra.txt"), "utf8");
    const once = applyScoreHeader(text, readScoreHeader(text));
    const twice = applyScoreHeader(once, readScoreHeader(once));
    expect(twice).toBe(once);
  });

  it("clears a composer and writes note and lyric ink", () => {
    const text = [
      "---",
      "title: Test",
      "composer: Someone",
      "tala: Adi",
      "---",
      "S: s r g m",
      "L: sa ri ga ma",
      "",
    ].join("\n");
    const header = readScoreHeader(text);
    header.composer = "";
    header.swara = { color: "#112233", size: "14", font: "Georgia" };
    header.lyric = { color: "black", size: "11", font: "Noto Sans Tamil" };
    const out = applyScoreHeader(text, header);
    expect(out).not.toMatch(/composer:/);
    expect(preprocess(out)).toContain("SwaraPrefs: #112233,14,Georgia");
    expect(preprocess(out)).toContain("LyricPrefs: black,11,Noto Sans Tamil");
    const block = parse(out).parts.find((p): p is SongBlock => p instanceof SongBlock);
    expect(block?.swaraColor).toBe("#112233");
    expect(block?.swaraFont).toBe("Georgia");
    expect(block?.swaraFontSize).toBe("14");
    expect(block?.lyricColor).toBe("black");
    expect(block?.lyricFont).toBe("Noto Sans Tamil");
    expect(block?.lyricFontSize).toBe("11");
  });
});
