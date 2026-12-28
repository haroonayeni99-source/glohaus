import { beforeEach, afterEach, expect, it, vi } from "vitest";
const stub = vi.hoisted(() => ({
  handle: vi.fn(),
  account: vi.fn(),
  identity: vi.fn(),
  query: vi.fn(),
}));
vi.mock("@vercel/blob/client", () => ({ handleUpload: stub.handle }));
vi.mock("@/lib/api-account", () => ({ withAccount: stub.account }));
vi.mock("@/lib/db", () => ({ withIdentity: stub.identity }));
vi.mock("@/modules/release-control/server", () => ({
  releaseAvailable: async () => true,
}));
import { POST } from "@/app/api/academy/videos/route";
const trainer = "00000000-0000-4000-8000-000000000091",
  id = "00000000-0000-4000-8000-000000000092";
const metadata = {
  trainerId: trainer,
  id,
  altText: "Training demonstration",
  identifiablePeople: 0,
  consentReferences: [],
  consentConfirmed: true,
  certificateDetailsHidden: true,
};
const pathname = `academy/videos/${trainer}/${id}.mp4`;
const request = (origin = "https://www.glohaus.shop") =>
  new Request("https://www.glohaus.shop/api/academy/videos", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify({ type: "blob.generate-client-token" }),
  });
beforeEach(() => {
  vi.resetAllMocks();
  stub.query.mockResolvedValue({ rows: [{ ready: true }] });
  for (const flag of ["ACADEMY_ENABLED", "ACADEMY_APPROVED"])
    vi.stubEnv(flag, "true");
  vi.stubEnv("BLOB_READ_WRITE_TOKEN", "private-fixture");
  stub.account.mockImplementation(async (role, work) => {
    expect(role).toBe("professional");
    return work(
      { query: stub.query },
      { id: trainer, authId: "current-account" },
    );
  });
  stub.identity.mockImplementation(async (auth, work) => {
    expect(auth).toBe("current-account");
    return work({ query: stub.query });
  });
});
afterEach(() => vi.unstubAllEnvs());
it("binds private upload tokens to the authenticated trainer path and original consent metadata", async () => {
  stub.handle.mockImplementation(async (options) => {
    const token = await options.onBeforeGenerateToken(
      pathname,
      JSON.stringify(metadata),
    );
    expect(token.maximumSizeInBytes).toBe(250 * 1024 * 1024);
    expect(token.addRandomSuffix).toBe(false);
    const payload = JSON.parse(token.tokenPayload);
    await options.onUploadCompleted({
      blob: { pathname, contentType: "video/mp4" },
      tokenPayload: JSON.stringify(payload),
    });
    return { ok: true };
  });
  expect((await POST(request())).status).toBe(200);
  expect(stub.query).toHaveBeenCalledWith(
    "SELECT beauty.academy_profile_photo_upload_access($1)",
    [trainer],
  );
  expect(stub.query).toHaveBeenCalledWith(
    "SELECT beauty.academy_video_register($1)",
    [expect.stringContaining('"mimeType":"video/mp4"')],
  );
});
it("rejects cross-origin tokens and forged callback paths without registration", async () => {
  stub.handle.mockImplementation(async (options) =>
    options.onBeforeGenerateToken(pathname, JSON.stringify(metadata)),
  );
  expect((await POST(request("https://untrusted.example"))).status).toBe(403);
  expect(stub.query).not.toHaveBeenCalled();
  stub.handle.mockImplementation(async (options) =>
    options.onUploadCompleted({
      blob: { pathname: pathname + ".html", contentType: "text/html" },
      tokenPayload: JSON.stringify({
        metadata,
        authId: "current-account",
        pathname,
      }),
    }),
  );
  expect((await POST(request())).status).toBe(400);
  expect(stub.identity).not.toHaveBeenCalled();
});
