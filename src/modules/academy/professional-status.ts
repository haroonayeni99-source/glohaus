import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { withIdentity } from "@/lib/db";
import { type Account } from "@/modules/accounts/domain";
import {
  applicationStates,
  type Intake,
  readIntake,
  receiptName,
} from "./trainer-intake";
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
import {
  loadWorkspace,
  managementReady,
  canManage,
  trainingStatus,
} from "./professional-workspace";
export const trainingFor = cache(async (account: Account) => {
  if (!managementReady()) return null;
  try {
    return await withIdentity(account.authId, (db) =>
      loadWorkspace(db, account),
    );
  } catch {
    return "unavailable" as const;
  }
});
export async function professionalTrainingLink(account: Account) {
  const workspace = await trainingFor(account);
  if (workspace === "unavailable")
    return {
      academyLabel: "Application status",
      academyStatus: "Your training record is temporarily unavailable.",
    };
  const t = workspace?.trainer;
  if (t && workspace) {
    const manage = canManage(workspace);
    return {
      academyLabel: manage ? "Manage Courses" : "Application status",
      academyStatus: manage ? t.name : trainingStatus(t),
    };
  }
  const intake = await intakeFor(account);
  if (workspace && !workspace.canApply && !intake)
    return {
      academyLabel: "Academy training",
      academyStatus: "Applications are currently paused.",
    };
  return {
    academyLabel: intake ? "Application status" : "Become a Trainer",
    academyStatus:
      intake === "unavailable"
        ? "Application status temporarily unavailable."
        : intake
          ? applicationStates[intake.status]
          : undefined,
  };
}
