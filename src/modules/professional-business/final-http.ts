import { apiError, json } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
export function capabilityError(error: unknown) {
  if (typeof error === "object" && error !== null && "code" in error) {
    const code = String(error.code);
    const message = "message" in error ? String(error.message) : "";
    if (code === "22023" && message === "INVALID_SETTLEMENT")
      return json({ error: { code: "SETTLEMENT_REQUIRES_REVIEW" } }, 409);
    if (code === "22023" && message === "ACTIVE_HOLD_EXISTS")
      return json({ error: { code: "ACTIVE_RESERVATION_EXISTS" } }, 409);
    if (code === "42501" && message === "FORBIDDEN")
      return apiError(new AccessError("FORBIDDEN", 403));
    if (code === "23P01")
      return apiError(new AccessError("BOOKING_CONFLICT", 409));
    if (["22023", "23505", "23514"].includes(code))
      return apiError(new AccessError("INVALID_REQUEST", 409));
  }
  return apiError(error);
}
