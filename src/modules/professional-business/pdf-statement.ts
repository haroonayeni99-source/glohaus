import "server-only";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
export async function statementPdf(title: string, lines: string[]) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  let page = doc.addPage([595, 842]),
    y = 794;
  const draw = (text: string, size = 10) => {
    const clean = Array.from(text)
      .map((c) => {
        if (c === "\n" || c === "\r" || c === "\t") return " ";
        try {
          font.encodeText(c);
          return c;
        } catch {
          return `[U+${c.codePointAt(0)!.toString(16).toUpperCase()}]`;
        }
      })
      .join("");
    const words = clean.split(/\s+/);
    let line = "";
    for (const word of words) {
      const next = line ? line + " " + word : word;
      if (font.widthOfTextAtSize(next, size) > 495 && line) {
        render(line, size);
        line = word;
      } else line = next;
    }
    if (line) render(line, size);
  };
  const render = (line: string, size: number) => {
    if (y < 55) {
      page = doc.addPage([595, 842]);
      y = 794;
    }
    page.drawText(line, { x: 50, y, font, size, color: rgb(0.15, 0.12, 0.14) });
    y -= size + 7;
  };
  draw("GLOHAUS", 20);
  draw(title, 14);
  draw(
    "Characters unavailable in this PDF font are represented by their U+ code point; CSV retains original text.",
    8,
  );
  for (const line of lines) draw(line);
  doc.setTitle(title);
  doc.setAuthor("GLOHAUS");
  return doc.save();
}
