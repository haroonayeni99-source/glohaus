import { beforeEach, expect, it, vi } from "vitest";
import { AccessError } from "@/modules/accounts/domain";
const stub = vi.hoisted(() => ({
  account: vi.fn(),
  queue: vi.fn(),
  create: vi.fn(),
  get: vi.fn(),
  set: vi.fn(),
  query: vi.fn(),
  available: true,
}));
vi.mock("@/lib/api-account", () => ({ withAccount: stub.account }));
vi.mock("@/modules/academy/public-catalogue", () => ({
  academyBrowsingAccess: async () => ({ available: stub.available }),
}));
vi.mock("@/modules/notifications/schedule", () => ({
  scheduleNotificationDelivery: stub.queue,
}));
vi.mock("@/modules/support/repository", () => ({
  createSupportRequest: stub.create,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: stub.get, set: stub.set }),
}));
import {
  POST,
  PATCH,
} from "@/app/api/v1/professional/academy/application/route";
const input = {
  kind: "trainer",
  name: "Training Studio",
  subjects: "Nail art",
  experience: "Five years of professional teaching experience.",
  qualifications: "Certificate in nail art",
  instructors: "",
};
const id = "0b51feb5-c404-495f-93eb-782bc4c2ead2";
const request = (
  body: unknown,
  origin = "https://www.glohaus.shop",
  method = "POST",
) =>
  new Request(
    "https://www.glohaus.shop/api/v1/professional/academy/application",
    {
      method,
      body: JSON.stringify(body),
      headers: { origin, "Content-Type": "application/json" },
    },
  );
beforeEach(() => {
  vi.resetAllMocks();
  stub.available = true;
  stub.create.mockResolvedValue(id);
  stub.account.mockImplementation(async (role, work) => {
    expect(role).toBe("professional");
    return work(
      { query: stub.query },
      {
        id: "verified-account",
        professionalId: "professional",
        email: "studio@example.test",
        roles: ["professional"],
      },
    );
  });
});
it("rejects cross-origin posts and replies before processing, and does not create requests when availability is paused", async () => {
  for (const call of [POST, PATCH])
    expect(
      (await call(request(input, "https://untrusted.example"))).status,
    ).toBe(403);
  stub.available = false;
  expect((await POST(request(input))).status).toBe(403);
  expect(stub.account).not.toHaveBeenCalled();
  expect(stub.queue).not.toHaveBeenCalled();
});
it("preserves the role boundary and never issues a receipt on failure", async () => {
  stub.account.mockRejectedValueOnce(new AccessError("FORBIDDEN", 403));
  expect((await POST(request(input))).status).toBe(403);
  expect(stub.set).not.toHaveBeenCalled();
  expect(stub.create).not.toHaveBeenCalled();
  expect(stub.queue).not.toHaveBeenCalled();
});
it("returns only a reference and stores an HttpOnly status receipt after submission", async () => {
  const response = await POST(request(input));
  expect(await response.json()).toEqual({ reference: id });
  expect(response.status).toBe(201);
  expect(stub.set).toHaveBeenCalledWith(
    expect.stringMatching(/^gh-trainer-/),
    expect.stringMatching(/^[a-f\d-]{36}\.[a-f\d]{64}$/),
    expect.objectContaining({
      httpOnly: true,
      sameSite: "lax",
      maxAge: 7776000,
    }),
  );
  expect(stub.queue).toHaveBeenCalledOnce();
});
it("prevents duplicate open applications and does not misreport a delivery failure as an approval", async () => {
  const first = await POST(request(input));
  expect(first.status).toBe(201);
  stub.get.mockReturnValue({ value: stub.set.mock.calls[0][1] });
  stub.query.mockResolvedValue({ rows: [{ status: "under_review" }] });
  expect((await POST(request(input))).status).toBe(409);
  expect(stub.create).toHaveBeenCalledOnce();
});
it("won't allow an applicant to set an approval or issue a staff reply", async () => {
  expect(
    (
      await PATCH(
        request({ message: "An update on my teaching.", staff: true }),
      )
    ).status,
  ).toBe(400);
  expect((await POST(request({ ...input, status: "verified" }))).status).toBe(
    400,
  );
  expect(stub.create).not.toHaveBeenCalled();
});
