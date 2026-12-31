# ITNC Talabat–Talebaat frontend

A lightweight React + Vite UI for the internal ITNC member workflow. Login, ITS lookup, candidate registration, profile editing, review, follow-up history, matchmaking history, activity history, member directory/management, and Admin reports use the backend API. Photos are still local demo state.

## Run locally

```sh
npm install
npm run dev
```

Start `backend` first. Vite proxies `/api` to `http://127.0.0.1:8787`.

## Cloudflare Pages

Set the project root to `frontend`, build command to `npm run build`, and output directory to `dist`. No server-side runtime is required for this UI build. Route `/api/*` on the same origin to the backend Worker.

## Demo data and schema notes

ITS details are read-only. Only the candidate profile fields can be edited. Profile gender is shown as Male or Female; lists, search, and reports use Talabat (`0`) and Talebaat (`1`). Candidate lists support name/ITS/watan search, type, availability, age, place, and, for admins, review state and counselor filters, with a result count and Clear filters. Search is a matchmaking tool: counselors see assigned candidates other than their own, without counselor identity or availability; admins can also filter by availability. Candidate detail can add a follow-up with conversation, communication, challenge, mindset, and preferred ITS, and shows follow-up history newest first. Counselors and admins can shortlist, send or accept a meeting request, and mark Nisbat done. Matchmaking statuses are `1` Available, `2` Shortlisted, `3` Pending Meeting Request, `4` Meeting Request Accepted, and `5` Nisbat Done; history is newest first and appears on both candidates. Status `1` or `2` keeps both candidates Available; `3`, `4`, or `5` marks them Not Available. Counselors and admins also see candidate activity history for registration, profile edits, assignment, availability changes, and review changes. Admin and Super Admin have an All candidates list. Returning a registration requires a reason, which the registering member can read. Registration success shows the candidate ITS ID. Reports are available to Admin and Super Admin, with date, type, review, matchmaking, watan, and counselor filters, and no export.

Candidate photo slots follow the requested filenames: `{ITSId}.png` for the ITS-fetched photo, `{ITSId}_main.png` for an optional uploaded main image, and `{ITSId}_full.png` for an optional uploaded full image. The UI does not fetch images. Selected uploads use temporary browser object URLs for previews only; persistent uploads, filename handling, and ITS photo retrieval need backend integration. Candidate images are shown only on candidate registration, candidate lists, and candidate profiles, never on member screens.

## Source layout

- `src/api.js` handles auth, candidate, follow-up, matchmaking, member, and report requests.
- `src/App.jsx` coordinates app state and page navigation.
- `src/data/demoData.js` holds role navigation and candidate helpers.
- `src/components/` contains shared badges, candidate tables, schema fields, and photo previews.
- `src/pages/` contains login, dashboard, registration, candidate detail/list/search, approvals, member management, and reports.
- `src/main.jsx` bootstraps React and loads the shared stylesheet.
