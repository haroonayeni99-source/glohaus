import { it, expect, vi } from "vitest";
import { discoverApplications } from "@/modules/application-discovery/read";
vi.mock("@/modules/support/repository", () => ({
  supportInbox: async () => [
    {
      id: "0de55c48-7261-45e4-8a83-592f72f68abe",
      name: "Private training studio",
      email: "studio@example.test",
      reference: "Academy application: training organisation",
      message: "Applicant supplied teaching and safety references",
      status: "open",
    },
    {
      id: "other",
      name: "Other enquiry",
      email: "other@example.test",
      reference: "Unrelated enquiry",
      message: "Unrelated",
      status: "open",
    },
  ],
}));
it("finds actual application name, email, evidence and reference within the disclosed window", async () => {
  for (const q of [
    "training studio",
    "studio@example.test",
    "teaching",
    "0de55c48",
  ]) {
    const query = vi.fn();
    const data = await discoverApplications({ query }, q);
    expect(data.matches).toHaveLength(1);
    expect(data.limited).toBe(true);
    expect(query).not.toHaveBeenCalled();
  }
});
it("uses a parameterised exact-case lookup for references beyond the legacy window", async () => {
  const id = "11111111-1111-4111-8111-111111111111";
  const query = vi.fn().mockResolvedValue({
    rows: [{ data: { id, status: "open", evidence: [], events: [] } }],
  });
  expect((await discoverApplications({ query }, id)).direct?.id).toBe(id);
  expect(query).toHaveBeenCalledWith(
    "SELECT beauty.support_case($1,NULL,true) AS data",
    [id],
  );
  expect(query.mock.calls.some((c) => /INSERT|UPDATE|DELETE/.test(c[0]))).toBe(
    false,
  );
});
it("does not turn malformed identifiers into queries and handles a missing exact case", async () => {
  const query = vi.fn().mockRejectedValue(Error("FORBIDDEN"));
  expect((await discoverApplications({ query }, "' OR 1=1")).direct).toBeNull();
  expect(query).not.toHaveBeenCalled();
  expect(
    (
      await discoverApplications(
        { query },
        "11111111-1111-4111-8111-111111111111",
      )
    ).direct,
  ).toBeNull();
});

it("uses the complete operational list without relabelling it as a legacy window", async () => {
  const requests = [
    {
      id: "older",
      name: "Older application",
      email: "older@example.test",
      reference: "Professional application: verification",
      message: "Evidence from an older application",
      status: "open",
      created_at: "2026-01-01T00:00:00Z",
    },
  ] as import("@/modules/support/domain").SupportRequest[];
  const query = vi.fn();
  const data = await discoverApplications({ query }, "older", {
    requests,
    limited: false,
  });
  expect(data.matches).toHaveLength(1);
  expect(data.limited).toBe(false);
  expect(query).not.toHaveBeenCalled();
});

it("propagates a failed exact lookup to the Owner retry view rather than reporting no case", async () => {
  const query = vi
    .fn()
    .mockRejectedValueOnce(
      Object.assign(new Error("read unavailable"), { code: "08006" }),
    );
  await expect(
    discoverApplications({ query }, "11111111-1111-4111-8111-111111111111"),
  ).rejects.toThrow("read unavailable");
});
