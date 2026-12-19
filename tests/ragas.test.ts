import { describe, expect, it } from "vitest";
import { parse } from "@cmnt/core/CmntParser";
import { Heading } from "@cmnt/model/Heading";
import {
  applyCorrection,
  parseAnyaExceptions,
  dwijaCount,
  headingAroAva,
  janyaCount,
  janyaAroAva,
  janyaForName,
  lookupAny,
  melakartaAroAva,
  melakartaNumberForName,
  removeRaga,
  renameRaga,
  scaleForName,
  searchRagas,
} from "@cmnt/core/Ragas";

function ragamHeading(name: string): string {
  const song = parse(["Raagam: " + name, "Tala: Adi", "S: s", ""].join("\n"));
  const heading = song.parts.find((p): p is Heading => p instanceof Heading && p.role === "ragamTalam");
  return heading?.text ?? "";
}

describe("Ragas", () => {
  it("resolves Mayamalavagowla to melakarta 15", () => {
    expect(melakartaNumberForName("Mayamalavagowla")).toBe(15);
  });

  it("formats melakarta 29 Aro/Ava with subscript variants", () => {
    const text = melakartaAroAva(29);
    expect(text).not.toBeNull();
    expect(text).toBe("ArO: S R₂ G₃ M₁ P D₂ N₃ S' - avarO: S' N₃ D₂ P M₁ G₃ R₂ S");
  });

  it("resolves janya Hamsadhwani (alternate spelling)", () => {
    const j = janyaForName("Hamsadhwani") ?? janyaForName("Hamsadwani");
    expect(j).not.toBeNull();
    expect(j!.melakarta).toBe(29);
    expect(j!.aro).toBe("SRGPNS");
    const aroAva = janyaAroAva(j!);
    expect(aroAva).toMatch(/^ArO: /);
  });

  it("resolves Sankachakra janya Purnachandrika", () => {
    const j = janyaForName("Purnachandrika");
    expect(j).not.toBeNull();
    expect(j!.melakarta).toBe(29);
    expect(j!.name).toBe("Purnachandrika");
  });

  it("loads bundled tables", () => {
    expect(janyaCount()).toBeGreaterThan(1000);
    expect(dwijaCount()).toBeGreaterThan(100);
  });

  it("lookupAny finds melakarta, janya, and unknown", () => {
    expect(lookupAny("Mayamalavagowla").kind).toBe("MELAKARTA");
    expect(lookupAny("Hamsadwani").kind).toBe("JANYA");
    expect(lookupAny("NotARealRagaXYZ").kind).toBe("UNKNOWN");
  });

  it("applyCorrection updates janya Aro/Ava in-memory", () => {
    applyCorrection("TestAroAvaRagaXYZ", 29, "S R G P N S", "S N D P G R S", false);
    const j = janyaForName("TestAroAvaRagaXYZ");
    expect(j).not.toBeNull();
    expect(j!.aro).toBe("SRGPNS");
    expect(j!.ava).toBe("SNDPGRS");
    expect(janyaAroAva(j!)!).toContain("D₂");
  });

  it("searchRagas narrows by the letters typed", () => {
    expect(searchRagas("")).toEqual([]);
    const hits = searchRagas("purnachandrika", 8);
    expect(hits.some((h) => h.name === "Purnachandrika")).toBe(true);
    expect(hits.length).toBeLessThanOrEqual(8);
    expect(searchRagas("purna", 8).every((h) => h.name.toLowerCase().replace(/[^a-z]/g, "").includes("purna"))).toBe(true);
    const kalyani = searchRagas("kalyani", 4);
    expect(kalyani[0]?.name).toBe("Kalyani");
    expect(kalyani[0]?.kind).toBe("MELAKARTA");
    expect(searchRagas("hamsadhwani", 4).some((h) => h.name === "Hamsadwani")).toBe(true);
  });

  it("approving a melakarta scale replaces the formula line", () => {
    expect(headingAroAva("Kalyani")).toBe(melakartaAroAva(65));
    const approved = applyCorrection("Kalyani", 65, "S R G P N S", "S N P G R S", false);
    expect(approved.removed).toBe(false);
    expect(headingAroAva("Kalyani")).not.toContain("M");
    expect(scaleForName("Kalyani")?.aro).toBe("S R G P N S");
    const cleared = applyCorrection("Kalyani", 65, "S R G M P D N S", "S N D P M G R S", false);
    expect(cleared.removed).toBe(true);
    expect(headingAroAva("Kalyani")).toBe(melakartaAroAva(65));
  });

  it("lists Bahudari under Harikambhoji, and a song can choose another parent", () => {
    const j = janyaForName("Bahudari");
    expect(j?.melakarta).toBe(28);
    expect(j?.aro).toBe("SGMPDNS");
    const bundled = ragamHeading("Bahudari");
    expect(bundled).toContain("Ragam : Bahudari (28)");
    expect(bundled).toContain("D₂");
    expect(bundled).toContain("N₂");
    const song = parse(["Raagam: Bahudari", "Melakarta: 15", "Tala: Adi", "S: s", ""].join("\n"));
    expect(song.melakarta).toBe(15);
    const heading = song.parts.find((p): p is Heading => p instanceof Heading && p.role === "ragamTalam");
    expect(heading?.text).toContain("Ragam : Bahudari (15)");
    expect(heading?.text).toContain("D₁");
    expect(heading?.text).toContain("N₃");
    expect(heading?.text).not.toContain("D₂");
  });

  it("an explicit Melakarta rewrites a known janya's subscripts", () => {
    const song = parse(["Raagam: Hamsadwani", "Melakarta: 15", "Tala: Adi", "S: s", ""].join("\n"));
    expect(song.melakarta).toBe(15);
    const heading = song.parts.find((p): p is Heading => p instanceof Heading && p.role === "ragamTalam");
    expect(heading?.text).toContain("(15)");
    expect(heading?.text).toContain("R₁");
    expect(heading?.text).not.toContain("R₂");
  });

  it("approve adds a new raga under the chosen melakarta", () => {
    const name = "BrowserNewRagaXYZ";
    const approved = applyCorrection(name, 15, "S R G P N S", "S N P G R S", false);
    expect(approved.removed).toBe(false);
    expect(approved.melakarta).toBe(15);
    expect(janyaForName(name)?.melakarta).toBe(15);
    const line = headingAroAva(name)!;
    expect(line).toContain("R₁");
    expect(line).not.toContain("R₂");
    const heading = ragamHeading(name);
    expect(heading).toContain("Ragam : BrowserNewRagaXYZ (15)");
    expect(heading).toContain("R₁");
  });

  it("approve can move a janya onto another melakarta", () => {
    const orig = janyaForName("Hamsadwani");
    expect(orig).not.toBeNull();
    expect(ragamHeading("Hamsadwani")).toContain("(29)");
    expect(headingAroAva("Hamsadwani")).toContain("R₂");
    applyCorrection("Hamsadwani", 15, orig!.aro, orig!.ava, false);
    expect(janyaForName("Hamsadwani")?.melakarta).toBe(15);
    expect(headingAroAva("Hamsadwani")).toContain("R₁");
    expect(ragamHeading("Hamsadwani")).toContain("Ragam : Hamsadwani (15)");
    applyCorrection("Hamsadwani", orig!.melakarta, orig!.aro, orig!.ava, false);
    expect(janyaForName("Hamsadwani")?.melakarta).toBe(29);
    expect(ragamHeading("Hamsadwani")).toContain("(29)");
  });

  it("renames a raga and can delete it from the catalogue", () => {
    const orig = janyaForName("Bahudari");
    expect(orig?.melakarta).toBe(28);
    const renamed = renameRaga("Bahudari", "Bahudari Edited", 22, orig!.aro, orig!.ava, false);
    expect(renamed.removed).toBe("Bahudari");
    expect(janyaForName("Bahudari")).toBeNull();
    expect(janyaForName("Bahudari Edited")?.melakarta).toBe(22);
    expect(ragamHeading("Bahudari Edited")).toContain("(22)");
    expect(() => removeRaga("Kalyani")).toThrow(/72/);
    const gone = removeRaga("Bahudari Edited");
    expect(gone.melakarta).toBe(22);
    expect(scaleForName("Bahudari Edited")).toBeNull();
    expect(scaleForName("Bahudari")).toBeNull();
    applyCorrection("Bahudari", orig!.melakarta, orig!.aro, orig!.ava, false);
    expect(janyaForName("Bahudari")?.melakarta).toBe(28);
  });

  it("reads the easy anya-swara phrase", () => {
    expect(parseAnyaExceptions("ava: d n2 d")).toEqual([
      { when: "ava", before: "d", note: "n", variant: 2, after: "d" },
    ]);
    expect(() => parseAnyaExceptions("n2")).toThrow(/three notes/);
  });

  it("Sowrashtram keeps n3 except for avarohana d n2 d", () => {
    const line = headingAroAva("Sowrashtram");
    expect(line).toContain("N₃");
    expect(line).toContain("D₁ N₂ D₁");
    expect(scaleForName("Sowrashtram")?.exceptions).toBe("ava: d n2 d");
    const heading = ragamHeading("Sowrashtram");
    expect(heading).toContain("D₁ N₂ D₁");
  });

  it("saving an anya phrase stores it and changes the heading", () => {
    const name = "AnyaPhraseRagaXYZ";
    applyCorrection(name, 15, "S R G M P D N S", "S N D N D P M G R S", false, "ava: d n2 d");
    expect(scaleForName(name)?.exceptions).toBe("ava: d n2 d");
    expect(headingAroAva(name)).toContain("D₁ N₂ D₁");
    applyCorrection(name, 15, "S R G M P D N S", "S N D N D P M G R S", false, "");
    expect(scaleForName(name)?.exceptions).toBe("");
    expect(headingAroAva(name)).not.toContain("N₂");
    removeRaga(name);
  });

  it("stores a display spelling without changing the catalogue lookup name", () => {
    const name = "DisplaySpellingRagaXYZ";
    applyCorrection(name, 29, "S R G P N S", "S N P G R S", false, "", "kalyaNi");
    expect(scaleForName(name)?.name).toBe(name);
    expect(scaleForName(name)?.display).toBe("kalyaNi");
    expect(janyaForName(name)?.aro).toBe("SRGPNS");
    removeRaga(name);
  });

  it("applyCorrection overrides a bundled janya Aro/Ava", () => {
    const orig = janyaForName("Hamsadwani");
    expect(orig).not.toBeNull();
    applyCorrection("Hamsadwani", orig!.melakarta, "S R G P S", orig!.ava, false);
    expect(janyaForName("Hamsadwani")!.aro).toBe("SRGPS");
    applyCorrection("Hamsadwani", orig!.melakarta, orig!.aro, orig!.ava, false);
    expect(janyaForName("Hamsadwani")!.aro).toBe(orig!.aro);
  });
});
