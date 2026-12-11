import { describe, expect, it } from "vitest";
import { isRankedRun, parseParams, playHref } from "./params";

const present = ["easy", "medium"] as const;
const parse = (qs: string) => parseParams(new URLSearchParams(qs), [...present], ["song"]);

describe("parseParams", () => {
  it("defaults the count-in to 4 beats when the param is absent or empty", () => {
    expect(parse("d=easy").countIn).toBe(4);
    expect(parse("c=").countIn).toBe(4);
  });
  it("honours an explicit count-in, including 0", () => {
    expect(parse("c=0").countIn).toBe(0);
    expect(parse("c=2").countIn).toBe(2);
    expect(parse("c=99").countIn).toBe(4);
    expect(parse("c=abc").countIn).toBe(4);
  });
  it("falls back to a present difficulty and a valid mix", () => {
    expect(parse("d=expert&m=bogus")).toMatchObject({ difficulty: "medium", mix: "full" });
  });
});

describe("display params", () => {
  it("reads v and a and clamps the approach time", () => {
    expect(parse("v=kit&a=2").display).toBe("kit");
    expect(parse("v=kit&a=2").approach).toBe(2);
    expect(parse("v=lanes&a=99").approach).toBe(3);
    expect(parse("v=lanes&a=0.1").approach).toBe(0.8);
  });
  it("falls back to lanes and 2.2 s when absent or invalid", () => {
    expect(parse("v=bogus").display).toBe("lanes");
    expect(parse("").approach).toBe(2.2);
  });
  it("playHref carries the mode so a run restarts in the same mode", () => {
    const href = playHref("abc", { difficulty: "easy", mix: "full", countIn: 4, display: "kit", approach: 1.8, rate: 0.75, wait: true, hidden: ["kick", "snare"] });
    expect(href).toContain("v=kit");
    expect(href).toContain("a=1.8");
    expect(href).toContain("r=0.75");
    expect(href).toContain("w=1");
    expect(href).toContain("h=kick,snare");
  });
});

describe("practice params", () => {
  it("defaults to normal speed, no wait, nothing hidden (old links keep working)", () => {
    expect(parse("d=easy&m=full&c=4")).toMatchObject({ rate: 1, wait: false, hidden: [] });
  });
  it("reads r, w and h", () => {
    expect(parse("r=0.5&w=1&h=kick,snare")).toMatchObject({ rate: 0.5, wait: true, hidden: ["kick", "snare"] });
    expect(parse("r=9").rate).toBe(1.2);
    expect(parse("r=abc").rate).toBe(1);
    expect(parse("w=0").wait).toBe(false);
  });
});

describe("isRankedRun", () => {
  it("click-only runs of imported songs stay practice; every other mix is ranked", () => {
    expect(isRankedRun("clickonly", "clonehero-mid")).toBe(false);
    expect(isRankedRun("clickonly", "gm-midi")).toBe(false);
    for (const m of ["full", "nodrums", "drumsonly"] as const) expect(isRankedRun(m, "clonehero-chart")).toBe(true);
  });
  it("a groove made in the editor has no audio, so its click-only run is a normal ranked run", () => {
    expect(isRankedRun("clickonly", "editor")).toBe(true);
  });
});
