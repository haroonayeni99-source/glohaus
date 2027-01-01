import { afterEach, expect, it, vi } from "vitest";
import { providerJson } from "@/modules/business-tools/oauth";
afterEach(() => vi.unstubAllGlobals());
it.each([
  [{ error: "invalid_client", error_codes: [7000222] }, "MICROSOFT_CLIENT_SECRET_EXPIRED"],
  [{ error: "invalid_client", error_codes: [7000215] }, "MICROSOFT_CLIENT_SECRET_INVALID"],
  [{ error: "invalid_grant" }, "MICROSOFT_INVALID_GRANT"],
  [{ error: "invalid_scope" }, "MICROSOFT_INVALID_SCOPE"],
  [{ error: "unknown-private-value" }, "RECONNECT_REQUIRED"],
])("keeps Microsoft token failures bounded and suppresses private payloads", async (body, category) => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ...body, error_description: "private-description", access_token: "private-token" }), { status: 400 })));
  await expect(providerJson("https://login.microsoftonline.com/common/oauth2/v2.0/token", {method:"POST",body:new URLSearchParams({grant_type:"authorization_code"})})).rejects.toThrow(new RegExp(`^${category}$`));
});
it("does not change other provider errors", async () => {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({error: "invalid_client", error_codes: [7000222]}), {status: 400})));
  await expect(providerJson("https://graph.microsoft.com/v1.0/me")).rejects.toThrow(/^RECONNECT_REQUIRED$/);
});

it("preserves existing automatic-refresh failure handling", async () => {
 vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({error:"invalid_client",error_codes:[7000222]}),{status:400})));
 await expect(providerJson("https://login.microsoftonline.com/common/oauth2/v2.0/token",{method:"POST",body:new URLSearchParams({grant_type:"refresh_token"})})).rejects.toThrow(/^RECONNECT_REQUIRED$/);
});
