# Repository privacy preflight

## Repository security preparation — 1 January 2027

Repository metadata and authenticated Settings confirm PUBLIC visibility; no visibility change was submitted. Authenticated billing shows GitHub Free. Official GitHub environment documentation says private repositories on Free lose environment secrets/protection availability. The current recovery workflow requires the production-recovery environment, so changing visibility now would not preserve it. No upgrade, new spending or weaker secret scope was accepted. Existing public copies/forks cannot be recalled by making this repository private.

A full reachable-ref mirror was scanned locally:2615 commits,692 refs,6495 blob versions,80984151 bytes. Bounded patterns covered GitHub/Stripe/AWS/provider tokens, JWTs, credential-bearing PostgreSQL URIs and private-key headers. No confirmed live credential was identified in these patterns. Reviewed hits were fixture connection strings or header-only key validation/fixtures; only .env.example appeared among sensitive-named environment/key/archive paths. This is NOT a comprehensive forensic clearance: generic/encoded secrets, screenshots, Actions logs/artifacts, detached forks and external clones remain outside this pass. Confidential business/source material was public by repository visibility. Never publish candidate secret values or private audit data.

Owner completed GitHub MFA; collaborator inspection confirms zero direct collaborators and only the Owner can contribute. App installation/private-repository compatibility still needs verification. Vercel deployment continuity must be checked against the private repository installation before final cutover. Prepared Settings dialog is not approval to submit. No collaborator was added or removed.

Free recovery alternative to assess before cutover: keep credential delivery restricted to the exact signed main-branch recovery workflow in the existing private broker/Vault rather than widening to ordinary repository secrets. Moving the existing password into that dedicated broker would materially expand its approved secret scope and needs a specific security decision plus implementation/security testing; it has NOT been done. A paid GitHub plan is not assumed or purchased.

Production export still fails at SOURCE_DATABASE_DUMP in run53089574241; table access metadata did not show missing SELECT privileges. Added fixed-category private child-command diagnostics with a passing synthetic test; no raw provider errors are logged. Underlying dump resolution, full real restore/media/recurring recovery and operational approval activation remain unfinished. Existing payment/migration safeguards and customer browsing are preserved.

Sources: https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments ; https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/managing-repository-settings/setting-repository-visibility

