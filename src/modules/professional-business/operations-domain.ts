import { z } from "zod";
export const channelSchema = z.enum([
  "instagram",
  "tiktok",
  "whatsapp",
  "facebook",
  "qr",
  "direct",
  "waiting_list",
  "other",
]);
export const contactSchema = z
  .object({
    id: z.uuid(),
    name: z.string().trim().min(1).max(120),
    email: z
      .union([z.email(), z.literal("")])
      .transform((v) => v.toLowerCase()),
    phone: z.string().trim().max(40),
    note: z.string().trim().max(4000),
  })
  .strict();
export const contactsImportSchema = z
  .object({
    lawfulBasisConfirmed: z.literal(true),
    contacts: z.array(contactSchema).min(1).max(500),
  })
  .strict();
export const waitingSettingsSchema = z
  .object({
    mode: z.enum(["automatic", "manual", "both"]),
    reservationMinutes:z.union([z.literal(5),z.literal(10),z.literal(15)]).optional(),
    offerMinutes: z.union([
      z.literal(15),
      z.literal(30),
      z.literal(60),
      z.literal(120),
    ]),
  })
  .strict();
// Strict CSV parser: quoted commas/newlines and escaped quotes are supported;
// malformed quotes, unknown columns and oversized input fail before any write.
export function parseContactsCsv(text: string) {
  if (text.length > 500000) throw Error("Use a CSV smaller than 500 KB.");
  const rows: string[][] = [];
  let row: string[] = [],
    field = "",
    quoted = false,
    closed = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else field += c;
    } else if (c === '"') {
      if (field || closed) throw Error("Malformed CSV quotes.");
      quoted = true;
    } else if (c === "," || c === "\n" || c === "\r") {
      row.push(field);
      field = "";
      closed = false;
      if (c !== ",") {
        if (c === "\r" && input[i + 1] === "\n") i++;
        if (row.some((v) => v.length)) rows.push(row);
        row = [];
      }
    } else {
      if (closed) throw Error("Unexpected text after a closing quote.");
      field += c;
    }
    if (rows.length > 501)
      throw Error("Import at most 500 contacts at a time.");
  }
  if (quoted) throw Error("A CSV quote was not closed.");
  row.push(field);
  if (row.some((v) => v.length)) rows.push(row);
  const headers = rows.shift()?.map((x) => x.trim().toLowerCase()) || [];
  if (
    !headers.includes("name") ||
    new Set(headers).size !== headers.length ||
    headers.some((h) => !["name", "email", "phone", "note"].includes(h))
  )
    throw Error("Use name,email,phone,note columns only; name is required.");
  return rows.map((r, index) => {
    if (r.length !== headers.length)
      throw Error(`Row ${index + 2} has the wrong number of columns.`);
    return contactSchema.parse({
      id: crypto.randomUUID(),
      name: "",
      email: "",
      phone: "",
      note: "",
      ...Object.fromEntries(headers.map((h, i) => [h, r[i]])),
    });
  });
}
export function ukTaxYearPresets(today: string) {
  const y = Number(today.slice(0, 4)),
    start = today >= `${y}-04-06` ? y : y - 1;
  return [
    { label: "Current UK tax year to date", from: `${start}-04-06`, to: today },
    {
      label: "Previous UK tax year",
      from: `${start - 1}-04-06`,
      to: `${start}-04-05`,
    },
  ];
}
// Resolve London wall time explicitly; never use the browser's own time zone.
// Clock-change gaps and repeated times fail rather than silently shifting a slot.
export function londonSlot(date: string, time: string) {
  if (
    !z.iso.date().safeParse(date).success ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)
  )
    throw Error("Choose a valid London date and time.");
  const wall = Date.parse(`${date}T${time}:00Z`),
    matches: number[] = [];
  for (const offset of [0, 60]) {
    const value = wall - offset * 60000;
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/London",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(value));
    const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
    if (
      `${p.year}-${p.month}-${p.day}` === date &&
      `${p.hour}:${p.minute}` === time
    )
      matches.push(value);
  }
  if (matches.length !== 1)
    throw Error(
      "This time falls in a clock-change gap or repeated hour. Please choose another time.",
    );
  return new Date(matches[0]).toISOString();
}
