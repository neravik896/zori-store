import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
} from "node:crypto";

function transferKey() {
  const secret = process.env.ZORI_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("Missing store key");
  return Buffer.from(
    hkdfSync("sha256", secret, "ZORI STORE", "transfer.v1", 32),
  );
}

export function sealCard(digits: string) {
  if (!/^\d{16}$/.test(digits)) throw new Error("Invalid transfer details");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", transferKey(), iv);
  const ciphertext = Buffer.concat([
    cipher.update(digits, "ascii"),
    cipher.final(),
  ]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString(
    "base64url",
  );
}

export function openCard(sealed: string) {
  try {
    const raw = Buffer.from(sealed, "base64url");
    if (raw.length !== 44) return;
    const decipher = createDecipheriv(
      "aes-256-gcm",
      transferKey(),
      raw.subarray(0, 12),
    );
    decipher.setAuthTag(raw.subarray(12, 28));
    const digits = Buffer.concat([
      decipher.update(raw.subarray(28)),
      decipher.final(),
    ]).toString("utf8");
    if (/^\d{16}$/.test(digits)) return digits;
  } catch {
    // A missing or rotated key must disable transfers.
    return;
  }
}
