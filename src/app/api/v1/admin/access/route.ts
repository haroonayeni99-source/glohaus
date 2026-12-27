import { withAccount } from "@/lib/api-account";
import { apiError, json } from "@/lib/http";
export async function GET() {
  try {
    await withAccount("admin", async () => undefined);
    return json({ access: "granted" });
  } catch (error) {
    return apiError(error);
  }
}
