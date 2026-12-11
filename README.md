# Roll Call — Smart Attendance Management System

A modern, cloud-native web application and PWA for academic institutions. Enables Class Representatives to record period-by-period attendance with dynamic timetable integration, and empowers institutional faculty with real-time department oversight, automated analytics, and centralized holiday governance.

---

Live Preview -> https://cse-attendance-fc436.web.app/login

---

## Table of Contents

- [Overview & Architecture](#overview--architecture)
- [Key Features](#key-features)
- [User Roles & Permissions](#user-roles--permissions)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Data Model (Firestore)](#data-model-firestore)
- [Security Model](#security-model)
- [Getting Started (Local Development)](#getting-started-local-development)
- [Deployment](#deployment)
- [Handing This Project Off](#handing-this-project-off)

---

## Overview & Architecture

Roll Call replaces paper attendance registers with a centralized, period-accurate cloud ecosystem:

- **Class Representative (CR) Entry:** Interactive present/absent roll call aligned with live weekly class schedules (subject, instructor, room, timings). Includes instant WhatsApp absentee broadcast generation and Excel/CSV bulk roster imports.
- **Dynamic Timetables & Multimodal Parsing:** Build period slots manually or upload a timetable photo to let vision OCR parse and configure the weekly schedule automatically.
- **Faculty & Department Governance:** Department-PIN-gated dashboard showing live section attendance, class status indicators, and department-wide multi-day holiday scheduling with automated student lockout.
- **Real-Time Database (Firestore):** Sub-second synchronization ensures faculty see live roll call updates as soon as CRs submit.
- **Progressive Web App (PWA):** Fully installable on iOS, Android, and Desktop with offline shell caching.

---

## Key Features

- **Class-by-Class Timetable Tracking** — Period-by-period attendance recording with granular metadata (Subject, Faculty Instructor, Lecture Hall, and Start/End times).
- **Segmented Weekday Navigation** — Interactive tabs (`MON` through `SAT`) displaying live slot count badges and status markers (`CLASS`, `LAB`, `Pending`, `Selected`).
- **AI-Assisted Timetable Ingestion** — Upload a photo or screenshot of a physical college timetable circular; OCR vision extraction automatically parses slots into the Firestore database.
- **Dual Attendance Modes** — Seamlessly toggle between modern **Timetable Mode** (period-wise) and legacy **AM/PM Mode** (half-day).
- **Half-Day Leave & On-Duty (OD) Tagging** — Mark absent students with **Half-Day Leave** (with an optional reason such as *Medical* or *Family Emergency*) or **On-Duty (OD)** tags, visible in both Faculty View and Analytics while keeping strict attendance percentage calculations.
- **Auto Carry-Forward & Quick Copy** — Automatically carries forward attendance (including Half-Day Leave & OD tags) from the Morning Session or previous posted class when opening an unposted session, plus a one-click **Copy from Morning / Copy Previous Class** backup button.
- **Shortage (<75%) Filter in Analytics** — One-click filter in Analytics to highlight students below 75% attendance alongside per-student Half-Day and OD counts.
- **🏖️ Centralized Institutional Holiday Governance** — Managed exclusively by Faculty with quick presets (`1 Day`, `2 Days`, `3 Days`, `5 Days`, `1 Week`, `10 Days`) and custom date ranges. Holidays automatically cascade across sections and lock student-side roll call to prevent falsification.
- **Fair Analytics Normalization** — Sanctioned holidays and Sundays are excluded from attendance percentage denominators so students are not penalized.
- **📅 Semester-Wise Attendance Separation** — Independent tracking per semester (e.g., Sem 5 vs. Sem 6 for III Year) with separate timetables and analytics.
- **WhatsApp Absentee Broadcast Generator** — Formats an instant, copy-ready WhatsApp text summary of absent roll numbers for parent communication and department groups.
- **📁 Bulk Roster Onboarding (Excel / CSV)** — Import complete student rosters directly from `.xlsx`, `.xls`, or `.csv` spreadsheets with header auto-detection and validation.
- **🌙 System-Aware Dark Mode** — Full Dark/Light theme engine with persistent local storage and CSS custom properties.
- **Academic Year Promotion Engine** — One-click promotion (e.g., III-CSE-B $\rightarrow$ IV-CSE-B) that copies student rosters to a clean new academic year register.
- **Interactive Calendar & Audit History** — Visual monthly grid with drill-down views displaying exact period logs, instructors, and submission timestamps.

---

## User Roles & Permissions

The login portal (`/login`) separates responsibilities into two distinct roles:

| Capability | Class Representative (Student CR) | Institutional Faculty / Management |
| :--- | :---: | :---: |
| **Authentication** | Section-specific 4-digit PIN | Secure Department-level PIN gateway |
| **Daily Attendance** | Mark period slots or AM/PM sessions | Strictly Read-Only (Cannot tamper with student marks) |
| **Timetable Schedule** | Configure, edit, and AI-import weekly slots | View active section timetables |
| **Roster Maintenance** | Add/remove students, bulk Excel import, PIN reset | Audit aggregate student enrollment |
| **Holiday Governance** | Read-Only notice (Roll call locked on holidays) | **Full Authority:** Declare/remove department or college holidays |
| **Academic Promotion** | Promote section to subsequent academic year | Monitor multi-year cohorts (I, II, III, IV Year) |
| **Reporting & Export** | WhatsApp summary, CSV export | Department-wide cross-section audit summaries & Excel/PDF export |

---

## Tech Stack

| Layer | Choice | Rationale |
|---|---|---|
| **Frontend** | React 19 + Vite | High-performance component-driven architecture with fast HMR |
| **Routing** | React Router v7 | Seamless client-side SPA navigation with protected route guards |
| **Database** | Google Cloud Firestore | Real-time NoSQL document store with batched writes and offline persistence |
| **Hosting** | Firebase Hosting | Global Edge CDN hosting with multi-channel preview capabilities |
| **Design & Theming** | CSS Variables + Modules | High-contrast Dark/Light theme switching with zero runtime overhead |
| **Iconography** | Lucide React | Modern, consistent vector icons |
| **Export & PWA** | `xlsx`, `jspdf`, `vite-plugin-pwa` | Excel/CSV/PDF exports and installable application manifest |

---

## Project Structure

```
cse-attendance/
├── docs/
│   ├── Updated_Roll_Call_PPT_Presentation.md   # Complete 15-slide presentation text
│   └── Updated_Roll_Call_Project_Proposal.md   # Comprehensive 14-section project proposal
├── src/
│   ├── components/
│   │   ├── TimetableManager.jsx   # Weekly period builder & AI photo timetable parser
│   │   ├── ThemeToggle.jsx        # Dark / Light mode switch
│   │   ├── InstallAppBanner.jsx   # PWA prompt banner
│   │   └── ProtectedRoute.jsx     # Client-side session route guard
│   ├── context/
│   │   ├── SessionContext.jsx     # CR & Faculty active authentication state
│   │   └── ThemeContext.jsx       # Dark/Light theme provider with localStorage sync
│   ├── pages/
│   │   ├── Login.jsx              # Dual-role authentication & section registration
│   │   ├── SectionAttendance.jsx  # Student CR dashboard (Timetable slots, roll call, WhatsApp broadcast)
│   │   ├── FacultyView.jsx        # Department dashboard & centralized holiday duration manager
│   │   ├── Analytics.jsx          # Student-wise percentage calculations & CSV export
│   │   └── CalendarView.jsx       # Monthly visual attendance history & session audit logs
│   ├── firestoreHelpers.js        # Firestore CRUD, batched writes, and holiday cascading
│   ├── timetableHelpers.js        # Weekday slot resolvers and timetable validation
│   └── index.css                  # Design tokens, CSS variables, and responsive mobile overrides
├── firestore.rules                # Cloud Firestore security rules
└── firebase.json                  # Firebase Hosting and deploy configuration
```

---

## Data Model (Firestore)

| Collection | Document ID Pattern | Data Contained |
|---|---|---|
| `attendance` | `{sectionId}_{date}_{session}` | Roll call record (present/absent map, student timestamps, subject, instructor) |
| `timetables` | `{sectionId}_{semester}` | Weekly period slot definitions per weekday (`MON`–`SAT`) |
| `holidays` | `{sectionId}_{date}` | Sanctioned institutional holiday, start/end dates, reason, and marked-by role |
| `sections` / `customSections` | `{sectionId}` | Registered sections (Year, Dept, Section, PIN, default roster) |
| `sectionPinOverrides` | `{sectionId}` | Self-service PIN override for a class section |
| `rosterOverrides` | `{sectionId}` | Real-time additions/removals to a section's student roster |
| `departmentAccess` | `{Year-Dept}` (e.g. `III-CSE`)| Department-level passkey gating Faculty View access |

---

## Security Model

- **Authentication:** Role-based numeric PIN verification checked against Firestore documents (`sectionPinOverrides` and `departmentAccess`).
- **Data Protection:** Class Representatives can only record and edit attendance for active regular instructional sessions; holiday dates marked by Faculty automatically lock out attendance submission and modification.
- **Faculty Integrity:** Faculty accounts operate with strictly read-only access to attendance records, preventing accidental administrative alteration of student marks.
- **Production Recommendation:** For large enterprise university deployments, pair the PIN gateway with Firebase Authentication (Email/Password or Campus SSO) and enforce role-based claims in `firestore.rules`.

---

## Getting Started (Local Development)

**Prerequisites:** Node.js 18+ and a Firebase project with Cloud Firestore enabled.

```bash
# 1. Clone the repository
git clone https://github.com/ronakgorak/CSE-Attendance.git
cd CSE-Attendance

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env
```

Populate `.env` with your Firebase project credentials:

```ini
VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

Start the Vite development server:

```bash
npm run dev
```

---

## Deployment

Deploy both frontend hosting and security rules with one command:

```bash
npm run build
firebase deploy
```

To deploy only specific components:
```bash
# Deploy only hosting
firebase deploy --only hosting

# Deploy only Firestore security rules
firebase deploy --only firestore:rules
```

---


## Handing This Project Off

When transitioning this project to departmental administrators or incoming class representatives:

1. **Firebase Project Ownership:** Add the institutional Google Account as **Owner** in Firebase Console (`Project Settings` $\rightarrow$ `Users and permissions`).
2. **Repository Transfer:** Transfer or grant administrative rights on the GitHub repository.
3. **PIN Refresh:** Use the in-app *Change PIN* feature to reset section PINs and the department passkey.
4. **Academic Promotion:** At the start of a new academic year, use the *Promote Section* button in the top-right menu to advance student rosters into the subsequent academic year.

---

*Developed by Ronak Gorak · B.Tech Computer Science & Engineering.*
