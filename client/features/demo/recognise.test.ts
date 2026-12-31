import { CHRISTMAS_TREE, PLASTIC_CHAIR_TREE } from "@shared/demo";
import {
  identifyInputSchema,
  type Identification,
  type IdentifyInput,
} from "@shared/schemas/identify";
import { describe, expect, it, vi } from "vitest";
import { recogniseDemoTree } from "./recognise";

const shot = {
  path: "11111111-1111-4111-8111-111111111111/22222222-2222-4222-8222-222222222222.jpg",
  location: { lat: 31.7812, lng: 35.2235 },
  accuracyM: 14,
};
const answer = (
  id: string,
  status: Identification["status"] = "done",
): Identification => ({
  status,
  tree: { id, lat: 0, lng: 0, species: null },
  candidates: [],
});

describe("recogniseDemoTree", () => {
  it("is the tree in the photo, whichever was tapped", async () => {
    const identify = vi.fn(async () => answer(CHRISTMAS_TREE.code));
    expect(
      await recogniseDemoTree(identify, shot, PLASTIC_CHAIR_TREE.code),
    ).toBe(CHRISTMAS_TREE.code);
  });

  it("asks in demo mode, with a tree id the server takes, from anywhere", async () => {
    const identify = vi.fn<(input: IdentifyInput) => Promise<Identification>>();
    identify.mockResolvedValue(answer("x"));
    expect(await recogniseDemoTree(identify, shot, null)).toBeNull();
    const input = identifyInputSchema.parse(identify.mock.calls[0][0]);
    expect(input.demo).toBe(true);
  });

  it("is none without an answer", async () => {
    const off = async () => answer(CHRISTMAS_TREE.code, "off");
    expect(await recogniseDemoTree(off, shot, null)).toBeNull();
    const broken = () => Promise.reject(new Error("offline"));
    expect(await recogniseDemoTree(broken, shot, null)).toBeNull();
  });
});
