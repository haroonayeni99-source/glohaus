import { z } from "zod";
import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { noteSchema } from "@/modules/professional-business/domain";
import {
  requireBusinessSuite,
  clientRecord,
  saveClientNote,
} from "@/modules/professional-business/repository";
type Context = { params: Promise<{ id: string }> };
export async function GET(_request: Request, context: Context) {
  try {
    const { id } = await context.params;
    if (!z.uuid().safeParse(id).success)
      throw new AccessError("INVALID_REQUEST", 400);
    return json(
      await withAccount("professional", async (db, a) => {
        requireBusinessSuite(a.professionalId!);
        return clientRecord(db, a.professionalId!, id);
      }),
    );
  } catch (error) {
    return apiError(error);
  }
}
export async function PUT(request: Request, context: Context) {
  try {
    assertSameOrigin(request);
    const { id } = await context.params;
    const input = noteSchema.safeParse(await smallJson(request, 20000));
    if (!z.uuid().safeParse(id).success || !input.success)
      throw new AccessError("INVALID_REQUEST", 400);
    return json(
      await withAccount("professional", async (db, a) => {
        requireBusinessSuite(a.professionalId!);
        return saveClientNote(db, a.professionalId!, id, input.data);
      }),
    );
  } catch (error) {
    return apiError(error);
  }
}
