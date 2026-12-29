import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import {
  changeWorkspace,
  managementReady,
} from "@/modules/academy/professional-workspace";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    if (!managementReady()) throw new AccessError("FORBIDDEN", 403);
    const body = await smallJson(request, 65536);
    await withAccount("professional", (db, account) =>
      changeWorkspace(db, account, body),
    );
    return json({ saved: true });
  } catch (e) {
    if (
      typeof e === "object" &&
      e !== null &&
      "code" in e &&
      e.code === "40001"
    )
      return json({ error: { code: "REVISION_CONFLICT" } }, 409);
    if (
      typeof e === "object" &&
      e !== null &&
      "code" in e &&
      ["22023", "23514", "23503", "23505", "42501"].includes(String(e.code))
    )
      return json(
        {
          error: {
            code:
              e.code === "42501" ? "VERIFICATION_REQUIRED" : "INVALID_REQUEST",
          },
        },
        e.code === "42501" ? 403 : 400,
      );
    return apiError(e, {
      operation: "academy.training",
      code: "SAVE_UNAVAILABLE",
    });
  }
}
