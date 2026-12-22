# CLAUDE.md — HR FMS (`hr-fms-system`)

This file provides a comprehensive overview of the **HR FMS** React application, its architecture, backend integration, workflows, and page-by-page functionality.

---

## 1. Tech Stack & Commands

- **Framework:** React 18 + Vite (`@vitejs/plugin-react`)
- **Routing:** `react-router-dom` v6
- **Styling:** Tailwind CSS v3, `lucide-react` & `@fortawesome/react-fontawesome` icons
- **State Management:** `zustand` (`persist` middleware for auth) + `localStorage`
- **Charts & Exports:** `recharts`, `xlsx`, `jspdf` + `jspdf-autotable`, `date-fns`, `react-hot-toast`

### Scripts (`HR-Dummy/package.json`)
- `npm run dev` — Start Vite dev server
- `npm run build` — Production build
- `npm run lint` — Run ESLint
- `npm run preview` — Preview production build

---

## 2. Backend & Data Architecture

There is **no traditional REST/SQL backend**. All pages communicate directly with a single **Google Apps Script** web app deployment backed by **Google Sheets** and **Google Drive**:

- **Apps Script Endpoint:**
  `https://script.google.com/macros/s/AKfycby_yuUz6-TzIz7B8ABSFyHx_7DMxzgtHLCoRMKn-z7jF1R_-L8a1kzZld7kspP6TgtF7Q/exec`
- **Read (`GET`):** `?sheet=<SheetName>&action=fetch`
- **Write (`POST`, `application/x-www-form-urlencoded`):**
  - `action=insert` — Append a new row to `sheetName`
  - `action=update` — Update an entire row (`rowIndex`, `rowData`)
  - `action=updateCell` — Update a single cell (`rowIndex`, `columnIndex`, value)
  - `action=updateEnquiryColumn` — Update `ENQUIRY` Column AB
  - `action=uploadFile` — Upload base64 file/image to Google Drive
  - `action=shareViaEmail` — Send candidate details & joining form link via email

### Google Sheets Used
| Sheet Name | Purpose |
|---|---|
| `USER` | Login credentials (`Username`, `Password`, `Admin`, `Name`) |
| `INDENT` | Recruitment requisitions (`REC-XX`, post, gender, department, experience, status) |
| `ENQUIRY` | Candidate enquiries (`ENQ-XX`, personal details, photo/resume URLs, `Planned`/`Actual` dates) |
| `Follow - Up` | Call tracker logs & candidate status (`Follow-up`, `Interview`, `Negotiation`, `On Hold`, `Joining`, `Reject`) |
| `JOINING` | Master employee records (`SKA-Joining ID`), onboarding checklist (Cols AD–AK), leaving link (Cols Y–Z) |
| `Assets` | IT/asset provisioning & official email/punch-code records linked by `SKA-Joining ID` |
| `LEAVING` | Employee exit records & offboarding checklist (Cols M–U) |
| `Leave Management` | Employee leave requests (`Pending`, `Approved`, `Rejected`) |
| `Gate Pass` | Gate pass requests (`Pending`, `Approved`, `Rejected`) |
| `Master` | Reference data (e.g., HOD names in Col A) |
| `Report` | Monthly attendance summary |
| `Report Daily` | Daily attendance logs (20 columns: in/out, working hours, late, overtime, etc.) |
| `Payroll` | Admin payroll records (17 columns) |
| `Salary` | Employee salary history |
| `MIS` | Weekly MIS performance metrics |
| `CompanyCalendar` | Company events, holidays, meetings, trainings |

---

## 3. Authentication & Role-Based Routing

- **Auth Store (`src/store/authStore.js`):** Zustand store persisted to `localStorage` under `hr-fms-auth-storage` (`isAuthenticated`, `user`, `login()`, `logout()`).
- **Login Flow (`src/pages/Login.jsx`):**
  1. Fetches `USER` and `LEAVING` sheets in parallel.
  2. Validates `Username` and `Password` against `USER`.
  3. Checks `LEAVING` (Col 2 name, Col 13 status) to block deactivated/exited employees.
  4. Stores `user` in `localStorage` and calls `authStore.login(matchedUser)`.
  5. Redirects to `/` (Dashboard) if `Admin === 'Yes'` (case-insensitive), or `/my-profile` for regular employees.
- **Route Protection:** `src/components/ProtectedRoute.jsx` wraps `Layout` (`src/components/Layout.jsx` + `src/components/Sidebar.jsx`).
- **Sidebar (`src/components/Sidebar.jsx`):** Renders `adminMenuItems` when `user?.Admin === 'Yes'`, otherwise `employeeMenuItems`. *(Note: `/gate-pass` route still exists in `App.jsx`, though its link was removed from `adminMenuItems` in `Sidebar.jsx`.)*

---

## 4. End-to-End HR & Employee Workflows

### A. Recruitment → Onboarding → Offboarding Lifecycle (Admin)
```
Indent (REC-XX, Status: "NeedMore")
  └─▶ FindEnquiry (ENQ-XX, Photo/Resume upload; marks INDENT "Complete" when filled)
        └─▶ CallTracker (Logs in "Follow - Up"; "Joining" stamps ENQUIRY Col AA)
              └─▶ Joining (Uploads Aadhar/Passbook, inserts into JOINING, stamps ENQUIRY Col AB; or shares external form)
                    └─▶ AfterJoiningWork (8-item checklist + Assets sheet; stamps JOINING Col AB when all 8 done)
                          └─▶ Leaving (Stamps JOINING Cols Y/Z, inserts into LEAVING)
                                └─▶ AfterLeavingWork (5-item exit checklist + Final Release Date; stamps LEAVING Col N)
```
- **Employee Directory (`Employee.jsx`):** Read-only consolidated view of active (`JOINING`) and exited (`LEAVING`) employees.
- **Dashboard (`Dashboard.jsx`):** Read-only KPIs (Total, Active, On Resigned, Left This Month) and 3 Recharts bar charts aggregating `JOINING`, `LEAVING`, `INDENT`, and `Leave Management`.

### B. Leave & Gate Pass Workflows (Employee ↔ Admin)
- **Leave:** Employee submits via `LeaveRequest.jsx` (`Leave Management` sheet, status `Pending`, annual caps: 12 Casual / 24 Earned) → Admin reviews, edits dates inline if needed, and approves/rejects in `LeaveManagement.jsx`.
- **Gate Pass:** Employee submits via `GatePassRequest.jsx` (`Gate Pass` sheet, enforced limits: 1/day, 3/month, optional image upload) → Admin approves/rejects in `GatePass.jsx` (`/gate-pass`).

### C. Attendance, Payroll & Reports
- **Admin:**
  - `Attendance.jsx` (`/attendance`): Monthly summary (`Report` sheet), full Excel export (`xlsx`), and per-employee daily PDF export (`jspdf` from `Report Daily`).
  - `Attendancedaily.jsx` (`/attendancedaily`): 20-column daily attendance (`Report Daily`), search + date range filter, CSV export.
  - `Payroll.jsx` (`/payroll`): 17-column payroll table (`Payroll` sheet) with search & month-year picker.
  - `MisReport.jsx` (`/misreport`): Weekly MIS performance table (`MIS` sheet).
  - `Report.jsx` (`/report`): Static UI prototype with 7 report tabs (hardcoded mock data, no API calls).
- **Employee Self-Service:**
  - `MyProfile.jsx` (`/my-profile`): Profile + Drive photo, Leave & Gate Pass history, inline edit for contact fields (`email`, `mobileNo`, `familyMobileNo`, `currentAddress` saved back to `JOINING`).
  - `MyAttendance.jsx` (`/my-attendance`): Month/year filtered daily attendance & summary cards (`Report Daily`).
  - `MySalary.jsx` (`/my-salary`): Year-filtered salary records & latest breakdown (`Salary` sheet).
  - `CompanyCalendar.jsx` (`/company-calendar`): Interactive monthly event calendar (`CompanyCalendar` sheet).

---

## 5. Page-by-Page Reference

| Route | File | Role | Mode | Primary Sheets |
|---|---|---|---|---|
| `/login` | `Login.jsx` | Public | Auth | `USER`, `LEAVING` |
| `/` | `Dashboard.jsx` | Admin | Read-only | `JOINING`, `LEAVING`, `INDENT`, `Leave Management` |
| `/indent` | `Indent.jsx` | Admin | Read/Insert | `INDENT` |
| `/find-enquiry` | `FindEnquiry.jsx` | Admin | Read/Insert/Update | `INDENT`, `ENQUIRY` |
| `/call-tracker` | `CallTracker.jsx` | Admin | Read/Insert/Update | `ENQUIRY`, `Follow - Up` |
| `/joining` | `Joining.jsx` | Admin | Read/Insert/Update/Email | `ENQUIRY`, `Follow - Up`, `JOINING` |
| `/after-joining-work` | `AfterJoiningWork.jsx` | Admin | Read/Insert/Update | `JOINING`, `Assets` |
| `/leaving` | `Leaving.jsx` | Admin | Read/Insert/Update | `JOINING`, `LEAVING` |
| `/after-leaving-work` | `AfterLeavingWork.jsx` | Admin | Read/Update | `LEAVING` |
| `/employee` | `Employee.jsx` | Admin | Read-only | `JOINING`, `LEAVING` |
| `/leave-management` | `LeaveManagement.jsx` | Admin | Read/Insert/Update | `Leave Management`, `JOINING`, `Master` |
| `/gate-pass` | `GatePass.jsx` | Admin | Read/Insert/Update | `Gate Pass`, `JOINING`, `Master` |
| `/attendance` | `Attendance.jsx` | Admin | Read-only (Excel/PDF) | `Report`, `Report Daily` |
| `/attendancedaily` | `Attendancedaily.jsx` | Admin | Read-only (CSV) | `Report Daily` |
| `/payroll` | `Payroll.jsx` | Admin | Read-only | `Payroll` |
| `/misreport` | `MisReport.jsx` | Admin | Read-only | `MIS` |
| `/report` | `Report.jsx` | Admin | Static Mock | None |
| `/my-profile` | `MyProfile.jsx` | Employee | Read/Update | `JOINING`, `ENQUIRY`, `Leave Management`, `Gate Pass` |
| `/my-attendance` | `MyAttendance.jsx` | Employee | Read-only | `Report Daily` |
| `/leave-request` | `LeaveRequest.jsx` | Employee | Read/Insert | `Leave Management`, `JOINING`, `Master` |
| `/gate-pass-request` | `GatePassRequest.jsx` | Employee | Read/Insert | `Gate Pass`, `JOINING`, `Master` |
| `/my-salary` | `MySalary.jsx` | Employee | Read-only | `Salary` |
| `/company-calendar` | `CompanyCalendar.jsx` | Employee | Read-only | `CompanyCalendar` |
