import type { PieceId } from "../kit/types";
import { grooveProblems, stepsPerBar, type GrooveGrid } from "../groove/grid";

/**
 * The lesson generator: a groove written as drum-tab text. One bar is a row of 16ths per piece, "x" for a note and
 * "." for a rest, spaces ignored ("x... x... x... x..."). `form` names the bars in playing order ("AAAB AAAB").
 * The result is an ordinary editor grid, so lessons use the same chart, click, scoring and views as grooves.
 */

export type BarText = Partial<Record<PieceId, string>>;

export interface Pattern {
  bpm: number;
  bars: Record<string, BarText>;
  form: string;
}

const BEATS = 4;

/** Step numbers (0..15) of the notes in one bar row; throws on anything but x, . and spaces, or a wrong length. */
export function rowSteps(row: string): number[] {
  const cells = row.replace(/\s+/g, "");
  if (cells.length !== stepsPerBar(BEATS) || /[^x.]/.test(cells)) throw new Error(`a bar row is 16 characters of "x" and ".": "${row}"`);
  const out: number[] = [];
  for (let i = 0; i < cells.length; i++) if (cells[i] === "x") out.push(i);
  return out;
}

export function patternGrid(p: Pattern): GrooveGrid {
  const form = p.form.replace(/\s+/g, "");
  const per = stepsPerBar(BEATS);
  const cells: Partial<Record<PieceId, number[]>> = {};
  [...form].forEach((name, bar) => {
    const text = p.bars[name];
    if (!text) throw new Error(`the form uses bar "${name}", which is not written`);
    for (const [piece, row] of Object.entries(text) as [PieceId, string][]) {
      (cells[piece] ??= []).push(...rowSteps(row).map((s) => bar * per + s));
    }
  });
  const grid: GrooveGrid = { bpm: p.bpm, beatsPerBar: BEATS, bars: form.length, cells };
  const problems = grooveProblems(grid);
  if (problems.length) throw new Error(problems.join(" "));
  return grid;
}
