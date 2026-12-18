# Professional Hub Analytics: live owner verification and sign-in return fix

The previously implemented Designs A/C/D interface remains unchanged. No new analytics feature or dashboard redesign is introduced.

## Actual account verification

The owner explicitly requested verification of this specific authenticated journey. After secure sign-in, the existing owner/professional account opened /professional. Selecting the existing Analytics sidebar link opened /professional/analytics-preview and loaded the real interface, with the owner-only/private-access status.

Observed and interacted with:

- Graph → Table → Graph, including real report rows.
- Metric selection (completed appointments and gross booked revenue).
- Daily/weekly grouping.
- Week and Month reporting periods and their corresponding date ranges/comparisons.
- Customer intelligence and acquisition/source-availability details.
- Existing CSV link correctly targets the restricted owner endpoint.

The view uses genuine account records. A period without recorded activity can produce flat/zero graphs; unrecorded attribution and immature retention are unavailable rather than fabricated. The normal Analytics link works; a standalone special preview bookmark is not required once in the Professional Hub.

Secure sign-in initially rejected credentials; one corrected secure retry succeeded. No password or authentication token is recorded in this document. No credential was reset and no account/role was created. Owner/Admin correctly requested MFA; it was not bypassed. The Professional Hub uses the account's separately existing professional role and existing permissions.

## Confirmed navigation defect

The dedicated professional sign-in form already requests /professional, but signedInDestination previously gave owner/admin roles unconditional routing priority and sent this owner to /admin. This opens a different workspace, where the professional Analytics navigation is absent.

The fix honours an explicit, safe /professional or /professional/... destination only when the sign-in audience is professional and the verified account already includes the professional role. Generic owner/customer sign-in, explicit /admin requests, admin-only accounts, unsafe external destinations and non-professional onboarding retain their previous behaviour. Destination pages/APIs still verify their own permissions and owner/admin MFA is unchanged.

## Verification and release limits

Targeted auth/access/navigation tests: 52 passed locally, plus typechecking/lint. Full exact-head release checks are required before merge/deployment. No database migration, role change, provider configuration, pricing or payment change is required.

This narrowly requested real-account Analytics verification does not resume unrelated manual acceptance, provider or Stripe sandbox testing. Public business-suite/DB rollout and third-party activation restrictions remain unchanged. The owner-only preview flag remains separate and access is restricted to the authenticated owner's own professional records.

The real interface is left open in the Cloud Browser for the owner to interact with. The post-deployment actual-menu check should use the existing signed-in session; do not unnecessarily sign out or request credentials again merely to repeat a successful verification. The corrected sign-in destination is covered by automated role/unsafe-target regression tests.
