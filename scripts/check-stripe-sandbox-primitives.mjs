// Real processor primitives only. This does not certify application webhooks,
// Connect transfers, UK eligibility, or the live platform configuration.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

const [config, expectedAccount] = process.argv.slice(2);
assert(config && expectedAccount?.startsWith("acct_"), "Provide a private CLI config and expected sandbox account");
const contents = readFileSync(config, "utf8");
assert(contents.includes("_test_") && !contents.includes("_live_"), "Only a dedicated test-key profile is accepted");
function request(method, path, fields = {}, key) {
  const args = ["exec", "--yes", "--package=@stripe/cli@1.57.0", "--", "stripe", "--config", config, method, path];
  for (const [name, value] of Object.entries(fields)) args.push("-d", `${name}=${value}`);
  if (key) args.push("--idempotency", key);
  const result = spawnSync("npm", args, { encoding: "utf8", timeout: 60000, maxBuffer: 1024 * 1024 });
  let data;
  try { data = JSON.parse(result.stdout); } catch { throw Error("Stripe CLI did not return JSON; private stderr was suppressed"); }
  if (result.status !== 0 || data.error) throw Error(`Stripe request failed: ${data.error?.type ?? "transport"}`);
  return data;
}
const account = request("get", "/v1/account");
assert.equal(account.id, expectedAccount, "Wrong Stripe account");
const run = randomUUID();
const payment = request("post", "/v1/payment_intents", {
  amount: 2000, currency: "gbp", payment_method: "pm_card_visa", confirm: true,
  "automatic_payment_methods[enabled]": true,
  "automatic_payment_methods[allow_redirects]": "never",
  "metadata[glohaus_validation]": run,
}, `glohaus-primitive-${run}`);
assert.equal(payment.livemode, false);
assert.equal(payment.status, "succeeded");
const partialParams = { payment_intent: payment.id, amount: 500 };
const partial = request("post", "/v1/refunds", partialParams, `glohaus-partial-${run}`);
const repeated = request("post", "/v1/refunds", partialParams, `glohaus-partial-${run}`);
assert.equal(partial.id, repeated.id);
assert.equal(partial.amount, 500);
assert.equal(partial.status, "succeeded");
const remainder = request("post", "/v1/refunds", { payment_intent: payment.id, amount: 1500 }, `glohaus-remainder-${run}`);
assert.equal(remainder.status, "succeeded");
const confirmed = request("get", `/v1/charges/${payment.latest_charge}`);
assert.equal(confirmed.livemode, false);
assert.equal(confirmed.amount_refunded, 2000);
console.log(JSON.stringify({ account: account.id, country: account.country, livemode: false,
  payment: "succeeded", partialRefund: "succeeded", duplicateRefund: "same Stripe refund",
  fullRefund: "succeeded", totalRefundedPence: confirmed.amount_refunded,
  scope: "processor primitives; application and Connect acceptance remain separate" }, null, 2));
