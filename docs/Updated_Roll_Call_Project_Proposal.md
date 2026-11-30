# ROLL CALL: Smart Attendance Management System
## PROJECT PROPOSAL (REVISED & COMPREHENSIVE)

**Submitted by:** Ronak Gorak  
**Degree:** B.Tech Computer Science & Engineering  
**Academic Year:** 2026–2027  
**Live Application URL:** https://cse-attendance-fc436.web.app  

---

### 1. Introduction
Attendance management forms a critical operational component within academic institutions. Regular and accurate recording of student attendance is mandatory for regulatory compliance, academic grading eligibility, continuous assessment evaluations, and student welfare monitoring. However, traditional methodologies relying on physical paper ledgers or disjointed spreadsheets present significant administrative friction, physical wear-and-tear, and high vulnerability to data tampering or loss.

Furthermore, traditional systems typically restrict attendance to simplistic morning and afternoon half-day registers, failing to capture period-by-period class dynamics where different faculty members conduct specialized lectures, electives, and practical laboratory sessions. Additionally, uncoordinated holiday schedules (e.g., unexpected bandhs, semester examinations, cultural festivals) frequently distort attendance percentages when sessions are incorrectly tallied or manually deleted.

To address these constraints, **Roll Call** is proposed as a centralized, modern, cloud-native attendance management system. Designed using React 19, Google Cloud Firestore, and Progressive Web App (PWA) technologies, Roll Call incorporates dynamic class-by-class timetable tracking, AI-assisted timetable digitization, centralized faculty holiday governance, multi-semester navigation, and instant communication tools into a unified, secure academic platform.

---

### 2. Problem Statement
The operational workflows governing attendance recording across higher education institutions are hindered by key logistical challenges:

1. **Repetitive & Rigid Manual Effort:**  
   Class representatives and instructors spend substantial instructional time manually calling out roll numbers from paper binders. Inflexible legacy systems only support binary half-day attendance, providing no visibility into subject-wise or period-by-period student attendance.
2. **Disconnected Class Schedules & Dynamic Timetables:**  
   Colleges operate on intricate weekly timetables with variable period timings, subject allocations, and faculty assignments that shift between semesters. Existing software tools do not integrate live timetables directly into the roll call interface.
3. **Disjointed Holiday Governance & Unfair Percentage Penalties:**  
   When holidays or examination recesses are declared, individual section representatives often handle date skipping inconsistently. Without centralized holiday governance, students face inaccurate attendance percentages due to unadjusted session denominators.
4. **Slow Historical Auditing & Dispute Resolution:**  
   Retrieving past attendance records from physical logbooks to verify student attendance disputes or condonation eligibility is cumbersome and error-prone.
5. **Lack of Instant Institutional Communication:**  
   Faculty and management lack immediate, read-only oversight across departments, and communicating daily absentee lists to parents or department groups requires manual transcription.

---

### 3. Aim of the Project
The primary aim of the **Roll Call** project is to design, engineer, and deploy a comprehensive, period-aware attendance management system that:
- Provides class representatives with rapid, mobile-first roll call entry synchronized with dynamic weekly class timetables.
- Ingests complex timetable schedules seamlessly through manual builders and multimodal AI parsing.
- Empowers institutional faculty with centralized authority to mark department-wide multi-day holidays with automated student-side lockouts.
- Persists all records securely in Google Cloud Firestore with real-time analytics, risk-tier identification, and tamper-resistant audit logs.
- Enables multi-channel communication including one-click formatted WhatsApp summaries, CSV exports, and standardized PDF reports.

---

### 4. Objectives
To fulfill the project aim, the development is governed by the following core objectives:

1. **Class-by-Class & Period-Wise Digitization:**  
   Transition from physical ledgers and binary sessions to a period-by-period interface detailing subject names, instructors, room numbers, and exact lecture hours.
2. **Multimodal AI Timetable Integration:**  
   Develop interactive schedule builders and incorporate multimodal image recognition to extract weekly schedules from timetable photos and documents.
3. **Institutional Holiday Governance & Lockout:**  
   Implement a centralized faculty holiday drawer supporting single-day and multi-day duration presets (`1 Day`, `2 Days`, `3 Days`, `5 Days`, `1 Week`, `10 Days`) with automatic cascading and student-side roll call lockout.
4. **Automated Analytics & Fair Normalization:**  
   Compute student-wise attendance ratios, automate $75\%$ compliance risk classification, and exclude sanctioned holidays and Sundays from calculations.
5. **Multi-Semester Isolation & Academic Promotion:**  
   Provide clean semester switching (`Sem 5`, `Sem 6`) with isolated schedules and records, alongside one-click student promotion engines for year-to-year transitions.
6. **Modern Design System & Cross-Platform Accessibility:**  
   Deliver a high-contrast, responsive PWA with Dark/Light theme support, ergonomic top-right overflow controls, and offline-ready service workers.

---

### 5. Proposed System Architecture
The proposed system implements a decoupled, modern multi-tier architecture designed for scalability, zero-server maintenance, and sub-second data synchronization:

```
┌────────────────────────────────────────────────────────────────────────┐
│                      PRESENTATION & UI LAYER (PWA)                     │
│  • React 19 Components        • Pure CSS Custom Variables (Dark/Light) │
│  • Vite Build Optimization    • Responsive Mobile-First Glassmorphism  │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   AUTHENTICATION & ROLE GATEWAY LAYER                  │
│  • Student CR Section PIN     • Faculty Department Master PIN          │
│  • Route Guards & Session Context (Auto-Timeout & Persistence)         │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                  ┌─────────────────┴─────────────────┐
                  ▼                                   ▼
┌───────────────────────────────────┐   ┌────────────────────────────────┐
│   CLASS REPRESENTATIVE PORTAL     │   │   FACULTY & MANAGEMENT PORTAL  │
│ • Period-by-Period Roll Call      │   │ • Real-Time Dept Overview Grid │
│ • AI Timetable Photo Parser       │   │ • Multi-Day Holiday Manager    │
│ • Weekly Timetable Slot Manager   │   │ • Cross-Section Audit Stream   │
│ • WhatsApp Summary Generator      │   │ • Period-Specific Filter Engine│
│ • Excel / CSV Roster Importer     │   │ • Read-Only Data Lockout       │
└─────────────────┬─────────────────┘   └────────────────┬───────────────┘
                  │                                      │
                  └─────────────────┬────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   FIRESTORE DATA ACCESS LAYER (API)                    │
│  • firestoreHelpers.js        • Batched Multi-Section Writes           │
│  • Real-Time Query Listeners  • Atomic Document Transactions           │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   PERSISTENCE LAYER (CLOUD FIRESTORE)                  │
│  • /sections (Credentials & Roster Lists)                              │
│  • /timetables (Semester-Specific Weekly Period Schedules)             │
│  • /attendance (Period-Wise & AM/PM Student Records + Timestamps)      │
│  • /holidays (Department- & College-Wide Sanctioned Durations)         │
└────────────────────────────────────────────────────────────────────────┘
```

---

### 6. User Roles & Permissions Matrix
To guarantee security and data integrity, the system strictly separates operational data entry from administrative oversight:

#### A. Class Representative (Student CR)
- **Authentication:** Access granted via section-specific 4-digit PIN verified against Firestore.
- **Timetable Configuration:** Build and edit weekly timetable slots (subject, faculty, timings, room) or upload timetable photos for AI extraction.
- **Attendance Entry:** Mark individual students present/absent for specific timetable slots or half-day sessions.
- **Roster Management:** Add or remove individual students, upload bulk rosters via Excel/CSV, and update section PINs.
- **Academic Promotion:** Trigger one-click promotions to transfer the student roster to the next academic year.
- **Holiday Constraint:** Strictly **Read-Only** regarding holidays; when Faculty declares a holiday, the CR interface displays a prominent warning card and locks all attendance submission and editing controls.
- **Reporting:** Generate formatted WhatsApp summaries and export CSV attendance tables.

#### B. Faculty & Department Management
- **Authentication:** Access granted via a department-level passkey gateway.
- **Multi-Section Oversight:** Live, card-based monitoring of all enrolled sections within the department (e.g., III CSE-A through III CSE-F).
- **Period & Slot Filtering:** Filter attendance by date, academic year, and specific timetable periods.
- **Holiday Governance Authority:** Full administrative capability to declare or remove single-day and multi-day holidays across the department or entire college with custom reasons (Exams, Festivals, Breaks).
- **Read-Only Data Integrity:** Faculty cannot alter student attendance marks directly, preventing administrative tampering and accidental record corruption.

---

### 7. Technology Stack Specifications
| Component | Technology | Rationale & Implementation Details |
| :--- | :--- | :--- |
| **Frontend Framework** | React 19 | Declarative, component-based UI leveraging React Hooks, Context API, and Concurrent Mode rendering. |
| **Tooling & Bundler** | Vite 8 | Instant Hot Module Replacement (HMR) and optimized Rollup-based tree-shaken production bundles. |
| **Routing** | React Router v7 | Seamless client-side SPA routing with protected route guards and dynamic URL parameters. |
| **Cloud Hosting** | Firebase Hosting | Global Edge CDN hosting with multi-channel preview capabilities and fast SSL delivery. |
| **Database** | Google Cloud Firestore | High-performance NoSQL document store with automatic indexing, batched operations, and real-time query listeners. |
| **Styling & Theming** | CSS Variables & Modules | Zero-runtime CSS design system with complete Light/Dark theme switching and system preference synchronization. |
| **Iconography** | Lucide React | Lightweight, scalable vector icons for modern mobile-first interfaces. |
| **Export Tools** | `xlsx` & `jspdf` | Client-side spreadsheet generation and standardized PDF document rendering. |
| **Application Packaging**| PWA (Workbox) | Web App Manifest and Service Worker caching enabling installation on iOS, Android, and Desktop environments. |

---

### 8. Database Schema Design (Cloud Firestore)

#### Collection: `/sections/{sectionId}`
Stores section metadata, authentication PINs, and the student roster.
```json
{
  "sectionId": "III-CSE-B",
  "year": "III Year",
  "dept": "CSE",
  "section": "B",
  "pin": "1234",
  "students": [
    { "rollNumber": "22BD1A0501", "name": "Aditya Sharma" },
    { "rollNumber": "22BD1A0502", "name": "Bhavana Rao" }
  ],
  "createdAt": "2026-07-15T09:00:00Z"
}
```

#### Collection: `/timetables/{sectionId}_{semester}`
Stores the weekly period schedule for a section and semester.
```json
{
  "sectionId": "III-CSE-B",
  "semester": "Sem 5",
  "slots": {
    "MON": [
      {
        "id": "slot_170001",
        "subject": "Design & Analysis of Algorithms (DAA)",
        "faculty": "Dr. B. Laxmi Kantha",
        "room": "LH-302",
        "type": "class",
        "startTime": "09:30",
        "endTime": "10:30"
      }
    ]
  },
  "updatedAt": "2026-11-28T14:30:00Z"
}
```

#### Collection: `/holidays/{sectionId}_{date}`
Stores sanctioned institutional holidays.
```json
{
  "sectionId": "III-CSE-B",
  "date": "2026-11-30",
  "startDate": "2026-11-30",
  "endDate": "2026-12-02",
  "reason": "Mid-Term Semester Examinations",
  "markedBy": "faculty",
  "createdAt": "2026-11-29T18:00:00Z"
}
```

#### Collection: `/attendance/{sectionId}_{date}_{session}`
Stores period-wise or half-day attendance logs.
```json
{
  "sectionId": "III-CSE-B",
  "date": "2026-11-30",
  "session": "slot_170001",
  "subject": "DAA",
  "faculty": "Dr. B. Laxmi Kantha",
  "records": {
    "22BD1A0501": true,
    "22BD1A0502": false
  },
  "timestamps": {
    "22BD1A0501": "2026-11-30T09:35:12Z",
    "22BD1A0502": "2026-11-30T09:35:14Z"
  },
  "postedAt": "2026-11-30T09:35:20Z"
}
```

---

### 9. Attendance Management & Timetable Execution Workflow
```
[Start Session]
      │
      ▼
[CR Authentication via PIN]
      │
      ▼
[Resolve Active Semester & Weekday]
      │
      ▼
[Query Central /holidays Registry]
      │
      ├───────────────────┬───────────────────┐
      ▼ (Holiday Active)                      ▼ (Regular Day)
[Display Holiday Alert Card]        [Load Today's Timetable Slots]
[Lock Roll Call Controls]                     │
[Disable Save / Edit Buttons]                 ▼
      │                             [Select Target Period Slot]
      │                                       │
      │                                       ▼
      │                             [Toggle Present / Absent Statuses]
      │                                       │
      │                                       ▼
      │                             [Verify Timestamps & Save to Firestore]
      │                                       │
      │                                       ▼
      │                             [Generate WhatsApp Absentee Broadcast]
      ▼                                       ▼
[End Session / Excluded from Analytics] [End Session / Synchronized Live]
```

---

### 10. Core Application Modules

#### 10.1 Dynamic Timetable & Multimodal Schedule Parser
- **Interactive Weekly Matrix:** Segmented navigation across `MON` through `SAT` displaying live period counts.
- **Granular Period Metadata:** Configures class type (`CLASS`, `LAB`), lecture room, faculty instructor, and time boundaries.
- **Multimodal AI Ingestion:** Enables CRs to photograph physical timetable circulars; the system processes the image using vision parsing to automatically populate the weekly grid.
- **Dual Mode Toggle:** Provides seamless fallback to legacy Morning/Afternoon sessions when needed.

#### 10.2 Centralized Institutional Holiday Governance
- **Faculty Master Authority:** Exclusively managed from the Faculty View, preventing unauthorized student cancellations.
- **Multi-Day Durations:** Quick preset selectors (`1 Day`, `2 Days`, `3 Days`, `5 Days`, `1 Week`, `10 Days`) and custom date range pickers.
- **Atomic Cascading:** Applies holidays across all sections in the department simultaneously using batched Firestore operations.
- **Automated Lockout:** Locks roll call creation and modification across all student portals during holiday periods.

#### 10.3 Attendance Analytics & Risk Engine
- **Mathematical Computation:**
  $$\text{Attendance Rate} = \left(\frac{\sum \text{Present Instructional Sessions}}{\sum \text{Conducted Instructional Sessions}}\right) \times 100$$
- **Fair Normalization:** Automatically eliminates holidays and non-instructional Sundays from the denominator calculation.
- **Risk Classification:** Sorts students by attendance percentage to pinpoint individuals at risk of detention ($< 75\%$).

#### 10.4 Interactive Calendar & Historical Audit Log
- **Visual Status Matrix:** Calendar interface displaying green (completed), gray (pending), and rose (holiday) days.
- **Drill-Down Inspection:** Clicking any historical date renders full slot-by-slot rosters, faculty details, and submission timestamps.

#### 10.5 Communication & Bulk Utilities
- **One-Click WhatsApp Summary:** Generates clean, ready-to-paste absentee reports for parent groups.
- **Bulk Excel Import:** Ingests complete class rosters from `.xlsx` files in seconds.
- **Academic Promotion:** Migrates student cohorts to subsequent academic years with fresh registers.

---

### 11. Security, Usability & Design Highlights
- **Role-Based Authentication:** Numeric PIN authentication isolated by section and department passcodes.
- **System-Aware Dark Mode:** High-contrast color palette using CSS variables (`--bg-surface`, `--text-main`, `--danger-light`).
- **Ergonomic Overflow Menu:** Relocated to the top-right corner of the interface for thumb-friendly mobile access.
- **PWA Capabilities:** Fully installable to smartphone home screens with offline shell caching.

---

### 12. Expected Outcomes & Institutional Benefits
1. **90% Reduction in Administrative Overhead:** Eliminates manual record entry, ledger maintenance, and paper binding costs.
2. **Period-Accurate Accountability:** Captures exact subject-wise and faculty-wise attendance rather than blunt half-day estimates.
3. **Audit Integrity:** Tamper-proof Firestore storage ensures attendance cannot be retroactively manipulated once locked.
4. **Transparent Governance:** Department heads gain immediate real-time visibility into daily section turnouts and scheduled periods.
5. **Zero Data Distortion:** Centralized holiday governance protects student attendance statistics from administrative calculation errors.

---

### 13. Future Scope
- **Automated Push Notifications:** Cloud Functions triggering automated SMS or WhatsApp notifications to guardians when students are marked absent.
- **Geofenced Verification:** Optional proximity checks validating that attendance is submitted within campus premises.
- **Biometric Integration:** Support for external biometric terminal data ingestion via REST APIs.
- **University ERP Synchronization:** Automated data adapters exporting attendance to state university examination portals.

---

### 14. Conclusion
The revised **Roll Call** platform represents a comprehensive, cloud-native paradigm for institutional attendance management. By integrating period-wise timetable tracking, multimodal schedule digitization, centralized holiday governance, and real-time analytics, Roll Call bridges the communication gap between class representatives and academic leadership. Deployed live on Google Cloud Firebase, the platform is production-ready, highly accessible, and built to scale across university departments.
