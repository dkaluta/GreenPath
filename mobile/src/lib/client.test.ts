import { describe, expect, it } from "vitest";
import { ApiRequestError, createClient } from "./client";

function fakeFetch(status: number, body: unknown) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(body === undefined ? null : JSON.stringify(body), {
      status,
    });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

describe("createClient", () => {
  it("calls the base URL, sends JSON and the token", async () => {
    const { fn, calls } = fakeFetch(200, { ok: true });
    const request = createClient({
      baseUrl: "https://example.test/",
      getToken: async () => "abc",
      fetch: fn,
    });
    const result = await request("/api/routes", {
      method: "POST",
      body: { a: 1 },
    });
    expect(result).toEqual({ ok: true });
    expect(calls[0].url).toBe("https://example.test/api/routes");
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer abc");
    expect(headers["Content-Type"]).toBe("application/json");
    expect(calls[0].init.body).toBe('{"a":1}');
  });

  it("turns an API error body into an ApiRequestError", async () => {
    const { fn } = fakeFetch(422, {
      error: { code: "outside_pilot_area", message: "Not here" },
    });
    const request = createClient({
      baseUrl: "https://example.test",
      fetch: fn,
    });
    await expect(request("/api/routes")).rejects.toMatchObject({
      status: 422,
      code: "outside_pilot_area",
    });
  });

  it("reports an unreachable server as network_error", async () => {
    const request = createClient({
      baseUrl: "https://example.test",
      fetch: (async () => {
        throw new TypeError("Network request failed");
      }) as unknown as typeof fetch,
    });
    const error = await request("/api/health").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiRequestError);
    expect((error as ApiRequestError).code).toBe("network_error");
  });
});
