import { afterEach, beforeEach, expect, it, vi } from "vitest";
const stub = vi.hoisted(() => ({
  query: vi.fn(),
  get: vi.fn(),
  worker: vi.fn(),
  record: vi.fn(),
  validate: vi.fn(),
}));
vi.mock("@/lib/api-account", () => ({
  withAccount: async (role: string, work: (db: unknown) => unknown) => {
    expect(role).toBe("customer");
    return work({ query: stub.query });
  },
}));
vi.mock("@/modules/payments/worker", () => ({
  withPaymentWorker: stub.worker,
}));
vi.mock("@vercel/blob", () => ({ get: stub.get }));
vi.mock("@/modules/shop/digital", () => ({
  assertDigitalDeliveryReady: () => {},
  validateDigitalPdf: stub.validate,
}));
import { GET } from "@/app/api/v1/account/digital-products/[id]/route";
const id = "11111111-1111-4111-8111-111111111111";
beforeEach(() => {
  vi.resetAllMocks();
  stub.worker.mockImplementation(async (work) => work({ query: stub.record }));
  stub.validate.mockResolvedValue(new Uint8Array([1, 2, 3]));
});
afterEach(() => vi.unstubAllEnvs());
it("denies absent buyer binding before fetching private bytes or recording access", async () => {
  stub.query.mockResolvedValue({ rows: [{ data: null }] });
  expect(
    (
      await GET(new Request("https://example.test"), {
        params: Promise.resolve({ id }),
      })
    ).status,
  ).toBe(404);
  expect(stub.get).not.toHaveBeenCalled();
  expect(stub.worker).not.toHaveBeenCalled();
});
it("never records delivery when the private object is missing", async () => {
  stub.query.mockResolvedValue({
    rows: [
      {
        data: {
          path: "private/path",
          fileId: id,
          customerId: id,
          filename: "book.pdf",
        },
      },
    ],
  });
  stub.get.mockResolvedValue(null);
  expect(
    (
      await GET(new Request("https://example.test"), {
        params: Promise.resolve({ id }),
      })
    ).status,
  ).toBe(404);
  expect(stub.worker).not.toHaveBeenCalled();
});
it("serves only private attachments and records the authorised original after validation", async () => {
  stub.query.mockResolvedValue({
    rows: [
      {
        data: {
          path: "private/path",
          fileId: id,
          customerId: id,
          filename: "book.pdf",
        },
      },
    ],
  });
  stub.get.mockResolvedValue({
    statusCode: 200,
    stream: new Response("pdf").body,
  });
  const r = await GET(new Request("https://example.test"), {
    params: Promise.resolve({ id }),
  });
  expect(r.status).toBe(200);
  expect(r.headers.get("cache-control")).toBe("private, no-store");
  expect(r.headers.get("content-security-policy")).toContain("sandbox");
  expect(r.headers.get("content-disposition")).toContain("attachment");
  expect(stub.record).toHaveBeenCalledWith(
    expect.stringContaining("record_digital_delivery"),
    [id, id, id],
  );
});
