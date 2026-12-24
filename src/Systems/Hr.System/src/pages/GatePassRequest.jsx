import React, { useState, useEffect } from 'react';
import { Search, X, Plus, ImageIcon } from 'lucide-react';
import toast from 'react-hot-toast';

const GatePassRequest = () => {
  const [searchTerm, setSearchTerm] = useState('');
  const [pendingPasses, setPendingPasses] = useState([]);
  const [approvedPasses, setApprovedPasses] = useState([]);
  const [rejectedPasses, setRejectedPasses] = useState([]);
  const [loading, setLoading] = useState(false);
  const [tableLoading, setTableLoading] = useState(false);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('pending');
  const [showModal, setShowModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [employees, setEmployees] = useState([]);
  const [hodNames, setHodNames] = useState([]);
  const employeeId = localStorage.getItem("employeeId");
  const rawUser = localStorage.getItem("user");
  const user = rawUser ? JSON.parse(rawUser) : {};
  const currentUserName = user.Name || '';
  const [canSubmitRequest, setCanSubmitRequest] = useState(true);
  const [monthlyRequestCount, setMonthlyRequestCount] = useState(0);

 const [formData, setFormData] = useState({
    employeeId: employeeId || '',
    employeeName: currentUserName,
    department: '',
    visitPlace: '',
    visitReason: '',
    departureTime: '',
    arrivalTime: '',
    hodName: '',
    whatsappNumber: '', // Start with empty string
    gatePassImage: null
  });

const SCRIPT_URL = "local-sheet://exec";

  useEffect(() => {
    if (currentUserName) {
      fetchGatePassData();
      fetchEmployees();
      fetchHodNames();
    }
  }, [currentUserName]);

  const checkSubmissionLimit = () => {
    const today = new Date().toDateString();
    const lastSubmissionDate = localStorage.getItem('lastGatePassSubmission');
    
    // Check if user already submitted today
    if (lastSubmissionDate === today) {
      setCanSubmitRequest(false);
    } else {
      setCanSubmitRequest(true);
    }
    
    // Check monthly limit (count requests from current month)
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();
    
    const allPasses = [...pendingPasses, ...approvedPasses, ...rejectedPasses];
    const monthlyRequests = allPasses.filter(pass => {
      if (pass.departureTime) {
        const passDate = new Date(pass.departureTime);
        return passDate.getMonth() === currentMonth && passDate.getFullYear() === currentYear;
      }
      return false;
    });
    
    setMonthlyRequestCount(monthlyRequests.length);
  };

const fetchEmployees = async () => {
  try {
    const response = await fetch(`${SCRIPT_URL}?sheet=JOINING&action=fetch`);
    const result = await response.json();
    
    if (result.success) {
      if (result.data && result.data.length > 1) {
        const employeeData = result.data.slice(1)
          .map(row => ({
            id: row[1] || '', // Employee ID from Column B
            name: row[2] || '', // Name from Column C
            department: row[20] || '', // Department from Column U
            whatsappNumber: row[11] || '' // WhatsApp from Column L
          }))
          .filter(emp => emp.id && emp.name && 
                    emp.name.toLowerCase() === currentUserName.toLowerCase());
        
        setEmployees(employeeData);
        
        // If current user is found in JOINING sheet, prefill the form
        if (employeeData.length > 0) {
          const userData = employeeData[0];
          setFormData(prev => ({
            ...prev,
            employeeId: userData.id,
            employeeName: userData.name,
            department: userData.department,
            whatsappNumber: userData.whatsappNumber // Prefill but allow editing
          }));
        }
      } else {
        setEmployees([]);
      }
    } else {
      toast.error('Failed to load employee data');
    }
  } catch (error) {
    console.error('Error fetching employee data:', error);
    toast.error(`Failed to load employee data: ${error.message}`);
  }
};

const fetchHodNames = async () => {
  try {
    const response = await fetch(`${SCRIPT_URL}?sheet=Master&action=fetch`);
    const result = await response.json();

    if (result.success) {
      if (result.data && result.data.length > 0) {
        const hodNames = result.data
          .slice(1)
          .map(row => row[0])
          .filter(name => name);
        setHodNames(hodNames);
      } else {
        setHodNames(['Deepak', 'Vikas', 'Dharam', 'Pratap', 'Aubhav']);
      }
    } else {
      toast.error('Failed to load HOD data');
      setHodNames(['Deepak', 'Vikas', 'Dharam', 'Pratap', 'Aubhav']);
    }
  } catch (error) {
    console.error('Error fetching HOD data:', error);
    toast.error(`Failed to load HOD data: ${error.message}`);
    setHodNames(['Deepak', 'Vikas', 'Dharam', 'Pratap', 'Aubhav']);
  }
};


 const fetchGatePassData = async () => {
    setLoading(true);
    setTableLoading(true);
    setError(null);

    try {
      const response = await fetch(`${SCRIPT_URL}?sheet=Gate%20Pass&action=fetch`);
      const result = await response.json();
      
      if (result.success) {
        if (result.data && result.data.length > 1) {
          const gatePassData = result.data.slice(1).map(row => ({
            timestamp: row[0] || '', // Column A (Timestamp)
            serialNo: row[1] || '', // Column B (Serial No)
            employeeId: row[2] || '', // Column C (Employee ID)
            employeeName: row[3] || '', // Column D (Name)
            department: row[4] || '', // Column E (Department)
            visitPlace: row[5] || '', // Column F (Place and Reason)
            visitReason: row[5] || '', // Column F (combined with place)
            departureTime: row[6] || '', // Column G (Departure Time)
            arrivalTime: row[7] || '', // Column H (Arrival Time)
            hodName: row[8] || '', // Column I (HOD Name)
            whatsappNumber: row[9] || '', // Column J (WhatsApp)
            gatePassImage: row[10] || '', // Column K (Image)
            status: row[11] || 'pending' // Column L (Status)
          }));

          // Filter passes to show only the current user's data using case-insensitive comparison
          const userPendingPasses = gatePassData.filter(
            pass => pass.status === 'pending' && 
            pass.employeeName.toLowerCase() === currentUserName.toLowerCase()
          );
          const userApprovedPasses = gatePassData.filter(
            pass => pass.status === 'approved' && 
            pass.employeeName.toLowerCase() === currentUserName.toLowerCase()
          );
          const userRejectedPasses = gatePassData.filter(
            pass => pass.status === 'rejected' && 
            pass.employeeName.toLowerCase() === currentUserName.toLowerCase()
          );

          setPendingPasses(userPendingPasses);
          setApprovedPasses(userApprovedPasses);
          setRejectedPasses(userRejectedPasses);
          
          // Check if user has already submitted a request today
          checkTodaySubmission(gatePassData);
          // Check monthly limit
          checkMonthlyLimit(gatePassData);
        } else {
          setPendingPasses([]);
          setApprovedPasses([]);
          setRejectedPasses([]);
          setCanSubmitRequest(true);
          setMonthlyRequestCount(0);
        }
      } else {
        toast.error('Failed to load gate pass data');
      }
    } catch (error) {
      console.error('Error fetching gate pass data:', error);
      setError(error.message);
      toast.error(`Failed to load gate pass data: ${error.message}`);
    } finally {
      setLoading(false);
      setTableLoading(false);
    }
  };

  const checkTodaySubmission = (allPasses) => {
    const today = new Date().toDateString();
    const userPassesToday = allPasses.filter(pass => {
      if (pass.departureTime) {
        try {
          // Parse the date from the sheet format (dd/mm/yy hh:mm:ss)
          const [datePart, timePart] = pass.departureTime.split(' ');
          const [day, month, year] = datePart.split('/');
          // Convert 2-digit year to 4-digit
          const fullYear = parseInt(year) + 2000;
          const passDate = new Date(fullYear, parseInt(month) - 1, parseInt(day));
          
          return passDate.toDateString() === today && 
                 pass.employeeName.toLowerCase() === currentUserName.toLowerCase();
        } catch (e) {
          console.error('Error parsing date:', e);
          return false;
        }
      }
      return false;
    });
    
    setCanSubmitRequest(userPassesToday.length === 0);
  };

  const checkMonthlyLimit = (allPasses) => {
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();
    
    const userMonthlyRequests = allPasses.filter(pass => {
      if (pass.departureTime) {
        try {
          // Parse the date from the sheet format (dd/mm/yy hh:mm:ss)
          const [datePart, timePart] = pass.departureTime.split(' ');
          const [day, month, year] = datePart.split('/');
          // Convert 2-digit year to 4-digit
          const fullYear = parseInt(year) + 2000;
          const passDate = new Date(fullYear, parseInt(month) - 1, parseInt(day));
          
          return passDate.getMonth() === currentMonth && 
                 passDate.getFullYear() === currentYear &&
                 pass.employeeName.toLowerCase() === currentUserName.toLowerCase();
        } catch (e) {
          console.error('Error parsing date:', e);
          return false;
        }
      }
      return false;
    });
    
    setMonthlyRequestCount(userMonthlyRequests.length);
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    
    if (name === 'gatePassImage') {
      setFormData(prev => ({
        ...prev,
        [name]: e.target.files[0]
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        [name]: value
      }));
    }
  };

const getNextSerialNo = (allPasses) => {
  if (allPasses.length === 0) {
    return '1';
  }
  
  const serialNumbers = allPasses
    .map(pass => {
      try {
        // Serial number is in Column B (index 1)
        return parseInt(pass[1] || '0');
      } catch (e) {
        return 0;
      }
    })
    .filter(num => !isNaN(num))
    .sort((a, b) => b - a);
  
  return serialNumbers.length > 0 ? (serialNumbers[0] + 1).toString() : '1';
};

  const uploadImageToDrive = async (file) => {
    try {
      const base64Data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(file);
        reader.onload = () => resolve(reader.result);
        reader.onerror = error => reject(error);
      });

      const response = await fetch(SCRIPT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          action: 'uploadFile',
          base64Data: base64Data,
          fileName: file.name,
          mimeType: file.type,
          folderId: '1AWeKCYD_hy_9pxT17zoLp-tNgSla9gBi'
        })
      });
      
      const result = await response.json();
      
      if (result.success) {
        return result.fileUrl;
      } else {
        throw new Error(result.error || 'Failed to upload image');
      }
    } catch (error) {
      console.error('Image upload error:', error);
      throw error;
    }
  };

const handleSubmit = async (e) => {
  e.preventDefault();

  // Check monthly limit
  if (monthlyRequestCount >= 3) {
    toast.error('You have reached the monthly limit of 3 gate pass requests');
    return;
  }

  if (!formData.visitPlace || !formData.visitReason || 
      !formData.departureTime || !formData.arrivalTime || !formData.hodName) {
    toast.error('Please fill all required fields');
    return;
  }

  try {
    setSubmitting(true);
    
    // Fetch latest data to get accurate serial number and check for today's submissions
    const response = await fetch(`${SCRIPT_URL}?sheet=Gate%20Pass&action=fetch`);
    const result = await response.json();
    
    if (!result.success) {
      toast.error('Failed to verify request. Please try again.');
      return;
    }
    
    const allPasses = result.data && result.data.length > 1 ? result.data.slice(1) : [];
    
    // Check if user has already submitted today
    const today = new Date().toDateString();
    const userPassesToday = allPasses.filter(pass => {
      if (pass[6]) { // Column G: Departure Time (index 6)
        try {
          const [datePart, timePart] = pass[6].split(' ');
          const [day, month, year] = datePart.split('/');
          const fullYear = parseInt(year) + 2000;
          const passDate = new Date(fullYear, parseInt(month) - 1, parseInt(day));
          
          return passDate.toDateString() === today && 
                 pass[3] && pass[3].toLowerCase() === currentUserName.toLowerCase(); // Column D: Name (index 3)
        } catch (e) {
          return false;
        }
      }
      return false;
    });
    
    if (userPassesToday.length > 0) {
      toast.error('You have already submitted a gate pass request today');
      setCanSubmitRequest(false);
      return;
    }
    
    let imageUrl = '';
    if (formData.gatePassImage) {
      imageUrl = await uploadImageToDrive(formData.gatePassImage);
    }
    
    const formatDateForSheet = (dateTimeString) => {
      const date = new Date(dateTimeString);
      const day = String(date.getDate()).padStart(2, '0');
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const year = String(date.getFullYear()).slice(-2);
      const hours = String(date.getHours()).padStart(2, '0');
      const minutes = String(date.getMinutes()).padStart(2, '0');
      const seconds = String(date.getSeconds()).padStart(2, '0');
      
      return `${day}/${month}/${year} ${hours}:${minutes}:${seconds}`;
    };
    
    const formattedDepartureTime = formatDateForSheet(formData.departureTime);
    const formattedArrivalTime = formatDateForSheet(formData.arrivalTime);
    
    // Get the next serial number from all passes
    const serialNo = getNextSerialNo(allPasses);
    const timestamp = new Date().toISOString();
    const placeAndReason = `${formData.visitPlace} - ${formData.visitReason}`;
    
    const rowData = [
      timestamp,                    // Column A: Timestamp
      serialNo,                     // Column B: Serial No (auto-incremented)
      formData.employeeId,          // Column C: Employee ID
      formData.employeeName,        // Column D: Name of Employee
      formData.department,          // Column E: Department
      placeAndReason,               // Column F: Place and Reason to visit
      formattedDepartureTime,       // Column G: Departure From Plant (formatted)
      formattedArrivalTime,         // Column H: Arrival at Plant (formatted)
      formData.hodName,             // Column I: HOD Name
      formData.whatsappNumber,      // Column J: Employee Whatsapp Number
      imageUrl,                     // Column K: Image of Employee gate pass (uploaded URL)
      'pending'                     // Column L: Status
    ];

    const insertResponse = await fetch(SCRIPT_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        action: 'insert',
        sheetName: 'Gate Pass',
        rowData: JSON.stringify(rowData)
      })
    });

    const insertResult = await insertResponse.json();
    
    if (insertResult.success) {
      // Update monthly count and disable today's submission
      setMonthlyRequestCount(prev => prev + 1);
      setCanSubmitRequest(false);
      
      toast.success('Gate Pass Request submitted successfully!');
      setFormData(prev => ({
        ...prev,
        visitPlace: '',
        visitReason: '',
        departureTime: '',
        arrivalTime: '',
        hodName: '',
        gatePassImage: null
      }));
      setShowModal(false);
      fetchGatePassData(); // Refresh the data
    } else {
      toast.error('Failed to submit gate pass request');
    }
  } catch (error) {
    console.error('Submit error:', error);
    toast.error('Something went wrong!');
  } finally {
    setSubmitting(false);
  }
};

  const formatDateTime = (dateTimeString) => {
    if (!dateTimeString) return '-';
    return dateTimeString;
  };

  const filteredPendingPasses = pendingPasses.filter(item => {
    const matchesSearch = item.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         item.employeeId?.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  const filteredApprovedPasses = approvedPasses.filter(item => {
    const matchesSearch = item.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         item.employeeId?.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  const filteredRejectedPasses = rejectedPasses.filter(item => {
    const matchesSearch = item.employeeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         item.employeeId?.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesSearch;
  });

  const renderPendingPassesTable = () => (
    <table className="min-w-full divide-y divide-white">
      <thead className="bg-gray-100">
        <tr>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Employee ID</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Employee Name</th>
          {/* <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Department</th> */}
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Place and reason to visit</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Departure From Plant</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Arrival at Plant</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">HOD Name</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Whatsapp No</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Gate Pass Image</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-white">
        {filteredPendingPasses.length > 0 ? (
          filteredPendingPasses.map((item, index) => (
            <tr key={index} className="hover:bg-white">
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.employeeId}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.employeeName}</td>
              {/* <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.department}</td> */}
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                <div>
                  <div className="font-medium">{item.visitPlace}</div>
                </div>
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{formatDateTime(item.departureTime)}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{formatDateTime(item.arrivalTime)}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.hodName}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.whatsappNumber}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.gatePassImage ? (<a href={item.gatePassImage} target='_blank' rel='noopener noreferrer'><ImageIcon size={20} /></a>):("-")}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-yellow-100 text-yellow-800">
                  Pending
                </span>
              </td>
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan="8" className="px-6 py-6 text-center">
              <p className="text-gray-500">No pending gate pass requests found.</p>
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );

  const renderApprovedPassesTable = () => (
    <table className="min-w-full divide-y divide-white">
      <thead className="bg-gray-100">
        <tr>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Employee ID</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Employee Name</th>
          {/* <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Department</th> */}
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Place and reason to visit</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Departure From Plant</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Arrival at Plant</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">HOD Name</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Whatsapp No</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Gate Pass Image</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-white">
        {filteredApprovedPasses.length > 0 ? (
          filteredApprovedPasses.map((item, index) => (
            <tr key={index} className="hover:bg-white">
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.employeeId}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.employeeName}</td>
              {/* <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.department}</td> */}
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                <div>
                  <div className="font-medium">{item.visitPlace}</div>
                </div>
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{formatDateTime(item.departureTime)}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{formatDateTime(item.arrivalTime)}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.hodName}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.whatsappNumber}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.gatePassImage ? (<a href={item.gatePassImage} target='_blank' rel='noopener noreferrer'><ImageIcon size={20} /></a>):("-")}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-green-100 text-green-800">
                  Approved
                </span>
              </td>
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan="8" className="px-6 py-6 text-center">
              <p className="text-gray-500">No approved gate pass requests found.</p>
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );

  const renderRejectedPassesTable = () => (
    <table className="min-w-full divide-y divide-white">
      <thead className="bg-gray-100">
        <tr>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Employee ID</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Employee Name</th>
          {/* <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Department</th> */}
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Place and reason to visit</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Departure From Plant</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Arrival at Plant</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">HOD Name</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Whatsapp No</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Gate Pass Image</th>
          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-white">
        {filteredRejectedPasses.length > 0 ? (
          filteredRejectedPasses.map((item, index) => (
            <tr key={index} className="hover:bg-white">
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.employeeId}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.employeeName}</td>
              {/* <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.department}</td> */}
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                <div>
                  <div className="font-medium">{item.visitPlace}</div>
                </div>
              </td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{formatDateTime(item.departureTime)}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{formatDateTime(item.arrivalTime)}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.hodName}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.whatsappNumber}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{item.gatePassImage ? (<a href={item.gatePassImage} target='_blank' rel='noopener noreferrer'><ImageIcon size={20} /></a>):("-")}</td>
              <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                <span className="px-2 inline-flex text-xs leading-5 font-semibold rounded-full bg-red-100 text-red-800">
                  Rejected
                </span>
              </td>
            </tr>
          ))
        ) : (
          <tr>
            <td colSpan="8" className="px-6 py-6 text-center">
              <p className="text-gray-500">No rejected gate pass requests found.</p>
            </td>
          </tr>
        )}
      </tbody>
    </table>
  );

  const renderTable = () => {
    switch (activeTab) {
      case 'pending':
        return renderPendingPassesTable();
      case 'approved':
        return renderApprovedPassesTable();
      case 'rejected':
        return renderRejectedPassesTable();
      default:
        return renderPendingPassesTable();
    }
  };

return (
    <div className="space-y-3">
      <div className="bg-white rounded-xl border border-[#E8DFD3] shadow-xs overflow-hidden">
        <div className="p-3 sm:p-3.5 border-b border-[#E8DFD3] bg-[#FAF8F5] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center justify-between sm:justify-start gap-2.5">
            <h1 className="font-serif text-lg sm:text-xl font-bold text-[#431021]">My Gate Pass Requests</h1>
            <div className="inline-flex bg-white p-1 rounded-xl border border-[#E8DFD3] overflow-x-auto no-scrollbar max-w-full">
              <button
                type="button"
                onClick={() => setActiveTab("pending")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  activeTab === "pending"
                    ? "bg-[#5B172E] text-white shadow-xs"
                    : "text-stone-600 hover:text-[#431021]"
                }`}
              >
                Pending ({pendingPasses.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("approved")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  activeTab === "approved"
                    ? "bg-[#5B172E] text-white shadow-xs"
                    : "text-stone-600 hover:text-[#431021]"
                }`}
              >
                Approved ({approvedPasses.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("rejected")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                  activeTab === "rejected"
                    ? "bg-[#5B172E] text-white shadow-xs"
                    : "text-stone-600 hover:text-[#431021]"
                }`}
              >
                Rejected ({rejectedPasses.length})
              </button>
            </div>
          </div>

          <div className="flex flex-col xs:flex-row items-stretch xs:items-center gap-2 w-full lg:w-auto">
            <div className="relative flex-1 lg:w-56">
              <Search size={15} className="absolute left-3 top-1/2 transform -translate-y-1/2 text-stone-400" />
              <input
                type="text"
                placeholder="Search requests..."
                className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-[#DECDB8] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#5B172E]/20 text-stone-700"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <button
              type="button"
              onClick={() => setShowModal(true)}
              disabled={!canSubmitRequest || monthlyRequestCount >= 3}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-xl shadow-xs text-xs font-bold text-white bg-[#5B172E] hover:bg-[#431021] disabled:opacity-50 disabled:cursor-not-allowed shrink-0 cursor-pointer transition-colors"
            >
              <Plus size={14} />
              <span>New Request</span>
              {monthlyRequestCount >= 3 && <span className="text-[10px]">(Limit reached)</span>}
              {!canSubmitRequest && monthlyRequestCount < 3 && <span className="text-[10px]">(Today done)</span>}
            </button>
          </div>
        </div>

        <div className="p-2.5 sm:p-3.5">
          <div className="overflow-x-auto">
            {tableLoading ? (
              <div className="px-6 py-6 text-center">
                <div className="flex justify-center flex-col items-center">
                  <div className="w-6 h-6 border-4 border-indigo-500 border-dashed rounded-full animate-spin mb-2"></div>
                  <span className="text-gray-600 text-sm">
                    {loading
                      ? "Processing request..."
                      : "Loading gate pass data..."}
                  </span>
                </div>
              </div>
            ) : error ? (
              <div className="px-6 py-6 text-center">
                <p className="text-red-500">Error: {error}</p>
                <button
                  onClick={fetchGatePassData}
                  className="mt-2 px-4 py-2 bg-indigo-600 text-white rounded-md hover:bg-indigo-700"
                >
                  Retry
                </button>
              </div>
            ) : (
              renderTable()
            )}
          </div>
        </div>
      </div>

      {/* Modal for new gate pass request */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs flex items-center justify-center z-[70] p-2.5 sm:p-4">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden border border-[#E8DFD3]">
            <div className="flex justify-between items-center px-4 py-3 border-b border-[#E8DFD3] bg-[#FAF6F0] shrink-0">
              <h3 className="font-serif text-base sm:text-lg font-bold text-[#431021]">New Gate Pass Request</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg text-stone-500 hover:text-[#5B172E] hover:bg-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-3.5 sm:p-5 space-y-3.5 overflow-y-auto flex-1">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Name of Employee
                </label>
                <input
                  type="text"
                  name="employeeName"
                  value={formData.employeeName}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 bg-gray-100 focus:outline-none"
                  readOnly
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Employee ID
                </label>
                <input
                  type="text"
                  name="employeeId"
                  value={formData.employeeId}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 bg-gray-100 focus:outline-none"
                  readOnly
                />
              </div>

              {/* <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Department
                </label>
                <input
                  type="text"
                  name="department"
                  value={formData.department}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 bg-gray-100 focus:outline-none"
                  readOnly
                />
              </div> */}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Place to visit *
                </label>
                <input
                  type="text"
                  name="visitPlace"
                  value={formData.visitPlace}
                  onChange={handleInputChange}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Enter place to visit"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Reason to visit *
                </label>
                <textarea
                  name="visitReason"
                  value={formData.visitReason}
                  onChange={handleInputChange}
                  rows={2}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Please provide reason for visit..."
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Departure From Plant *
                  </label>
                  <input
                    type="datetime-local"
                    name="departureTime"
                    value={formData.departureTime}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Arrival at Plant
                  </label>
                  <input
                    type="datetime-local"
                    name="arrivalTime"
                    value={formData.arrivalTime}
                    onChange={handleInputChange}
                    className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  HOD Name *
                </label>
                <select
                  name="hodName"
                  value={formData.hodName}
                  onChange={handleInputChange}
                  className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  required
                >
                  <option value="">Select HOD</option>
                  {hodNames.map((hod, index) => (
                    <option key={index} value={hod}>
                      {hod}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  WhatsApp Number
                </label>
                <input
                  type="tel"
                  name="whatsappNumber"
                  value={formData.whatsappNumber}
                  onChange={handleInputChange} // Allow manual editing
                  className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder="Enter WhatsApp number"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Gate Pass Image (Optional)
                </label>
                <input
                  type="file"
                  name="gatePassImage"
                  onChange={handleInputChange}
                  accept="image/*"
                  className="w-full border border-gray-300 rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>

              {monthlyRequestCount >= 3 && (
                <div className="bg-red-50 border border-red-200 rounded-md p-3">
                  <p className="text-red-600 text-sm">
                    You have reached the monthly limit of 3 gate pass requests.
                  </p>
                </div>
              )}

              <div className="flex justify-end space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || monthlyRequestCount >= 3}
                  className="px-4 py-2 bg-indigo-600 text-white rounded-md text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {submitting ? "Submitting..." : "Submit Request"}
                  {monthlyRequestCount >= 3 && " (Limit reached)"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default GatePassRequest;