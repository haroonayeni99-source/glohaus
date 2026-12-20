import { renderToStaticMarkup } from "react-dom/server";
import * as React from "react";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { EmailAuthForm } from "@/components/email-auth-form";

const mocks = vi.hoisted(() => ({
  setters: [] as ReturnType<typeof vi.fn>[],
  signIn: vi.fn(),
  signUp: vi.fn(),
  resend: vi.fn(),
  signOut: vi.fn(),
  refreshSession: vi.fn(),
  getSession: vi.fn(),
  push: vi.fn(),
  fetch: vi.fn(),
}));
vi.mock("react", async (original) => ({
  ...(await original<typeof React>()),
  useState: (initial: unknown) => {
    const setter = vi.fn();
    mocks.setters.push(setter);
    return [initial, setter];
  },
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: {
      signInWithPassword: mocks.signIn,
      signUp: mocks.signUp,
      resend: mocks.resend,
      signOut: mocks.signOut,
      refreshSession: mocks.refreshSession,
      getSession: mocks.getSession,
    },
  }),
}));
const NativeFormData = globalThis.FormData;
const credentials = new NativeFormData();
credentials.set("email", "test@example.com");
credentials.set("password", "test-password");
beforeEach(() => {
  credentials.set("firstName", "Test");
  credentials.set("lastName", "Customer");
  vi.resetAllMocks();
  mocks.signOut.mockResolvedValue({ error: null });
  mocks.setters.length = 0;
  vi.stubGlobal("React", React);
  vi.stubGlobal(
    "FormData",
    class {
      constructor() {
        return credentials;
      }
    },
  );
  vi.stubGlobal("fetch", mocks.fetch);
  vi.stubGlobal("window", { setTimeout, location: { origin: "https://www.glohaus.shop", href: "https://www.glohaus.shop/sign-up", } });
});
afterEach(() => vi.unstubAllGlobals());
async function submit(
  mode: "sign-in" | "sign-up",
  audience: "customer" | "professional" = "customer",
  requestedDestination?: string,
  isolatedPreview = false,
) {
  const tree = EmailAuthForm({
    isolatedPreview,
    mode,
    audience,
    redirectTo: requestedDestination ?? (audience === "professional" ? "/professional" : "/account"),
  });
  expect(tree.props.action).toBeUndefined();
  const preventDefault = vi.fn();
  await tree.props.onSubmit({ preventDefault, currentTarget: {} });
  expect(preventDefault).toHaveBeenCalled();
}
describe("email authentication submission", () => {
  it.each([
    ["/cart", "/cart"],
    ["/account/invite?ref=GC0123456789ABCDEF", "/account/invite?ref=GC0123456789ABCDEF"],
    ["/p/studio?bookDate=2030-01-01", "/p/studio?bookDate=2030-01-01"],
    ["/\t/attacker.example", "/account"],
  ])("keeps a safe signup continuation in the confirmation email: %j", async (destination, expected) => {
    mocks.signUp.mockResolvedValue({ data: { session: null }, error: null });
    await submit("sign-up", "customer", destination);
    const callback = new URL(mocks.signUp.mock.calls[0][0].options.emailRedirectTo);
    expect(callback.origin).toBe("https://www.glohaus.shop");
    expect(callback.searchParams.get("next")).toBe(expected);
    expect(mocks.push).not.toHaveBeenCalled();
  });
  it("keeps professional email confirmation in the required onboarding flow", async () => {
    mocks.signUp.mockResolvedValue({ data: { session: null }, error: null });
    await submit("sign-up", "professional", "/cart");
    const callback = new URL(mocks.signUp.mock.calls[0][0].options.emailRedirectTo);
    expect(callback.searchParams.get("next")).toBe("/onboarding?intent=professional");
  });
  it("returns a customer to their cart after a successful password sign-in", async () => {
    mocks.signIn.mockResolvedValue({ data: { session: {}, user: {} }, error: null });
    mocks.fetch.mockResolvedValueOnce(Response.json({ redirectTo: "/account" }))
      .mockResolvedValueOnce(Response.json({ account: { roles: ["customer"] } }));
    await submit("sign-in", "customer", "/cart");
    expect(mocks.push).toHaveBeenCalledWith("/cart");
  });
  it.each(["sign-in", "sign-up"] as const)(
    "recovers from rejected %s requests without redirecting",
    async (mode) => {
      mocks.signIn.mockRejectedValue(new Error("offline"));
      mocks.signUp.mockRejectedValue(new Error("offline"));
      await submit(mode);
      expect(mocks.setters[0]).toHaveBeenLastCalledWith(
        expect.stringContaining("Check your connection"),
      );
      expect(mocks.setters[1]).toHaveBeenLastCalledWith(false);
      expect(mocks.push).not.toHaveBeenCalled();
    },
  );
  it("saves optional full-name display data on customer signup", async () => {
    mocks.signUp.mockResolvedValue({ data: { session: null }, error: null });
    await submit("sign-up");
    expect(mocks.signUp).toHaveBeenCalledWith(expect.objectContaining({options:expect.objectContaining({data:{glohaus_audience:"customer",first_name:"Test",last_name:"Customer"}})}));
    expect(mocks.fetch).not.toHaveBeenCalled();
  });
  it("allows first-name-only signup", async () => {
    credentials.set("lastName", "");
    mocks.signUp.mockResolvedValue({ data: { session: null }, error: null });
    await submit("sign-up");
    expect(mocks.signUp).toHaveBeenCalledWith(expect.objectContaining({options:expect.objectContaining({data:expect.objectContaining({first_name:"Test",last_name:""})})}));
  });
  it("rejects missing first names before creating a customer login", async () => {
    credentials.set("firstName", " ");
    await submit("sign-up");
    expect(mocks.signUp).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });
  it("recovers when internal account provisioning is unavailable", async () => {
    mocks.signIn.mockResolvedValue({
      data: { session: {}, user: {} },
      error: null,
    });
    mocks.fetch.mockRejectedValue(new Error("offline"));
    await submit("sign-in");
    expect(mocks.setters[1]).toHaveBeenLastCalledWith(false);
    expect(mocks.push).not.toHaveBeenCalled();
  });
  it("waits for email confirmation without provisioning an unverified account", async () => {
    mocks.signUp.mockResolvedValue({ data: { session: null }, error: null });
    await submit("sign-up", "professional");
    expect(mocks.setters[2]).toHaveBeenLastCalledWith("test@example.com");
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });
  it("sends authenticated professional signups to professional onboarding", async () => {
    mocks.signUp.mockResolvedValue({ data: { session: {} }, error: null });
    await submit("sign-up", "professional");
    expect(mocks.push).toHaveBeenCalledWith("/onboarding?intent=professional");
  });
  it("routes a signed-in professional using the server account", async () => {
    mocks.signIn.mockResolvedValue({
      data: { session: {}, user: {} },
      error: null,
    });
    mocks.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ redirectTo: "/account" }),
    });
    mocks.fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({ account: { roles: ["customer", "professional"] } }),
    });
    await submit("sign-in", "professional");
    expect(mocks.push).toHaveBeenCalledWith("/professional");
  });
  it("rejects provider errors without provisioning or navigating", async () => {
    mocks.signIn.mockResolvedValue({ data: { session: null }, error: { message: "Invalid login credentials" } });
    await submit("sign-in");
    expect(mocks.signOut).toHaveBeenCalledWith({ scope: "local" });
    expect(mocks.setters[0]).toHaveBeenLastCalledWith("Invalid login credentials");
    expect(mocks.fetch).not.toHaveBeenCalled();
    expect(mocks.push).not.toHaveBeenCalled();
  });
  it("refreshes the cookie session once before retrying account provisioning", async () => {
    mocks.signIn.mockResolvedValue({ data: { session: {}, user: {} }, error: null });
    mocks.refreshSession.mockResolvedValue({ data: { session: {} }, error: null });
    mocks.fetch.mockResolvedValueOnce({ ok: false, status: 401 })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ redirectTo: "/account" }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ account: { roles: ["customer"] } }) });
    await submit("sign-in");
    expect(mocks.refreshSession).toHaveBeenCalledTimes(1);
    expect(mocks.fetch).toHaveBeenCalledTimes(3);
    expect(mocks.push).toHaveBeenCalledWith("/account");
  });
  it("stops after unsuccessful session repair instead of granting account access", async () => {
    mocks.signIn.mockResolvedValue({ data: { session: {}, user: {} }, error: null });
    mocks.refreshSession.mockResolvedValue({ data: { session: null }, error: { message: "Expired" } });
    mocks.fetch.mockResolvedValue({ ok: false, status: 401, json: async () => ({}) });
    await submit("sign-in");
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    expect(mocks.push).not.toHaveBeenCalled();
    expect(mocks.setters[0]).toHaveBeenLastCalledWith(expect.stringContaining("sign in again"));
  });

});

describe("sign-in entry copy", () => {
  it.each([
    ["sign-in", "customer", true, "Owner / Admin sign in", "Sign in as Owner / Admin"],
    ["sign-in", "customer", false, "Customer sign in", "Sign in as customer"],
    ["sign-in", "professional", true, "GLOHAUS PRO sign in", "Sign in to GLOHAUS PRO"],
    ["sign-up", "customer", true, "Create your account", "Create account"],
  ] as const)("labels %s/%s explicitly without changing its audience", (mode, audience, ownerEntry, title, button) => {
    const markup = renderToStaticMarkup(EmailAuthForm({ mode, audience, ownerEntry, redirectTo: "/admin" }));
    expect(markup).toContain(`<h1>${title}</h1>`);
    expect(markup.match(/<button[^>]*>(.*?)<\/button>/s)?.[1].replace(/<[^>]*>/g, "")).toBe(button);
    if (mode === "sign-in" && audience === "customer" && ownerEntry) {
      expect(markup).toContain("assigned Owner or Admin access");
      expect(markup).toContain("Need a separate customer account?");
    }
    expect(mocks.signIn).not.toHaveBeenCalled();
    expect(mocks.signUp).not.toHaveBeenCalled();
  });
});

it("sends isolated signup confirmation back to its own preview", async () => {
  vi.stubGlobal("window", { setTimeout, location: { href: "https://validation.vercel.app/sign-up" } });
  mocks.signUp.mockResolvedValue({ data: { session: null }, error: null });
  await submit("sign-up", "customer", "/account", true);
  expect(mocks.signUp.mock.calls[0][0].options.emailRedirectTo).toBe("https://validation.vercel.app/auth/callback?next=%2Faccount");
});
