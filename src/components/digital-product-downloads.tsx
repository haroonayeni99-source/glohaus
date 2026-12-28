"use client";
import { useEffect, useState } from "react";
type Delivery = {
  id: string;
  orderId: string;
  name: string;
  filename: string;
  accessedAt: string | null;
};
export function DigitalProductDownloads() {
  const [items, setItems] = useState<Delivery[]>([]),
    [message, setMessage] = useState("");
  useEffect(() => {
    let active = true;
    void fetch("/api/v1/account/digital-products")
      .then(async (response) => {
        if (!response.ok) throw Error();
        const data = await response.json();
        if (active) setItems(data);
      })
      .catch(() => {
        if (active) setMessage("Digital purchases are currently unavailable.");
      });
    return () => {
      active = false;
    };
  }, []);
  return (
    <section>
      <h2>Your digital purchases</h2>
      <p>
        Paid PDF downloads are private to your account. Your first successful
        file access records delivery. A refunded or pending-refund purchase
        cannot be downloaded.
      </p>
      <p role="status">{message}</p>
      {items.length ? (
        <ul>
          {items.map((item) => (
            <li key={item.id}>
              <strong>{item.name}</strong>
              <p>Order {item.orderId}</p>
              <a href={`/api/v1/account/digital-products/${item.id}`} download>
                {item.accessedAt ? "Download again" : "Download PDF"}:{" "}
                {item.filename}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p>No downloadable digital purchases.</p>
      )}
    </section>
  );
}
