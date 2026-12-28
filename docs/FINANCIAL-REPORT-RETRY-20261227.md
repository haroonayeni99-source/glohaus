# Financial report availability — 27 December 2026

A temporary report-query failure previously reached the generic route error boundary. The financial/report page now returns an authenticated retry state preserving the selected dates and report view, with access to the existing wallet. It explicitly says the report is unavailable; it never substitutes zero balances or exposes database error details.

This is a migration-independent presentation correction based on production main `8a808394ddefe7520bea9a70de8dc1ec2896a3ca`. Existing identity, professional-account, release and reporting guards remain; no database, financial calculation, payment, permission or live-data change is included. Three targeted component tests cover unavailable-query handling, identity/invalid-date boundaries and return-to-view links. Source tests are not genuine authenticated production acceptance.

Implementation and isolated validation are complete. Production deployment and genuine authenticated acceptance must be recorded separately after release.
