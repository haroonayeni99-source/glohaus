import { PDFDocument } from "pdf-lib";
import { AccessError } from "@/modules/accounts/domain";
export function digitalDeliveryReady() {
  return process.env.DIGITAL_PRODUCT_DELIVERY_ENABLED === "true";
}
export function assertDigitalDeliveryReady() {
  if (!digitalDeliveryReady()) throw new AccessError("UNAVAILABLE", 404);
}
/** PDF attachment only; never publish or embed uploaded executable content. */
export async function validateDigitalPdf(bytes: Uint8Array) {
  if (
    bytes.length < 5 ||
    bytes.length > 5 * 1024 * 1024 ||
    new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-"
  )
    throw new AccessError("INVALID_REQUEST", 400);
  let document: PDFDocument;
  try {
    document = await PDFDocument.load(bytes, { updateMetadata: false });
    if (document.isEncrypted || !document.getPageCount()) throw new Error("INVALID_PDF");
  } catch { throw new AccessError("INVALID_REQUEST", 400); }
  // Inspect parsed objects, including compressed object streams and escaped names.
  const content = [...document.context.enumerateIndirectObjects()]
    .map(([, object]) => object.toString()).join("\n")
    .replace(/#([a-f0-9]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  if (/\/(?:JavaScript|JS|Launch|EmbeddedFile|OpenAction|AA|RichMedia|SubmitForm|ImportData|GoToR|URI)\b/i.test(content))
    throw new AccessError("INVALID_REQUEST", 400);
  return bytes;
}
