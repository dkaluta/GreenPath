import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  forgetTemporary,
  mergeTemporary,
  rememberTemporary,
} from "./mergeAccounts";

const TEMPORARY = {
  access_token: "old-token",
  user: { id: "temporary", is_anonymous: true },
};
const DAY = 24 * 60 * 60 * 1000;

let items: Map<string, string>;
const storage = {
  getItem: (key: string) => items.get(key) ?? null,
  setItem: (key: string, value: string) => void items.set(key, value),
  removeItem: (key: string) => void items.delete(key),
};
const merged = () => vi.fn().mockResolvedValue({ merged: true });

beforeEach(() => {
  items = new Map();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});

describe("bringing a temporary account along", () => {
  it("sends its token once signed in to another account, once", async () => {
    rememberTemporary(storage, TEMPORARY);
    const post = merged();
    expect(await mergeTemporary(storage, "saved", post)).toBe(true);
    expect(post).toHaveBeenCalledWith("old-token");
    expect(await mergeTemporary(storage, "saved", post)).toBe(false);
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("remembers only temporary accounts", async () => {
    rememberTemporary(storage, null);
    rememberTemporary(storage, {
      access_token: "x",
      user: { id: "saved", is_anonymous: false },
    });
    expect(items.size).toBe(0);
  });

  it("moves nothing when that same account was saved", async () => {
    rememberTemporary(storage, TEMPORARY);
    const post = merged();
    expect(await mergeTemporary(storage, "temporary", post)).toBe(false);
    expect(post).not.toHaveBeenCalled();
    expect(items.size).toBe(0);
  });

  it("tries again after a failure, but not after a refusal", async () => {
    rememberTemporary(storage, TEMPORARY);
    for (const error of [new TypeError("offline"), { status: 500 }]) {
      const post = vi.fn().mockRejectedValue(error);
      expect(await mergeTemporary(storage, "saved", post)).toBe(false);
      expect(items.size).toBe(1);
    }
    const refused = vi.fn().mockRejectedValue({ status: 400 });
    await mergeTemporary(storage, "saved", refused);
    expect(items.size).toBe(0);
  });

  it("lets go of one from too long ago, or forgotten", async () => {
    const post = merged();
    rememberTemporary(storage, TEMPORARY, 0);
    await mergeTemporary(storage, "saved", post, 8 * DAY);
    rememberTemporary(storage, TEMPORARY);
    forgetTemporary(storage);
    await mergeTemporary(storage, "saved", post);
    expect(post).not.toHaveBeenCalled();
  });
});
