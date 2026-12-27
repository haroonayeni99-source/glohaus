import { beforeEach, expect, it, vi } from "vitest";
import {
  applicationSchema,
  readIntake,
  submitIntake,
  applicationStates,
  replyToReview,
} from "@/modules/academy/trainer-intake";
import type { Account } from "@/modules/accounts/domain";
import { createSupportRequest } from "@/modules/support/repository";
vi.mock("@/modules/support/repository", () => ({
  createSupportRequest: vi.fn(),
}));
const submit = vi.mocked(createSupportRequest);
const query = vi.fn(),
  db = { query };
const id = "34124375-3192-462f-9c24-e8a29577b465";
const account: Account = {
  id: "pro-a",
  professionalId: "one",
  authId: "a",
  displayName: "Professional",
  roles: ["professional"],
  status: "active",
  email: "staff@example.test",
};
const input = {
  kind: "trainer",
  name: "Teaching studio",
  subjects: "Braiding",
  experience: "Six years teaching foundation courses.",
  qualifications: "Attendance certificates",
  instructors: "",
};
beforeEach(() => {
  vi.resetAllMocks();
  submit.mockResolvedValue(id);
});
it("does not let customers, organisations without instructors or untrusted account fields through", async () => {
  await expect(
    submitIntake(db, { ...account, roles: ["customer"] }, input, "rate"),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    submitIntake(db, { ...account, professionalId: null }, input, "rate"),
  ).rejects.toMatchObject({ status: 403 });
  for (const v of [
    { kind: "organisation" },
    { email: "spoof@example.test" },
    { action: "verify" },
    { user_id: "other" },
    { role: "owner" },
    { status: "verified" },
  ]) {
    await expect(
      submitIntake(db, account, { ...input, ...v }, "rate"),
    ).rejects.toMatchObject({ status: 400 });
  }
  expect(submit).not.toHaveBeenCalled();
});
it("records a professional review request using the authenticated address, not payment or publishing authority", async () => {
  const saved = await submitIntake(
    db,
    account,
    { ...input, kind: "organisation", instructors: "Nail artistry lead" },
    "rate",
  );
  expect(submit).toHaveBeenCalledWith(
    db,
    expect.objectContaining({
      topic: "Professional account",
      email: account.email,
      message: expect.stringContaining("Nail artistry lead"),
    }),
    "rate",
    expect.stringMatching(/^[a-f0-9]{64}$/),
  );
  expect(saved.receipt.split(".")[1]).not.toBe(submit.mock.calls[0][3]);
  expect(saved.id).toBe(id);
});
it("binds the server proof to one professional and never treats case closure as approval", async () => {
  const saved = await submitIntake(db, account, input, "rate");
  const expected = submit.mock.calls[0][3];
  query.mockImplementation(async (sql: string, values: string[]) => {
    expect(sql).toContain("beauty.support_case($1::uuid,$2,false)");
    expect(sql).toContain("fromStaff");
    expect(sql).toContain("public");
    if (values[1] !== expected) throw Error("FORBIDDEN");
    return { rows: [{ status: "resolved", reply: "Please see our reply." }] };
  });
  await expect(
    readIntake(db, { ...account, id: "pro-b" }, saved.receipt),
  ).rejects.toThrow("FORBIDDEN");
  const review = await readIntake(db, account, saved.receipt);
  expect(review?.status).toBe("resolved");
  expect(applicationStates.resolved).toBe("Review closed");
  await expect(
    replyToReview(db, account, saved.receipt, "Here is my update."),
  ).rejects.toMatchObject({ status: 403 });
  expect(
    query.mock.calls.some((c) => c[0].includes("reply_support_case")),
  ).toBe(false);
});
it("fails closed for a malformed receipt and distinguishes missing status from a new applicant", async () => {
  expect(await readIntake(db, account)).toBeNull();
  await expect(readIntake(db, account, "broken")).rejects.toMatchObject({
    status: 403,
  });
  expect(query).not.toHaveBeenCalled();
  const { receipt } = await submitIntake(db, account, input, "rate");
  query.mockResolvedValue({ rows: [{ status: "verified" }] });
  await expect(readIntake(db, account, receipt)).rejects.toMatchObject({
    status: 503,
  });
});
it("uses a non-staff private reply and does not accept an application decision", async () => {
  const { receipt } = await submitIntake(db, account, input, "rate");
  query.mockResolvedValue({ rows: [{ status: "awaiting_customer" }] });
  await replyToReview(
    db,
    account,
    receipt,
    "Further teaching experience details",
  );
  expect(query).toHaveBeenLastCalledWith(
    expect.stringContaining("reply_support_case($1::uuid,$2,$3,false)"),
    [id, submit.mock.calls[0][3], "Further teaching experience details"],
  );
});

it("accepts a skilled applicant with no formal qualifications and preserves the review evidence", async () => {
  const evidence = {
    ...input,
    qualifications: "",
    portfolio: "Demonstration references",
    outline: "Safe braiding basics; no certificate",
    approach: "Show, practise and check understanding",
    safety: "Supervised work with safe tools",
  };
  await submitIntake(db, account, evidence, "rate");
  const request = submit.mock.calls[0][1];
  expect(request.message).toContain("None declared");
  for (const key of ["portfolio", "outline", "approach", "safety"] as const)
    expect(request.message).toContain(evidence[key]);
  expect(request.message).toContain(
    "Do not treat platform approval as accreditation",
  );
  expect(request.email).toBe(account.email);
});
it("keeps the maximum organisation submission inside the existing support message limit", async () => {
  const raw = {
    kind: "organisation",
    name: "n".repeat(100),
    subjects: "s".repeat(250),
    experience: "e".repeat(800),
    qualifications: "q".repeat(400),
    instructors: "i".repeat(450),
    portfolio: "p".repeat(350),
    outline: "o".repeat(350),
    approach: "a".repeat(350),
    safety: "s".repeat(350),
  };
  expect(applicationSchema.safeParse(raw).success).toBe(true);
  await submitIntake(db, account, raw, "rate");
  expect(submit.mock.calls[0][1].message.length).toBeLessThanOrEqual(4000);
});
