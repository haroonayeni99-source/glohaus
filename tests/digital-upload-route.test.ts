import { beforeEach, afterEach, it, expect, vi } from "vitest";
const stub = vi.hoisted(() => ({
  query: vi.fn(),
  put: vi.fn(),
  del: vi.fn(),
  validate: vi.fn(),
}));
vi.mock("@/lib/api-account", () => ({
  withAccount: async (role: string, work: (db: unknown) => unknown) => {
    expect(role).toBe("professional");
    return work({ query: stub.query });
  },
}));
vi.mock("@vercel/blob", () => ({ put: stub.put, del: stub.del }));
vi.mock("@/modules/shop/digital", () => ({
  assertDigitalDeliveryReady: () => {},
  validateDigitalPdf: stub.validate,
}));
import { POST } from "@/app/api/v1/professional/products/digital/route";
const id = "11111111-1111-4111-8111-111111111111";
function request() {
  const form = new FormData();
  form.set("productId", id);
  form.set("file", new File(["pdf"], "file.pdf", { type: "application/pdf" }));
  return new Request(
    "https://www.glohaus.shop/api/v1/professional/products/digital",
    {
      method: "POST",
      headers: { origin: "https://www.glohaus.shop" },
      body: form,
    },
  );
}
beforeEach(() => {
  vi.resetAllMocks();
  stub.del.mockResolvedValue(undefined);
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "fixture-private");
  stub.validate.mockResolvedValue(new Uint8Array([1, 2, 3]));
});
afterEach(() => vi.unstubAllEnvs());
it("denies other-owner and published products before private storage", async () => {
  for (const rows of [[], [{ id, status: "published" }]]) {
    stub.query.mockResolvedValue({ rows: [{ data: rows }] });
    expect((await POST(request())).status).toBe(403);
  }
  expect(stub.put).not.toHaveBeenCalled();
});
it("rejects invalid documents before storing anything", async () => {
  stub.query.mockResolvedValue({ rows: [{ data: [{ id, status: "draft" }] }] });
  stub.validate.mockRejectedValue(new Error("invalid"));
  expect((await POST(request())).status).toBeGreaterThanOrEqual(400);
  expect(stub.put).not.toHaveBeenCalled();
});
it("uses private upload and binds the returned path inside a fresh ownership transaction", async () => {
  stub.query
    .mockResolvedValueOnce({ rows: [{ data: [{ id, status: "draft" }] }] })
    .mockResolvedValueOnce({ rows: [{ id }] });
  stub.put.mockImplementation(async (path) => ({ pathname: path }));
  expect((await POST(request())).status).toBe(201);
  expect(stub.put).toHaveBeenCalledWith(
    expect.stringContaining("digital-products/" + id),
    expect.any(Buffer),
    expect.objectContaining({ access: "private" }),
  );
  expect(stub.query).toHaveBeenLastCalledWith(
    expect.stringContaining("attach_my_digital_product"),
    [id, expect.any(String), "file.pdf", 3],
  );
});
it("cleans the new private object when final ownership binding fails", async () => {
  stub.query
    .mockResolvedValueOnce({ rows: [{ data: [{ id, status: "draft" }] }] })
    .mockRejectedValueOnce(new Error("binding"));
  stub.put.mockImplementation(async (path) => ({ pathname: path }));
  expect((await POST(request())).status).toBeGreaterThanOrEqual(400);
  expect(stub.del).toHaveBeenCalledWith(
    expect.stringContaining("digital-products/" + id),
  );
});

it("rejects cross-origin and oversized multipart bodies before storage", async () => {
  const r = request();
  const foreign = new Request(r, {
    headers: {
      origin: "https://other.example",
      "content-type": r.headers.get("content-type")!,
    },
  });
  expect((await POST(foreign)).status).toBe(403);
  const large = new Request(
    "https://www.glohaus.shop/api/v1/professional/products/digital",
    {
      method: "POST",
      headers: {
        origin: "https://www.glohaus.shop",
        "content-type": "multipart/form-data; boundary=fixture",
      },
      body: new Uint8Array(5300001),
    },
  );
  expect((await POST(large)).status).toBe(413);
  expect(stub.put).not.toHaveBeenCalled();
});
