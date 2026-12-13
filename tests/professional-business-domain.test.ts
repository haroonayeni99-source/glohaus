import { afterEach, expect, it, vi } from "vitest";
import {
  businessSuiteReady,
  csv,
  expenseSchema,
  noteSchema,
  statementPeriod,
  waitingSchema,
} from "@/modules/professional-business/domain";
afterEach(() => vi.unstubAllEnvs());
it("keeps public release off and allows only exact professional test identities", () => {
  vi.stubEnv("PROFESSIONAL_BUSINESS_SUITE_ENABLED", "false");
  vi.stubEnv(
    "PROFESSIONAL_BUSINESS_SUITE_TEST_PROFESSIONAL_IDS",
    " allowed ,other",
  );
  expect(businessSuiteReady()).toBe(false);
  expect(businessSuiteReady("allowed")).toBe(true);
  expect(businessSuiteReady("allow")).toBe(false);
  vi.stubEnv("PROFESSIONAL_BUSINESS_SUITE_ENABLED", "true");
  expect(businessSuiteReady()).toBe(true);
});
it("validates explicit waiting-list consent, bounded intervals and real service identity", () => {
  const valid = {
    serviceId: "11111111-1111-4111-8111-111111111111",
    fromDate: "2027-01-01",
    untilDate: "2027-01-20",
    startMinute: 480,
    endMinute: 1080,
    consent: true,
  };
  expect(waitingSchema.safeParse(valid).success).toBe(true);
  for (const edit of [
    { consent: false },
    { untilDate: "2028-01-01" },
    { endMinute: 200 },
    { customerId: "spoof" },
    { serviceId: "bad" },
  ])
    expect(waitingSchema.safeParse({ ...valid, ...edit }).success).toBe(false);
});
it("requires integer pence and a unique expense ID and versioned bounded notes", () => {
  expect(
    expenseSchema.safeParse({
      id: "11111111-1111-4111-8111-111111111111",
      incurredOn: "2026-12-13",
      category: "supplies",
      description: "Test",
      amountPence: 1234,
    }).success,
  ).toBe(true);
  expect(
    noteSchema.safeParse({ note: "a".repeat(4001), version: 0 }).success,
  ).toBe(false);
  expect(noteSchema.safeParse({ note: "private", version: -1 }).success).toBe(
    false,
  );
});
it("rejects unbounded or reversed statement date filters", () => {
  expect(
    statementPeriod(new URLSearchParams("from=2026-12-01&to=2026-12-13")),
  ).toEqual({ from: "2026-12-01", to: "2026-12-13" });
  for (const query of [
    "from=bad",
    "from=2026-12-13&to=2026-12-01",
    "from=2020-01-01&to=2026-12-01",
  ])
    expect(statementPeriod(new URLSearchParams(query))).toBeNull();
});
it("quotes CSV safely, prevents spreadsheet injection and retains signed numeric journal amounts", () => {
  const value = csv([
    ["=IMPORTXML(1)", "+cmd", " @cmd", "line\nbreak", 'a"b', -200, 1234],
  ]);
  expect(value).toContain('"\'=IMPORTXML(1)"');
  expect(value).toContain('"\'+cmd"');
  expect(value).toContain('"\' @cmd"');
  expect(value).toContain('"a""b"');
  expect(value).toContain('"-200","1234"');
  expect(value.startsWith("\uFEFF")).toBe(true);
});
