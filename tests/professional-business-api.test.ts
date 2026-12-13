import { afterEach, beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({
  account: vi.fn(),
  query: vi.fn(),
  ready: vi.fn(),
  client: vi.fn(),
  saveNote: vi.fn(),
  expense: vi.fn(),
  statement: vi.fn(),
}));
vi.mock("@/lib/api-account", () => ({ withAccount: m.account }));
vi.mock("@/modules/professional-business/repository", () => ({
  requireBusinessSuite: m.ready,
  clientRecord: m.client,
  saveClientNote: m.saveNote,
  addExpense: m.expense,
  businessStatement: m.statement,
}));
import {
  GET as readClient,
  PUT as writeClient,
} from "@/app/api/v1/professional/clients/[id]/record/route";
import {
  POST as addExpense,
  DELETE as voidExpense,
} from "@/app/api/v1/professional/business/expenses/route";
import { GET as statement } from "@/app/api/v1/professional/business/statement/route";
import {
  POST as joinWaiting,
  DELETE as leaveWaiting,
} from "@/app/api/v1/waiting-list/route";
import { AccessError } from "@/modules/accounts/domain";
const id = "11111111-1111-4111-8111-111111111111",
  context = { params: Promise.resolve({ id }) };
beforeEach(() => {
  m.account.mockImplementation((_role, work) =>
    work(
      { query: m.query },
      { id: "customer", authId: "owner", professionalId: "professional" },
    ),
  );
  m.query.mockResolvedValue({
    rows: [{ id, professional_id: "professional" }],
  });
  m.client.mockResolvedValue({
    notes: { note: "private", version: 1 },
    history: [],
  });
  m.saveNote.mockResolvedValue({ version: 2 });
  m.expense.mockResolvedValue({ id });
  m.statement.mockResolvedValue({ bookings: [], ledger: [], expenses: [] });
});
afterEach(() => vi.resetAllMocks());
function request(
  body: unknown,
  method = "POST",
  origin = "https://www.glohaus.shop",
) {
  return new Request(
    "https://www.glohaus.shop/api/v1/professional/business/expenses",
    {
      method,
      headers: { origin, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}
it("requires authenticated professional access and never trusts a supplied professional ID", async () => {
  m.account.mockRejectedValueOnce(new AccessError("UNAUTHENTICATED", 401));
  expect(
    (await readClient(new Request("https://www.glohaus.shop"), context)).status,
  ).toBe(401);
  expect(m.account).toHaveBeenCalledWith("professional", expect.any(Function));
  expect(
    (
      await writeClient(
        request(
          { note: "private", version: 1, professionalId: "spoof" },
          "PUT",
        ),
        context,
      )
    ).status,
  ).toBe(400);
  expect(m.saveNote).not.toHaveBeenCalled();
});
it("rejects CSRF before accessing notes, expenses or waiting lists", async () => {
  for (const call of [
    () =>
      writeClient(
        request(
          { note: "private", version: 1 },
          "PUT",
          "https://attacker.test",
        ),
        context,
      ),
    () => addExpense(request({}, "POST", "https://attacker.test")),
    () => voidExpense(request({ id }, "DELETE", "https://attacker.test")),
    () => joinWaiting(request({}, "POST", "https://attacker.test")),
    () => leaveWaiting(request({ id }, "DELETE", "https://attacker.test")),
  ])
    expect((await call()).status).toBe(403);
  expect(m.account).not.toHaveBeenCalled();
});
it("takes note ownership and version checks from the authenticated account", async () => {
  const response = await writeClient(
    request({ note: "private", version: 1 }, "PUT"),
    context,
  );
  expect(response.status).toBe(200);
  expect(m.ready).toHaveBeenCalledWith("professional");
  expect(m.saveNote).toHaveBeenCalledWith(
    expect.anything(),
    "professional",
    id,
    { note: "private", version: 1 },
  );
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  m.saveNote.mockRejectedValueOnce(new AccessError("BOOKING_CONFLICT", 409));
  expect(
    (await writeClient(request({ note: "stale", version: 0 }, "PUT"), context))
      .status,
  ).toBe(409);
});
it("keeps the release gate closed before touching private records", async () => {
  m.ready.mockImplementation(() => {
    throw new AccessError("UNAVAILABLE", 409);
  });
  expect(
    (
      await statement(
        new Request(
          "https://www.glohaus.shop/api/v1/professional/business/statement",
        ),
      )
    ).status,
  ).toBe(409);
  expect(m.statement).not.toHaveBeenCalled();
});
it("validates explicit waitlist consent and service eligibility before calling the narrow procedure", async () => {
  const body = {
    serviceId: id,
    fromDate: "2027-01-01",
    untilDate: "2027-01-02",
    startMinute: 480,
    endMinute: 1080,
    consent: true,
  };
  expect((await joinWaiting(request({ ...body, consent: false }))).status).toBe(
    400,
  );
  expect(m.account).not.toHaveBeenCalled();
  expect((await joinWaiting(request(body))).status).toBe(200);
  expect(m.account).toHaveBeenCalledWith("customer", expect.any(Function));
  expect(m.query).toHaveBeenLastCalledWith(
    "SELECT beauty.join_waitlist($1,$2,$3,$4,$5) AS id",
    [id, "2027-01-01", "2027-01-02", 480, 1080],
  );
});
it("exports private CSV with safe quoting and signed journal values rather than fabricated totals", async () => {
  m.statement.mockResolvedValue({
    bookings: [
      {
        id,
        service: "=BAD()",
        startsAt: "2026-12-13",
        status: "completed",
        capturedPence: 4500,
        refundedPence: 500,
      },
    ],
    ledger: [
      {
        id,
        recordedAt: "2026-12-13",
        kind: "refund",
        account: "professional_available",
        amountPence: -500,
      },
    ],
    expenses: [],
  });
  const response = await statement(
    new Request(
      "https://www.glohaus.shop/api/v1/professional/business/statement?from=2026-12-01&to=2026-12-13&format=csv",
    ),
  );
  const text = await response.text();
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
  expect(text).toContain("'=BAD()");
  expect(text).toContain('"-500"');
  expect(response.headers.get("content-disposition")).toContain(
    "glohaus-records-2026-12-01-2026-12-13.csv",
  );
});
it("voids only an owned expense and rejects malformed report ranges", async () => {
  m.query.mockResolvedValueOnce({ rows: [] });
  expect((await voidExpense(request({ id }, "DELETE"))).status).toBe(403);
  expect(
    (
      await statement(
        new Request(
          "https://www.glohaus.shop/api/v1/professional/business/statement?from=bad",
        ),
      )
    ).status,
  ).toBe(400);
});
