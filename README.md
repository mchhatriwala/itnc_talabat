# ITNC Talabat–Talebaat Module

A counselor-based internal ITNC application for registering and managing Talabat, Talebaat, and Khidmat Guzars.

The module supports candidate registration through the ITS API, candidate profile management, Admin review and counselor assignment, follow-up history, matchmaking status history, candidate search, member management, and reporting.

> **This is an internal ITNC application. Candidates do not log in.** Talabat, Talebaat, and Khidmat Guzars do not receive accounts, passwords, dashboards, or self-service access. Authorised ITNC members manage their records.

## Roles and permissions

There are four application roles:

```text
Super Admin
└── Admin
    ├── Counselors
    └── Mudaresat
```

Qasr e Aali is not a separate application role. Members who need that level of access are assigned the **Admin** role.

### Mudaresat: strictly limited access

A Mudaresat member can do only the following:

1. Register a candidate using the candidate's ITS ID and complete the registration form.
2. View only candidates registered by that same Mudaresat member.
3. Edit the profiles of those candidates.
4. Add follow-ups for the candidates they registered, and view that candidate's follow-up history.

Mudaresat members cannot access the general candidate search, candidates registered by other members, counselor assignment, matchmaking status updates, the member directory, member management, approvals, assignments, or reports. They cannot perform any other operational action in the module.

When useful, Mudaresat may see a read-only registration review label for their own candidates (for example, Pending Review, Returned for Correction, or Approved). If Admin returns a registration for correction, its original registering Mudaresat member can edit that candidate's profile and submit it again. This does not give Mudaresat any approval or assignment rights.

### Role access matrix

| Capability | Mudaresat | Counselors | Admin | Super Admin |
|---|---:|---:|---:|---:|
| Register candidates | Yes | Yes | Yes | Yes |
| View candidates registered by the same member | Yes | Not a separate permission | Yes | Yes |
| View assigned candidates | No | Yes | Yes | No assigned list |
| View all candidates | No | No | Yes | Yes |
| Edit profiles of candidates registered by the same member | Yes | Own unassigned registrations, or when assigned | Yes | Yes |
| Edit assigned candidate profiles | No | Yes | Yes | Yes |
| Add follow-ups and view follow-up history | Own registered candidates | Assigned candidates | Yes | Yes |
| Update matchmaking status | No | Assigned candidates | Yes | Yes |
| General candidate search | No | Assigned candidates other than their own | Assigned candidates | Assigned candidates |
| Assign candidates | No | No | To counselors or themselves | To counselors |
| Member directory | No | Other counselors | Mudaresat, counselors, admins | Everyone |
| Add or deactivate regular members | No | No | Yes | Yes |
| Add or deactivate Admins | No | No | No | Yes |
| Overall and custom reports | No | No | Yes | Yes |

The backend must enforce these permissions for every protected API request. Hiding a menu item or button in the frontend is not sufficient security.

## Main workflows

### Candidate registration

1. An authorised member enters the candidate's ITS ID.
2. The backend retrieves basic details from the ITS API.
3. The member checks the fetched details and completes the registration form.
4. The registration is submitted for Admin review.
5. Admin reviews the request and approves it or returns it for correction.
6. After approval, Admin assigns the candidate to a Counselor or to themselves.
7. The candidate appears in the assigned Counselor's candidate list.

Mudaresat members can register candidates, manage only the candidate profiles they personally registered, and add follow-ups for those candidates. Admin handles approval and assignment. Mudaresat members do not take part in counselor matchmaking after assignment.

### Counselor work

1. A Counselor opens their assigned candidate list, which also includes unassigned registrations they submitted.
2. The Counselor opens a candidate's work page. They can preview a candidate assigned to another counselor, without contact details, assignment, or availability.
3. The Counselor reviews or edits the profile. A returned registration shows the return reason.
4. The Counselor adds follow-ups. Each submission is stored as a new entry; earlier entries must not be overwritten. The candidate page shows follow-up history newest first.
5. The Counselor searches assigned candidates other than their own, shortlists up to three opposite-gender candidates, sends or accepts a meeting request, and can mark Nisbat done.
6. The system records the member, candidate, timestamp, and relevant before/after values in history records.

### Administration and reports

- Admin can view all candidates, review registrations, return a registration with a reason, assign or reassign counselors, edit candidate records, perform counselor candidate-work actions, manage regular members, and generate reports.
- Super Admin can perform all Admin actions except assigning candidates to themselves, and can manage Admin accounts. Super Admin does not have a My Assigned Candidates list.

## Data and integrations

- **ITS API:** Source for basic candidate details during registration.
- **Mumin table:** Stores the candidate's basic details fetched from the ITS API.
- **Candidate registration data:** Stores the additional details entered through the module's registration form.
- **Assignments:** Connect candidates with the members responsible for working on them.
- **Follow-up history:** Stores every follow-up as a separate record, linked to both the candidate and the member who entered it.
- **Matchmaking status history:** Records append-only pair statuses (`1`–`5`), including the member ID, both candidate IDs, and timestamp.
- **Audit history:** Records important actions such as profile changes, approvals, and assignments.

The database schema is in `ajdb.sql`. API endpoint names are in `backend/README.md`. The frontend must not connect directly to the database or call the ITS API; it communicates through the backend API.

## Recommended technology

| Layer | Recommended choice | Purpose |
|---|---|---|
| Frontend | React + Vite + JavaScript | Simple, component-based internal dashboard |
| Frontend navigation | In-app page state | Login, dashboard, candidate, member, and report pages |
| Backend API | Hono on Cloudflare Workers | Authentication, permissions, validation, ITS API integration, and database access |
| Frontend hosting | Cloudflare Pages | Hosting the built frontend |
| Backend hosting | Cloudflare Workers | Hosting the API |
| Database | MySQL database containing the Mumin table | Candidate and module records |

React with Vite is recommended because this is an internal dashboard and does not currently need server-rendered public pages. It keeps the frontend separate from the API and supports reusable components without unnecessary framework complexity.

See [`FrontendFlow.md`](./FrontendFlow.md) for the detailed screen-by-screen flow, role-based navigation, accessibility guidance, and current page map.

## Frontend sections

The frontend will use one login page for all internal ITNC users. After login, the application will display only the functions allowed for the user's role.

- **Mudaresat:** Dashboard, Register Candidate, and My Registered Candidates. The candidate list is restricted to records registered by the signed-in Mudaresat member.
- **Counselors:** Dashboard, Register Candidate, My Assigned Candidates, Search Candidates, Member Directory, and candidate work pages.
- **Admin:** Dashboard, candidate registration and review, My Assigned Candidates, All Candidates, candidate search, assignment, Member Directory, Member Management, and Reports.
- **Super Admin:** All Admin sections except My Assigned Candidates, plus Admin account management.

All roles can log out. There is no separate profile page, account menu, or password recovery screen.

## Security and access rules

- Authentication is for internal ITNC members only.
- Candidate login, candidate signup, and candidate self-service access are out of scope.
- Candidate records must be protected by server-side role checks.
- Mudaresat candidate access must be restricted by the member ID that registered the candidate.
- Counselor candidate work must be restricted to candidates assigned to them and unassigned registrations they submitted. Counselors may preview another counselor's assigned candidate without contact details.
- Admin and Super Admin may access all candidate records.
- Every follow-up must retain its author/member ID and candidate ID.
- Every matchmaking status change must be recorded in history.
- Passwords and session secrets must never be exposed to frontend code or stored in browser local storage. Prefer secure, HTTP-only session cookies managed by the backend.
- Member deactivation is preferred over permanent deletion so candidate assignments and audit history remain intact.

## Current documentation status

The app is implemented in `frontend/` and `backend/`. Backend endpoint contracts are in `backend/README.md`. Remaining product work is listed in `tbd.md`. Report export, notifications, persistent photos, login attempt limits, and password recovery still need ITNC decisions or deployment work.

## Out of scope

- Candidate login or self-service portal.
- Candidate-facing dashboards or profile editing.
- Any operational permissions for Mudaresat beyond registering candidates, viewing and editing candidates they registered, and adding follow-ups for those candidates.
- A separate Qasr e Aali application role.
