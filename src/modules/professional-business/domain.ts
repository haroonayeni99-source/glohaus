import { z } from "zod";
export function businessSuiteReady(professionalId?: string) {
  return (
    process.env.PROFESSIONAL_BUSINESS_SUITE_ENABLED === "true" ||
    Boolean(
      professionalId &&
      (process.env.PROFESSIONAL_BUSINESS_SUITE_TEST_PROFESSIONAL_IDS || "")
        .split(",")
        .map((s) => s.trim())
        .includes(professionalId),
    )
  );
}
export const noteSchema = z
  .object({
    note: z.string().trim().max(4000),
    version: z.number().int().min(0),
  })
  .strict();
export const expenseSchema = z
  .object({
    id: z.uuid(),
    incurredOn: z.iso.date(),
    category: z.enum([
      "supplies",
      "travel",
      "premises",
      "training",
      "equipment",
      "other",
    ]),
    description: z.string().trim().min(1).max(200),
    amountPence: z.number().int().min(1).max(100000000),
  })
  .strict();
export const waitingSchema = z
  .object({
    serviceId: z.uuid(),
    fromDate: z.iso.date(),
    untilDate: z.iso.date(),
    startMinute: z.number().int().min(0).max(1439),
    endMinute: z.number().int().min(1).max(1440),
    consent: z.literal(true),
  })
  .strict()
  .refine(
    (v) =>
      v.untilDate >= v.fromDate &&
      Date.parse(v.untilDate) - Date.parse(v.fromDate) <= 90 * 86400000 &&
      v.endMinute > v.startMinute,
  );
export function londonDay(value = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(value);
}
export function statementPeriod(params: URLSearchParams) {
  const now = londonDay();
  const from = params.get("from") || now.slice(0, 7) + "-01",
    to = params.get("to") || now;
  if (
    !z.iso.date().safeParse(from).success ||
    !z.iso.date().safeParse(to).success ||
    to < from ||
    Date.parse(to) - Date.parse(from) > 366 * 86400000
  )
    return null;
  return { from, to };
}
export function reportingPresets(today = londonDay()) {
  const year = Number(today.slice(0, 4)),
    month = Number(today.slice(5, 7));
  const previousMonthEnd = new Date(Date.UTC(year, month - 1, 0))
    .toISOString()
    .slice(0, 10);
  const daysAgo = (days: number) =>
    new Date(Date.parse(today) - days * 86400000).toISOString().slice(0, 10);
  return [
    { label: "Last 7 days", from: daysAgo(6), to: today },
    { label: "Last 30 days", from: daysAgo(29), to: today },
    { label: "This month", from: today.slice(0, 7) + "-01", to: today },
    {
      label: "Previous month",
      from: previousMonthEnd.slice(0, 7) + "-01",
      to: previousMonthEnd,
    },
    { label: "This calendar year", from: `${year}-01-01`, to: today },
    {
      label: "Previous calendar year",
      from: `${year - 1}-01-01`,
      to: `${year - 1}-12-31`,
    },
  ];
}
export function londonTimeWindow(start: number, end: number) {
  const label = (minute: number) =>
    minute === 1440
      ? "midnight"
      : `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
  return `${label(start)}–${label(end)} London time`;
}
export function csv(rows: unknown[][]) {
  return (
    "\uFEFF" +
    rows
      .map((row) =>
        row
          .map((cell) => {
            const text = String(cell ?? "");
            const safe =
              typeof cell !== "number" && /^[\s]*[=+\-@]|^[\t\r\n]/.test(text)
                ? "'" + text
                : text;
            return '"' + safe.replaceAll('"', '""') + '"';
          })
          .join(","),
      )
      .join("\r\n") +
    "\r\n"
  );
}
