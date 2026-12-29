import { expect, it } from "vitest";
import { releaseDecision, releaseModes } from "@/modules/release-control/policy";
const base = {authorised: true, owner: false, invited: false, prerequisitesSatisfied: true, operation: "new_activity" as const};
it.each(releaseModes)("%s cannot bypass account authorisation", mode => {
 expect(releaseDecision({...base, mode, authorised: false, owner: true, invited: true, operation: "existing_obligation"}).available).toBe(false);
});
it.each(releaseModes)("%s cannot override mandatory release gates", mode => {
 expect(releaseDecision({...base, mode, owner: true, invited: true, prerequisitesSatisfied: false}).available).toBe(false);
});
it.each(releaseModes)("%s preserves authorised existing obligations", mode => {
 expect(releaseDecision({...base, mode, operation: "existing_obligation"}).available).toBe(true);
});
it("distinguishes public, preview, invite, hidden and paused audiences", () => {
 expect(releaseDecision({...base,mode:"public"}).available).toBe(true);
 for(const mode of ["hidden","paused","coming_soon","owner_only","invite_only"] as const) expect(releaseDecision({...base,mode}).available).toBe(false);
 expect(releaseDecision({...base,mode:"owner_only",owner:true}).available).toBe(true);
 expect(releaseDecision({...base,mode:"invite_only",invited:true}).available).toBe(true);
 expect(releaseDecision({...base,mode:"coming_soon"}).visible).toBe(true);
 expect(releaseDecision({...base,mode:"hidden"}).visible).toBe(false);
});
