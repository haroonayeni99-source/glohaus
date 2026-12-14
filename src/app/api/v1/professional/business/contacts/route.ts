import { z } from "zod";
import { withAccount } from "@/lib/api-account";
import { apiError, assertSameOrigin, json, smallJson } from "@/lib/http";
import { AccessError } from "@/modules/accounts/domain";
import { requireBusinessSuite } from "@/modules/professional-business/repository";
import {
  contactsImportSchema,
  contactSchema,
} from "@/modules/professional-business/operations-domain";
import {
  contactList,
  importContacts,
} from "@/modules/professional-business/operations-repository";
import { csv } from "@/modules/professional-business/domain";
export async function GET(request: Request) {
  try {
    const query = new URL(request.url).searchParams;
    const rows = await withAccount("professional", async (db, a) => {
      requireBusinessSuite(a.professionalId!);
      return contactList(db, a.professionalId!, query.get("q") || "");
    });
    if (rows.length > 10000) throw new AccessError("INVALID_REQUEST", 400);
    if (query.get("format") !== "csv") return json({ contacts: rows });
    return new Response(
      csv([
        ["name", "email", "phone", "note"],
        ...rows.map((r) => [r.name, r.email, r.phone, r.note]),
      ]),
      {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition":
            'attachment; filename="glohaus-private-contacts.csv"',
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
        },
      },
    );
  } catch (e) {
    return apiError(e);
  }
}
export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const input = contactsImportSchema.safeParse(
      await smallJson(request, 700000),
    );
    if (!input.success) throw new AccessError("INVALID_REQUEST", 400);
    return json(
      await withAccount("professional", async (db, a) => {
        requireBusinessSuite(a.professionalId!);
        return importContacts(db, a.professionalId!, input.data);
      }),
    );
  } catch (e) {
    return apiError(e);
  }
}
export async function DELETE(request: Request) {
  try {
    assertSameOrigin(request);
    const p = z
      .object({ id: z.uuid() })
      .strict()
      .safeParse(await smallJson(request));
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    await withAccount("professional", async (db, a) => {
      requireBusinessSuite(a.professionalId!);
      const r = await db.query(
        "UPDATE beauty.professional_contacts SET archived=true,version=version+1,updated_at=now() WHERE id=$1 AND professional_id=$2 RETURNING id",
        [p.data.id, a.professionalId],
      );
      if (!r.rows.length) throw new AccessError("FORBIDDEN", 403);
    });
    return json({ saved: true });
  } catch (e) {
    return apiError(e);
  }
}

export async function PUT(request: Request) {
  try {
    assertSameOrigin(request);
    const p = contactSchema
      .extend({ version: z.number().int().positive() })
      .safeParse(await smallJson(request));
    if (!p.success) throw new AccessError("INVALID_REQUEST", 400);
    await withAccount("professional", async (db, a) => {
      requireBusinessSuite(a.professionalId!);
      const c = p.data;
      const r = await db.query(
        "UPDATE beauty.professional_contacts SET name=$1,email=$2,phone=$3,note=$4,version=version+1,updated_at=now() WHERE id=$5 AND professional_id=$6 AND version=$7 AND NOT archived RETURNING id",
        [c.name, c.email, c.phone, c.note, c.id, a.professionalId, c.version],
      );
      if (!r.rows.length) throw new AccessError("INVALID_REQUEST", 409);
    });
    return json({ saved: true });
  } catch (e) {
    return apiError(e);
  }
}
