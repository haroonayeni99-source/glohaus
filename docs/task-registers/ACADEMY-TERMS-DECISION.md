# Academy terms decision — prepared for Haroon, not accepted
## Current financial draft — do not activate
The existing academy-draft-1 asks trainers to:
- Pay GLOHAUS 25% commission for platform bookings, or 15% for verified trainer referrals.
- Use GLOHAUS for training payments and cooperate with refund requests.
- Wait for payment reconciliation and dispute review before payouts. The text does not promise a fixed payout date.
- Declare accurate credentials and insurance, maintain a safe venue, teach the reviewed syllabus and record attendance accurately.

The existing learner draft provides full payment or a deposit, with the balance due 24 hours before the course. Cancellation, refunds and deposit retention are subject to review and statutory rights. It does not set a complete cancellation timetable or guarantee a refundable/non-refundable deposit.

These drafts have not been approved for live acceptance. Outstanding decisions include final commission rates and referral qualification, payout timetable and complaint holds, cancellation deadlines and refund amounts, deposit treatment, and provider/platform responsibilities. Do not infer approval from the request to complete the Academy.

## Proposed non-payment application notice
You can apply to teach eligible lower-risk subjects using relevant experience and demonstrations. Formal qualifications are optional unless required for the subject. We privately review identity, experience, course outline, teaching approach and safety arrangements. We may ask for more information and explain our decision. Approval can be suspended or withdrawn when eligibility or safety changes.

GLOHAUS Approved Trainer is platform approval. It is not accreditation and does not validate every qualification or course. We check external qualification and recognition claims separately. Each reviewed course must specify no certificate, an attendance certificate, a completion certificate or an externally recognised qualification.

Submitting an application does not create a paid course, accept a commission rate, promise earnings or enable payments. You must have rights to any material you supply and should not submit learner data, identification documents or financial details in this form.

This wording is prepared for Owner review, not presented as a legal agreement or accepted on an account's behalf. The live application provides informational guidance and requests no financial acceptance. Formal trainer onboarding remains gated.

## Current implementation and release requirements — 27 December 2026

PR #299 implements the four course outcome labels, course-specific recognition evidence/decisions, material-change invalidation and private attendance/completion records with Owner revocation. These source implementations are not production acceptance.

Review source includes completed attended-booking SQL eligibility, one record per booking, overall/teaching/value ratings, edits, trainer-response API and independent Owner moderation. Reachable trainer-response controls, public average/count with separate optional-rating denominators and account-bound reporting into the existing support queue are now implemented in source. Distinct random public references expose no booking or learner identity; hidden/nonpublic feedback cannot be reported through this route. Gated migration deployment and genuine hosted role acceptance are still required.

Verify secure production capture and genuine isolated restoration before migrations. Obtain explicit financial decisions and genuine provider/reconciliation/role acceptance before restricted payment activation. None of the draft 25%/15% scenarios or other new financial obligations is approved by this implementation.
