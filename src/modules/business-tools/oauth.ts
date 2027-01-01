import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import type { Provider } from "./domain";
import { encryptionReady, seal, unseal } from "./secrets";
export type Tokens = {
  outlook?: {
    accountId: string;
    calendarId?: string;
    calendarName?: string;
    availabilityIds?: string[];
    timeZone?: string;
    write: boolean;
  };
  google?: {
    accountId: string;
    calendarId?: string;
    calendarName?: string;
    availabilityIds?: string[];
    timeZone?: string;
    write: boolean;
  };
  instagram?: {
    appId: string;
    userIds: string[];
    authorizationStarted: number;
  };
  tiktokApp?: "sandbox" | "production";
  accessToken: string;
  refreshToken?: string;
  expiresAt: number;
  feedUrl?: string;
  watch?: import("./watch").CalendarWatch;
};
export type OAuthState = {
  nonce: string;
  authId: string;
  professionalId: string;
  provider: Provider;
  verifier: string;
  expiresAt: number;
  writeCalendar: boolean;
};
const names = {
  google: "GOOGLE_CALENDAR",
  outlook: "MICROSOFT_CALENDAR",
  instagram: "INSTAGRAM",
  tiktok: "TIKTOK",
  ics: "ICS",
};
export function configuration(provider: Provider, professionalId?: string) {
  const sandbox =
    provider === "tiktok" &&
    Boolean(professionalId) &&
    (process.env.TIKTOK_SANDBOX_PROFESSIONAL_IDS || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
      .includes(professionalId!);
  const prefix = sandbox ? "TIKTOK_SANDBOX" : names[provider];
  const origin = process.env.GLOHAUS_PUBLIC_URL || "https://www.glohaus.shop";
  const base = new URL(origin);
  if (
    base.protocol !== "https:" ||
    !["glohaus.shop", "www.glohaus.shop"].includes(base.hostname)
  )
    throw Error("NOT_CONFIGURED");
  return {
    sandbox,
    clientId: process.env[`${prefix}_CLIENT_ID`] || "",
    secret: process.env[`${prefix}_CLIENT_SECRET`] || "",
    redirectUri: `${base.origin}/api/v1/professional/connections/${provider}/callback`,
  };
}
export function providerReady(provider: Provider, professionalId?: string) {
  if (!encryptionReady()) return false;
  if (provider === "ics") return true;
  if (
    provider === "instagram" &&
    !/^v\d+\.\d+$/.test(process.env.INSTAGRAM_API_VERSION || "")
  )
    return false;
  const config = configuration(provider, professionalId);
  const instagramTestAccount =
    provider === "instagram" &&
    Boolean(professionalId) &&
    (process.env.INSTAGRAM_TEST_PROFESSIONAL_IDS || "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean)
      .includes(professionalId!);
  const providerTestAccount =
    ["google", "outlook", "tiktok"].includes(provider) &&
    Boolean(professionalId) &&
    (process.env[`${names[provider]}_TEST_PROFESSIONAL_IDS`] || "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean)
      .includes(professionalId!);
  // Credentials alone do not imply approved public access.
  return Boolean(
    config.clientId &&
    config.secret &&
    (config.sandbox ||
      instagramTestAccount ||
      providerTestAccount ||
      process.env[`${names[provider]}_ENABLED`] === "true"),
  );
}
const authEndpoints = {
  google: "https://accounts.google.com/o/oauth2/v2/auth",
  outlook: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
  instagram: "https://www.instagram.com/oauth/authorize",
  tiktok: "https://www.tiktok.com/v2/auth/authorize/",
};
export function beginOAuth(
  provider: Exclude<Provider, "ics">,
  authId: string,
  professionalId: string,
  writeCalendar: boolean,
) {
  if (!providerReady(provider, professionalId)) throw Error("NOT_CONFIGURED");
  const verifier = randomBytes(32).toString("base64url"),
    nonce = randomBytes(32).toString("hex");
  const state: OAuthState = {
    provider,
    authId,
    professionalId,
    nonce,
    verifier,
    writeCalendar,
    expiresAt: Date.now() + 600000,
  };
  const config = configuration(provider, professionalId),
    url = new URL(authEndpoints[provider]);
  url.search = new URLSearchParams({
    [provider === "tiktok" ? "client_key" : "client_id"]: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    state: nonce,
    scope:
      provider === "google"
        ? `https://www.googleapis.com/auth/calendar.events${writeCalendar ? "" : ".readonly"} https://www.googleapis.com/auth/calendar.calendarlist.readonly`
        : provider === "outlook"
          ? `offline_access User.Read Calendars.${writeCalendar ? "ReadWrite" : "Read"}`
          : provider === "instagram"
            ? "instagram_business_basic"
            : "user.info.basic,video.list",
  }).toString();
  if (provider === "google") {
    url.searchParams.set("access_type", "offline");
    url.searchParams.set("prompt", "consent");
  }
  if (provider === "google" || provider === "outlook") {
    url.searchParams.set(
      "code_challenge",
      createHash("sha256").update(verifier).digest("base64url"),
    );
    url.searchParams.set("code_challenge_method", "S256");
  }
  return { url: url.toString(), cookie: seal(state, `oauth:${provider}`) };
}
export function validateOAuthState(
  cookie: string,
  nonce: string,
  provider: Provider,
  authId: string,
) {
  const state = unseal<OAuthState>(cookie, `oauth:${provider}`);
  const a = Buffer.from(state.nonce),
    b = Buffer.from(nonce);
  if (
    a.length !== b.length ||
    !timingSafeEqual(a, b) ||
    state.provider !== provider ||
    state.authId !== authId ||
    state.expiresAt < Date.now()
  )
    throw Error("INVALID_STATE");
  return state;
}
export async function providerJson(
  url: string,
  init: RequestInit = {},
  sandboxOAuthDiagnostic = false,
) {
  const response = await fetch(url, {
    ...init,
    cache: "no-store",
    redirect: "error",
    signal: init.signal
      ? AbortSignal.any([init.signal, AbortSignal.timeout(8000)])
      : AbortSignal.timeout(8000),
  });
  if (
    sandboxOAuthDiagnostic &&
    url === "https://open.tiktokapis.com/v2/oauth/token/"
  ) {
    const payload = await response
      .clone()
      .json()
      .catch(() => null);
    const categories: Record<string, string> = {
      invalid_client: "TIKTOK_INVALID_CLIENT",
      invalid_grant: "TIKTOK_INVALID_GRANT",
      invalid_request: "TIKTOK_INVALID_REQUEST",
      invalid_scope: "TIKTOK_INVALID_SCOPE",
      unauthorized_client: "TIKTOK_UNAUTHORIZED_CLIENT",
    };
    if (
      payload &&
      typeof payload.error === "string" &&
      Object.hasOwn(categories, payload.error)
    )
      throw Error(categories[payload.error]);
  }
  // Classify only the fixed Microsoft token failure. Never expose provider
  // descriptions, tenant/account identifiers, request bodies or tokens.
  if (!response.ok && url === "https://login.microsoftonline.com/common/oauth2/v2.0/token" &&
      init.body instanceof URLSearchParams && init.body.get("grant_type") === "authorization_code") {
    const payload = await response.clone().json().catch(() => null);
    const codes: unknown[] = Array.isArray(payload?.error_codes) ? payload.error_codes : [];
    const categories: Record<string, string> = {
      invalid_client: "MICROSOFT_INVALID_CLIENT",
      invalid_grant: "MICROSOFT_INVALID_GRANT",
      invalid_scope: "MICROSOFT_INVALID_SCOPE",
      unauthorized_client: "MICROSOFT_UNAUTHORIZED_CLIENT",
    };
    if (codes.includes(7000222)) throw Error("MICROSOFT_CLIENT_SECRET_EXPIRED");
    if (codes.includes(7000215)) throw Error("MICROSOFT_CLIENT_SECRET_INVALID");
    if (typeof payload?.error === "string" && Object.hasOwn(categories, payload.error))
      throw Error(categories[payload.error]);
  }
  if (!response.ok)
    throw Error(
      [400, 401, 403].includes(response.status)
        ? "RECONNECT_REQUIRED"
        : "SYNC_FAILED",
    );
  return response.json();
}
export async function exchangeCode(
  state: OAuthState,
  code: string,
): Promise<Tokens> {
  const p = state.provider,
    config = configuration(p, state.professionalId);
  const body = new URLSearchParams({
    client_id: config.clientId,
    client_secret: config.secret,
    code,
    redirect_uri: config.redirectUri,
    grant_type: "authorization_code",
  });
  if (p === "google" || p === "outlook")
    body.set("code_verifier", state.verifier);
  if (p === "tiktok") {
    body.delete("client_id");
    body.set("client_key", config.clientId);
  }
  const endpoints = {
    google: "https://oauth2.googleapis.com/token",
    outlook: "https://login.microsoftonline.com/common/oauth2/v2.0/token",
    instagram: "https://api.instagram.com/oauth/access_token",
    tiktok: "https://open.tiktokapis.com/v2/oauth/token/",
    ics: "",
  };
  const response = await providerJson(
    endpoints[p],
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    },
    p === "tiktok" && config.sandbox,
  );
  if (!response.access_token) throw Error("RECONNECT_REQUIRED");
  if (p === "google") {
    const scopes = new Set(String(response.scope || "").split(" "));
    const eventScope = `https://www.googleapis.com/auth/calendar.events${state.writeCalendar ? "" : ".readonly"}`;
    if (
      !response.refresh_token ||
      !scopes.has(eventScope) ||
      !scopes.has(
        "https://www.googleapis.com/auth/calendar.calendarlist.readonly",
      )
    )
      throw Error("RECONNECT_REQUIRED");
    const primary = await providerJson(
      "https://www.googleapis.com/calendar/v3/users/me/calendarList/primary?fields=id",
      { headers: { Authorization: `Bearer ${response.access_token}` } },
    );
    if (typeof primary.id !== "string" || !primary.id)
      throw Error("RECONNECT_REQUIRED");
    return {
      accessToken: response.access_token,
      refreshToken: response.refresh_token,
      expiresAt: Date.now() + Number(response.expires_in || 3600) * 1000,
      google: { accountId: primary.id, write: state.writeCalendar },
    };
  }
  if (p === "outlook") {
    const scopes = new Set(
      String(response.scope || "")
        .split(" ")
        .map((s) =>
          s.replace("https://graph.microsoft.com/", "").toLowerCase(),
        ),
    );
    if (
      !response.refresh_token ||
      !scopes.has(
        state.writeCalendar ? "calendars.readwrite" : "calendars.read",
      ) ||
      !scopes.has("user.read")
    )
      throw Error("RECONNECT_REQUIRED");
    const identity = await providerJson(
      "https://graph.microsoft.com/v1.0/me?$select=id",
      { headers: { Authorization: `Bearer ${response.access_token}` } },
    );
    if (typeof identity.id !== "string" || !identity.id)
      throw Error("RECONNECT_REQUIRED");
    return {
      accessToken: response.access_token,
      refreshToken: response.refresh_token,
      expiresAt: Date.now() + Number(response.expires_in || 3600) * 1000,
      outlook: { accountId: identity.id, write: state.writeCalendar },
    };
  }
  if (p === "instagram") {
    const longUrl = new URL("https://graph.instagram.com/access_token");
    longUrl.search = new URLSearchParams({
      grant_type: "ig_exchange_token",
      client_secret: config.secret,
      access_token: response.access_token,
    }).toString();
    const long = await providerJson(longUrl.toString());
    if (!long.access_token) throw Error("RECONNECT_REQUIRED");
    const version = process.env.INSTAGRAM_API_VERSION || "";
    if (!/^v\d+\.\d+$/.test(version)) throw Error("NOT_CONFIGURED");
    const identity = await providerJson(
      `https://graph.instagram.com/${version}/me?fields=id,user_id`,
      {
        headers: { Authorization: `Bearer ${long.access_token}` },
      },
    );
    const userIds = [
      ...new Set(
        [identity.id, identity.user_id, response.user_id].filter(
          (id): id is string =>
            typeof id === "string" && /^\d{1,128}$/.test(id),
        ),
      ),
    ];
    if (
      !userIds.length ||
      !Number.isFinite(Number(long.expires_in)) ||
      Number(long.expires_in) <= 0
    )
      throw Error("RECONNECT_REQUIRED");
    return {
      accessToken: long.access_token,
      expiresAt: Date.now() + Number(long.expires_in) * 1000,
      instagram: {
        appId: config.clientId,
        userIds,
        authorizationStarted: state.expiresAt - 600000,
      },
    };
  }
  return {
    ...(p === "tiktok"
      ? {
          tiktokApp: config.sandbox
            ? ("sandbox" as const)
            : ("production" as const),
        }
      : {}),
    accessToken: response.access_token,
    refreshToken: response.refresh_token,
    expiresAt: Date.now() + Number(response.expires_in || 3600) * 1000,
  };
}
export async function freshTokens(
  provider: Provider,
  tokens: Tokens,
  professionalId?: string,
): Promise<Tokens> {
  if (provider === "tiktok") {
    const config = configuration(provider, professionalId);
    if (
      (tokens.tiktokApp || "production") !==
      (config.sandbox ? "sandbox" : "production")
    )
      throw Error("RECONNECT_REQUIRED");
  }
  if (tokens.expiresAt > Date.now() + 120000 || provider === "ics")
    return tokens;
  if (provider === "instagram") {
    const url = new URL("https://graph.instagram.com/refresh_access_token");
    url.search = new URLSearchParams({
      grant_type: "ig_refresh_token",
      access_token: tokens.accessToken,
    }).toString();
    const response = await providerJson(url.toString());
    if (
      !response.access_token ||
      !Number.isFinite(Number(response.expires_in)) ||
      Number(response.expires_in) <= 0
    )
      throw Error("RECONNECT_REQUIRED");
    return {
      ...tokens,
      accessToken: response.access_token,
      expiresAt: Date.now() + Number(response.expires_in) * 1000,
    };
  }
  if (!tokens.refreshToken) throw Error("RECONNECT_REQUIRED");
  const config = configuration(provider, professionalId),
    body = new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.secret,
      grant_type: "refresh_token",
      refresh_token: tokens.refreshToken,
    });
  if (provider === "tiktok") {
    body.delete("client_id");
    body.set("client_key", config.clientId);
  }
  const endpoint =
    provider === "google"
      ? "https://oauth2.googleapis.com/token"
      : provider === "outlook"
        ? "https://login.microsoftonline.com/common/oauth2/v2.0/token"
        : "https://open.tiktokapis.com/v2/oauth/token/";
  const response = await providerJson(endpoint, { method: "POST", body });
  if (!response.access_token) throw Error("RECONNECT_REQUIRED");
  return {
    ...tokens,
    accessToken: response.access_token,
    refreshToken: response.refresh_token || tokens.refreshToken,
    expiresAt: Date.now() + Number(response.expires_in || 3600) * 1000,
  };
}
