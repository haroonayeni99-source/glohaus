import { createHash } from "node:crypto";
import { readFile, access } from "node:fs/promises";
import sharp from "sharp";
import { expect, it } from "vitest";

it("preserves the exact 1024px artwork submitted to TikTok", async () => {
  const original = await readFile("public/icons/glohaus-app-1024.png");
  expect(createHash("sha256").update(original).digest("hex")).toBe(
    "f7755c548d4c993d9227bfc449efd37d3f23edc6c57c74cf7baa434dbeb3d240",
  );
  const metadata = await sharp(original).metadata();
  expect([metadata.width, metadata.height, metadata.format]).toEqual([1024, 1024, "png"]);
  expect(original.length).toBeLessThan(5 * 1024 * 1024);
});

it("uses that artwork for the tab icon and every legacy ICO size", async () => {
  const master = sharp("public/icons/glohaus-app-1024.png");
  const tab = await sharp("src/app/icon.png").raw().toBuffer();
  expect(tab.equals(await master.clone().resize(64, 64).raw().toBuffer())).toBe(true);
  const ico = await readFile("src/app/favicon.ico");
  expect(ico.readUInt16LE(2)).toBe(1);
  expect(ico.readUInt16LE(4)).toBe(3);
  for (let index = 0; index < 3; index++) {
    const entry = 6 + index * 16;
    const size = ico[entry];
    const length = ico.readUInt32LE(entry + 8);
    const offset = ico.readUInt32LE(entry + 12);
    const pixels = await sharp(ico.subarray(offset, offset + length)).raw().toBuffer();
    expect([16, 32, 48]).toContain(size);
    expect(pixels.equals(await master.clone().resize(size, size).raw().toBuffer())).toBe(true);
  }
  await expect(access("src/app/icon.svg")).rejects.toThrow();
});
