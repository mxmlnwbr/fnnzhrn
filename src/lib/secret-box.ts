import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { cleanEnv } from "./env";

/**
 * AES key for secrets stored per member (Claude API keys, bank app keys), derived from the session secret
 * so the database alone can't reveal them. The label predates the bank connection; changing it would make
 * every stored key unreadable.
 */
function cipherKey() {
  return createHash("sha256").update(`fnnzhrn-assistant:${cleanEnv(process.env.BETTER_AUTH_SECRET)}`).digest();
}

export function encrypt(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", cipherKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

/** Throws when the secret changed since `stored` was encrypted. */
export function decrypt(stored: string) {
  const [iv, tag, data] = stored.split(".").map((s) => Buffer.from(s, "base64"));
  const decipher = createDecipheriv("aes-256-gcm", cipherKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}
