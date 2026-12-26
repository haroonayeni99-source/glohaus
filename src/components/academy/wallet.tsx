"use client";
import { useEffect, useState } from "react";
import { earningsEligibility } from "@/modules/marketplace-payments/policy";
import { useAcademy, cash, dateLabel } from "./shared";
import styles from "./academy.module.css";
export function TrainingAcademyWallet() {
  const { data } = useAcademy();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 30000); return () => window.clearInterval(timer); }, []);
  const rows = data.bookings.filter(b => b.trainer_id === data.userId && b.payment && b.payment.paidPence > 0).map(b => {
    const course = data.courses.find(c => c.id === b.course_id);
    const payment = b.payment!;
    const expected = payment.expectedReleaseAt ?? (course ? new Date(Date.parse(course.ends_at) + 86400000).toISOString() : null);
    const held = ["review", "refunding"].includes(payment.settlement) || data.cases.some(c => c.booking_id === b.id && ["open", "approved"].includes(c.status));
    const result = course ? earningsEligibility({ marketplace: "academy", finalSessionAt: course.ends_at, verifiedAt: b.completion_recorded_at ?? null, evidenceReference: b.checked_in_at ?? b.completion_evidence ?? null, rescheduled: false }, now) : null;
    const status = held ? "Under review" : payment.settlement === "transferred" ? "Transferred" : payment.settlement === "refunded" ? "Refunded" : expected && Date.parse(expected) > now ? "Pending" : b.status === "completed" && payment.balancePence === 0 && result?.status === "available" ? "Available" : "Under review";
    return { b, payment, title: course?.title ?? "Academy booking", expected, status, amount: Math.max(0, Math.min(payment.paidPence - (payment.refundedPence ?? 0), payment.providerPence ?? 0)) };
  });
  return <section><h2>Training Academy Wallet</h2><p>Eligibility, Stripe settlement and bank payouts are shown separately. A release time is an estimate; evidence, payment processing and case review still apply.</p><div className={styles.grid}>{["Pending", "Available", "Under review"].map(status => <article key={status}><h3>{status}</h3><strong>{cash(rows.filter(r => r.status === status).reduce((sum,r) => sum+r.amount,0))}</strong></article>)}</div><h3>Upcoming releases</h3>{!rows.length && <p>No course earnings yet.</p>}{rows.map(r => <article key={r.b.id}><h3>{r.title}</h3><p>{cash(r.amount)} · {r.status}</p>{r.expected && <p>Expected eligibility {dateLabel(r.expected)} (UK)</p>}<p>Stripe settlement: {r.payment.stripeSettlementStatus ?? "Unconfirmed"}<br />Stripe transfer: {r.payment.stripeTransferStatus === "transferred" ? "Recorded" : "Not transferred"}<br />Bank payout: {r.payment.bankPayoutStatus === "paid" ? "Confirmed by Stripe" : r.payment.bankPayoutStatus === "failed" ? "Failed. Contact support for review." : r.payment.bankPayoutStatus === "canceled" ? "Cancelled. Contact support for review." : ["pending", "in_transit"].includes(r.payment.bankPayoutStatus ?? "") ? "Processing in Stripe" : "Not yet confirmed"}</p></article>)}</section>;
}
