# ROLL CALL: Smart Attendance Management System
## B.Tech CSE Project Seminar — Presentation Slide Deck (Updated)
**Presented by:** Ronak Gorak  
**Degree:** B.Tech Computer Science & Engineering  
**Academic Year:** 2026–2027  

---

### Slide 1: Title Slide
- **Header:** B.TECH CSE PROJECT SEMINAR
- **Title:** ROLL CALL
- **Subtitle:** Smart & Period-Wise Attendance Management System with AI Timetable Integration
- **Presenter Details:** 
  - Presented by: **Ronak Gorak**
  - Department: Computer Science & Engineering
- **Tagline:** Modular, Real-Time Cloud Infrastructure for Academic Attendance & Institutional Governance

---

### Slide 2: Problem Statement & Motivation
- **Manual & Legacy Methods (The Bottleneck):**
  - *High Manual Effort:* Repetitive recording required for every period across multiple physical registers.
  - *Rigid Session Models:* Traditional tools only support binary morning/afternoon entries, failing to track individual lecture hours, labs, or faculty-specific classes.
  - *Inaccessible Records:* Historical logs are fragmented across paper logbooks, making auditing tedious.
  - *Uncoordinated Holiday Handling:* When exams or festivals occur, attendance calculations get skewed without institutional holiday management.
  - *Calculation Delays:* Manual percentage computation delays identifying at-risk students below 75% attendance.
- **Roll Call Digital Solution:**
  - *Period-by-Period Precision:* Granular tracking aligned with dynamic college timetables.
  - *AI Timetable Digitization:* Rapid schedule ingestion from photos/documents.
  - *Centralized Institutional Governance:* Faculty-managed department-wide holiday locking.
  - *Real-Time Cloud Synchronization:* Automated KPI generation, calendar logs, and instant parent/student reporting.

---

### Slide 3: Project Objectives
1. **Digitize Attendance with Class-by-Class Granularity:**  
   Transition from paper ledgers to a responsive web application supporting period-by-period class tracking (subjects, faculty, and timings).
2. **Multimodal Timetable Integration:**  
   Incorporate AI-assisted schedule parsing to convert class timetable images/mockups into structured weekly slot databases.
3. **Institutional Holiday Governance:**  
   Empower faculty to declare department-wide or college-wide multi-day holidays with automated student-side lockouts.
4. **Secure Cloud Persistence:**  
   Leverage Google Cloud Firestore for sub-second synchronization and offline-ready reliability.
5. **Automated Analytics & Fair Normalization:**  
   Calculate student-wise attendance percentages, auto-excluding sanctioned holidays from the denominator.
6. **Multi-Role Administrative Architecture:**  
   Decouple Class Representative entry portals from Faculty oversight dashboards with role-based PIN gateways.

---

### Slide 4: Proposed System Architecture
- **Layer 1: Data Entry Layer (Class Representative)**  
  - Period-by-period attendance marking (Present/Absent toggling).
  - Weekly timetable navigation (`MON`–`SAT`) with live class slot counters.
  - Instant WhatsApp broadcast generator & Excel/CSV bulk roster import.
- **Layer 2: User Interface Layer (React 19 + PWA)**  
  - Mobile-first responsive glassmorphism UI with Dark/Light theme persistence.
  - Ergonomic top-right overflow control menu (`⋮`).
- **Layer 3: Backend & Database Layer (Firebase & Cloud Firestore)**  
  - NoSQL collections: `sections`, `timetables`, `holidays`, `attendance`.
  - Atomic batch operations for multi-section holiday cascading.
- **Layer 4: Analytical & Processing Engine**  
  - Real-time student KPI calculation, risk-tier sorting, and calendar log indexing.
- **Layer 5: Institutional Oversight Layer (Faculty & Management)**  
  - Real-time multi-section monitoring and centralized holiday management.

---

### Slide 5: User Roles & Operational Boundaries
| Capability | Class Representative (Student CR) | Institutional Faculty / Management |
| :--- | :---: | :---: |
| **Authentication** | Section-specific 4-digit numeric PIN | Secure Department-level PIN gateway |
| **Timetable Management** | Create, edit, and AI-import weekly class slots | View active section timetables |
| **Daily Attendance Entry** | Mark period slots / AM-PM sessions | Strictly Read-Only (Cannot tamper with student marks) |
| **Roster Maintenance** | Add/Remove students, CSV import, PIN reset | Monitor aggregate student rosters |
| **Academic Promotion** | One-click promotion to subsequent year (e.g., III → IV Year) | Multi-year cohort tracking (I, II, III, IV Year) |
| **Holiday Control** | Read-Only notice (Lockout prevents marking) | **Full Authority:** Declare/remove single & multi-day holidays |
| **Reporting & Export** | WhatsApp summary, CSV export, PDF report | Department-wide cross-section audit summaries |

---

### Slide 6: Technology Stack
- **Frontend Framework:** React 19 (Component-driven architecture, Hooks, Context API)
- **Build Tool:** Vite (Lightning-fast HMR, optimized production tree-shaking)
- **Routing:** React Router v7 (Declarative client-side routing with route guards)
- **Backend & Cloud:** Firebase (Hosting CDN, Cloud Infrastructure)
- **Database:** Google Cloud Firestore (Real-time NoSQL document store with batched writes)
- **Styling & Design System:** Pure CSS Custom Properties with System-Aware Dark/Light Theme Engine
- **Iconography:** Lucide React
- **Export & PWA:**
  - `xlsx` & `jspdf` for data export
  - Progressive Web App (PWA) manifest & Service Workers for installable app experience

---

### Slide 7: Detailed System Architecture
```
                         ┌─────────────────────────────────────────┐
                         │       USER AUTHENTICATION GATEWAY       │
                         │   (Section PIN / Department-Level PIN)  │
                         └────────────────────┬────────────────────┘
                                              │
                     ┌────────────────────────┴────────────────────────┐
                     ▼                                                 ▼
        ┌─────────────────────────┐                       ┌─────────────────────────┐
        │   CLASS REPRESENTATIVE  │                       │   FACULTY & MANAGEMENT  │
        │      (ENTRY PORTAL)     │                       │   (OVERSIGHT & GOVERN)  │
        └────────────┬────────────┘                       └────────────┬────────────┘
                     │                                                 │
    ┌────────────────┴────────────────┐               ┌────────────────┴────────────────┐
    │ • Dynamic Timetable Engine      │               │ • Department Overview Grid      │
    │ • AI Timetable Photo Ingestion  │               │ • Period-by-Period Audit Stream │
    │ • Student Present/Absent Grid   │               │ • Multi-Day Holiday Manager     │
    │ • WhatsApp Broadcast Generator  │               │ • Cross-Section Roster Audit    │
    │ • Bulk Roster Excel Importer    │               │ • Academic Year Cohort Filter   │
    └────────────────┬────────────────┘               └────────────────┬────────────────┘
                     │                                                 │
                     └────────────────────────┬────────────────────────┘
                                              ▼
                         ┌─────────────────────────────────────────┐
                         │        FIRESTORE API ABSTRACTION        │
                         │ (firestoreHelpers.js & Batched Actions) │
                         └────────────────────┬────────────────────┘
                                              ▼
                         ┌─────────────────────────────────────────┐
                         │          CLOUD FIRESTORE NoSQL          │
                         │  • /sections       • /timetables        │
                         │  • /attendance     • /holidays          │
                         └─────────────────────────────────────────┘
```

---

### Slide 8: End-to-End Attendance Workflow
1. **Authentication:** Student CR enters section credentials and PIN.
2. **Context Resolution:** App loads the active academic semester (`Sem 5`, `Sem 6`) and student roster.
3. **Holiday Pre-Check:** App queries the central `/holidays` registry. If marked by Faculty, roll call is locked with a holiday banner (`🏖️ Holiday Active · Roll Call Disabled`).
4. **Timetable Slot Selection:** On regular days, the CR selects today's active period slot (e.g., `09:30 AM - 10:30 AM · CG · Mr. S. Madhu Kumar`).
5. **Rapid Roll Call:** Toggles individual absent students or uses bulk shortcuts.
6. **Commit with Timestamps:** Submits records; Firestore records individual student timestamps and locks the slot.
7. **Broadcast & Sync:** CR generates an instant WhatsApp summary; Faculty View updates instantaneously.

---

### Slide 9: Timetable Management & Multimodal Parsing
- **Class-by-Class Period Tracking:**
  - Granular definition of subject name, instructor/faculty, lecture hall, and start/end time.
  - Segmented weekday navigation bar (`MON`–`SAT`) with live slot count badges.
  - Active slot indicators (`CLASS`, `LAB`, `Pending`, `Selected`).
- **AI-Assisted Timetable Ingestion:**
  - CRs can upload an image or photo of their physical department timetable.
  - AI parses the tabular schedule and automatically populates all weekly slots.
- **Dual Operating Modes:**
  - Seamlessly switch between modern **Timetable Mode** (period-wise) and legacy **AM/PM Mode** (half-day).

---

### Slide 10: Centralized Institutional Holiday Governance
- **Faculty Authority:**
  - Holidays are declared at the **Department** or **College-Wide** level from the Faculty View.
  - Quick duration presets: `1 Day`, `2 Days`, `3 Days`, `5 Days`, `1 Week (7 Days)`, `10 Days` or custom date ranges.
  - Configurable reason (Festivals, Semester Exams, Bandh, Technical Glitch).
- **Atomic Cascading & Protection:**
  - Firestore batched writes apply holiday documents across all relevant section collections simultaneously.
  - Student CR dashboards are automatically set to read-only; save/edit actions are disabled to prevent data corruption.
- **Fair Analytics Normalization:**
  - Holidays and weekly offs (Sundays) are excluded from the total class count, ensuring student attendance percentages reflect only instructional days.

---

### Slide 11: Attendance Analytics & Risk Assessment
- **Automated Mathematical Computation:**  
  $$\text{Attendance Percentage} = \left(\frac{\text{Attended Instructional Sessions}}{\text{Total Conducted Instructional Sessions}}\right) \times 100$$
- **Core Analytics Features:**
  - *Student-Wise Attendance Ratios:* Real-time ratio displays (e.g., $42/45$ sessions attended $\rightarrow 93.3\%$).
  - *Risk Identification:* Sorting by lowest attendance enables immediate detection of students falling below the mandatory $75\%$ compliance threshold.
  - *Visual Progress Indicators:* Color-coded health bars (Green: $\ge 75\%$, Amber: $65\% - 74\%$, Red: $< 65\%$).
  - *Multi-Period Normalization:* Accurately aggregates single periods and double lab sessions.
  - *Standardized Exports:* Direct export to CSV and structured PDF reports.

---

### Slide 12: Interactive Calendar & Historical Logs
- **Visual Monthly Grid:**
  - Calendar matrix with color-coded markers for completed roll calls, pending days, and holidays.
- **Session & Slot Segregation:**
  - Click on any historical date to inspect exact period-by-period logs.
  - View exact attendance breakdown, subject, instructor, and submission timestamps.
- **Auditing & Dispute Resolution:**
  - Provides tamper-evident historical verification for student attendance disputes or condonation reviews.

---

### Slide 13: Enhanced Features & Design System
- **Dark Mode / Light Mode Theme Engine:**  
  System-aware responsive theming with custom CSS design tokens and persistent local state.
- **One-Click WhatsApp Summary:**  
  Generates clean, pre-formatted WhatsApp text summaries with absent roll numbers for instant communication to department groups and parents.
- **Bulk Roster Import:**  
  Instant class onboarding from Excel (`.xlsx`) or CSV files with auto-generated roll numbers and student names.
- **Academic Promotion Engine:**  
  Facilitates annual cohort promotion (e.g., III-CSE-B $\rightarrow$ IV-CSE-B) preserving student continuity while archiving past records.
- **Ergonomic Overflow Menu (`⋮`):**  
  Top-right menu organizing timetable configuration, roster management, PIN updates, and promotion tools.

---

### Slide 14: Live Demonstration Walkthrough
1. **CR Authentication:** Login to section `III-CSE-B` via PIN.
2. **Timetable Slot Selection:** Review Monday schedule; select period slot *DAA (10:30 AM - 11:30 AM)*.
3. **Rapid Roll Call:** Mark absent students in two clicks; commit attendance with timestamp.
4. **WhatsApp Sharing:** Click *WhatsApp Summary* to preview copy-ready absentee report.
5. **Faculty Holiday Declaration:** Log in to Faculty View; declare a 3-day holiday for "Mid-Term Examinations".
6. **Automatic Lockout Verification:** Open CR dashboard; observe real-time holiday notice card and disabled roll call controls.
7. **Analytics Review:** Verify that the 3 exam days are excluded from student percentage denominators.

---

### Slide 15: Conclusion & Future Scope
- **Current System Achievements:**
  - Full digitization of period-wise and half-day attendance.
  - Multimodal AI timetable integration for rapid onboarding.
  - Centralized institutional holiday governance and automated student lockout.
  - Robust analytics, multi-semester navigation, and dark/light UI.
  - Live deployed PWA running on Google Cloud Firebase.
- **Future Scope Enhancements:**
  - Automated WhatsApp/SMS alerts via Cloud Functions to notify parents of absentees in real time.
  - Geofenced / biometric student self-check-in verification.
  - Direct integration with university ERP and exam hall-ticket generation systems.
- **Closing:**  
  *Roll Call provides educational institutions with a high-performance, period-accurate, and transparent attendance ecosystem.*
