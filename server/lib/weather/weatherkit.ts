import type { CurrentWeather } from "@shared/weather";

/*
 * Apple's WeatherKit REST API: the weather now at a point. Every request
 * carries a short-lived token (a JWT, ES256) signed with a WeatherKit key
 * made in the Apple Developer account (Certificates, Identifiers & Profiles
 * › Keys, with WeatherKit ticked) for a Services ID. See
 * docs/11-weather.markdown.
 */

export type WeatherKitConfig = {
  /** The key's .p8 file, as it was downloaded (PEM, PKCS #8). */
  key: string;
  keyId: string;
  teamId: string;
  /** The Services ID the key is for, e.g. il.org.greenpath.weatherkit-gateway. */
  serviceId: string;
};

const API = "https://weatherkit.apple.com/api/v1/weather";
const TOKEN_SECONDS = 60 * 60;

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const encodeJson = (value: unknown) =>
  base64url(new TextEncoder().encode(JSON.stringify(value)));

function pemToBytes(pem: string): Uint8Array {
  const body = pem
    .replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "")
    .replace(/\\n/g, "")
    .replace(/\s+/g, "");
  return Uint8Array.from(atob(body), (char) => char.charCodeAt(0));
}

/** A token for WeatherKit, good for an hour. */
export async function weatherKitToken(
  config: WeatherKitConfig,
  now = Date.now(),
): Promise<string> {
  const issued = Math.floor(now / 1000);
  const head = encodeJson({
    alg: "ES256",
    kid: config.keyId,
    id: `${config.teamId}.${config.serviceId}`,
  });
  const claims = encodeJson({
    iss: config.teamId,
    sub: config.serviceId,
    iat: issued,
    exp: issued + TOKEN_SECONDS,
  });
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToBytes(config.key),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  // WebCrypto signs ECDSA as r‖s, the form a JWT wants.
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    key,
    new TextEncoder().encode(`${head}.${claims}`),
  );
  return `${head}.${claims}.${base64url(new Uint8Array(signature))}`;
}

export type { CurrentWeather };

/** The weather now at a point, or null if WeatherKit does not answer. */
export async function currentWeather(
  config: WeatherKitConfig,
  point: { lat: number; lng: number },
  signal?: AbortSignal,
): Promise<CurrentWeather | null> {
  const url = `${API}/en/${point.lat}/${point.lng}?dataSets=currentWeather&timezone=Asia/Jerusalem`;
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${await weatherKitToken(config)}` },
    signal,
  });
  if (!response.ok) return null;
  const body = (await response.json()) as {
    currentWeather?: Partial<CurrentWeather>;
  };
  const now = body.currentWeather;
  if (
    typeof now?.conditionCode !== "string" ||
    typeof now.temperature !== "number"
  )
    return null;
  return {
    conditionCode: now.conditionCode,
    temperature: now.temperature,
    ...(typeof now.uvIndex === "number" ? { uvIndex: now.uvIndex } : {}),
    ...(typeof now.cloudCover === "number"
      ? { cloudCover: now.cloudCover }
      : {}),
  };
}
