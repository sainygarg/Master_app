import React, { Suspense, lazy } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import './utils/localSheetStorage';
import Layout from './components/Layout';
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Indent = lazy(() => import('./pages/Indent'));
const FindEnquiry = lazy(() => import('./pages/FindEnquiry'));
const CallTracker = lazy(() => import('./pages/CallTracker'));
const AfterJoiningWork = lazy(() => import('./pages/AfterJoiningWork'));
const Leaving = lazy(() => import('./pages/Leaving'));
const AfterLeavingWork = lazy(() => import('./pages/AfterLeavingWork'));
const Employee = lazy(() => import('./pages/Employee'));
const MyProfile = lazy(() => import('./pages/MyProfile'));
const MyAttendance = lazy(() => import('./pages/MyAttendance'));
const LeaveRequest = lazy(() => import('./pages/LeaveRequest'));
const MySalary = lazy(() => import('./pages/MySalary'));
const CompanyCalendar = lazy(() => import('./pages/CompanyCalendar'));
const Attendance = lazy(() => import('./pages/Attendance'));
const LeaveManagement = lazy(() => import('./pages/LeaveManagement'));
const Attendancedaily = lazy(() => import('./pages/Attendancedaily'));
const Report = lazy(() => import('./pages/Report'));
const Payroll = lazy(() => import('./pages/Payroll'));
const MisReport = lazy(() => import('./pages/MisReport'));
const Joining = lazy(() => import('./pages/Joining'));
const GatePass = lazy(() => import('./pages/GatePass'));
const GatePassRequest = lazy(() => import('./pages/GatePassRequest'));

function App() {
  return (
    <div className="min-h-full">
      <Toaster position="top-right" />
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="indent" element={<Indent />} />
            {/* <Route path="social-site" element={<SocialSite />} /> */}
            <Route path="find-enquiry" element={<FindEnquiry />} />
            <Route path="call-tracker" element={<CallTracker />} />
            <Route path='joining' element={<Joining />} />
            <Route path="after-joining-work" element={<AfterJoiningWork />} />
            <Route path="leaving" element={<Leaving />} />
            <Route path="after-leaving-work" element={<AfterLeavingWork />} />
            <Route path="employee" element={<Employee />} />
            <Route path="my-profile" element={<MyProfile />} />
            <Route path="my-attendance" element={<MyAttendance />} />
            <Route path="leave-request" element={<LeaveRequest />} />
            <Route path="my-salary" element={<MySalary />} />
            <Route path="company-calendar" element={<CompanyCalendar />} />
            <Route path="leave-management" element={<LeaveManagement />} />
            <Route path="gate-pass" element={<GatePass />} />
            <Route path="gate-pass-request" element={<GatePassRequest />} />
            <Route path="attendance" element={<Attendance />} />
            <Route path="attendancedaily" element={<Attendancedaily />} />
            <Route path="report" element={<Report />} />
            <Route path="payroll" element={<Payroll />} />
            <Route path="misreport" element={<MisReport />} />
          </Route>

          <Route path="*" element={<Navigate to="/hr" replace />} />
        </Routes>
      </Suspense>
    </div>
  );
}

export default App;