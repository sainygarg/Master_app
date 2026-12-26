import React, { useState, useEffect } from 'react';
import { Search, Clock, CheckCircle, X, Upload, Loader2, QrCode, Copy } from 'lucide-react';
import useDataStore from '../store/dataStore';
import toast from 'react-hot-toast';
import supabase from '../../../../core/config/supabaseClient';

const FindEnquiry = () => {
  const [activeTab, setActiveTab] = useState('pending');
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [showQrModal, setShowQrModal] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [indentData, setIndentData] = useState([]);
  const [enquiryData, setEnquiryData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [tableLoading, setTableLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [generatedCandidateNo, setGeneratedCandidateNo] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingResume, setUploadingResume] = useState(false);

const [formData, setFormData] = useState({
  candidateName: '',
  candidateDOB: '',
  candidatePhone: '',
  candidateEmail: '',
  previousCompany: '',
  jobExperience: '',
  department: '', // Add this line
  previousPosition: '',
  maritalStatus: '',
  candidatePhoto: null,
  candidateResume: null,
  presentAddress: '',
  aadharNo: '',
  status: 'NeedMore'
});

  // Google Drive folder ID for file uploads
  const GOOGLE_DRIVE_FOLDER_ID = '1g-xgKGcssf7rx_hnLnzHg76LfwKSVm_Y';

  // Fetch all necessary data
const fetchAllData = async () => {
  setLoading(true);
  setTableLoading(true);
  setError(null);

  try {
    const [{ data: indents, error: indentErr }, { data: enquiries, error: enquiryErr }] = await Promise.all([
      supabase.from('hr_indents').select('*').order('id', { ascending: true }),
      supabase.from('hr_enquiries').select('*').order('id', { ascending: false }),
    ]);

    if (indentErr) throw indentErr;
    if (enquiryErr) throw enquiryErr;

    const indentRecruitmentCount = {};
    (enquiries || []).forEach((enq) => {
      if (enq.indent_number && enq.status) {
        indentRecruitmentCount[enq.indent_number] = (indentRecruitmentCount[enq.indent_number] || 0) + 1;
      }
    });

    const pendingTasks = (indents || [])
      .filter((row) => row.status === 'NeedMore' && !row.actual_2)
      .map((row) => ({
        id: row.created_at,
        indentNo: row.indent_number,
        post: row.post,
        department: row.department,
        gender: row.gender,
        prefer: row.prefer,
        numberOfPost: row.number_of_post,
        competitionDate: row.completion_date,
        socialSite: row.social_site,
        status: row.status,
        plannedDate: row.created_at,
        actual: row.actual_2,
        experience: row.experience,
      }))
      .filter((task) => {
        const requiredPosts = parseInt(task.numberOfPost, 10) || 1;
        const completed = indentRecruitmentCount[task.indentNo] || 0;
        return completed < requiredPosts;
      });

    setIndentData(pendingTasks);

    const processedEnquiryData = (enquiries || []).map((row) => ({
      id: row.created_at,
      indentNo: row.indent_number || '',
      candidateEnquiryNo: row.candidate_enquiry_no || '',
      applyingForPost: row.applying_for_post || '',
      department: row.department || '',
      candidateName: row.candidate_name || '',
      candidateDOB: '',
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
    }));

    setEnquiryData(processedEnquiryData);
    return;
  } catch (err) {
    console.error('Error fetching data from Supabase:', err);
    setError(err.message);
    toast.error('Failed to fetch data');
    return;
  } finally {
    setLoading(false);
    setTableLoading(false);
  }
};

const _legacyFetchAllData = async () => {
  setLoading(true);
  setTableLoading(true);
  setError(null);
  
  try {
    // Fetch INDENT data
    const indentResponse = await fetch(
      'local-sheet://exec?sheet=INDENT&action=fetch'
    );
    
    if (!indentResponse.ok) {
      throw new Error(`HTTP error! status: ${indentResponse.status}`);
    }
    
    const indentResult = await indentResponse.json();
    
    if (indentResult.success && indentResult.data && indentResult.data.length >= 7) {
      const headers = indentResult.data[5].map(h => h.trim());
      const dataFromRow7 = indentResult.data.slice(6);
      
      const getIndex = (headerName) => headers.findIndex(h => h === headerName);
      
      const processedData = dataFromRow7
        .filter(row => {
          const status = row[getIndex('Status')];
          const planned2 = row[getIndex('Planned 2')];
          const actual2 = row[getIndex('Actual 2')];
          
          return status === 'NeedMore' && 
                 (!actual2 || actual2 === '');
        })
        .map(row => ({
          id: row[getIndex('Timestamp')],
          indentNo: row[getIndex('Indent Number')],
          post: row[getIndex('Post')],
          department: row[getIndex('Department')],
          gender: row[getIndex('Gender')],
          prefer: row[getIndex('Prefer')],
          numberOfPost: row[getIndex('Number Of Posts')],
          competitionDate: row[getIndex('Completion Date')],
          socialSite: row[getIndex('Social Site')],
          status: row[getIndex('Status')],
          plannedDate: row[getIndex('Planned 2')],
          actual: row[getIndex('Actual 2')],
          experience: row[getIndex('Experience')],
        }));
      
      // Fetch ENQUIRY data to check for completed recruitments
      const enquiryResponse = await fetch(
        'local-sheet://exec?sheet=ENQUIRY&action=fetch'
      );
      
      if (!enquiryResponse.ok) {
        throw new Error(`HTTP error! status: ${enquiryResponse.status}`);
      }
      
      const enquiryResult = await enquiryResponse.json();
      
      if (enquiryResult.success && enquiryResult.data && enquiryResult.data.length > 0) {
        // First row contains headers (row 6 in your sheet)
        const headers = enquiryResult.data[5].map(h => h ? h.trim() : '');
        const enquiryRows = enquiryResult.data.slice(6);
        
        const getEnquiryIndex = (headerName) => headers.findIndex(h => h === headerName);
        
        // Count completed recruitments per indent number
        const indentRecruitmentCount = {};
        
        enquiryRows.forEach(row => {
          if (row[getEnquiryIndex('Timestamp')]) { // Filter out empty rows
            const indentNo = row[getEnquiryIndex('Indent Number')];
            const statusColumn = 27; // Column AB (index 27 as columns start from 0)
            const statusValue = row[statusColumn]; // Column AB value
            
            if (indentNo && statusValue) {
              if (!indentRecruitmentCount[indentNo]) {
                indentRecruitmentCount[indentNo] = 0;
              }
              indentRecruitmentCount[indentNo]++;
            }
          }
        });
        
        // Filter out indent items where recruitment is complete
        const pendingTasks = processedData.filter(task => {
          if (task.actual) return false;
          
          const indentNo = task.indentNo;
          const requiredPosts = parseInt(task.numberOfPost) || 1;
          const completedRecruitments = indentRecruitmentCount[indentNo] || 0;
          
          // Show in pending only if not all required posts are filled
          return completedRecruitments < requiredPosts;
        });
        
        setIndentData(pendingTasks);
      } else {
        setIndentData(processedData.filter(task => !task.actual));
      }

      // Process ENQUIRY data for history tab
      if (enquiryResult.success && enquiryResult.data && enquiryResult.data.length > 0) {
        // First row contains headers (row 6 in your sheet)
        const headers = enquiryResult.data[5].map(h => h ? h.trim() : '');
        const enquiryRows = enquiryResult.data.slice(6);
        
        const getEnquiryIndex = (headerName) => headers.findIndex(h => h === headerName);
        
        const processedEnquiryData = enquiryRows
          .filter(row => row[getEnquiryIndex('Timestamp')]) // Filter out empty rows
          .map(row => ({
            id: row[getEnquiryIndex('Timestamp')],
            indentNo: row[getEnquiryIndex('Indent Number')],
            candidateEnquiryNo: row[getEnquiryIndex('Candidate Enquiry Number')],
            applyingForPost: row[getEnquiryIndex('Applying For the Post')],
            department: row[getEnquiryIndex('Department')],
            candidateName: row[getEnquiryIndex('Candidate Name')],
            candidateDOB: row[getEnquiryIndex('DCB')], // DCB appears to be DOB in your sheet
            candidatePhone: row[getEnquiryIndex('Candidate Phone Number')],
            candidateEmail: row[getEnquiryIndex('Candidate Email')],
            previousCompany: row[getEnquiryIndex('Previous Company Name')],
            jobExperience: row[getEnquiryIndex('Job Experience')] || '',
            lastSalary: row[getEnquiryIndex('Last Salary')] || '',
            previousPosition: row[getEnquiryIndex('Previous Position')] || '',
            reasonForLeaving: row[getEnquiryIndex('Reason For Leaving')] || '',
            maritalStatus: row[getEnquiryIndex('Marital Status')] || '',
            lastEmployerMobile: row[getEnquiryIndex('Last Employer Mobile')] || '',
            candidatePhoto: row[getEnquiryIndex('Candidate Photo')] || '',
            candidateResume: row[19] || '',
            referenceBy: row[getEnquiryIndex('Reference By')] || '',
            presentAddress: row[getEnquiryIndex('Present Address')] || '',
            aadharNo: row[getEnquiryIndex('Aadhar No')] || ''
          }));
        
         setEnquiryData(processedEnquiryData);
      }
      
    } else {
      throw new Error(indentResult.error || 'Not enough rows in INDENT sheet data');
    }
    
  } catch (error) {
    console.error('Error fetching data:', error);
    setError(error.message);
    toast.error('Failed to fetch data');
  } finally {
    setLoading(false);
    setTableLoading(false);
  }
};

   const generateNextAAPIndentNumber = () => {
    // Extract all indent numbers from both indentData and enquiryData
    const allIndentNumbers = [
      ...indentData.map(item => item.indentNo),
      ...enquiryData.map(item => item.indentNo)
    ].filter(Boolean); // Remove empty/null values

    // Find the highest AAP number
    let maxAAPNumber = 0;
    
    allIndentNumbers.forEach(indentNo => {
      const match = indentNo.match(/^AAP-(\d+)$/i);
      if (match && match[1]) {
        const num = parseInt(match[1], 10);
        if (num > maxAAPNumber) {
          maxAAPNumber = num;
        }
      }
    });

    // Return the next AAP number
    const nextNumber = maxAAPNumber + 1;
    return `AAP-${String(nextNumber).padStart(2, '0')}`;
  };

  // Generate candidate number based on existing enquiries
  const generateCandidateNumber = () => {
    if (enquiryData.length === 0) {
      return 'ENQ-01';
    }
    
    // Find the highest existing candidate number
    const lastNumber = enquiryData.reduce((max, enquiry) => {
      if (!enquiry.candidateEnquiryNo) return max;
      
      const match = enquiry.candidateEnquiryNo.match(/ENQ-(\d+)/i);
      if (match && match[1]) {
        const num = parseInt(match[1], 10);
        return num > max ? num : max;
      }
      return max;
    }, 0);
    
    const nextNumber = lastNumber + 1;
    return `ENQ-${String(nextNumber).padStart(2, '0')}`;
  };

  // Convert file to base64
  const fileToBase64 = (file) => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result);
      reader.onerror = error => reject(error);
    });
  };

  // Upload file to Google Drive
  const uploadFileToGoogleDrive = async (file, type) => {
    try {
      const base64Data = await fileToBase64(file);
      
      const response = await fetch(
        'local-sheet://exec',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            action: 'uploadFile',
            base64Data: base64Data,
            fileName: `${generatedCandidateNo}_${type}_${file.name}`,
            mimeType: file.type,
            folderId: GOOGLE_DRIVE_FOLDER_ID
          }),
        }
      );

      const result = await response.json();
      
      if (result.success) {
        return result.fileUrl;
      } else {
        throw new Error(result.error || 'File upload failed');
      }
    } catch (error) {
      console.error('Error uploading file:', error);
      throw error;
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  const historyData = enquiryData;

 const handleEnquiryClick = (item = null) => {
    let indentNo = '';
    let isNewAAP = false;
    
    if (item) {
      setSelectedItem(item);
      indentNo = item.indentNo;
    } else {
      // Generate a new AAP indent number for new enquiries
      indentNo = generateNextAAPIndentNumber();
      isNewAAP = true;
      
      // Create a default empty item for new enquiry
      setSelectedItem({
        indentNo: indentNo,
        post: '',
        gender: '',
        prefer: '',
        numberOfPost: '',
        competitionDate: '',
        socialSite: '',
        status: 'NeedMore',
        plannedDate: '',
        actual: '',
        experience: ''
      });
    }

    
    const candidateNo = generateCandidateNumber();
    setGeneratedCandidateNo(candidateNo);
    setFormData({
      candidateName: '',
      candidateDOB: '',
      candidatePhone: '',
      candidateEmail: '',
      previousCompany: '',
      jobExperience: '',
      department: item ? item.department : '',
      lastSalary: '',
      previousPosition: '',
      reasonForLeaving: '',
      maritalStatus: '',
      lastEmployerMobile: '',
      candidatePhoto: null,
      candidateResume: null,
      referenceBy: '',
      presentAddress: '',
      aadharNo: '',
      status: 'NeedMore'
    });
    setShowModal(true);
  };

  const formatDOB = (dateString) => {
    if (!dateString) return '';
    
    const date = new Date(dateString);
    if (isNaN(date.getTime())) {
      return dateString; // Return as-is if not a valid date
    }
    
    const day = date.getDate();
    const month = date.toLocaleString('default', { month: 'long' });
    const year = date.getFullYear().toString().slice(-2);
    
    return `${day}-${month}-${year}`;
  };

const handleSubmit = async (e) => {
  e.preventDefault();
  setSubmitting(true);

  try {
    const indentNo = selectedItem ? selectedItem.indentNo : generateNextAAPIndentNumber();
    const candidateNo = generatedCandidateNo || generateCandidateNumber();

    const { error: insertError } = await supabase.from('hr_enquiries').insert([
      {
        indent_number: indentNo,
        candidate_enquiry_no: candidateNo,
        candidate_name: formData.candidateName,
        candidate_phone: formData.candidatePhone,
        candidate_email: formData.candidateEmail || null,
        applying_for_post: selectedItem ? selectedItem.post : formData.previousPosition || null,
        department: selectedItem ? selectedItem.department : formData.department || null,
        previous_company: formData.previousCompany || null,
        job_experience: formData.jobExperience || null,
        marital_status: formData.maritalStatus || null,
        aadhar_no: formData.aadharNo || null,
        current_address: formData.presentAddress || null,
        candidate_photo: null,
        candidate_resume: null,
        status: formData.status || 'Complete',
      },
    ]);

    if (insertError) throw insertError;

    if (selectedItem?.indentNo) {
      await supabase
        .from('hr_indents')
        .update({ status: 'Complete', actual_2: new Date().toISOString() })
        .eq('indent_number', selectedItem.indentNo);
      toast.success('Enquiry submitted and INDENT marked as Complete!');
    } else {
      toast.success('Enquiry submitted successfully!');
    }

    setShowModal(false);
    fetchAllData();
  } catch (error) {
    console.error('Submission error:', error);
    toast.error(`Error: ${error.message}`);
  } finally {
    setSubmitting(false);
    setUploadingPhoto(false);
    setUploadingResume(false);
  }
};

const _legacyHandleSubmit = async (e) => {
  e.preventDefault();
  setSubmitting(true);

  try {
    let photoUrl = '';
    let resumeUrl = '';

    // Upload photo if exists
    if (formData.candidatePhoto) {
      setUploadingPhoto(true);
      photoUrl = await uploadFileToGoogleDrive(formData.candidatePhoto, 'photo');
      setUploadingPhoto(false);
      toast.success('Photo uploaded successfully!');
    }

    // Upload resume if exists
    if (formData.candidateResume) {
      setUploadingResume(true);
      resumeUrl = await uploadFileToGoogleDrive(formData.candidateResume, 'resume');
      setUploadingResume(false);
      toast.success('Resume uploaded successfully!');
    }

    const now = new Date();
    const formattedTimestamp = `${now.getDate()}/${now.getMonth() + 1}/${now.getFullYear()} ${now.getHours()}:${now.getMinutes()}:${now.getSeconds()}`;

const rowData = [
  formattedTimestamp,                           // Column A: Timestamp
  selectedItem.indentNo,                        // Column B: Indent Number
  generatedCandidateNo,                         // Column C: Candidate Enquiry Number
  selectedItem.post,                            // Column D: Applying For the Post
  formData.candidateName,                       // Column E: Candidate Name
  formatDOB(formData.candidateDOB),            // Column F: DCB (DOB)
  formData.candidatePhone,                      // Column G: Candidate Phone Number
  formData.candidateEmail,                      // Column H: Candidate Email
  formData.previousCompany || '',               // Column I: Previous Company Name
  formData.jobExperience || '',                 // Column J: Job Experience
  formData.department || '',                    // Column K: Department (FIXED)
  formData.previousPosition || '',              // Column L: Previous Position
  '',              // Column M: Reason For Leaving
  formData.maritalStatus || '',                 // Column N: Marital Status
  '',            // Column O: Last Employer Mobile
  photoUrl,                                     // Column P: Candidate Photo (URL)
  '',                   // Column Q: Reference By
  formData.presentAddress || '',                // Column R: Present Address
  formData.aadharNo || '',                      // Column S: Aadhar No
  resumeUrl,                                    // Column T: Candidate Resume (URL)
];

    console.log('Submitting to ENQUIRY sheet:', rowData);

    // Submit to ENQUIRY sheet
    const enquiryResponse = await fetch(
      'local-sheet://exec',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          sheetName: 'ENQUIRY',
          action: 'insert',
          rowData: JSON.stringify(rowData)
        }),
      }
    );

    const enquiryResult = await enquiryResponse.json();
    console.log('ENQUIRY response:', enquiryResult);

    if (!enquiryResult.success) {
      throw new Error(enquiryResult.error || 'ENQUIRY submission failed');
    }

    // Only update INDENT sheet if status is Complete
    if (formData.status === 'Complete') {
      console.log('Updating INDENT sheet for status Complete');
      
      // Fetch INDENT data
      const indentFetchResponse = await fetch(
        'local-sheet://exec?sheet=INDENT&action=fetch'
      );
      
      const indentData = await indentFetchResponse.json();
      console.log('INDENT data fetched:', indentData);

      if (!indentData.success) {
        throw new Error('Failed to fetch INDENT data: ' + (indentData.error || 'Unknown error'));
      }

      // Find the row index
      let rowIndex = -1;
      for (let i = 1; i < indentData.data.length; i++) {
        if (indentData.data[i][1] === selectedItem.indentNo) {
          rowIndex = i + 1; // Spreadsheet rows start at 1
          break;
        }
      }

      if (rowIndex === -1) {
        console.warn(`Indent ${selectedItem.indentNo} not found in INDENT sheet; skipping INDENT status update.`);
      } else {

      console.log('Found row index:', rowIndex);

      // Get headers
      const headers = indentData.data[5];
      console.log('Headers:', headers);

      // Find column indices
      const getColumnIndex = (columnName) => {
        return headers.findIndex(h => h && h.toString().trim() === columnName);
      };

      const statusIndex = getColumnIndex('Status');
      const actual2Index = getColumnIndex('Actual 2');

      console.log('Status column index:', statusIndex);
      console.log('Actual 2 column index:', actual2Index);

      // Update Status column
      if (statusIndex !== -1) {
        console.log('Updating Status column...');
        const statusResponse = await fetch(
          'local-sheet://exec',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
              sheetName: 'INDENT',
              action: 'updateCell',
              rowIndex: rowIndex.toString(),
              columnIndex: (statusIndex + 1).toString(), // Convert to string
              value: 'Complete'
            }),
          }
        );

        const statusResult = await statusResponse.json();
        console.log('Status update result:', statusResult);

        if (!statusResult.success) {
          console.error('Status update failed:', statusResult.error);
        }
      }

      // Update Actual 2 column
      if (actual2Index !== -1) {
        console.log('Updating Actual 2 column...');
        const actual2Response = await fetch(
          'local-sheet://exec',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
              sheetName: 'INDENT',
              action: 'updateCell',
              rowIndex: rowIndex.toString(),
              columnIndex: (actual2Index + 1).toString(), // Convert to string
              value: formattedTimestamp
            }),
          }
        );

        const actual2Result = await actual2Response.json();
        console.log('Actual 2 update result:', actual2Result);

        if (!actual2Result.success) {
          console.error('Actual 2 update failed:', actual2Result.error);
        }
      }
      }
      
      toast.success('Enquiry submitted and INDENT marked as Complete!');
    } else {
      toast.success('Enquiry submitted successfully!');
    }

    setShowModal(false);
    fetchAllData();

  } catch (error) {
    console.error('Submission error:', error);
    toast.error(`Error: ${error.message}`);
  } finally {
    setSubmitting(false);
    setUploadingPhoto(false);
    setUploadingResume(false);
  }
};

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const handleFileChange = (e, field) => {
    const file = e.target.files[0];
    if (file) {
      // Validate file size (max 10MB)
      if (file.size > 10 * 1024 * 1024) {
        toast.error('File size must be less than 10MB');
        return;
      }

      setFormData(prev => ({
        ...prev,
        [field]: file
      }));
    }
  };

  const filteredPendingData = indentData.filter(item => {
    const matchesSearch = item.post?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         item.indentNo?.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  const filteredHistoryData = historyData.filter(item => {
    const matchesSearch = item.candidateName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         item.candidateEnquiryNo?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         item.indentNo?.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });


  return (
    <div className="space-y-3">
      {/* Unified Page Header + Inline Tabs + Search + CTA */}
      <div className="bg-white rounded-xl border border-[#E8DFD3] shadow-xs overflow-hidden">
        <div className="p-3 sm:p-3.5 border-b border-[#E8DFD3] bg-[#FAF8F5] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2.5">
            <h1 className="font-serif text-lg sm:text-xl font-bold text-[#431021]">Find Enquiry</h1>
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

          <div className="flex flex-col xs:flex-row items-stretch xs:items-center gap-2 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-64">
              <Search
                size={15}
                className="absolute left-3 top-1/2 transform -translate-y-1/2 text-stone-400"
              />
              <input
                type="text"
                placeholder="Search indent, name, post..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-[#DECDB8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5B172E]/20 text-stone-700"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <button
              type="button"
              onClick={() => setShowQrModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[#5B172E] bg-[#FAF5EE] hover:bg-[#F3ECE2] border border-[#DECDB8] rounded-xl text-xs font-bold shrink-0 cursor-pointer transition-colors"
              title="Public Enquiry QR Code"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>QR Code</span>
            </button>
            <button
              type="button"
              onClick={() => handleEnquiryClick()}
              className="px-3.5 py-1.5 text-white bg-[#5B172E] hover:bg-[#431021] rounded-xl text-xs font-bold shrink-0 cursor-pointer shadow-xs transition-colors"
            >
              + New Enquiry
            </button>
          </div>
        </div>

        {/* Tab Content */}
        <div className="p-2.5 sm:p-3.5">
          {activeTab === "pending" && (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200 ">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium  text-gray-500 uppercase tracking-wider">
                      Action
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium  text-gray-500 uppercase tracking-wider">
                      Indent No.
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium  text-gray-500 uppercase tracking-wider">
                      Post
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium  text-gray-500 uppercase tracking-wider">
                      Department
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium  text-gray-500 uppercase tracking-wider">
                      Gender
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium  text-gray-500 uppercase tracking-wider">
                      Prefer
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium  text-gray-500 uppercase tracking-wider">
                      Number Of Post
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium  text-gray-500 uppercase tracking-wider">
                      Competition Date
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {tableLoading ? (
                    <tr>
                      <td colSpan="7" className="px-6 py-6 text-center">
                        <div className="flex justify-center flex-col items-center">
                          <div className="w-6 h-6 border-4 border-indigo-500 border-dashed rounded-full animate-spin mb-2"></div>
                          <span className="text-gray-600 text-sm">
                            Loading pending enquiries...
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredPendingData.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="px-6 py-6 text-center">
                        <p className="text-gray-500">
                          No pending enquiries found.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredPendingData.map((item) => (
                      <tr key={item.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <button
                            onClick={() => handleEnquiryClick(item)}
                            className="px-3 py-1 text-white bg-indigo-700 rounded-md hover:bg-opacity-90 text-sm"
                          >
                            Enquiry
                          </button>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.indentNo}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.post}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.department}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.gender}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.prefer || "-"} {item.experience}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.numberOfPost}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.competitionDate
                            ? new Date(
                                item.competitionDate
                              ).toLocaleDateString()
                            : "-"}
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
                      Indent No.
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Enquiry No.
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Post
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
                      Experience
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Previous Company
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Marital Status
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Present Address
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                      Aadhar No.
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
                      <td colSpan="14" className="px-6 py-6 text-center">
                        <div className="flex justify-center flex-col items-center">
                          <div className="w-6 h-6 border-4 border-indigo-500 border-dashed rounded-full animate-spin mb-2"></div>
                          <span className="text-gray-600 text-sm">
                            Loading enquiry history...
                          </span>
                        </div>
                      </td>
                    </tr>
                  ) : filteredHistoryData.length === 0 ? (
                    <tr>
                      <td colSpan="14" className="px-6 py-6 text-center">
                        <p className="text-gray-500">
                          No enquiry history found.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    filteredHistoryData.map((item) => (
                      <tr key={item.id} className="hover:bg-gray-50">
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
                          {item.jobExperience}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.previousCompany || "-"}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.maritalStatus || "-"}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 max-w-xs truncate">
                          {item.presentAddress || "-"}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                          {item.aadharNo || "-"}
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
        </div>
      </div>

      {/* Public QR Code Modal */}
      {showQrModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-[70] p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm overflow-hidden border border-[#E8DFD3]">
            <div className="flex justify-between items-center px-4 py-3 border-b border-[#E8DFD3] bg-[#FAF6F0]">
              <h3 className="font-serif text-base font-bold text-[#431021]">Public Enquiry QR Code</h3>
              <button
                type="button"
                onClick={() => setShowQrModal(false)}
                className="p-1.5 rounded-lg text-stone-500 hover:text-[#5B172E] hover:bg-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="p-6 flex flex-col items-center text-center space-y-4">
              <div className="p-3 bg-white rounded-2xl border border-[#E8DFD3] shadow-xs">
                <img
                  src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(`${window.location.origin}/public/enquiry`)}`}
                  alt="Candidate Enquiry QR Code"
                  className="w-52 h-52"
                />
              </div>
              <p className="text-xs text-stone-600">
                Candidates can scan this QR code to fill the enquiry form directly without logging in.
              </p>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(`${window.location.origin}/public/enquiry`);
                  toast.success('Public enquiry link copied!');
                }}
                className="w-full inline-flex items-center justify-center gap-2 py-2 px-4 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-bold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Public Link</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {showModal && selectedItem && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-[70] p-2.5 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90dvh] flex flex-col overflow-hidden border border-[#E8DFD3]">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E8DFD3] bg-[#FAF6F0] shrink-0">
              <div className="min-w-0">
                <h3 className="font-serif text-base sm:text-lg font-bold text-[#431021] leading-tight truncate">
                  Candidate Enquiry Form
                </h3>
                <p className="text-[11px] text-[#9B783E] font-semibold">
                  Indent: {selectedItem.indentNo || 'New'} • {generatedCandidateNo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-stone-500 hover:text-[#5B172E] hover:bg-white cursor-pointer shrink-0"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-3.5 sm:p-5 space-y-4 overflow-y-auto flex-1">
              {/* Self-Registration QR Card */}
              {(() => {
                const publicUrl = `${window.location.origin}/public/enquiry?indent=${encodeURIComponent(selectedItem.indentNo || '')}&post=${encodeURIComponent(formData.applyingForPost || '')}&dept=${encodeURIComponent(formData.department || '')}`;
                const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(publicUrl)}`;
                return (
                  <div className="p-4 rounded-2xl bg-[#FAF6F0] border border-[#E8DFD3] flex flex-col sm:flex-row items-center gap-4">
                    <div className="p-2 bg-white rounded-xl border border-[#DECDB8] shadow-2xs shrink-0">
                      <img src={qrSrc} alt="Enquiry QR" className="w-24 h-24 sm:w-28 sm:h-28" />
                    </div>
                    <div className="flex-1 min-w-0 text-center sm:text-left space-y-1.5">
                      <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#5B172E]/10 text-[#5B172E] border border-[#5B172E]/20">
                        New: Self-Registration
                      </span>
                      <h4 className="text-sm font-bold text-[#431021]">Let Candidates Fill Out Their Form</h4>
                      <p className="text-xs text-stone-600 leading-relaxed">
                        Instead of typing candidate details manually, ask them to scan this QR code on their phone. They can fill out their details directly.
                      </p>
                      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1.5">
                        <a
                          href={publicUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-bold transition-colors"
                        >
                          <span>Open Page</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(publicUrl);
                            toast.success('Public enquiry link copied!');
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#FAF5EE] hover:bg-[#F3ECE2] text-[#5B172E] border border-[#DECDB8] text-xs font-bold cursor-pointer transition-colors"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy Link</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const res = await fetch(qrSrc);
                              const blob = await res.blob();
                              const blobUrl = URL.createObjectURL(blob);
                              const a = document.createElement('a');
                              a.href = blobUrl;
                              a.download = `enquiry-qr-${selectedItem.indentNo || 'form'}.png`;
                              document.body.appendChild(a);
                              a.click();
                              a.remove();
                              URL.revokeObjectURL(blobUrl);
                            } catch {
                              window.open(qrSrc, '_blank');
                            }
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-[#FAF5EE] text-stone-700 border border-[#DECDB8] text-xs font-bold cursor-pointer transition-colors"
                        >
                          <span>Download QR</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">
                    Indent No.
                  </label>
                  <input
                    type="text"
                    value={selectedItem.indentNo}
                    disabled
                    className="w-full border border-gray-300 border-opacity-30 rounded-md px-3 py-2 bg-white bg-opacity-5 text-gray-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">
                    Candidate Enquiry No.
                  </label>
                  <input
                    type="text"
                    value={generatedCandidateNo}
                    disabled
                    className="w-full border border-gray-300 border-opacity-30 rounded-md px-3 py-2 bg-white bg-opacity-5 text-gray-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">
                    Applying For Post
                  </label>
                  <input
                    type="text"
                    value={selectedItem.post}
                    onChange={(e) => {
                      setSelectedItem((prev) => ({
                        ...prev,
                        post: e.target.value,
                      }));
                    }}
                    className="w-full border border-gray-300 border-opacity-30 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white bg-white bg-opacity-10 text-gray-500"
                  />
                </div>
                <div>
  <label className="block text-sm font-medium text-gray-500 mb-1">
    Department
  </label>
  <input
    type="text"
    name="department"
    value={formData.department}
    onChange={handleInputChange}
    className="w-full border border-gray-300 border-opacity-30 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white bg-white bg-opacity-10 text-gray-500"
  />
</div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">
                    Candidate Name *
                  </label>
                  <input
                    type="text"
                    name="candidateName"
                    value={formData.candidateName}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 border-opacity-30 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white bg-white bg-opacity-10 text-gray-500 placeholder-white placeholder-opacity-60"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">
                    Candidate DOB
                  </label>
                  <input
                    type="date"
                    name="candidateDOB"
                    value={formData.candidateDOB}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 border-opacity-30 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white bg-white bg-opacity-10 text-gray-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">
                    Candidate Phone *
                  </label>
                  <input
                    type="tel"
                    name="candidatePhone"
                    value={formData.candidatePhone}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 border-opacity-30 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white bg-white bg-opacity-10 text-gray-500 placeholder-white placeholder-opacity-60"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">
                    Candidate Email
                  </label>
                  <input
                    type="email"
                    name="candidateEmail"
                    value={formData.candidateEmail}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 border-opacity-30 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white bg-white bg-opacity-10 text-gray-500 placeholder-white placeholder-opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">
                    Previous Company
                  </label>
                  <input
                    type="text"
                    name="previousCompany"
                    value={formData.previousCompany}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 border-opacity-30 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white bg-white bg-opacity-10 text-gray-500 placeholder-white placeholder-opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">
                    Job Experience
                  </label>
                  <input
                    type="text"
                    name="jobExperience"
                    value={formData.jobExperience}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 border-opacity-30 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white bg-white bg-opacity-10 text-gray-500 placeholder-white placeholder-opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">
                    Previous Position
                  </label>
                  <input
                    type="text"
                    name="previousPosition"
                    value={formData.previousPosition}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 border-opacity-30 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white bg-white bg-opacity-10 text-gray-500 placeholder-white placeholder-opacity-60"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">
                    Marital Status
                  </label>
                  <select
                    name="maritalStatus"
                    value={formData.maritalStatus}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 border-opacity-30 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white bg-white bg-opacity-10 text-gray-500"
                  >
                    <option value="">Select Status</option>
                    <option value="Single">Single</option>
                    <option value="Married">Married</option>
                    <option value="Divorced">Divorced</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">
                    Aadhar No.*
                  </label>
                  <input
                    type="text"
                    name="aadharNo"
                    value={formData.aadharNo}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 border-opacity-30 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white bg-white bg-opacity-10 text-gray-500 placeholder-white placeholder-opacity-60"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-500 mb-1">
                  Current Address
                </label>
                <textarea
                  name="presentAddress"
                  value={formData.presentAddress}
                  onChange={handleInputChange}
                  rows={3}
                  className="w-full border border-gray-300 border-opacity-30 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white bg-white bg-opacity-10 text-gray-500 placeholder-white placeholder-opacity-60"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">
                    Candidate Photo
                  </label>
                  <div className="flex items-center space-x-2">
                    <input
                      type="file"
                      accept="image/*,.pdf,.doc,.docx"
                      onChange={(e) => handleFileChange(e, "candidatePhoto")}
                      className="hidden"
                      id="photo-upload"
                    />
                    <label
                      htmlFor="photo-upload"
                      className="flex items-center px-4 py-2 border border-gray-300 border-opacity-30 rounded-md cursor-pointer hover:bg-white hover:bg-opacity-10 text-gray-500"
                    >
                      <Upload size={16} className="mr-2" />
                      {uploadingPhoto ? "Uploading..." : "Upload File"}
                    </label>
                    {formData.candidatePhoto && !uploadingPhoto && (
                      <span className="text-sm text-gray-500 opacity-80">
                        {formData.candidatePhoto.name}
                      </span>
                    )}
                    {uploadingPhoto && (
                      <div className="flex items-center">
                        <div className="w-4 h-4 border-2 border-indigo-500 border-dashed rounded-full animate-spin mr-2"></div>
                        <span className="text-sm text-gray-500">
                          Uploading photo...
                        </span>
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    Max 10MB. Supports: JPG, JPEG, PNG, PDF, DOC, DOCX
                  </p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">
                    Candidate Resume
                  </label>
                  <div className="flex items-center space-x-2">
                    <input
                      type="file"
                      accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                      onChange={(e) => handleFileChange(e, "candidateResume")}
                      className="hidden"
                      id="resume-upload"
                    />
                    <label
                      htmlFor="resume-upload"
                      className="flex items-center px-4 py-2 border border-gray-300 border-opacity-30 rounded-md cursor-pointer hover:bg-white hover:bg-opacity-10 text-gray-500"
                    >
                      <Upload size={16} className="mr-2" />
                      {uploadingResume ? "Uploading..." : "Upload File"}
                    </label>
                    {formData.candidateResume && !uploadingResume && (
                      <span className="text-sm text-gray-500 opacity-80">
                        {formData.candidateResume.name}
                      </span>
                    )}
                    {uploadingResume && (
                      <div className="flex items-center">
                        <div className="w-4 h-4 border-2 border-indigo-500 border-dashed rounded-full animate-spin mr-2"></div>
                        <span className="text-sm text-gray-500">
                          Uploading resume...
                        </span>
                      </div>
                    )}
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    Max 10MB. Supports: PDF, DOC, DOCX, JPG, JPEG, PNG
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-500 mb-1">
                    Status *
                  </label>
                  <select
                    name="status"
                    value={formData.status}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 border-opacity-30 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-white bg-white bg-opacity-10 text-gray-500"
                    required
                  >
                    <option value="NeedMore">Need More </option>
                    <option value="Complete">Complete</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-gray-300 border-opacity-30 rounded-md text-gray-500 hover:bg-white hover:bg-opacity-10"
                  disabled={submitting || uploadingPhoto || uploadingResume}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-white bg-indigo-700 rounded-md hover:bg-opacity-90 flex items-center justify-center"
                  disabled={submitting || uploadingPhoto || uploadingResume}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" />
                      Submitting...
                    </>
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

export default FindEnquiry;