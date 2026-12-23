import { describe, expect, it } from "vitest";
import {
  contentKeys,
  encryptPayload,
  fromBase64Url,
  toBase64Url,
  vapidJwt,
  ecdh,
} from "./webPush";

const P256 = { name: "ECDH", namedCurve: "P-256" } as const;

/** A browser's push keys, as its PushSubscription would have them. */
async function browserKeys() {
  const pair = (await crypto.subtle.generateKey(P256, true, [
    "deriveBits",
  ])) as CryptoKeyPair;
  const publicKey = new Uint8Array(
    (await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer,
  );
  return { pair, publicKey, auth: crypto.getRandomValues(new Uint8Array(16)) };
}

/** What the browser does with a push: RFC 8291 from its side. */
async function decrypt(
  body: Uint8Array,
  receiver: Awaited<ReturnType<typeof browserKeys>>,
) {
  const salt = body.slice(0, 16);
  const idLength = body[20];
  const senderKey = body.slice(21, 21 + idLength);
  const sealed = body.slice(21 + idLength);
  const sender = await crypto.subtle.importKey(
    "raw",
    senderKey,
    P256,
    false,
    [],
  );
  const shared = new Uint8Array(
    await crypto.subtle.deriveBits(ecdh(sender), receiver.pair.privateKey, 256),
  );
  const { key, nonce } = await contentKeys(
    shared,
    receiver.auth,
    receiver.publicKey,
    senderKey,
    salt,
  );
  const plain = new Uint8Array(
    await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: nonce },
      await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["decrypt"]),
      sealed,
    ),
  );
  expect(plain.at(-1)).toBe(2);
  return new TextDecoder().decode(plain.slice(0, -1));
}

describe("encryptPayload", () => {
  it("is what the browser can open again", async () => {
    const browser = await browserKeys();
    const message = JSON.stringify({
      title: "עץ לאימות",
      body: "לפניך, 30 מ׳",
    });
    const body = await encryptPayload(
      new TextEncoder().encode(message),
      browser.publicKey,
      browser.auth,
    );
    // The header: the salt, a 4096-byte record, a 65-byte sender key.
    expect(new DataView(body.buffer).getUint32(16)).toBe(4096);
    expect(body[20]).toBe(65);
    expect(await decrypt(body, browser)).toBe(message);
  });
});

describe("vapidJwt", () => {
  it("is signed by the VAPID key, for the push service, for 12 hours", async () => {
    const pair = (await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    const publicKey = toBase64Url(
      new Uint8Array(
        (await crypto.subtle.exportKey("raw", pair.publicKey)) as ArrayBuffer,
      ),
    );
    const { d } = (await crypto.subtle.exportKey(
      "jwk",
      pair.privateKey,
    )) as JsonWebKey;
    const now = Date.UTC(2026, 11, 23, 12);
    const jwt = await vapidJwt(
      "https://fcm.googleapis.com",
      { publicKey, privateKey: d!, subject: "mailto:alerts@example.org" },
      now,
    );
    const [header, claims, signature] = jwt.split(".");
    const valid = await crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      pair.publicKey,
      fromBase64Url(signature),
      new TextEncoder().encode(`${header}.${claims}`),
    );
    expect(valid).toBe(true);
    expect(JSON.parse(new TextDecoder().decode(fromBase64Url(claims)))).toEqual(
      {
        aud: "https://fcm.googleapis.com",
        exp: now / 1000 + 12 * 60 * 60,
        sub: "mailto:alerts@example.org",
      },
    );
  });
});

describe("RFC 8291, Appendix A", () => {
  it("encrypts the RFC's example to the RFC's bytes", async () => {
    const senderPublic = fromBase64Url(
      "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
    );
    const sender: CryptoKeyPair = {
      privateKey: await crypto.subtle.importKey(
        "jwk",
        {
          kty: "EC",
          crv: "P-256",
          d: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
          x: toBase64Url(senderPublic.slice(1, 33)),
          y: toBase64Url(senderPublic.slice(33)),
        },
        P256,
        true,
        ["deriveBits"],
      ),
      publicKey: await crypto.subtle.importKey(
        "raw",
        senderPublic,
        P256,
        true,
        [],
      ),
    };
    const body = await encryptPayload(
      new TextEncoder().encode("When I grow up, I want to be a watermelon"),
      fromBase64Url(
        "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
      ),
      fromBase64Url("BTBZMqHH6r4Tts7J_aSIgg"),
      sender,
      fromBase64Url("DGv6ra1nlYgDCS1FRnbzlw"),
    );
    expect(toBase64Url(body)).toBe(
      "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
    );
  });
});
