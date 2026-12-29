"use client";
import { useEffect, useState, type FormEvent } from "react";
type Product = {
  id: string;
  name: string;
  status: string;
  kind: string;
  filename: string | null;
};
export function DigitalProductsManager() {
  const [products, setProducts] = useState<Product[]>([]),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  async function load() {
    const response = await fetch("/api/v1/professional/products/digital");
    if (response.ok) setProducts(await response.json());
    else setMessage("Products are currently unavailable.");
  }
  useEffect(() => {
    const timer = setTimeout(() => void load(), 0);
    return () => clearTimeout(timer);
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    const form = event.currentTarget;
    try {
      const response = await fetch("/api/v1/professional/products/digital", {
        method: "POST",
        body: new FormData(form),
      });
      if (!response.ok) throw Error();
      form.reset();
      setMessage(
        "Private PDF saved to this draft product. Publish the product through Products & stock when its description and price are ready. Existing purchasers retain their original file version.",
      );
      await load();
    } catch {
      setMessage(
        "Upload failed. Choose your draft product and a PDF attachment up to 5 MB without active scripts or embedded files.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <section>
      <h1>Digital PDF products</h1>
      <p>
        Create a draft product in Products & stock, then attach its private PDF
        here. State clearly that it is a digital download in the product name
        and description. Files are delivered through the purchaser’s signed-in
        orders page. Physical and digital items require separate checkouts.
      </p>
      <p>
        <a href="/professional/products">Products & stock</a>
      </p>
      <form onSubmit={(e) => void submit(e)}>
        <label>
          Draft product
          <select name="productId" required>
            <option value="">Choose a draft</option>
            {products
              .filter((p) => p.status === "draft")
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </label>
        <label>
          PDF attachment, maximum 5 MB
          <input type="file" name="file" accept="application/pdf" required />
        </label>
        <button disabled={busy}>Save private digital file</button>
      </form>
      <p role="status">{message}</p>
      <ul>
        {products
          .filter((p) => p.kind === "digital")
          .map((p) => (
            <li key={p.id}>
              {p.name} — {p.status} — {p.filename}
            </li>
          ))}
      </ul>
    </section>
  );
}
