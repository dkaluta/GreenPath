import { afterEach, describe, expect, it, vi } from "vitest";
import { moodOf } from "@shared/weather";
import { currentWeather, weatherKitToken } from "./weatherkit";

describe("moodOf", () => {
  it("reads rain first, then heat and cold, then clouds", () => {
    expect(moodOf({ conditionCode: "Drizzle", temperature: 31 })).toBe("rain");
    expect(moodOf({ conditionCode: "Clear", temperature: 33 })).toBe("hot");
    expect(moodOf({ conditionCode: "Cloudy", temperature: 9 })).toBe("cold");
    expect(moodOf({ conditionCode: "MostlyCloudy", temperature: 20 })).toBe(
      "cloudy",
    );
    expect(moodOf({ conditionCode: "PartlyCloudy", temperature: 22 })).toBe(
      "clear",
    );
  });
});

describe("weatherKitToken", () => {
  it("signs an ES256 token WeatherKit can check", async () => {
    const pair = (await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    const pkcs8 = new Uint8Array(
      (await crypto.subtle.exportKey("pkcs8", pair.privateKey)) as ArrayBuffer,
    );
    const pem = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...pkcs8))}\n-----END PRIVATE KEY-----`;
    const token = await weatherKitToken(
      { key: pem, keyId: "KEY", teamId: "TEAM", serviceId: "svc" },
      0,
    );
    const [head, claims, signature] = token.split(".");
    const decode = (part: string) =>
      JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    expect(decode(head!)).toEqual({ alg: "ES256", kid: "KEY", id: "TEAM.svc" });
    expect(decode(claims!)).toEqual({
      iss: "TEAM",
      sub: "svc",
      iat: 0,
      exp: 3600,
    });
    const raw = Uint8Array.from(
      atob(signature!.replace(/-/g, "+").replace(/_/g, "/")),
      (char) => char.charCodeAt(0),
    );
    expect(
      await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        pair.publicKey,
        raw,
        new TextEncoder().encode(`${head}.${claims}`),
      ),
    ).toBe(true);
  });
});

describe("currentWeather", () => {
  afterEach(() => vi.unstubAllGlobals());

  const config = async () => {
    const pair = (await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    const pkcs8 = new Uint8Array(
      (await crypto.subtle.exportKey("pkcs8", pair.privateKey)) as ArrayBuffer,
    );
    const key = `-----BEGIN PRIVATE KEY-----\n${btoa(String.fromCharCode(...pkcs8))}\n-----END PRIVATE KEY-----`;
    return { key, keyId: "KEY", teamId: "TEAM", serviceId: "svc" };
  };
  const answer = (now: object) =>
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ currentWeather: now })),
    );

  it("reads the condition, the temperature, the UV index and the clouds", async () => {
    answer({
      conditionCode: "Clear",
      temperature: 24.5,
      uvIndex: 7,
      cloudCover: 0.25,
      humidity: 0.4,
    });
    expect(
      await currentWeather(await config(), { lat: 32.1, lng: 34.8 }),
    ).toEqual({
      conditionCode: "Clear",
      temperature: 24.5,
      uvIndex: 7,
      cloudCover: 0.25,
    });
  });

  it("does without a UV index or clouds", async () => {
    answer({ conditionCode: "Cloudy", temperature: 15 });
    expect(
      await currentWeather(await config(), { lat: 32.1, lng: 34.8 }),
    ).toEqual({ conditionCode: "Cloudy", temperature: 15 });
  });
});
