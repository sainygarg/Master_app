import React, { useState, useEffect } from 'react';
import { Search, Clock, CheckCircle, X, Upload, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import supabase from '../../../../core/config/supabaseClient';

const CallTracker = () => {
  const [activeTab, setActiveTab] = useState('pending');
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [followUpData, setFollowUpData] = useState([]);

    const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    candidateSays: '',
    status: '',
    nextDate: ''
  });
  const [loading, setLoading] = useState(false);
  const [tableLoading, setTableLoading] = useState(false);
  const [enquiryData, setEnquiryData] = useState([]);
  const [historyData, setHistoryData] = useState([]);
  const [error, setError] = useState(null);

const fetchEnquiryData = async () => {
  setLoading(true);
  setTableLoading(true);
  setError(null);

  try {
    const [{ data: enquiries, error: enquiryErr }, { data: tracked, error: trackedErr }] = await Promise.all([
      supabase.from('hr_enquiries').select('*').order('id', { ascending: false }),
      supabase.from('hr_call_tracker').select('candidate_enquiry_no, status'),
    ]);

    if (enquiryErr) throw enquiryErr;
    if (trackedErr) throw trackedErr;

    const trackedSet = new Set(
      (tracked || [])
        .filter((t) => t.candidate_enquiry_no)
        .map((t) => t.candidate_enquiry_no)
    );

    const processedEnquiryData = (enquiries || [])
      .filter((row) => !trackedSet.has(row.candidate_enquiry_no))
      .map((row) => ({
      id: row.created_at,
      indentNo: row.indent_number || '',
      candidateEnquiryNo: row.candidate_enquiry_no || '',
      applyingForPost: row.applying_for_post || '',
      department: row.department || '',
      candidateName: row.candidate_name || '',
      candidatePhone: row.candidate_phone || '',
      candidateEmail: row.candidate_email || '',
      previousCompany: row.previous_company || '',
      jobExperience: row.job_experience || '',
      lastSalary: '',
      previousPosition: '',
      reasonForLeaving: '',
      maritalStatus: row.marital_status || '',
      lastEmployerMobile: '',
      candidatePhoto: row.candidate_photo || '',
      candidateResume: row.candidate_resume || '',
      referenceBy: '',
      presentAddress: row.current_address || '',
      aadharNo: row.aadhar_no || '',
      status: row.status || '',
    }));

    setEnquiryData(processedEnquiryData);
    return;
  } catch (err) {
    console.error('Error fetching enquiry data:', err);
    setError(err.message);
    toast.error('Failed to fetch enquiry data');
    return;
  } finally {
    setLoading(false);
    setTableLoading(false);
  }
};

const _legacyFetchEnquiryData = async () => {
  setLoading(true);
  setTableLoading(true);
  setError(null);

  try {
    const [enquiryResponse, followUpResponse] = await Promise.all([
      fetch(
        "local-sheet://exec?sheet=ENQUIRY&action=fetch"
      ),
      fetch(
        "local-sheet://exec?sheet=Follow - Up&action=fetch"
      ),
    ]);

    if (!enquiryResponse.ok || !followUpResponse.ok) {
      throw new Error(
        `HTTP error! status: ${enquiryResponse.status} or ${followUpResponse.status}`
      );
    }

    const [enquiryResult, followUpResult] = await Promise.all([
      enquiryResponse.json(),
      followUpResponse.json(),
    ]);

    if (!enquiryResult.success || !Array.isArray(enquiryResult.data)) {
      throw new Error(
        enquiryResult.error || "Failed to load enquiry data"
      );
    }

    if (enquiryResult.data.length < 7) {
      setEnquiryData([]);
      setHistoryData([]);
      return;
    }

    // Process enquiry data
    const enquiryHeaders = enquiryResult.data[5].map((h) => h.trim());
    const enquiryDataFromRow7 = enquiryResult.data.slice(6);

    const getIndex = (headerName) =>
      enquiryHeaders.findIndex((h) => h === headerName);

    const processedEnquiryData = enquiryDataFromRow7
      .filter((row) => {
        const plannedIndex = getIndex("Planned");
        const actualIndex = getIndex("Actual");
        const planned = row[plannedIndex];
        const actual = row[actualIndex];
        return planned && (!actual || actual === "");
      })
      .map((row) => ({
        id: row[getIndex("Timestamp")],
        indentNo: row[getIndex("Indent Number")],
        candidateEnquiryNo: row[getIndex("Candidate Enquiry Number")],
        applyingForPost: row[getIndex("Applying For the Post")],
        department: row[getIndex("Department")],
        candidateName: row[getIndex("Candidate Name")],
        candidateDOB: row[getIndex("DOB")], // Fetch DOB from Column F (index 5)
        candidatePhone: row[getIndex("Candidate Phone Number")],
        candidateEmail: row[getIndex("Candidate Email")],
        previousCompany: row[getIndex("Previous Company Name")],
        jobExperience: row[getIndex("Job Experience")] || "",
        lastSalary: row[getIndex("Last Salary Drawn")] || "",
        previousPosition: row[getIndex("Previous Position")] || "",
        reasonForLeaving:
          row[getIndex("Reason Of Leaving Previous Company")] || "",
        maritalStatus: row[getIndex("Marital Status")] || "",
        lastEmployerMobile: row[getIndex("Last Employer Mobile Number")] || "",
        candidatePhoto: row[getIndex("Candidate Photo")] || "",
        candidateResume: row[19] || "",
        referenceBy: row[getIndex("Reference By")] || "",
        presentAddress: row[getIndex("Present Address")] || "",
        aadharNo: row[getIndex("Aadhar Number")] || "",
        designation: row[getIndex("Applying For the Post")] || "", // Fetch Designation from Column D (index 3)
      }));

    setEnquiryData(processedEnquiryData);

    // Process follow-up data for filtering
    if (followUpResult.success && followUpResult.data) {
      const rawFollowUpData = followUpResult.data || followUpResult;
      const followUpRows = Array.isArray(rawFollowUpData[0])
        ? rawFollowUpData.slice(1)
        : rawFollowUpData;

      const processedFollowUpData = followUpRows.map((row) => ({
        enquiryNo: row[1] || "", // Column B (index 1) - Enquiry No
        status: row[2] || "", // Column C (index 2) - Status
      }));

      setFollowUpData(processedFollowUpData);
    }
  } catch (error) {
    console.error("Error fetching data:", error);
    setError(error.message);
    toast.error("Failed to fetch data");
  } finally {
    setLoading(false);
    setTableLoading(false);
  }
};

const fetchFollowUpData = async () => {
  setLoading(true);
  setTableLoading(true);
  setError(null);

  try {
    const [{ data, error: fetchErr }, { data: enquiries, error: enqErr }] = await Promise.all([
      supabase.from('hr_call_tracker').select('*').order('id', { ascending: false }),
      supabase.from('hr_enquiries').select('candidate_enquiry_no, indent_number, candidate_name, candidate_phone, candidate_email, applying_for_post, department'),
    ]);

    if (fetchErr) throw fetchErr;
    if (enqErr) throw enqErr;

    const enquiryMap = new Map(
      (enquiries || []).map((e) => [e.candidate_enquiry_no, e])
    );

    const processedData = (data || []).map((row) => {
      const enq = enquiryMap.get(row.candidate_enquiry_no) || {};
      return {
        timestamp: row.created_at || '',
        enquiryNo: row.candidate_enquiry_no || '',
        indentNo: enq.indent_number || '',
        candidateName: enq.candidate_name || '',
        candidatePhone: enq.candidate_phone || '',
        candidateEmail: enq.candidate_email || '',
        applyingForPost: enq.applying_for_post || '',
        department: enq.department || '',
        status: row.status || '',
        candidateSays: row.candidate_says || '',
        nextDate: row.next_date || '',
      };
    });

    setHistoryData(processedData);
    return;
  } catch (err) {
    console.error('Error in fetchFollowUpData:', err);
    setError(err.message);
    toast.error(`Failed to load follow-ups: ${err.message}`);
    return;
  } finally {
    setLoading(false);
    setTableLoading(false);
  }
};

const _legacyFetchFollowUpData = async () => {
  setLoading(true);
  setTableLoading(true);
  setError(null);

  try {
    const response = await fetch(
      'local-sheet://exec?sheet=Follow - Up&action=fetch'
    );

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const result = await response.json();
    console.log('Raw API response:', result);

    if (!result.success) {
      throw new Error(result.error || 'Google Script returned an error');
    }

    // Handle both array formats (direct data or result.data)
    const rawData = result.data || result;
    
    if (!Array.isArray(rawData)) {
      throw new Error('Expected array data not received');
    }

    // Process data - skip header row if present
    const dataRows = rawData.length > 0 && Array.isArray(rawData[0]) ? rawData.slice(1) : rawData;
    
    const processedData = dataRows
      .filter(row => Array.isArray(row) && row.some(cell => cell !== '' && cell !== null && cell !== undefined))
      .map(row => ({
      timestamp: row[0] || '',       // Column A (index 0) - Timestamp
      enquiryNo: row[1] || '',       // Column B (index 1) - Enquiry No
      status: row[2] || '',          // Column C (index 2) - Status
      candidateSays: row[3] || '',   // Column D (index 3) - Candidates Says
      nextDate: row[4] || ''         // Column E (index 4) - Next Date
    }));

    console.log('Processed follow-up data:', processedData);
    setHistoryData(processedData);
    
  } catch (error) {
    console.error('Error in fetchFollowUpData:', error);
    setError(error.message);
    toast.error(`Failed to load follow-ups: ${error.message}`);
  } finally {
    setLoading(false);
    setTableLoading(false);
  }
};

  useEffect(() => {
    fetchEnquiryData();
    fetchFollowUpData();
  }, []);

 const pendingData = enquiryData.filter(item => {
    const hasFinalStatus = followUpData.some(followUp => 
      followUp.enquiryNo === item.candidateEnquiryNo && 
      (followUp.status === 'Joining' || followUp.status === 'Reject')
    );
    return !hasFinalStatus;
  });

  const handleCallClick = (item) => {
    setSelectedItem(item);
    setFormData({
      candidateSays: '',
      status: '',
      nextDate: ''
    });
    setShowModal(true);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };


const postToSheet = async (rowData) => {
  const URL = 'local-sheet://exec';

  try {
    console.log('Attempting to post:', {
      sheetName: 'Follow - Up',
      rowData: rowData
    });

    const params = new URLSearchParams();
    params.append('sheetName', 'Follow - Up');
    params.append('action', 'insert');
    params.append('rowData', JSON.stringify(rowData));

    const response = await fetch(URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    console.log('Server response:', data);

    if (!data.success) {
      throw new Error(data.error || 'Server returned unsuccessful response');
    }

    return data;
  } catch (error) {
    console.error('Full error details:', {
      error: error.message,
      stack: error.stack,
      rowData: rowData,
      timestamp: new Date().toISOString()
    });
    throw new Error(`Failed to update sheet: ${error.message}`);
  }
};

const updateEnquirySheet = async (enquiryNo) => {
  const URL = 'local-sheet://exec';

  try {
    console.log('Attempting to update ENQUIRY sheet for:', enquiryNo);

    // First, fetch the ENQUIRY sheet data to find the correct row
    const fetchResponse = await fetch(
      `${URL}?sheet=ENQUIRY&action=fetch`
    );

    if (!fetchResponse.ok) {
      throw new Error(`HTTP error! status: ${fetchResponse.status}`);
    }

    const fetchResult = await fetchResponse.json();
    
    if (!fetchResult.success || !fetchResult.data) {
      throw new Error('Failed to fetch ENQUIRY sheet data');
    }

    // Find the row with matching enquiry number (Column C is index 2)
    let targetRowIndex = -1;
    const sheetData = fetchResult.data;
    
    for (let i = 0; i < sheetData.length; i++) {
      if (sheetData[i][2] === enquiryNo) { // Column C (index 2)
        targetRowIndex = i + 1; // Convert to 1-based index for Google Sheets
        break;
      }
    }

    if (targetRowIndex === -1) {
      throw new Error(`Enquiry number ${enquiryNo} not found in ENQUIRY sheet`);
    }

    console.log(`Found enquiry ${enquiryNo} at row ${targetRowIndex}`);

    // Format current date and time as 9/21/2020 14:21:19
    const now = new Date();
    const month = now.getMonth() + 1; // getMonth() returns 0-11
    const day = now.getDate();
    const year = now.getFullYear();
    const hours = now.getHours();
    const minutes = now.getMinutes();
    const seconds = now.getSeconds();
    
    const formattedDateTime = `${month}/${day}/${year} ${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

    // Now update the specific cell using updateCell action
    const params = new URLSearchParams();
    params.append('sheetName', 'ENQUIRY');
    params.append('action', 'updateCell');
    params.append('rowIndex', targetRowIndex.toString());
    params.append('columnIndex', '27'); // Column AA is index 27 (1-based)
    params.append('value', formattedDateTime);

    const response = await fetch(URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: params,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    console.log('ENQUIRY sheet update response:', data);

    if (!data.success) {
      throw new Error(data.error || 'Failed to update ENQUIRY sheet');
    }

    return data;
  } catch (error) {
    console.error('Error updating ENQUIRY sheet:', {
      error: error.message,
      stack: error.stack,
      enquiryNo: enquiryNo,
      timestamp: new Date().toISOString()
    });
    throw new Error(`Failed to update ENQUIRY sheet: ${error.message}`);
  }
};

// utils/dateFormatter.js
 const formatDateTime=(isoString)=>{
  const d = new Date(isoString);
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  return `${day}/${month}/${year} ${hours}:${minutes}`;
}

const formatDOB = (dateString) => {
  if (!dateString) return '';
  
  // Handle different date formats that might come from the input
  let date;
  
  // If it's already a Date object
  if (dateString instanceof Date) {
    date = dateString;
  } 
  // If it's in the format "1/11/2021" (mm/dd/yyyy or dd/mm/yyyy)
  else if (typeof dateString === 'string' && dateString.includes('/')) {
    const parts = dateString.split('/');
    if (parts.length === 3) {
      if (parseInt(parts[0]) > 12) {
        date = new Date(parts[2], parts[1] - 1, parts[0]);
      } else {
        date = new Date(parts[2], parts[0] - 1, parts[1]);
      }
    }
  } 
  else {
    date = new Date(dateString);
  }
  
  if (isNaN(date.getTime())) {
    return dateString;
  }
  
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  
  return `${day}/${month}/${year}`;
};

const handleSubmit = async (e) => {
  e.preventDefault();
  setSubmitting(true);

  if (!selectedItem || !formData.status) {
    toast.error('Please select a status');
    setSubmitting(false);
    return;
  }

  try {
    const { error: insertErr } = await supabase.from('hr_call_tracker').insert([
      {
        candidate_enquiry_no: selectedItem.candidateEnquiryNo,
        indent_no: selectedItem.indentNo || null,
        candidate_name: selectedItem.candidateName,
        candidate_phone: selectedItem.candidatePhone || null,
        applying_for_post: selectedItem.applyingForPost || null,
        department: selectedItem.department || null,
        status: formData.status,
        candidate_says: formData.candidateSays || null,
        next_date: formData.nextDate || null,
      },
    ]);

    if (insertErr) throw insertErr;

    toast.success('Call tracker updated successfully!');
    setShowModal(false);
    setFormData({ candidateSays: '', status: '', nextDate: '' });
    await Promise.all([fetchEnquiryData(), fetchFollowUpData()]);
  } catch (err) {
    console.error('Error updating call tracker:', err);
    toast.error(`Failed to update: ${err.message}`);
  } finally {
    setSubmitting(false);
  }
};

const _legacyHandleSubmit = async (e) => {
  e.preventDefault();
  setSubmitting(true);

  if (!formData.candidateSays || !formData.status) {
    toast.error('Please fill all required fields');
    setSubmitting(false);
    return;
  }

  try {
    // For ALL statuses including Joining, submit to Follow-Up sheet first
    const now = new Date();
    const formattedTimestamp = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()}`;

    const rowData = [
      formattedTimestamp,
      selectedItem.candidateEnquiryNo || '',
      formData.status,
      formData.candidateSays,
      formatDOB(formData.nextDate) || '',
    ];

    await postToSheet(rowData);

    // If status is "Joining", also update the ENQUIRY sheet
    if (formData.status === 'Joining') {
      await updateEnquirySheet(selectedItem.candidateEnquiryNo);
    }

    toast.success('Update successful!');
    setShowModal(false);
    fetchEnquiryData();
    fetchFollowUpData();

  } catch (error) {
    console.error('Submission failed:', error);
    toast.error(`Failed to update: ${error.message}`);
    if (error.message.includes('appendRow')) {
      toast('Please verify the "Follow-Up" sheet exists', {
        icon: 'ℹ️',
        duration: 8000
      });
    }
  } finally {
    setSubmitting(false);
  }
};

  const filteredPendingData = pendingData.filter(item => {
    const matchesSearch = item.candidateName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                       item.candidateEnquiryNo?.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  const filteredHistoryData = historyData.filter(item => {
  const matchesSearch = item.enquiryNo?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                     item.candidateSays?.toLowerCase().includes(searchTerm.toLowerCase());
  return matchesSearch;
});

  return (
    <div className="space-y-3">
      <div className="bg-white rounded-xl border border-[#E8DFD3] shadow-xs overflow-hidden">
        <div className="p-3 sm:p-3.5 border-b border-[#E8DFD3] bg-[#FAF8F5] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2.5">
            <h1 className="font-serif text-lg sm:text-xl font-bold text-[#431021]">Call Tracker</h1>
            <div className="inline-flex bg-white p-1 rounded-xl border border-[#E8DFD3]">
              <button
                type="button"
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === "pending"
                    ? "bg-[#5B172E] text-white shadow-xs"
                    : "text-stone-600 hover:text-[#431021]"
                }`}
                onClick={() => setActiveTab("pending")}
              >
                <Clock size={13} />
                <span>Pending ({filteredPendingData.length})</span>
              </button>
              <button
                type="button"
                className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  activeTab === "history"
                    ? "bg-[#5B172E] text-white shadow-xs"
                    : "text-stone-600 hover:text-[#431021]"
                }`}
                onClick={() => setActiveTab("history")}
              >
                <CheckCircle size={13} />
                <span>History ({filteredHistoryData.length})</span>
              </button>
            </div>
          </div>

          <div className="relative w-full lg:w-72">
            <Search
              size={15}
              className="absolute left-3 top-1/2 transform -translate-y-1/2 text-stone-400"
            />
            <input
              type="text"
              placeholder="Search candidate or enquiry no..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-[#DECDB8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5B172E]/20 text-stone-700"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
        </div>

        {/* Tab Content */}
        <div className="p-2.5 sm:p-3.5">
          {activeTab === "pending" && (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Action
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Indent No.
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Candidate Enquiry No.
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Applying For Post
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Department
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Candidate Name
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Phone
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Email
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Photo
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Resume
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {tableLoading ? (
                    <tr>
                      <td colSpan="9" className="px-6 py-6 text-center">
                        <div className="flex justify-center flex-col items-center">
                          <div className="w-6 h-6 border-4 border-indigo-500 border-dashed rounded-full animate-spin mb-2"></div>
                          <span className="text-gray-600 text-sm">
                            Loading pending calls...
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : error ? (
                    <tr>
                      <td colSpan="9" className="px-6 py-6 text-center">
                        <p className="text-red-500">Error: {error}</p>
                        <button
                          onClick={fetchEnquiryData}
                          className="mt-2 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
                        >
                          Retry
                        </button>
                      </td>
                    </tr>
                  ) : filteredPendingData.length === 0 ? (
                    <tr>
                      <td colSpan="9" className="px-6 py-6 text-center">
                        <p className="text-gray-500">No pending calls found.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredPendingData.map((item) => (
                      <tr key={item.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <button
                            onClick={() => handleCallClick(item)}
                            className="px-3 py-1 text-white bg-indigo-700 rounded-md hover:bg-opacity-90 text-sm"
                          >
                            Call
                          </button>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.indentNo}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.candidateEnquiryNo}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.applyingForPost}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.department}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.candidateName}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.candidatePhone}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.candidateEmail}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.candidatePhoto ? (
                            <a
                              href={item.candidatePhoto}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-indigo-600 hover:text-indigo-800"
                            >
                              View
                            </a>
                          ) : (
                            "-"
                          )}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.candidateResume ? (
                            <a
                              href={item.candidateResume}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-indigo-600 hover:text-indigo-800"
                            >
                              View
                            </a>
                          ) : (
                            "-"
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "history" && (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Enquiry No
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Indent No
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Candidate Name
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Post
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Department
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Phone
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Email
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Candidate Says
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Next Date
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Timestamp
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {tableLoading ? (
                    <tr>
                      <td colSpan="11" className="px-6 py-6 text-center">
                        <div className="flex justify-center flex-col items-center">
                          <div className="w-6 h-6 border-4 border-indigo-500 border-dashed rounded-full animate-spin mb-2"></div>
                          <span className="text-gray-600 text-sm">
                            Loading call history...
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredHistoryData.length === 0 ? (
                    <tr>
                      <td colSpan="11" className="px-6 py-6 text-center">
                        <p className="text-gray-500">No call history found.</p>
                      </td>
                    </tr>
                  ) : (
                    filteredHistoryData.map((item, index) => (
                      <tr key={index} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.enquiryNo}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.indentNo || "-"}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.candidateName || "-"}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.applyingForPost || "-"}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.department || "-"}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.candidatePhone || "-"}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.candidateEmail || "-"}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          <span
                            className={`px-2 py-1 text-xs rounded-full ${
                              item.status === "Joining"
                                ? "bg-green-100 text-green-800"
                                : item.status === "Reject"
                                ? "bg-red-100 text-red-800"
                                : "bg-blue-100 text-blue-800"
                            }`}
                          >
                            {item.status}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.candidateSays}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.nextDate || "-"}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.timestamp || "-"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Call Modal */}
      {showModal && selectedItem && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-[70] p-2.5 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden border border-[#E8DFD3]">
            <div className="flex justify-between items-center px-4 py-3 border-b border-[#E8DFD3] bg-[#FAF6F0] shrink-0">
              <h3 className="font-serif text-base sm:text-lg font-bold text-[#431021]">
                Call Tracker
              </h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-stone-500 hover:text-[#5B172E] hover:bg-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-3.5 sm:p-5 space-y-3.5 overflow-y-auto flex-1">
              {/* Candidate Details Summary */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 p-3 rounded-xl bg-[#FAF6F0] border border-[#E8DFD3] text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Enquiry No.</span>
                  <span className="font-bold text-[#431021]">{selectedItem.candidateEnquiryNo || '-'}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Indent No.</span>
                  <span className="font-semibold text-stone-800">{selectedItem.indentNo || '-'}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Candidate Name</span>
                  <span className="font-semibold text-stone-800">{selectedItem.candidateName || '-'}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Applying For Post</span>
                  <span className="font-semibold text-stone-800">
                    {selectedItem.applyingForPost || '-'}{selectedItem.department ? ` (${selectedItem.department})` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Phone No.</span>
                  <span className="font-semibold text-stone-800">{selectedItem.candidatePhone || '-'}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Email</span>
                  <span className="font-semibold text-stone-800 break-all">{selectedItem.candidateEmail || '-'}</span>
                </div>
                {selectedItem.jobExperience && (
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Experience</span>
                    <span className="font-semibold text-stone-800">{selectedItem.jobExperience}</span>
                  </div>
                )}
                {selectedItem.previousCompany && (
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 block">Previous Company</span>
                    <span className="font-semibold text-stone-800">{selectedItem.previousCompany}</span>
                  </div>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Status *
                </label>
                <select
                  name="status"
                  value={formData.status}
                  onChange={handleInputChange}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white text-gray-700"
                  required
                >
                  <option value="">Select Status</option>
                  <option value="Follow-up">Follow-up</option>
                  <option value="Interview">Interview</option>
                  <option value="Negotiation">Negotiation</option>
                  <option value="On Hold">On Hold</option>
                  <option value="Joining">Joining</option>
                  <option value="Reject">Reject</option>
                </select>
              </div>

              {/* Dynamic Label for Candidate Says Field */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  {formData.status === "Negotiation"
                    ? "What's Customer Requirement *"
                    : formData.status === "On Hold"
                    ? "Reason For Holding the Candidate *"
                    : formData.status === "Joining"
                    ? "When the candidate will join the company *"
                    : formData.status === "Reject"
                    ? "Reason for Rejecting the Candidate *"
                    : "What Did The Candidate Says *"}
                </label>
                <textarea
                  name="candidateSays"
                  value={formData.candidateSays}
                  onChange={handleInputChange}
                  rows={3}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white text-gray-700"
                  required
                />
              </div>

              {/* Dynamic Label for Next Date Field */}
              {formData.status &&
                !["Joining", "Reject"].includes(formData.status) && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      {formData.status === "Interview"
                        ? "Schedule Date *"
                        : formData.status === "On Hold"
                        ? "ReCalling Date *"
                        : "Next Date *"}
                    </label>
                    <input
                      type="date"
                      name="nextDate"
                      value={formData.nextDate}
                      onChange={handleInputChange}
                      className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500 bg-white text-gray-700"
                      required
                    />
                  </div>
                )}

              <div className="flex justify-end space-x-2 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-gray-300 rounded-md text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className={`px-4 py-2 text-white bg-indigo-700 rounded-md hover:bg-indigo-800 min-h-[42px] flex items-center justify-center ${
                    submitting ? "opacity-90 cursor-not-allowed" : ""
                  }`}
                  disabled={submitting}
                >
                  {submitting ? (
                    <div className="flex items-center">
                      <Loader2 className="animate-spin h-4 w-4 text-white mr-2" />
                      <span>Submitting...</span>
                    </div>
                  ) : (
                    "Submit"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CallTracker;