# Professional analytics and workspace continuity

## Boundaries and review

Baseline is production PR #278, commit a20660a43c68c0e8f066fe4b6eeb4680206d21a5. Public production Home responds normally. The professional experience is reviewed from this exact source and the previously supplied owner recording; manual authenticated acceptance remains paused.

The pre-#273 navigation used professional horizontal destinations and a Customer view link. #274 introduced the eight-section sidebar and five mobile destinations. #278 made that navigation persistent. The missing connection is a direct Marketplace destination plus a reliable route to the professional's own public profile. Preserve the existing sidebar/bottom navigation and add only a compact professional-header workspace switcher. Marketplace and profile keep their own layouts; existing marketplace Profile/Workspace paths already return authorized professionals to their Hub. A professional-only link inside the existing website menu shortens the mobile return journey. The existing public-header account button points professionals to /workspace (Professional Hub); customers keep My account. These contextual destinations reuse the same controls, with no new marketplace navigation system or layout.

Scoped component previews were prepared and inspected before wiring the new analytics page or professional header. All eight width/theme combinations passed, then the production navigation component was connected and checked again. Previews use clearly labelled synthetic data, never live business results. Before screenshots render the actual previous report component; they are report-component comparisons rather than authenticated production screenshots. Proposed transitions reuse unchanged marketplace and public profile components.

## Analytics design and definitions

Graph first, with one selected metric and an optional dashed equal-length previous-period series. A single summary strip replaces repeated cards; advanced definitions and unavailable channel data are expandable. Table view, calendar grouping, custom dates and CSV reuse the same server aggregates. SVG and native controls avoid a large chart dependency.

- Gross booked revenue is booked service value, not cash received or settled income.
- Net captured payments are current captured less refunded customer charges, including customer fees, for selected appointment dates.
- Net earnings means journal-recorded professional proceeds/adjustments by recording date; it is not settled profit or taxable earnings. Off-platform receipts remain separate in the existing Finances/reporting routes.
- Collected deposit balance requires a fully funded, unrefunded quote. Full refunds are zero; uncertain partial allocations are unavailable rather than estimated.
- Booking counts exclude abandoned payment holds. Average value requires completed appointments.
- New customers first complete a qualified paid appointment in the window. Returning customers existed before the window and complete again in it. These cohorts are disjoint. Bucket customer counts are distinct, not additive.
- Thirty-day retention includes only mature, qualified first visits, excluding recorded disputes and nonpositive net payment. No mature cohort is unavailable, not zero percent.
- Outstanding values are current known balances for selected appointment dates; unreconciled bookings are explicitly excluded. No invented historical balance trend.
- Social/link/QR sources are consented booking-link labels, not verified marketing origin. Unknown/unconsented origins stay unknown. Marketplace and referral origin is unavailable unless explicitly recorded. Missing visitor denominators mean visitor conversion is unavailable. Zero attributed bookings never means zero source traffic.

Current/prior data are read in five sequential queries on one authenticated identity transaction: two existing bounded statement RPCs, one owner-scoped intelligence aggregate, and two existing balance-report RPCs. Financial wallet initialization, expenses and unrelated capacity queries are not needed for this chart. No shared private cache, new tracker or provider permission is introduced.

## Preserved functionality and release

All six business features stay on their existing routes, gates and permissions. Existing detailed reports retain historical capacity, service earnings, waiting-list recovery and policy-protection figures; the graph view links to that report with the same dates. Original finance CSV/PDF remain available. No customer booking, marketplace, profile, pricing, commissions, payment settings, legal text or branding assets are redesigned.

Validate aggregate arithmetic, DST/London dates, qualified cohorts, exact source totals, missing data, owner isolation, bounded date ranges and spreadsheet-safe exports. Browser checks cover charts, keyboard navigation, tables, all groupings, three experience transitions, mobile overflow and light/night themes. Compare production-build navigation and report actual results without claiming fixture timing as authenticated performance. No manual authenticated/provider/Stripe sandbox acceptance or gate activation.

Rollback is the existing PR #278 deployment dpl_2G8bzt63YAfRnHwV3fu9UkyycTG5; no schema migration is required.
