import { describe, expect, it } from "vitest";
import { type AnswerRow, unidentifiedTrees } from "./unidentified";

const row = (
  user_id: string,
  answer: AnswerRow["answer"],
  species: string | null = null,
  created_at = "2026-12-01T10:00:00Z",
): AnswerRow => ({ tree_id: "T", user_id, answer, species, created_at });
const find = (rows: AnswerRow[], named: string[] = [], me?: string) =>
  unidentifiedTrees(rows, new Set(named), me);

describe("unidentifiedTrees", () => {
  it("finds a tree none of the suggestions fit, or nobody was sure of", () => {
    expect(find([row("a", "different")])).toEqual(["T"]);
    expect(find([row("a", "not_sure")])).toEqual(["T"]);
    expect(find([row("a", "same")])).toEqual(["T"]);
  });

  it("lets it go once somebody names it, or a reviewer did", () => {
    const rows = [row("a", "different"), row("b", "same", "Olea europaea")];
    expect(find(rows)).toEqual([]);
    expect(find([row("a", "different")], ["T"])).toEqual([]);
  });

  it("keeps one people name differently", () => {
    const rows = [
      row("a", "same", "Olea europaea"),
      row("b", "same", "Quercus ilex"),
    ];
    expect(find(rows)).toEqual(["T"]);
  });

  it("does not send a person back to theirs, or anyone to a missing tree", () => {
    expect(find([row("a", "different")], [], "a")).toEqual([]);
    expect(find([row("a", "no_tree")])).toEqual([]);
  });

  it("goes by each person's latest answer", () => {
    const later = "2026-12-02T10:00:00Z";
    expect(
      find([row("a", "same", "Olea europaea", later), row("a", "different")]),
    ).toEqual([]);
  });
});
