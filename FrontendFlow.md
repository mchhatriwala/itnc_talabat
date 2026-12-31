# ITNC Talabat–Talebaat Module
## Frontend Flow & UI Specification

**Document type:** Frontend flow document  
**Status:** Matches the current app  
**Scope:** Frontend screens, navigation, role-based access, and user journeys. This document does not include application code or database implementation.

---

## 1. Project goal

Build a simple, modern, and accessible web application for managing Talabat, Talebaat, and Khidmat Guzars.

The interface should help members complete their work without needing technical knowledge. Every page should make it clear:

- Where the user is.
- What information they are viewing.
- What action they can take next.
- Whether their work has been saved or submitted.

The same login page will be used by all internal ITNC users: Super Admins, Admins, Counselors, and Mudaresat. There is no separate Qasr e Aali role; members who need that level of access will use the Admin role. After login, the application will show only the pages and actions allowed for that user's role.

**There is no candidate login or candidate-facing portal in this project.** Talabat and Talebaat do not sign in, create accounts, view profiles, or use the system directly. ITNC members register and manage candidate records on their behalf.

## 2. Recommended frontend technology

### Recommended stack

| Area | Choice | Reason |
|---|---|---|
| Frontend | React with Vite | A good fit for a fast, dashboard-style application with reusable screens and components. |
| Language | JavaScript | Keeps the project familiar and avoids adding TypeScript complexity at this stage. |
| Page navigation | In-app page state | Handles login, dashboard, candidate pages, members, and reports. |
| Styling | CSS variables and reusable CSS classes | Keeps the design consistent without relying on a large UI framework. |
| Icons | A small, consistent icon set | Icons support scanning, but every important action will also have a text label. |
| API communication | Fetch requests to the backend API | Keeps frontend and backend responsibilities separate. |
| Frontend hosting | Cloudflare Pages | Suitable for deploying the built React/Vite frontend as a static site. |
| Backend | Existing or planned Hono API on Cloudflare Workers | Handles authentication, permissions, ITS API calls, validation, and database operations. |

### Why not Next.js for the first version?

This project is primarily an internal dashboard. It does not currently need search-engine indexing, public content pages, or server-rendered pages. React with Vite is therefore the simpler choice for the frontend.

Next.js can also run on Cloudflare, but it introduces a different deployment setup. It can be reconsidered later if the project needs server-rendered pages or other Next.js-specific features.

Useful deployment references:

- [Vite: Deploying a static site to Cloudflare Pages](https://vite.dev/guide/static-deploy)
- [Cloudflare: React deployment guide](https://developers.cloudflare.com/pages/framework-guides/deploy-a-react-site/)
- [Cloudflare: Next.js on Workers](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/)

### Frontend and backend responsibilities

The frontend should only display information and collect user input. It should not directly connect to the database or call the ITS API.

- **Frontend:** Pages, forms, tables, filters, messages, and navigation.
- **Backend API:** Login/session handling, role checks, ITS API requests, validation, candidate creation, assignments, follow-up saving, status history, reports, and database access.
- **Database:** Stores Mumin information and the module's registration, assignment, follow-up, and history records.

The backend must check permissions for every protected request. Hiding a button in the frontend is not a security control by itself.

## 3. Roles and access

All users enter through the same login page. The backend identifies the user's role and the frontend builds the navigation from the permissions returned by the backend.

### Role hierarchy

```text
Super Admin
└── Admin
    ├── Counselors
    └── Mudaresat
```

There are four application roles: **Super Admin, Admin, Counselors, and Mudaresat**. Qasr e Aali is not a separate role. Members who previously belonged to that group and require administrative access will be assigned the **Admin** role.

### Permission summary

| Feature | Mudaresat | Counselors | Admin | Super Admin |
|---|---:|---:|---:|---:|
| Register a candidate using ITS ID | Yes | Yes | Yes | Yes |
| Submit own registration for approval | Yes | Yes | Yes | Yes |
| View candidates registered by them | Yes | Not as a separate permission | Yes | Yes |
| View candidates assigned to them | No | Yes | Yes | Super Admin has no assigned list |
| View all candidates | No | No | Yes | Yes |
| Edit profiles of candidates registered by them | Yes | Own unassigned registrations, or when assigned | Yes | Yes |
| Edit profiles of assigned candidates | No | Yes | Yes | Yes |
| Edit any candidate profile | No | No | Yes | Yes |
| Add follow-ups and view follow-up history | Own registered candidates | For assigned candidates | Yes | Yes |
| Update matchmaking status | No | For assigned candidates | Yes | Yes |
| Search candidates | No separate search; own registered list only | Assigned candidates other than their own | Assigned candidates | Assigned candidates |
| Assign candidates | No | No | To counselors or themselves | To counselors |
| View member directory | No | Other counselors | Mudaresat, counselors, admins | Everyone |
| Add or deactivate regular members | No | No | Yes | Yes |
| Add or deactivate Admins | No | No | No | Yes |
| View overall reports | No | No | Yes | Yes |
| Create custom reports | No | No | Yes | Yes |

**Mudaresat access is deliberately limited.** A Mudaresat member can only:

1. Register a candidate through the ITS ID lookup and complete the registration form.
2. View only the candidate records that the same member registered.
3. Edit the profiles of those candidates.
4. Add follow-ups for those candidates and view their follow-up history.

Mudaresat members can add follow-ups for candidates they registered and view that candidate's follow-up history. They cannot view candidates assigned to other members, use the general candidate search, change matchmaking statuses, view the member directory, manage members, access reports, or perform approval and assignment tasks. They cannot perform any other operational action in the module.

A Mudaresat member may see a basic registration review label, such as **Pending Review**, **Returned for Correction**, or **Approved**, for their own registered candidate so they know what happened to the request. This is read-only and does not grant access to matchmaking status updates or internal counselor work.

**Counselors** work on candidates assigned to them, and can correct unassigned registrations they submitted. Match search shows assigned candidates other than their own. Opening one of those records is a preview without contact details, assignment, availability, follow-ups, matchmaking, or activity.

**Admin** has access to all candidates and normal candidate-work functions, can approve registrations, assign or reassign candidates to counselors or themselves, manage regular members, and generate reports. **Super Admin** has all Admin permissions except assigning candidates to themselves, has no My Assigned Candidates list, and can also manage Admin accounts.

## 4. Main application layout

After login, every role should see a consistent layout.

### Desktop layout

- **Left navigation:** Main sections such as Dashboard, Candidates, Search, and Member Directory. Admin and Super Admin see additional sections based on their role.
- **Top bar:** ITNC module name, signed-in user's name, and Log Out. There is no separate account menu or profile page.
- **Main area:** The current page, with a clear heading and one main action where possible.

### Mobile layout

- Replace the full left navigation with a menu button.
- Keep the page title and important actions easy to reach.
- Show tables as readable cards or allow horizontal scrolling only when necessary.
- Keep form fields full-width and buttons large enough to tap comfortably.

### Navigation by role

| Menu item | Mudaresat | Counselors | Admin | Super Admin |
|---|---:|---:|---:|---:|
| Dashboard | Yes, limited | Yes | Yes | Yes |
| Register Candidate | Yes | Yes | Yes | Yes |
| My Registered Candidates | Yes | No separate menu | Yes | Yes |
| My Assigned Candidates | No | Yes | Yes | No |
| Search Candidates | No | Yes, assigned candidates other than their own | Yes | Yes |
| All Candidates | No | No | Yes | Yes |
| Candidate Approval Queue | No | No | Yes | Yes |
| Member Directory | No | Yes | Yes | Yes |
| Member Management | No | No | Yes | Yes |
| Reports | No | No | Yes | Yes |
| Log Out | Yes | Yes | Yes | Yes |

Mudaresat members should see a very small navigation with only **Dashboard**, **Register Candidate**, and **My Registered Candidates**. Every role has **Log Out**. There is no My Profile page.

The menu should not show links that a user cannot access.

## 5. Login and account flow

### Screen 1: Login

**Purpose:** Give every internal ITNC member one simple way to enter the system. This login is only for staff and administrators; candidates do not log in.

Fields:

- 8-digit ITS ID
- Password

Actions:

- **Log in**

Helpful interface messages:

- “Your login details are incorrect.”
- “Your account is inactive. Please contact an administrator.”

Login uses the ITS ID and password managed by the application. Password recovery is not in the current app.

### After successful login

1. The backend validates the login.
2. The backend returns the user's basic account details and allowed permissions.
3. The frontend opens the correct dashboard.
4. If the account is inactive or has no assigned role, show a helpful message and do not open the dashboard.

### Session handling

- Provide a visible Logout option.
- If the session expires, show: “Your session has expired. Please log in again.”
- Do not store passwords or sensitive session tokens in browser local storage. Prefer secure, HTTP-only session cookies managed by the backend.

## 6. Dashboard flow

The dashboard should answer: **What needs my attention today?**

Keep it simple. Use a few count cards, a short task list, and quick-action buttons. Avoid crowded charts on the main dashboard.

### Mudaresat dashboard

Keep this dashboard especially simple. Show only:

- **Register Candidate** — the main action.
- **My Registered Candidates** — the number of candidate records registered by the signed-in Mudaresat member.
- **Pending Review** — a read-only count of their own registrations awaiting Admin review.
- **Returned for Correction** — a read-only count of their own registrations that need profile corrections.

Quick actions:

- Register Candidate
- View My Registered Candidates

Do not show general candidate statistics, assigned-candidate work, matchmaking status actions, member information, or reports.

### Counselor dashboard

Show:

- **Assigned candidates** — candidates currently assigned to the signed-in counselor.
- **Waiting for review** — their counselor work list awaiting Admin review.
- **Needs my attention** — returned registrations and incoming meeting requests, including unassigned registrations they submitted.
- **Recently updated** — those same counselor work records, newest first.
- **Quick Actions** — View assigned candidates and Search candidates.

The candidate list shows the candidate name, ITS ID, age, type, branch, location, review state, availability where permitted, counselor on All Candidates, and last updated date.

### Admin dashboard

Show:

- **Candidates**
- **Waiting for review**
- **Not assigned**
- **Assigned to counselors**
- **Recent activity**

Quick actions:

- Review registrations
- All candidates, from the recent activity heading

### Super Admin dashboard

Show the Admin dashboard information, plus:

- **Available**
- **Not available**
- **Open reports**

Reports open on a separate page so the dashboard remains easy to scan.

## 7. Candidate registration flow

Registration should use a short, step-by-step form instead of displaying every field on one long page.

### Step 1: Find candidate using ITS ID

Screen heading: **Register a Candidate**

- Enter ITS ID.
- Select **Fetch Details**.
- Show a loading message while the backend checks the ITS API.

Possible results:

- **Details found:** Continue to Step 2.
- **ITS ID not found:** Show a clear error and allow the user to try again.
- **ITS API unavailable:** Explain that details could not be fetched right now and provide a Retry action. Do not create an incomplete identity record silently.
- **Candidate already registered:** If the member can open that record, show it with an Open action. Otherwise tell them to ask an Admin. Do not create a duplicate.

### Step 2: Check fetched details

Show the basic details returned by the ITS API in a read-only section, for example:

- ITS ID
- Name
- Gender
- Date of birth or age, if provided
- Other approved basic details

The user checks that the fetched person is correct before continuing.

### Step 3: Complete registration form

- Show the additional fields required by the ITNC registration process.
- Group related fields under simple headings.
- Clearly mark required fields.
- Use short descriptions only where a field may be confusing.
- Keep the entered information if the user moves to an earlier step.

The exact registration fields will be finalised separately. Candidate Search should use the same approved field definitions wherever possible, so filters match the registration form.

### Step 4: Review and submit

Show a readable summary of the entered information.

Actions:

- **Back to Edit**
- **Save as Draft**, if drafts are allowed by the business process.
- **Submit for Approval**

After submission, show a confirmation screen:

“Candidate registration has been submitted for admin review.”

Show the candidate ITS ID and a button to return to the dashboard.

### Step 5: Admin review and counselor assignment

Visible to Admin and Super Admin.

The Approval Queue should show registrations waiting for review.

For each request, the reviewer can:

1. Open the registration.
2. Check the candidate details.
3. Review missing or incorrect information.
4. Select a counselor from the member list. An Admin can also select themselves.
5. Approve and assign the candidate.

Recommended review actions are **Approve & Assign** and **Return for Correction**. A separate **Reject** action should be added only if the ITNC process defines when and why a request can be rejected.

When returned for correction, a reason is required. Show that reason to the person who submitted the registration. After correction, the candidate returns to pending review. An approved candidate can later be reassigned.

## 8. Candidate list and candidate work page

### Candidate lists

The application must show a different candidate list based on the signed-in role:

- **Mudaresat — My Registered Candidates:** only records created by that Mudaresat member. They may open a record and edit its profile. They must not see candidates registered by another Mudaresat member or candidates merely assigned to a counselor.
- **Counselors and Admin — My Assigned Candidates:** candidates assigned to that member. Counselors also see unassigned registrations they submitted. They can open the full candidate work page for those records.
- **Admin and Super Admin — All Candidates:** all candidate records, with filters and assignment information.

Mudaresat do not get the general Search Candidates page. Their own registered-candidate list may have a simple name or ITS ID filter, but any filter must search only within their own registered records. It must not return candidates belonging to another member.

For Counselors, Admin, and Super Admin, recommended filters include:

- Candidate type: Talabat / Talebaat
- Candidate name or ITS ID
- Age range
- Place / location
- Availability: Available / Not Available
- Review state (Admin and Super Admin)
- Assigned counselor (Admin and Super Admin All Candidates)

Each result should show only the information needed for that role. Selecting a row or card opens the candidate page only if the user has permission to access that candidate.

Useful list features:

- Clearly labelled search or filter controls, where permitted.
- Clear Filters action, where filters are available.
- Result count.
- Empty state: “No candidates found.”
- Loading and error states.

### Candidate page and work permissions

The candidate page must change according to the user's role and the candidate's ownership or assignment:

| User | Candidate page access |
|---|---|
| Mudaresat | Only candidates registered by that same member. Can view registration/profile details, edit that candidate's profile, add follow-ups, and view follow-up history. No matchmaking status, assignment, or other internal work actions. |
| Counselor | Candidates assigned to that counselor, and unassigned registrations they submitted. Can view and edit the profile, add follow-ups, update matchmaking status, and view relevant history. A candidate assigned to another counselor can be opened as a preview without contact details or internal work. |
| Admin | Any candidate. Can review, edit, assign, and work on candidate records. |
| Super Admin | Any candidate. Can perform all Admin candidate actions except assigning candidates to themselves. |

For Mudaresat, keep the page limited to:

- Candidate name and ITS ID.
- Talabat or Talebaat label.
- Registration details.
- Read-only registration review state, if available.
- **Edit Profile** action.
- Follow-up form and follow-up history.

Show Mudaresat the follow-up form and follow-up history for candidates they registered. Do not show Mudaresat tabs or buttons for Matchmaking Status, Status History, counselor assignment, or other internal activity. Do not expose a candidate's assigned counselor or other internal member information unless ITNC specifically approves it.

For Counselors, Admin, and Super Admin, the full candidate work page can use these sections:

| Section | What it contains |
|---|---|
| Overview | Important candidate details and current matchmaking status. |
| Registration Details | Full registration form information. |
| Follow-up history | All follow-up entries for this candidate, newest first. |
| Status History | Previous and current matchmaking status changes. |
| Activity History | Important actions, such as registration, assignment, and profile updates. |

### Edit candidate profile

- Open the existing registration information in an editable form.
- Mudaresat may edit only candidates they registered.
- Counselors may edit candidates assigned to them, and unassigned registrations they submitted. Returned registrations show the return reason.
- Admin and Super Admin may edit any candidate.
- Group fields in the same way as the registration form.
- Show Save Changes and Cancel actions.
- After saving, show a success message and the updated date.
- Record who made the change and when in the history.

The backend must verify both the role and the candidate ownership/assignment for every profile read or update. A user must not gain access by changing a candidate ID in the page URL.

## 9. Follow-up history

Follow-ups work as a history. Each save creates a new record; earlier follow-ups stay available.

### Add a follow-up

1. Open the candidate page.
2. Complete the follow-up form (conversation, communication, new challenge, mindset, and optional preferred ITS).
3. Save.
4. Show the new entry at the top of the follow-up history.

Every saved entry must be connected to:

- Candidate ID
- Member ID of the person who entered it
- Date and time of entry
- Conversation, communication, challenge, mindset, and preferred ITS when provided

Earlier entries must remain available. A new follow-up must never silently replace an older entry.

## 10. Matchmaking status flow

The candidate work page shows matchmaking as pair records, not a free status picker.

### Pair actions

1. Search for an assigned opposite-gender candidate.
2. Shortlist them from one of the signed-in member's assigned candidates, up to three current shortlists.
3. The shortlist owner sends a meeting request.
4. The counselor assigned to the other candidate accepts the request from that candidate's profile.
5. Either counselor can then mark Nisbat done.

Each matchmaking record contains both candidate IDs, the member ID of the person saving the record, the pair status, and the date and time. Records are append-only.

Matchmaking status options are `1` Available, `2` Shortlisted, `3` Pending Meeting Request, `4` Meeting Request Accepted, and `5` Nisbat Done. Display them consistently on candidate matchmaking history and in reports. Status `1` or `2` keeps both candidates Available; `3`, `4`, or `5` marks them Not Available. Lists show that availability label.

## 11. Candidate Search flow

The general Search Candidates page is available to **Counselors, Admin, and Super Admin only**. Mudaresat members do not have this feature.

Screen heading: **Search Candidates**

The purpose of this page is to find an assigned candidate, then shortlist them against one of the signed-in member's opposite-gender candidates.

Search filters are age, ITS ID, name, jamaat, Jamea branch, darajah, type, and, for Admin and Super Admin, availability. Results show name, ITS ID, type, age, jamaat, branch, and darajah. Counselors do not see counselor identity or availability.

Counselors search assigned candidates other than their own. Admin and Super Admin search every assigned candidate. Unassigned candidates are excluded. A result can be opened as a profile preview, or shortlisted.

For Mudaresat, the only way to find their records is through **My Registered Candidates**. Any basic filter shown there must remain restricted to records registered by that member.

## 12. Member directory and member management

### Member Directory

Available to **Counselors, Admin, and Super Admin**. Mudaresat members do not have access to the member directory. Counselors see other counselors, Admin sees Mudaresat, counselors, and admins, and Super Admin sees everyone.

Show a searchable list of members with approved contact details, such as:

- Member name
- ITS ID
- Role or group
- Contact number or email, where approved for internal sharing

Provide a simple search by name or ITS ID. Do not expose passwords or private account information.

### Member Management

Available to Admin and Super Admin.

Admin can:

- View all regular members.
- Add a regular member.
- Update permitted member details.
- Deactivate or remove a regular member, according to the approved process.

Super Admin can do all of the above and can also:

- Add an Admin.
- Change an Admin's permitted details or access.
- Deactivate or remove an Admin.

For record safety, **deactivation is preferred over permanently deleting a member**. Existing candidate assignments and history should remain connected to the member record.

When adding a member, use a clear form for identity, contact details, role/group, and account setup. Only show role options that the signed-in user is allowed to assign. The available operational roles are Mudaresat and Counselors; Admin accounts are managed by Super Admin. There is no separate Qasr e Aali role.

## 13. Reports

Reports are available to Admin and Super Admin.

### Reports overview

One report page shows:

- Candidate, Talabat, and Talebaat totals.
- Registration review states.
- Current matchmaking status counts.
- Candidates handled by each member.
- Member activity: registrations, follow-ups, matchmaking, and profile updates.

### Report flow

1. Select a date range and optional filters: candidate type, review state, matchmaking status, watan, and assigned counselor.
2. Select **Generate report**.
3. Review the results.

Reports have clear titles and totals. They do not include candidate names, contact details, or export.

## 14. Profile and account menu

Every role has **Log Out** in the top bar. There is no My Profile page, change-password screen, or password recovery.

Members cannot change their own role or permissions.

## 15. Important interface states

Every data-driven page should handle these states consistently:

| State | Suggested message or behaviour |
|---|---|
| Loading | “Loading information…” with a visible loading indicator. |
| No results | “No records found.” Show a useful next action where possible. |
| Saved | “Changes saved successfully.” |
| Submitted | Clearly confirm that the request was submitted. |
| Validation error | Explain which field needs attention and how to fix it. |
| API error | Explain that information could not be loaded and provide a Retry action. |
| No permission | “You do not have permission to view this page.” |
| Session expired | Ask the user to log in again. |

Do not rely on colour alone to communicate a status. Use text labels as well.

## 16. Accessibility and visual design

The design should feel modern but remain comfortable for users with different levels of computer experience.

### Visual direction

- Clean layout with plenty of spacing.
- Clear page titles and section headings.
- Readable text size and strong text/background contrast.
- Simple cards and tables; avoid unnecessary decoration.
- One consistent primary button style.
- Use warning and error colours only when needed.
- Use familiar labels such as “Register candidate”, “Save changes”, and “Send meeting request”.

### Accessibility requirements

- All actions must work with a keyboard.
- Every form field must have a visible label.
- Show clear instructions for required fields.
- Show errors beside the field that needs attention.
- Do not use colour as the only way to identify status or errors.
- Use clear focus indicators so users can see which control is selected.
- Make buttons and links comfortable to use on touch screens.
- Use readable tables with clear column headings.
- Support browser zoom and smaller screens without hiding important actions.

## 17. Frontend page map

The app stays on one URL. `App.jsx` keeps the current page in state.

| Page | Who can access it |
|---|---|
| Login | Internal ITNC users only: Super Admin, Admin, Counselors, and Mudaresat |
| Dashboard | All signed-in users |
| My Registered Candidates | Mudaresat; only candidates registered by the signed-in member |
| My Assigned Candidates | Counselors and Admin; candidates assigned to the signed-in member. Counselors also see unassigned registrations they submitted |
| All Candidates | Admin and Super Admin |
| Register Candidate | Mudaresat, Counselors, Admin, and Super Admin |
| Candidate Work Page | Users with access to that candidate |
| Search Candidates | Counselors, Admin, and Super Admin; Mudaresat use their own registered-candidate list only |
| Approval Queue | Admin and Super Admin |
| Member Directory | Counselors, Admin, and Super Admin |
| Member Management | Admin and Super Admin |
| Reports | Admin and Super Admin |

## 18. Reusable frontend structure

To avoid repeated code, common page elements should be built once and reused.

Recommended shared interface elements:

- Application layout and navigation.
- Page heading and breadcrumb.
- Buttons and form fields.
- Search field and filter panel.
- Candidate summary card or table row.
- Status label.
- Confirmation dialog.
- Success, warning, and error message.
- Loading indicator and empty-state message.
- Permission-aware navigation and action display.

Forms should share common field components and validation patterns. Candidate registration and candidate profile editing should reuse the same field definitions wherever possible.

Keep API request functions separate from visual components. This makes it easier to change the backend connection without rewriting the screens.

## 19. End-to-end frontend journey

```text
User opens ITNC module
        |
        v
     Login
        |
        v
Backend verifies account and role
        |
        v
 Role-based dashboard
        |
        +------------------------------+------------------------------+
        |                              |                              |
        v                              v                              v
  Mudaresat                        Counselor                    Admin / Super Admin
        |                              |                              |
        v                              v                              v
Register Candidate             Open Assigned List           Review Registrations /
        |                              |                     View All Candidates
        v                              v                              |
Enter ITS ID                    Select Assigned Candidate            v
        |                              |                     Approve / Assign /
        v                              v                     Manage Candidate
Fetch ITS Details               Candidate Work Page                   |
        |                              |                              v
        v                              +--------------------+
Complete Registration                  |          |         |
        |                              v          v         v
        v                         Edit Profile Follow-up Shortlist / Meeting
Submit for Approval                   |          |         |
        |                              v          v         v
        v                         Save Change Add Entry Save Pair Status
Admin Review                                    |         |
        |                                         v         v
        +--> Return for Correction            History   Matchmaking History
        |           |
        |           v
        |     Mudaresat edits only the profile
        |     of the candidate they registered
        |     and submits it again
        |
        v
Approve and Assign Counselor
        |
        v
Candidate appears in assigned Counselor's list
        |
        v
Counselor works on the candidate and updates records

Mudaresat access covers candidate registration, viewing and editing their own
registered candidates, and follow-up history for those candidates. They do not
enter matchmaking, Admin, or reporting flows. Super Admin additionally has
access to Admin account management.
```

## 20. Current product decisions

1. **Login method:** Users sign in with an 8-digit ITS ID and a password managed by the application.
2. **Counselor search access:** Counselors search assigned candidates other than their own, without counselor identity or availability.
3. **Registration corrections:** The registering member can edit a returned candidate, including a Counselor who submitted an unassigned registration. Returned candidates show the return reason.
4. **Approval actions:** Admin can approve and assign, or return for correction. There is no Reject action.
5. **Candidate statuses:** Matchmaking uses `1` Available, `2` Shortlisted, `3` Pending Meeting Request, `4` Meeting Request Accepted, and `5` Nisbat Done.
6. **Registration form:** The current profile fields are branch, darajah, mother name, qualification, about, hobbies, spouse preferences, and parents' view. ITS details stay read-only.
7. **Follow-up fields:** Conversation, communication, challenge, mindset, and preferred ITS.
8. **Member removal:** Members are deactivated. Super Admin accounts cannot be changed from member management.
9. **Report export:** Reports are on-screen only. Export is not included.
10. **Notifications:** The app does not send notifications.

The Mudaresat restrictions and removal of Qasr e Aali as a separate role are confirmed requirements. Remaining matchmaking close/conflict rules and deployment work are listed in `tbd.md`.

## 21. Recommended build order

Build the frontend in this order so the core workflow is usable early:

1. Common layout, login, session handling, and role-based navigation.
2. Separate, minimal Mudaresat dashboard; Counselor dashboard; Admin dashboard; and Super Admin dashboard.
3. ITS ID lookup and candidate registration form.
4. Admin approval queue and counselor assignment.
5. Candidate lists, search, and candidate work page.
6. Profile editing, follow-up history, and status history.
7. Member directory and member management.
8. Admin reports.
9. Accessibility checks, mobile testing, and final visual improvements.

The current frontend already follows this order. Remaining work is listed in `tbd.md`.

## 22. Explicitly out of scope: candidate login

This module does not provide a login, signup, dashboard, or self-service portal for Talabat, Talebaat, or Khidmat Guzars. Candidate information is entered, reviewed, updated, and managed by authorised ITNC members. All authentication and role-based navigation described in this document apply only to internal ITNC users.

Mudaresat members have a restricted internal account. Their only operational permissions are to register candidates, view and edit candidates they personally registered, and add follow-ups for those candidates. They do not receive Counselor, Admin, or Super Admin capabilities.
