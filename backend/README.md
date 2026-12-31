# ITNC Talabat–Talebaat API

Hono API for internal ITNC members.

## Run

Copy `.env.example` to `.env` and fill in every value. Then:

```sh
npm install
npm run create-member -- 30471001 counselor "Sana Ali"
npm run dev
```

The API runs at `http://127.0.0.1:8787`. `create-member` prompts for the password.

`npm test` runs the suite. The MySQL tests use `DATABASE_URL` and remove their rows; they are skipped when that variable is unset.

The database schema is in `ajdb.sql`.

For deployment, set `DATABASE_URL`, `SESSION_SECRET`, and `ITS_API_KEY` as Worker secrets. Non-local MySQL hosts are connected over TLS.

## Auth contract

`POST /api/auth/login` with `Content-Type: application/json`

```json
{ "its": 30471001, "password": "..." }
```

`its` is an 8-digit JSON integer. `password` is 1–128 characters.

`200` sets a signed 8-hour `session` cookie (`HttpOnly`, `Secure`, `SameSite=Strict`):

```json
{ "member": { "its": 30471001, "name": "Sana Ali", "role": "counselor" } }
```

`GET /api/auth/me` returns the same body for a valid session, or `401`.

`POST /api/auth/logout` clears the session cookie and returns `204`.

Every `POST` and `PATCH` requires `Content-Type: application/json`.

Errors use `{ "error": { "code": "...", "message": "..." } }`.

| Status | Code | Cause |
|---|---|---|
| 400 | `invalid_input` | Malformed body or non-JSON request |
| 401 | `invalid_credentials` | Unknown ITS ID or wrong password |
| 401 | `unauthenticated` | Missing, invalid, or expired session |
| 403 | `account_inactive` | Inactive member or unknown role |
| 403 | `forbidden` | Role is not allowed |
| 404 | `not_found` | Unknown route or inaccessible candidate |
| 409 | `already_registered` | Candidate already exists |
| 409 | `already_member` | ITS ID is already a member |
| 409 | `not_pending` | Candidate is not waiting for review |
| 500 | `server_error` | Unexpected failure |
| 502 | `its_unavailable` | ITS API could not be reached |

Roles: `mudaresat`, `counselor`, `admin`, `super_admin`.

`member.password_hash` stores `pbkdf2$100000$<salt>$<hash>` (PBKDF2-SHA256, base64), created by `hashPassword`.

`createApp(deps)` takes the dependencies wired in `src/index.js` and expects `findMember(its)` to return `null` or `{ its, name, role, isActive, passwordHash }`.

`requireMember(deps)` protects a route and sets `c.get('member')` to `{ its, name, role }`.

## Candidate contract

All candidate routes require a session.

- `mudaresat` sees candidates they registered (`registered_byITS`), without `memberIts`, `memberName`, or `mmStatus`.
- `counselor` sees candidates assigned to them (`member_ITS`), plus unassigned candidates they registered.
- `admin` and `super_admin` see every candidate.

`GET /api/candidates?q=&status=&gender=&watan=&memberIts=&mmStatus=` returns `{ "candidates": [...] }`, newest first. `q` searches name, ITS ID, and watan. `status` is `pending`, `returned`, or `approved`. `gender` is `0` or `1`. `mmStatus` is `Available` or `Not Available`. List rows include `lastUpdated` and, for counselors and admins, `incomingMeeting`.

`GET /api/candidates/:its` returns `{ "candidate": { ... } }` with the full `mumin` and `candidate` details, or `404` when the candidate is missing or inaccessible. Counselor and admin detail responses include `activity`, newest first: a `registered` entry, then `updated` entries from profile and review changes. Mudaresat detail responses omit `activity`.

A counselor can also open a candidate assigned to another counselor. That response has `contactVisible: false` and omits contact details, address, assignment, availability, follow-ups, matchmaking, and activity. A counselor can open and correct an unassigned candidate they registered. Other unassigned candidates return `404` for counselors.

`reviewStatus` is returned by name and stored in `candidate.reg_status` as its index in `REVIEW_STATUSES` (`src/reviewStatus.js`). `mmStatus` is `Available` when the candidate's latest matchmaking status is missing, `1`, or `2`, and `Not Available` when it is `3`, `4`, or `5`. `gender` is `0` for male, `1` for female, or `null`.

`GET /api/its/:its` returns `{ "mumin": { "its", "nameEn", "nameAr", "age", "gender", "height", "maritalStatus", "jamaat", "watan" } }` from the ITS API for a candidate who is not yet registered. If the ITS ID is already registered, the response is `409 already_registered`. When the signed-in member can open that record, the body also includes `{ "candidate": { "its", "nameEn" } }`.

`POST /api/candidates` takes `its` plus optional profile fields, saves the ITS details to `mumin`, and returns `201` with the new `pending` candidate.

`POST /api/candidates/:its/followups` adds a follow-up and returns `201`. The body can include `conversation`, `communication` (up to 20 characters), `newChallenge`, `mindset`, and an optional 8-digit `preferredIts`; at least one field is required. `GET /api/candidates/:its` includes `followups`, newest first. Earlier follow-ups are never replaced. Mudaresat responses omit the follow-up author ITS.

`GET /api/match-candidates` returns `{ "candidates": [{ "its", "nameEn", "nameAr", "gender" }] }` for assigned candidates. Counselors see only candidates assigned to them. Admins see every assigned candidate.

`GET /api/match-search` supports combined optional filters: `ageMin`, `ageMax`, exact `its`, partial `name`, partial `jamaat`, partial `branch`, `darajahMin`, `darajahMax`, `gender`, and `mmStatus`. Unassigned candidates are excluded. For a counselor, candidates assigned to them are also excluded. Counselor search results omit `memberIts`, `memberName`, `mmStatus`, and `incomingMeeting`. Counselors cannot filter by `mmStatus`. All supplied filters are combined.

`POST /api/candidates/:its/matchmaking` takes `{ "toIts", "status" }` and returns `201`. Status `2` shortlists an opposite-gender candidate, with a maximum of three current shortlists per source candidate. The shortlist owner sends status `3` directly; the counselor assigned to the target accepts through `POST /api/candidates/:requesterIts/matchmaking/:recipientIts/accept-meeting`, which records status `4` (Meeting Request Accepted). After status `4`, either counselor can record status `5` (Nisbat Done) directly. Valid statuses are `1` through `5`. Saving a record refreshes `mmStatus` for both candidates. Records are append-only. Mudaresat cannot list match candidates, add matchmaking records, or see matchmaking history.

`PATCH /api/candidates/:its` updates profile fields. An edit of a `returned` candidate sets it back to `pending`. A Mudaresat edit of an approved candidate keeps it approved.

`POST /api/candidates/:its/approve` takes `{ "counselorIts": 30471001 }` and assigns an active counselor. An `admin` can also assign the candidate to themselves.

`POST /api/candidates/:its/return` takes `{ "reason": "..." }` and sends the candidate back for correction. The reason is stored with the review history and returned as `returnReason` while the candidate is returned.

`POST /api/candidates/:its/assign` takes `{ "counselorIts": 30471001 }` and reassigns an approved candidate. An `admin` can assign to themselves. A `super_admin` can assign only to counselors.

Approve and return apply only to `pending` candidates. Assign applies only to `approved` candidates. These routes are for admins.

`GET /api/counselors` returns `{ "counselors": [{ "its", "name" }] }` for admins. For an `admin`, the list starts with that admin.

Profile fields: `branch`, `darajah`, `motherName`, `qualification`, `about`, `hobbies`, `spousePreferences`, and `parentsView`. `null` or an empty string clears a field.

The `profile_update` trigger records the editor from the `@updated_byITS` session variable.

## Member contract

All member routes require a session. Mudaresat cannot use them.

`GET /api/members?q=` returns `{ "members": [{ "its", "name", "role", "isActive", "phone", "email" }] }` for counselors, admins, and super admins. Counselors see other counselors, admins see mudaresat, counselors, and admins, and super admins see everyone. `q` searches name and ITS ID. Passwords are never returned.

`GET /api/members/lookup/:its` returns `{ "mumin": { ... } }` from the ITS API for admins, or `409` if that ITS ID is already a member.

`POST /api/members` takes `{ "its", "role", "password" }` and returns `201`. Admins can assign `mudaresat` or `counselor`. Super admins can also assign `admin`. Super admin accounts are not created here.

`PATCH /api/members/:its` takes `{ "isActive": true|false }`. Admins can change counselors and mudaresat. Super admins can also change admins. A member cannot change their own account, and super admin accounts cannot be changed here.

## Report contract

`GET /api/reports` is for admins and super admins. Optional filters: `from`, `to` (`YYYY-MM-DD`), `gender` (`0` Talabat, `1` Talebaat), `reviewStatus`, `matchStatus` (`1`–`5` or `None`), `watan`, and `memberIts`.

The response is `{ "report": { "from", "to", "totals", "review", "matchmaking", "handled", "activity" } }`. Candidate totals use the date range on registration date. Current matchmaking status is the latest pair record for that candidate, or `None`. Activity counts registrations, follow-ups, matchmaking records, and profile updates in the same date range. Reports do not include candidate names or contact details. Export is not included.
