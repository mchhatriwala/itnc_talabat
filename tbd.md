Still to build

1. Matchmaking workflow

No way to unshortlist, decline a meeting, or close a match that did not work. A full shortlist stays stuck, and an unanswered request keeps both people Not Available.
A candidate with a meeting or Nisbat in progress can still be shortlisted and sent more requests. Availability uses only the newest record across all pairs.
The API still accepts matches for pending, returned, or unassigned candidates.
Incoming meeting requests appear only on the candidate profile.
“Mark Nisbat done” is one click and cannot be undone.
Ending a match and allowing more than one active meeting still need an ITNC decision.

2. Before deployment

Login has no attempt limit. Member passwords only need to be 1–128 characters. There is no password reset.
The Worker and Cloudflare Pages frontend are not deployed, and /api/* is not routed to the Worker.