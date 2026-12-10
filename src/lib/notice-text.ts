import "server-only";
import { tmpdir } from "node:os";
import { createWorker } from "tesseract.js";
import { extractText } from "unpdf";

/** What a notice upload may be: a bank's PDF, or a screenshot of it or of the app. */
export const NOTICE_TYPES = ["application/pdf", "image/png", "image/jpeg", "image/webp"] as const;
export const NOTICE_MAX_BYTES = 4 * 1024 * 1024;

/**
 * The text of an uploaded notice, without sending it anywhere: a PDF's own text layer, or for a screenshot OCR with
 * Tesseract on this server. Tesseract fetches its German and English models from its CDN on first use and caches
 * them in the temp folder; the image itself never leaves the server.
 */
export async function noticeText(file: Blob): Promise<string> {
  const data = new Uint8Array(await file.arrayBuffer());
  if (file.type === "application/pdf") {
    const { text } = await extractText(data, { mergePages: true });
    return text;
  }
  const worker = await createWorker(["deu", "eng"], undefined, { cachePath: tmpdir() });
  try {
    const { data: result } = await worker.recognize(Buffer.from(data));
    return result.text;
  } finally {
    await worker.terminate();
  }
}
