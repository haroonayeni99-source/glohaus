import { intakeFor } from "@/modules/academy/professional-status";
import { applicationStates } from "@/modules/academy/trainer-intake";
import { BusinessOverview } from "@/components/professional-business/overview";
import { workspaceOverview } from "@/modules/professional-business/workspace";
import {
  businessSuiteReady,
  statementPeriod,
} from "@/modules/professional-business/domain";
import { myActivity } from "@/modules/professional-activity/repository";
import { professionalSetupProgress } from "@/modules/professionals/setup";
import { pageAccount } from "@/lib/page-access";
import { withIdentity } from "@/lib/db";
import { ProfessionalDashboard } from "@/components/professional-dashboard";
import { AuthFrame } from "@/components/auth-frame";
import { AccessMessage } from "@/components/access-message";
import { professionalDashboard } from "@/modules/dashboard/repository";
export const dynamic = "force-dynamic";
export const metadata = { title: "Your professional workspace" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const result = await pageAccount("professional");
  if (!result.account)
    return (
      <AuthFrame>
        <AccessMessage code={result.error} />
      </AuthFrame>
    );
  const data = await withIdentity(result.account.authId, (db) =>
    professionalDashboard(db, result.account.professionalId!),
  );
  const setup = await withIdentity(result.account.authId, (db) =>
    professionalSetupProgress(db, result.account!.professionalId!),
  );
  const activity = await withIdentity(result.account.authId, myActivity).catch(
    () => null,
  );
  let businessOverview: React.ReactNode = null;
  if (businessSuiteReady(result.account.professionalId!)) {
    const params = await searchParams;
    const period = statementPeriod(
      new URLSearchParams(
        Object.entries(params).filter(
          (x): x is [string, string] => typeof x[1] === "string",
        ),
      ),
    );
    if (!period)
      businessOverview = (
        <p role="alert">
          Choose a valid reporting period of no more than 366 days.
        </p>
      );
    else {
      const overview = await withIdentity(result.account.authId, (db) =>
        workspaceOverview(
          db,
          result.account!.professionalId!,
          period.from,
          period.to,
        ),
      ).catch(() => {
        console.error("Professional business overview unavailable");
        return null;
      });
      businessOverview = overview ? (
        <BusinessOverview compact data={overview} {...period} />
      ) : (
        <p role="alert">
          Business reporting is temporarily unavailable. Your appointments and
          existing workspace remain accessible. Please refresh to retry.
        </p>
      );
    }
  }
  const intake = await intakeFor(result.account);
  return (
    <ProfessionalDashboard
      academyLabel={intake ? "Application status" : "Become a Trainer"}
      academyStatus={
        intake === "unavailable"
          ? "Application status temporarily unavailable."
          : intake
            ? applicationStates[intake.status]
            : undefined
      }
      businessOverview={businessOverview}
      account={result.account}
      data={data}
      setup={setup}
      activity={activity}
    />
  );
}
