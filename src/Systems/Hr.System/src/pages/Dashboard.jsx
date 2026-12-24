import React, { useEffect, useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
  ResponsiveContainer
} from 'recharts';
import {
  Users,
  UserCheck,
  UserX,
  Clock, 
  UserPlus,
  TrendingUp
} from 'lucide-react';
import { fetchSheet } from '../utils/sheetCache';

const Dashboard = () => {
  const [totalEmployee, setTotalEmployee] = useState(0);
  const [activeEmployee, setActiveEmployee] = useState(0);
  const [leftEmployee, setLeftEmployee] = useState(0);
  const [leaveThisMonth, setLeaveThisMonth] = useState(0);
  const [monthlyHiringData, setMonthlyHiringData] = useState([]);
  const [designationData, setDesignationData] = useState([]);
  const [postRequiredData, setPostRequiredData] = useState([]);
  const [leaveAnalyticsData, setLeaveAnalyticsData] = useState([]);

  // Parse DD/MM/YYYY format date
  const parseSheetDate = (dateStr) => {
    if (!dateStr) return null;
    const parts = dateStr.split('/');
    if (parts.length !== 3) return null;
    const day = parseInt(parts[0], 10);
    const month = parseInt(parts[1], 10) - 1;
    const year = parseInt(parts[2], 10);
    if (isNaN(day) || isNaN(month) || isNaN(year)) return null;
    return new Date(year, month, day);
  };

  // Fetch Leave Management Data for Analytics
  const fetchLeaveAnalytics = async () => {
    try {
      const result = await fetchSheet('Leave Management');
      if (!result.success) {
        throw new Error(result.error || 'Failed to fetch data from Leave Management sheet');
      }

      const rawData = result.data || result;
      if (!Array.isArray(rawData)) {
        throw new Error('Expected array data not received');
      }

      const headers = rawData[0];
      const dataRows = rawData.slice(1);

      const statusIndex = headers.findIndex(h => h && h.toString().trim().toLowerCase() === "status");
      const fromIndex = headers.findIndex(h => h && h.toString().trim().toLowerCase().includes("leave date start"));
      const toIndex = headers.findIndex(h => h && h.toString().trim().toLowerCase().includes("leaave date en"));
      const nameIndex = headers.findIndex(h => h && h.toString().trim().toLowerCase().includes("employee name"));

      const today = new Date();
      today.setHours(0, 0, 0, 0);

      let todayLeaves = 0;
      let upcomingLeaves = 0;

      dataRows.forEach(row => {
        const status = row[statusIndex]?.toString().trim().toLowerCase();
        if (status !== "approved") return;

        const fromDate = parseSheetDate(row[fromIndex]);
        const toDate = parseSheetDate(row[toIndex]);

        if (fromDate && toDate) {
          if (today >= fromDate && today <= toDate) {
            todayLeaves += 1;
          } else if (fromDate > today) {
            upcomingLeaves += 1;
          }
        }
      });

      const analytics = [
        { type: "Today's Leaves", count: todayLeaves },
        { type: "Upcoming Leaves", count: upcomingLeaves }
      ];

      setLeaveAnalyticsData(analytics);
    } catch (error) {
      console.error("Error fetching leave analytics:", error);
      setLeaveAnalyticsData([]);
    }
  };

  // Fetch Post Required Data
  const fetchPostRequiredData = async () => {
    try {
      const response = await fetch(
        'local-sheet://exec?sheet=INDENT&action=fetch'
      );

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }

      const result = await response.json();
      if (!result.success) {
        throw new Error(result.error || 'Failed to fetch data from INDENT sheet');
      }

      const rawData = result.data || result;
      if (!Array.isArray(rawData)) {
        throw new Error('Expected array data not received');
      }

      const headers = rawData[5];
      const dataRows = rawData.slice(6);

      const postNameIndex = 2; // Column C
      const numberOfPostsIndex = 5; // Column F
      const statusIndex = 8; // Column I

      const needMoreData = dataRows.filter(row =>
        row[statusIndex]?.toString().trim().toLowerCase() === "need more"
      );

      const postData = needMoreData.map(row => ({
        postName: row[postNameIndex]?.toString().trim() || 'Unnamed Post',
        numberOfPosts: parseInt(row[numberOfPostsIndex]) || 0
      }));

      setPostRequiredData(postData);
    } catch (error) {
      console.error("Error fetching post required data:", error);
      setPostRequiredData([]);
    }
  };


// const parseSheetDate = (dateStr) => {
//   // Expecting format DD/MM/YYYY
//   const parts = dateStr.split('/');
//   if (parts.length !== 3) return null;

//   const day = parseInt(parts[0], 10);
//   const month = parseInt(parts[1], 10) - 1; // Months are 0-indexed
//   const year = parseInt(parts[2], 10);

//   if (isNaN(day) || isNaN(month) || isNaN(year)) return null;

//   return new Date(year, month, day);
// };

const fetchLeaveData = async () => {
  try {
    const response = await fetch(
      'local-sheet://exec?sheet=Leave Management&action=fetch'
    );

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const result = await response.json();
    if (!result.success) {
      throw new Error(result.error || 'Failed to fetch data from Leave Management sheet');
    }

    const rawData = result.data || result;
    if (!Array.isArray(rawData)) {
      throw new Error('Expected array data not received');
    }

    const dataRows = rawData.slice(6); // Row 7 onwards

    // Find column indexes
    const leaveStartIndex = 4; // Column E
    const leaveEndIndex = 5;   // Column F
    const statusIndex = 7;     // Column H
    
    // Filter only approved leaves
    const approvedLeaves = dataRows.filter(row => 
      row[statusIndex]?.toString().trim().toLowerCase() === "approved"
    );

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let todaysLeavesCount = 0;
    let upcomingLeavesCount = 0;

    approvedLeaves.forEach(row => {
      const startDateStr = row[leaveStartIndex];
      const endDateStr = row[leaveEndIndex];
      
      if (!startDateStr || !endDateStr) return;
      
      const startDate = parseSheetDate(startDateStr);
      const endDate = parseSheetDate(endDateStr);
      
      if (!startDate || !endDate) return;
      
      startDate.setHours(0, 0, 0, 0);
      endDate.setHours(0, 0, 0, 0);

      // Expand day-by-day between startDate and endDate
      for (
        let d = new Date(startDate);
        d <= endDate;
        d.setDate(d.getDate() + 1)
      ) {
        if (d.getTime() === today.getTime()) {
          todaysLeavesCount++;
        } else if (d > today) {
          upcomingLeavesCount++;
        }
      }
    });

    const leaveData = [
      { name: "Today's Leaves", count: todaysLeavesCount },
      { name: "Upcoming Leaves", count: upcomingLeavesCount }
    ];

    setLeaveAnalyticsData(leaveData);

  } catch (error) {
    console.error("Error fetching leave data:", error);
    setLeaveAnalyticsData([
      { name: "Today's Leaves", count: 0 },
      { name: "Upcoming Leaves", count: 0 }
    ]);
  }
};


  const fetchJoiningCount = async () => {
    try {
      const response = await fetch(
        'local-sheet://exec?sheet=JOINING&action=fetch'
      );
  
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
  
      const result = await response.json();
  
      if (!result.success) {
        throw new Error(result.error || 'Failed to fetch data from JOINING sheet');
      }
  
      const rawData = result.data || result;
      if (!Array.isArray(rawData)) {
        throw new Error('Expected array data not received');
      }
  
      // Headers are row 6 → index 5
      const headers = rawData[5];
      const dataRows = rawData.length > 6 ? rawData.slice(6) : [];
  
      // Find index of "Status", "Date of Joining", and "Designation" columns
      const statusIndex = headers.findIndex(
        h => h && h.toString().trim().toLowerCase() === "status"
      );
      
      const dateOfJoiningIndex = headers.findIndex(
        h => h && h.toString().trim().toLowerCase().includes("date of joining")
      );

      const designationIndex = headers.findIndex(
        h => h && h.toString().trim().toLowerCase() === "designation"
      );
  
      let activeCount = 0;
      const monthlyHiring = {};
      const designationCounts = {};
      
      // Initialize monthly hiring data for the last 6 months
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      const currentDate = new Date();
      for (let i = 5; i >= 0; i--) {
        const monthIndex = (currentDate.getMonth() - i + 12) % 12;
        const monthYear = `${months[monthIndex]} ${currentDate.getFullYear()}`;
        monthlyHiring[monthYear] = { hired: 0 };
      }
  
      if (statusIndex !== -1) {
        activeCount = dataRows.filter(
          row => row[statusIndex]?.toString().trim().toLowerCase() === "active"
        ).length;
      }
  
      // Count hires by month if date of joining column exists
      if (dateOfJoiningIndex !== -1) {
        dataRows.forEach(row => {
          const dateStr = row[dateOfJoiningIndex];
          if (dateStr) {
            const date = parseSheetDate(dateStr);
            if (date) {
              const monthYear = `${months[date.getMonth()]} ${date.getFullYear()}`;
              if (monthlyHiring[monthYear]) {
                monthlyHiring[monthYear].hired += 1;
              } else {
                monthlyHiring[monthYear] = { hired: 1 };
              }
            }
          }
        });
      }

      // Count employees by designation
      if (designationIndex !== -1) {
        dataRows.forEach(row => {
          const designation = row[designationIndex]?.toString().trim();
          if (designation) {
            if (designationCounts[designation]) {
              designationCounts[designation] += 1;
            } else {
              designationCounts[designation] = 1;
            }
          }
        });

        // Convert to array format for the chart
        const designationArray = Object.keys(designationCounts).map(key => ({
          designation: key,
          employees: designationCounts[key]
        }));

        setDesignationData(designationArray);
      }
  
      // Update state
      setActiveEmployee(dataRows.length);
      
      // Return both counts and monthly hiring data
      return { 
        total: dataRows.length, 
        active: activeCount,
        monthlyHiring 
      };
  
    } catch (error) {
      console.error("Error fetching joining count:", error);
      return { total: 0, active: 0, monthlyHiring: {} };
    }
  };

const fetchLeaveCount = async () => {
  try {
    const response = await fetch(
      'local-sheet://exec?sheet=LEAVING&action=fetch'
    );

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const result = await response.json();
    if (!result.success) {
      throw new Error(result.error || 'Failed to fetch data from LEAVING sheet');
    }

    const rawData = result.data || result;
    if (!Array.isArray(rawData)) {
      throw new Error('Expected array data not received');
    }

    const headers = rawData[5];       // Row 6 headers
    const dataRows = rawData.slice(6); // Row 7 onwards

    // Check for Column D (index 3) for "Left This Month" count
    let thisMonthCount = 0;
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    
    if (dataRows.length > 0) {
      // Use column D (index 3) for date of leaving
      thisMonthCount = dataRows.filter(row => {
        const dateStr = row[3]; // Column D (index 3)
        if (dateStr) {
          const parsedDate = parseSheetDate(dateStr);
          return (
            parsedDate &&
            parsedDate.getMonth() === currentMonth &&
            parsedDate.getFullYear() === currentYear
          );
        }
        return false;
      }).length;
    }

    // Count leaving by month (for the chart)
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const monthlyLeaving = {};
    
    // Initialize monthly leaving data for the last 6 months
    for (let i = 5; i >= 0; i--) {
      const monthIndex = (now.getMonth() - i + 12) % 12;
      const monthYear = `${months[monthIndex]} ${now.getFullYear()}`;
      monthlyLeaving[monthYear] = { left: 0 };
    }

    dataRows.forEach(row => {
      const dateStr = row[3]; // Use Column D (index 3) for date of leaving
      if (dateStr) {
        const date = parseSheetDate(dateStr);
        if (date) {
          const monthYear = `${months[date.getMonth()]} ${date.getFullYear()}`;
          if (monthlyLeaving[monthYear]) {
            monthlyLeaving[monthYear].left += 1;
          } else {
            monthlyLeaving[monthYear] = { left: 1 };
          }
        }
      }
    });

    // Update states
    setLeftEmployee(dataRows.length);
    setLeaveThisMonth(thisMonthCount);

    return { total: dataRows.length, monthlyLeaving };

  } catch (error) {
    console.error("Error fetching leave count:", error);
    return { total: 0, monthlyLeaving: {} };
  }
};

  const prepareMonthlyHiringData = (hiringData, leavingData) => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const currentDate = new Date();
    const result = [];
    
    // Get data for the last 6 months
    for (let i = 5; i >= 0; i--) {
      const monthIndex = (currentDate.getMonth() - i + 12) % 12;
      const monthYear = `${months[monthIndex]} ${currentDate.getFullYear()}`;
      
      result.push({
        month: months[monthIndex],
        hired: hiringData[monthYear]?.hired || 0,
        left: leavingData[monthYear]?.left || 0
      });
    }
    
    return result;
  };

useEffect(() => {
    const fetchData = async () => {
      try {
        const [joiningResult, leavingResult] = await Promise.all([
          fetchJoiningCount(),
          fetchLeaveCount(),
          fetchPostRequiredData(),
          fetchLeaveAnalytics()
        ]);

        setTotalEmployee(joiningResult.total + leavingResult.total);

        const monthlyData = prepareMonthlyHiringData(
          joiningResult.monthlyHiring,
          leavingResult.monthlyLeaving
        );

        setMonthlyHiringData(monthlyData);
      } catch (error) {
        console.error("Error fetching data:", error);
      }
    };

    fetchData();
  }, []);

return (
    <div className="space-y-6 page-content">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-serif font-bold text-[#431021] tracking-tight">
            HR Dashboard
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 mt-0.5">
            Workforce overview, leave analytics &amp; open positions
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider bg-[#FAF5EE] text-[#5B172E] border border-[#DECDB8]">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
          Live HR Metrics
        </span>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        <div className="bg-white rounded-2xl shadow-xs border border-[#E8DFD3] p-5 flex items-center justify-between hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">Total Employees</p>
            <h3 className="text-2xl sm:text-3xl font-bold text-[#431021] mt-1 tabular-nums">{totalEmployee}</h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
            <Users size={22} className="text-blue-600" />
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-xs border border-[#E8DFD3] p-5 flex items-center justify-between hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">Active Employees</p>
            <h3 className="text-2xl sm:text-3xl font-bold text-[#431021] mt-1 tabular-nums">{activeEmployee}</h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
            <UserCheck size={22} className="text-emerald-600" />
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-xs border border-[#E8DFD3] p-5 flex items-center justify-between hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">On Resigned</p>
            <h3 className="text-2xl sm:text-3xl font-bold text-[#431021] mt-1 tabular-nums">{leftEmployee}</h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-100 flex items-center justify-center shrink-0">
            <Clock size={22} className="text-amber-600" />
          </div>
        </div>

        <div className="bg-white rounded-2xl shadow-xs border border-[#E8DFD3] p-5 flex items-center justify-between hover:shadow-md hover:-translate-y-0.5 transition-all">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-stone-500">Left This Month</p>
            <h3 className="text-2xl sm:text-3xl font-bold text-[#431021] mt-1 tabular-nums">{leaveThisMonth}</h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-rose-50 border border-rose-100 flex items-center justify-center shrink-0">
            <UserX size={22} className="text-rose-600" />
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Leave Analytics Chart */}
        <div className="bg-white rounded-2xl shadow-xs border border-[#E8DFD3] p-5 sm:p-6">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FAF5EE] border border-[#DECDB8] flex items-center justify-center">
                <Clock size={18} className="text-[#5B172E]" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#431021]">Leave Analytics</h2>
                <p className="text-[11px] text-stone-500">Today vs Upcoming approved leaves</p>
              </div>
            </div>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={leaveAnalyticsData} barSize={48}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="type" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                <Tooltip
                  cursor={{ fill: 'rgba(197, 160, 89, 0.08)' }}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E8DFD3',
                    boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)'
                  }}
                />
                <Bar dataKey="count" name="Employees on Leave" fill="#5B172E" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Posts Requiring More Candidates */}
        <div className="bg-white rounded-2xl shadow-xs border border-[#E8DFD3] p-5 sm:p-6">
          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#FAF5EE] border border-[#DECDB8] flex items-center justify-center">
                <TrendingUp size={18} className="text-[#9B783E]" />
              </div>
              <div>
                <h2 className="text-base font-bold text-[#431021]">Posts Requiring More Candidates</h2>
                <p className="text-[11px] text-stone-500">Open recruitment requirements</p>
              </div>
            </div>
          </div>
          <div className="h-72">
            {postRequiredData.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-stone-400 text-sm">
                <TrendingUp size={28} className="mb-2 opacity-40" />
                <span>No open post requirements</span>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={postRequiredData} barSize={44}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="postName" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                  <Tooltip
                    cursor={{ fill: 'rgba(197, 160, 89, 0.08)' }}
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #E8DFD3',
                      boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)'
                    }}
                  />
                  <Bar dataKey="numberOfPosts" name="Posts Required" fill="#C5A059" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Designation-wise Employee Count */}
      <div className="bg-white rounded-2xl shadow-xs border border-[#E8DFD3] p-5 sm:p-6">
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#FAF5EE] border border-[#DECDB8] flex items-center justify-center">
              <UserPlus size={18} className="text-[#5B172E]" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#431021]">Designation-wise Employee Count</h2>
              <p className="text-[11px] text-stone-500">Active headcount distribution by role</p>
            </div>
          </div>
        </div>
        <div className="h-72">
          {designationData.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-stone-400 text-sm">
              <Users size={28} className="mb-2 opacity-40" />
              <span>No designation data available</span>
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={designationData} barSize={44}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="designation" axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} axisLine={false} tickLine={false} tick={{ fontSize: 12 }} />
                <Tooltip
                  cursor={{ fill: 'rgba(197, 160, 89, 0.08)' }}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E8DFD3',
                    boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)'
                  }}
                />
                <Bar dataKey="employees" name="Employees" radius={[8, 8, 0, 0]}>
                  {designationData.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={index % 4 === 0 ? '#5B172E' : index % 4 === 1 ? '#C5A059' : index % 4 === 2 ? '#10B981' : '#3B82F6'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
