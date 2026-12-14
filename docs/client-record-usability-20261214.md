# Client record usability — 14 December 2026

Scoped follow-up within the six agreed business features, while acceptance testing is paused by the owner.

- Private notes show their actual last-save timestamp in London time, a character counter and an explicit unsaved-change message. A browser close/reload warning is registered only while the note differs from the last successful save. Failed/conflicting saves keep the draft; nothing is copied to local storage or an external service. In-app navigation still requires the professional to save before leaving.
- The private client record summarises completed, cancelled and recorded no-show appointments from the displayed history, explicitly limited to the most recent 100 appointments with this professional. No cross-business data, penalties or client scores are introduced.
- Rebooking links are generated only for a currently public professional profile and currently published services owned by that professional. Unavailable services keep their historical records and show a clear unavailable message instead of a dead booking link.

Existing authentication, role checks, client relationship checks, private notes, preparation consent, optimistic version conflicts, pricing and release gates are preserved. No database migration, provider setting or account operation is required. Acceptance/payment testing remains paused; compilation is not acceptance evidence.

Rollback: retain the disabled business-suite gates and restore the previous deployment for commit `e8c734f9718fee35dd5c986eb65039e759bbb3ed`. No schema or user data needs to be reversed.
