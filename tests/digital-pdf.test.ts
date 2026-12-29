import { expect, it } from "vitest";
import { PDFDocument, PDFName, PDFString } from "pdf-lib";
import { validateDigitalPdf } from "@/modules/shop/digital";
it("accepts a parsed static attachment and rejects malformed masquerading PDF bytes", async () => {
 const doc=await PDFDocument.create();doc.addPage();
 const bytes=await doc.save();
 expect(await validateDigitalPdf(bytes)).toEqual(bytes);
 await expect(validateDigitalPdf(new TextEncoder().encode('%PDF-fake'))).rejects.toThrow();
});
it("rejects active actions even when encoded inside compressed PDF objects",async()=>{
 const doc=await PDFDocument.create();doc.addPage();
 doc.catalog.set(PDFName.of('OpenAction'),doc.context.obj({S:PDFName.of('JavaScript'),JS:PDFString.of('app.alert(1)')}));
 await expect(validateDigitalPdf(await doc.save({useObjectStreams:true}))).rejects.toThrow();
});
