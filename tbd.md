Still to build

1. Matchmaking workflow

No way to unshortlist, decline a meeting, or close a match that did not work. A full shortlist stays stuck, and an unanswered request keeps both people Not Available.
A candidate with a meeting or Nisbat in progress can still be shortlisted and sent more requests. Availability uses only the newest record across all pairs.
The API still accepts matches for pending, returned, or unassigned candidates.
Incoming meeting requests appear only on the candidate profile.
“Mark Nisbat done” is one click and cannot be undone.
Ending a match and allowing more than one active meeting still need an ITNC decision.

2. Admin access and assignment

There is still no All candidates page. Search only returns assigned candidates, so a returned, unassigned registration can drop out of view except as one of the four newest dashboard rows. Super Admin has no full candidate list at all.
A counselor cannot be changed after approval. Deactivating a counselor leaves their candidates assigned to them.
Returning a registration stores no reason, so the registering member never sees why.
A counselor cannot open a candidate they registered until someone is assigned, so they cannot correct a return.
Any Mudaresat edit of an approved candidate sends it back to pending and keeps the counselor.

3. API data exposure

/api/match-search still returns the assigned counselor ITS ID and availability that the read-only profile hides.
/api/match-candidates still lists every candidate’s name and ITS ID to any counselor, including unassigned ones.
/api/its/:its still returns full contact details and address for any unregistered person.

4. Search, lists, and dashboards

Search is a matching tool (age, ITS, name, jamaat, branch, darajah). It still lacks Talabat/Talebaat and availability filters, and shortlisting from a read-only profile.
Candidate lists still have only name/ITS/watan search, plus a review-state filter for admins. There is no result count, Clear Filters, last-updated date, or assigned counselor on the admin list.
Dashboards still lack Needs My Attention, Recently Updated, Assigned to Counselors, Recent Activity, and the Super Admin matchmaking overview.
An already-registered ITS lookup only shows an error. Registration success does not show the ITS ID or a confirmation screen. Profile save does not show the updated date.
Matchmaking and follow-up history still show bare ITS IDs in several places.
Accessibility and mobile polish is still open: field-level errors, readable small-screen tables, zoom-safe actions.

5. Tests and docs

The 7 failing backend tests still expect the older access and matchmaking rules:
a candidate is visible only within the member's access
mudaresat cannot see internal candidate fields
matchmaking records are stored in MySQL as history
reports count candidates and member activity in MySQL
follow-ups are limited to candidates the member can access
each matchmaking save adds a history entry on both candidates
matchmaking is limited to counselors, admins, and accessible candidates
npm run migrate-matchmaking-workflow points at scripts/migrate-matchmaking-workflow.js, which is not in the repo.
Status 4 is labeled “Meeting Request Accepted” in the app and “Accepted Meeting Request” in ajdb.sql.
tbd.md, README.md, FrontendFlow.md, and the two app READMEs still describe older search, reports, and role behavior.

6. Before deployment

Login has no attempt limit. Member passwords only need to be 1–128 characters. There is no password reset.
The Worker and Cloudflare Pages frontend are not deployed, and /api/* is not routed to the Worker.