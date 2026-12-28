import { AccessError } from "@/modules/accounts/domain";
export function digitalDeliveryReady() {
  return process.env.DIGITAL_PRODUCT_DELIVERY_ENABLED === "true";
}
export function assertDigitalDeliveryReady() {
  if (!digitalDeliveryReady()) throw new AccessError("UNAVAILABLE", 404);
}
/** PDF attachment only; never publish or embed uploaded executable content. */
export function validateDigitalPdf(bytes: Uint8Array) {
  if (
    bytes.length < 5 ||
    bytes.length > 5 * 1024 * 1024 ||
    new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-"
  )
    throw new AccessError("INVALID_REQUEST", 400);
  const content = new TextDecoder("latin1").decode(bytes);
  if (/\/(?:JavaScript|JS|Launch|EmbeddedFile|OpenAction|AA)\b/i.test(content))
    throw new AccessError("INVALID_REQUEST", 400);
  return bytes;
}
