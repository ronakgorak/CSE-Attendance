# Roll Call — Smart Attendance Management System

A web app for Class Representatives to take daily attendance and for faculty to view it live, without paper registers or manual reporting.

**Live app:** https://cse-attendance-fc436.web.app

---

## Table of Contents

- [What This Is](#what-this-is)
- [Who Uses What](#who-uses-what)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Data Model (Firestore)](#data-model-firestore)
- [Security Model](#security-model)
- [Getting Started (Local Development)](#getting-started-local-development)
- [Deployment](#deployment)
- [Adding a New Year / Department / Section](#adding-a-new-year--department--section)
- [Known Limitations](#known-limitations)
- [Handing This Project Off](#handing-this-project-off)

---

## What This Is

Roll Call replaces the paper attendance register with a live, web-based system:

- A **Class Representative (CR)** marks students present/absent each session and posts it.
- **Faculty** view attendance for any department/section instantly, with no login beyond a shared department PIN — no waiting for a CR to report numbers manually.
- Every update goes straight to a live database (Firestore), so what faculty see is always current.

## Who Uses What

The single login screen (`/login`) has a toggle for two roles:

| Role | Access | What they do |
|---|---|---|
| **Class Representative** | Their own section only, via a PIN | Mark and post attendance, manage their roster, view analytics/history for their section |
| **Faculty** | Any department, via a department PIN | View live attendance across all sections in a department, export monthly reports |

## Features

- **Attendance marking** — toggle each student present/absent for Morning or Afternoon sessions, with per-student timestamps
- **Present/Absent split view** — posted attendance is shown as two clear lists, not one mixed table
- **📅 Semester-wise attendance separation** — track attendance per semester (e.g. Sem 5 vs Sem 6 for III Year). CRs select the active semester when posting; Analytics calculates separate percentages per semester with a one-click semester switcher and cumulative overview
- **Roster management & single student add/remove** — add or remove individual students directly in the app without editing code
- **📁 Bulk roster upload (CSV / Excel)** — import complete class lists from `.csv`, `.xlsx`, or `.xls` files with automatic header detection, validation, preview, and batch Firestore sync
- **🏖️ Holiday / no-class marking** — mark any date as a holiday with an optional reason; automatically excludes those sessions from Analytics percentages and highlights them on the Calendar
- **Dynamic section registration** — CRs can register a brand-new Year + Department + Section from the login screen; it gets its own roster and PIN automatically, no redeployment needed
- **Academic year promotion** — promote a section to the next year (e.g. III → IV Year) with one click, copying the current roster to a clean slate
- **Analytics** — per-student present/total counts and attendance percentage (excluding holidays), sortable
- **Monthly attendance export** — downloads a CSV formatted like a register: one row per student, one column per date+session that occurred that month, with Present/Total/% totals
- **Calendar history** — browse any past date to see morning/afternoon attendance and holiday status
- **Faculty View** — read-only, department-PIN-gated dashboard showing all sections in a Year+Department at once
- **Self-service PIN changes** — both CRs and faculty can change their own PIN in-app at any time; nobody needs a developer to reset access

## Tech Stack

| Layer | Choice | Why |
|---|---|---|
| Frontend | React 19 + Vite | Fast dev server, component reuse across CR/Faculty views |
| Routing | react-router-dom v7 | Client-side routing between login, dashboard, analytics, calendar, faculty |
| Database | Firebase Firestore | Real-time reads — faculty see updates without refreshing |
| Hosting | Firebase Hosting | Free (Spark plan) static hosting, one-command deploys |
| Icons | lucide-react | Consistent icon set across the UI |
| Export | `xlsx`, `jspdf` + `jspdf-autotable` | Excel and PDF export from Faculty View |

## Project Structure

```
cse-attendance/
├── src/
│   ├── pages/
│   │   ├── Login.jsx              # Dual-role (CR / Faculty) sign-in
│   │   ├── SectionAttendance.jsx  # CR dashboard — mark & post attendance
│   │   ├── FacultyView.jsx        # Faculty dashboard, PIN-gated per department
│   │   ├── Analytics.jsx          # Per-student stats + monthly export
│   │   └── CalendarView.jsx       # Browse attendance history by date
│   ├── components/
│   │   ├── ProtectedRoute.jsx     # Redirects to /login if not signed in as a CR
│   │   ├── Crest.jsx              # Seal/crest icon used on posted confirmations
│   │   └── RollCallIllustration.jsx
│   ├── context/
│   │   └── SessionContext.jsx     # Tracks the logged-in CR's sectionId
│   ├── data/
│   │   ├── sections.js            # Registry of the original hardcoded sections
│   │   ├── sectionPins.js         # PINs for those hardcoded sections
│   │   └── *.json                 # Roster files (roll number + name) per section
│   ├── firebase.js                # Firebase app initialization (reads .env)
│   ├── firestoreHelpers.js        # All Firestore reads/writes live here
│   └── App.jsx                    # Route definitions
├── firestore.rules                # Security rules — see below
├── firebase.json / .firebaserc    # Firebase Hosting config
└── .env.example                   # Template for required environment variables
```

## Data Model (Firestore)

| Collection | Document ID | Holds |
|---|---|---|
| `attendance` | `{sectionId}_{date}_{session}` | Who was present/absent for one section, one date, one session |
| `customSections` | `{sectionId}` | Sections registered at runtime (label + PIN) that weren't hardcoded in `sections.js` |
| `sectionPinOverrides` | `{sectionId}` | A CR's changed PIN, which always takes priority over the hardcoded or registered one |
| `rosterOverrides` | `{sectionId}` | Students added/removed from a section's roster after the original JSON file |
| `departmentAccess` | `{Year-Dept}` (e.g. `III-CSE`) | The PIN gating Faculty View for that department |
| `holidays` | `{sectionId}_{date}` | Marked holiday date with reason (excluded from Analytics) |

`sectionId` always follows the pattern `YEAR-DEPT-SECTION`, e.g. `III-CSE-A`.

## Security Model

**Important — read this before treating it as production-grade for a large institution.**

This app does **not** use real user accounts (Firebase Authentication). Instead:

- A CR or faculty member enters a PIN, which is checked **in the browser** against the value stored in Firestore.
- Firestore's security rules (`firestore.rules`) only check that writes have the *right shape* (correct fields, valid session names, etc.) — they don't verify the PIN server-side.
- This means someone with browser developer tools could, in theory, write directly to Firestore and bypass the PIN check entirely.

This is an intentional, documented tradeoff appropriate for a **class-trust environment** (a college project, not a bank). If this is adopted more widely across the college, the recommended upgrade path is:

1. Replace PIN-in-Firestore with real Firebase Authentication (email/password or Google sign-in per CR).
2. Rewrite Firestore rules to check `request.auth.uid` against a role stored per user, instead of trusting the shape of the incoming write.

## Getting Started (Local Development)

**Prerequisites:** Node.js 18+, a Firebase project (or access to the existing one).

```bash
git clone <your-repo-url>
cd cse-attendance
npm install
cp .env.example .env
```

Fill in `.env` with your Firebase project's config values (Firebase Console → Project Settings → General → Your apps):

```
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
```

Then run the dev server:

```bash
npm run dev
```

Open the printed `localhost` URL. Changes hot-reload automatically.

## Deployment

```bash
npm run build
firebase deploy
```

`firebase.json` is configured with both `hosting` and `firestore.rules`, so `firebase deploy` automatically deploys the built frontend and updates Firestore security rules together in one command. (To deploy only one or the other, use `--only hosting` or `--only firestore:rules`.)

## Adding a New Year / Department / Section

No code changes needed — from the login screen, click **"+ Register new year / department"**, fill in the Year, Department, Division, and a PIN. It's saved to Firestore immediately and appears in the login dropdowns for everyone from then on.

(The original six `III-CSE-A` through `III-CSE-F` sections are hardcoded in `src/data/sections.js` / `sectionPins.js` because they existed before this feature was built — they still work identically to registered ones.)

## Known Limitations

- **No offline support** — the app needs an internet connection; there's no local caching or sync-on-reconnect.
- **No true "remarks" field** — some Faculty View builds show a Remarks column, but nothing in the app lets a CR actually enter one yet.
- **PIN security is client-side** — see [Security Model](#security-model) above.
- **Concurrent edits use last-write-wins** — if two people somehow post the same section/date/session simultaneously, the second write silently overwrites the first. Not a real-world issue with one CR per section.

## Handing This Project Off

If you're transferring this project (e.g., graduating and passing it to the department):

1. Add a college-owned Google account as **Owner** on the Firebase project (Firebase Console → Project Settings → Users and permissions) — this controls the live URL and database.
2. Transfer or add the college's GitHub account to this repository.
3. Reset every PIN (section and department) before handoff, since PINs used during development/testing are widely known.
4. Confirm the new owner can actually log into both Firebase Console and GitHub before removing your own access.

---

*Built as a college project. Contributions and improvements welcome.*
