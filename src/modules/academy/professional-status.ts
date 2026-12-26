import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { withIdentity } from "@/lib/db";
import { type Account } from "@/modules/accounts/domain";
import { type Intake, readIntake, receiptName } from "./trainer-intake";
export const intakeFor = cache(
  async (account: Account): Promise<Intake | null | "unavailable"> => {
    if (!account.professionalId || !account.roles.includes("professional"))
      return null;
    const receipt = (await cookies()).get(receiptName(account.id))?.value;
    if (!receipt) return null;
    try {
      return await withIdentity(account.authId, (db) =>
        readIntake(db, account, receipt),
      );
    } catch {
      return "unavailable";
    }
  },
);
