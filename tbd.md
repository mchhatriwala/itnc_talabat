# TBD

Remaining work after the current local implementation. Photos were left as demo state.

Items marked **needs ITNC** cannot be finished until the decision is confirmed.

## Backend

### Ready to build

- Expand `GET /api/candidates` filters beyond `q` and review `status`. Support candidate type, age range, watan, assigned counselor, and current matchmaking status.
- Include current matchmaking status and last updated date on the candidate list payload. The list query currently returns summary fields only.
- Record a return-for-correction reason. `POST /api/candidates/:its/return` currently accepts an empty body and stores no reason.
- Return the existing candidate on ITS lookup when that ITS ID is already registered. The API currently returns `409 already_registered` with no candidate reference.
- Deploy the Worker. Runtime secrets are documented, but the API has not been deployed.

### Needs ITNC

- **Photos.** Store and serve `{ITSId}.png`, `{ITSId}_main.png`, and `{ITSId}_full.png`. Fetch the ITS photo. No photo routes or storage exist.
- **Matchmaking status list.** Replace free-text status, max 20 characters, with the official options. Store previous status, new status, and an optional note if the process requires them.
- **Report export.** Add export only for the approved formats and permitted fields.
- **Notifications.** Notify the registering member on approve or return, and notify a counselor on assignment.
- **Password recovery and change.** Add forgot-password and change-password APIs only if ITNC wants application-managed recovery. Login currently uses ITS ID and password only.

## Frontend

### Ready to build

- Add **Search Candidates** to Admin and Super Admin navigation. Counselors already have it. The search page currently reuses the candidate list.
- Build a separate search flow: name or ITS ID first, then More Filters for type, age, place, status, and counselor.
- Add list filters for Talabat/Talebaat, age, place, counselor, and current matchmaking status. Keep Mudaresat search limited to their own registrations.
- Add result count and Clear Filters on candidate lists and search.
- Show candidate type, current matchmaking status, and last updated date on counselor and admin lists where permitted.
- Fill dashboard gaps:
  - Counselor: Needs My Attention, Recently Updated, Search Candidates.
  - Admin: Assigned to Counselors, Recent Activity.
  - Super Admin: matchmaking overview and a link to Reports.
- Show a return reason to the registering member after Admin returns a registration.
- Guide the user to the existing record when ITS lookup finds an already registered candidate.
- Show registration confirmation with the candidate ITS ID and a path back to the dashboard.
- Show the updated date after a profile save.
- Complete accessibility and mobile polish: keyboard use, field-level errors, readable small-screen tables or cards, and zoom-safe actions.
- Deploy the frontend to Cloudflare Pages and route `/api/*` to the backend Worker.

### Needs ITNC

- **Photos.** Replace local demo previews with stored ITS, main, and full photos.
- **Matchmaking statuses.** Replace free-text status entry with the official list on the candidate page, filters, dashboards, and reports.
- **Report export.** Add export on the Reports page only after formats and allowed fields are approved.
- **Notifications.** Show in-app or other approved notices after approval, return, or assignment.
- **My Profile, Change Password, Forgot Password.** Add these only if ITNC wants them. Mudaresat should still see Log Out only.
- **Reject registration** and **Save as Draft**. Add these only if the ITNC process defines them.
