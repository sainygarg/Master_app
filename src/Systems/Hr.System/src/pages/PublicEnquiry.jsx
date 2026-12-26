import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Send, UserCheck, Briefcase, User, MapPin } from 'lucide-react';
import supabase from '../../../../core/config/supabaseClient';

export default function PublicEnquiry() {
  const [searchParams] = useSearchParams();

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.style.colorScheme = 'light';
  }, []);
  const indentParam = searchParams.get('indent') || '';
  const postParam = searchParams.get('post') || '';
  const deptParam = searchParams.get('dept') || '';

  const [formData, setFormData] = useState({
    indentNo: indentParam,
    applyingForPost: postParam,
    department: deptParam,
    candidateName: '',
    candidateDOB: '',
    candidatePhone: '',
    candidateEmail: '',
    maritalStatus: '',
    aadharNo: '',
    presentAddress: '',
    previousCompany: '',
    previousPosition: '',
    jobExperience: '',
    lastSalary: '',
    reasonForLeaving: '',
    lastEmployerMobile: '',
    referenceBy: '',
  });

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!formData.candidateName.trim() || !formData.candidatePhone.trim() || !formData.aadharNo.trim()) {
      setError('Please fill all required fields (*).');
      return;
    }

    try {
      setSubmitting(true);
      const enquiryNo = `ENQ-${Date.now().toString().slice(-5)}`;
      const { error: insertErr } = await supabase.from('hr_enquiries').insert([
        {
          indent_number: formData.indentNo || null,
          candidate_enquiry_no: enquiryNo,
          applying_for_post: formData.applyingForPost || null,
          department: formData.department || null,
          candidate_name: formData.candidateName.trim(),
          candidate_phone: formData.candidatePhone.trim(),
          candidate_email: formData.candidateEmail.trim() || null,
          previous_company: formData.previousCompany.trim() || null,
          job_experience: formData.jobExperience.trim() || null,
          marital_status: formData.maritalStatus || null,
          current_address: formData.presentAddress.trim() || null,
          aadhar_no: formData.aadharNo.trim(),
          status: 'Pending',
        },
      ]);

      if (insertErr) throw insertErr;
      setSubmitted(true);
    } catch (err) {
      setError(err.message || 'Failed to submit enquiry. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className="min-h-screen bg-[#FAF6F0] flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-[#E8DFD3] shadow-xl p-8 max-w-md w-full text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-emerald-50 border border-emerald-200 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8 text-emerald-600" />
          </div>
          <h2 className="font-serif text-2xl font-bold text-[#431021]">Application Submitted!</h2>
          <p className="text-sm text-stone-600 leading-relaxed">
            Thank you, <span className="font-semibold text-[#431021]">{formData.candidateName}</span>. Our HR team has received your enquiry and will contact you shortly.
          </p>
        </div>
      </div>
    );
  }

  const inputClass =
    'w-full border border-[#DECDB8] rounded-xl px-3.5 py-2.5 text-sm bg-white text-stone-800 placeholder:text-stone-400 focus:outline-none focus:ring-2 focus:ring-[#5B172E]/20 focus:border-[#5B172E] transition-all';
  const labelClass = 'block text-xs font-semibold text-stone-700 mb-1.5';

  return (
    <div className="min-h-screen bg-gradient-to-b from-[#FAF6F0] to-[#F3ECE2] py-8 px-3 sm:px-6">
      <div className="max-w-5xl mx-auto bg-white rounded-3xl border border-[#E8DFD3] shadow-xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#431021] via-[#5B172E] to-[#721D3A] text-white px-6 py-5 flex items-center justify-between gap-4 border-b border-[#C5A059]/30">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-white/10 border border-[#C5A059]/50 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5 text-[#C5A059]" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#C5A059] block">
                Sainy Couture • HR Recruitment
              </span>
              <h1 className="font-serif text-xl sm:text-2xl font-bold tracking-tight">
                Candidate Enquiry Form
              </h1>
            </div>
          </div>
          {formData.indentNo && (
            <span className="hidden sm:inline-flex px-3 py-1 rounded-full text-xs font-bold bg-white/10 border border-[#C5A059]/40 text-[#FAF6F0]">
              Indent: {formData.indentNo}
            </span>
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-8 space-y-6">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Section 1: Position Details */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2 border-b border-[#E8DFD3] pb-2">
              <Briefcase className="w-4 h-4 text-[#9B783E]" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#431021]">
                1. Position Details
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className={labelClass}>Indent No.</label>
                <input type="text" name="indentNo" value={formData.indentNo} onChange={handleChange} placeholder="e.g. AAP-01" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Applying For Post</label>
                <input type="text" name="applyingForPost" value={formData.applyingForPost} onChange={handleChange} placeholder="e.g. Tailor / Designer" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Department</label>
                <input type="text" name="department" value={formData.department} onChange={handleChange} placeholder="e.g. Production" className={inputClass} />
              </div>
            </div>
          </div>

          {/* Section 2: Personal Information */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2 border-b border-[#E8DFD3] pb-2">
              <User className="w-4 h-4 text-[#9B783E]" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#431021]">
                2. Personal Information
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className={labelClass}>Candidate Name *</label>
                <input type="text" name="candidateName" value={formData.candidateName} onChange={handleChange} placeholder="Full Name" required className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Date of Birth</label>
                <input type="date" name="candidateDOB" value={formData.candidateDOB} onChange={handleChange} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Phone Number *</label>
                <input type="tel" name="candidatePhone" value={formData.candidatePhone} onChange={handleChange} placeholder="10-digit mobile" required className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Email Address</label>
                <input type="email" name="candidateEmail" value={formData.candidateEmail} onChange={handleChange} placeholder="email@example.com" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Marital Status</label>
                <select name="maritalStatus" value={formData.maritalStatus} onChange={handleChange} className={inputClass}>
                  <option value="">Select Status</option>
                  <option value="Single">Single</option>
                  <option value="Married">Married</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Aadhar No. *</label>
                <input type="text" name="aadharNo" value={formData.aadharNo} onChange={handleChange} placeholder="12-digit Aadhar" required className={inputClass} />
              </div>
            </div>
            <div>
              <label className={labelClass}>Present Address</label>
              <textarea name="presentAddress" value={formData.presentAddress} onChange={handleChange} rows={2} placeholder="House No., Street, City, State" className={inputClass} />
            </div>
          </div>

          {/* Section 3: Experience & Background */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2 border-b border-[#E8DFD3] pb-2">
              <MapPin className="w-4 h-4 text-[#9B783E]" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#431021]">
                3. Experience &amp; Background
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className={labelClass}>Previous Company</label>
                <input type="text" name="previousCompany" value={formData.previousCompany} onChange={handleChange} placeholder="Company Name" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Previous Position</label>
                <input type="text" name="previousPosition" value={formData.previousPosition} onChange={handleChange} placeholder="Role / Designation" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Job Experience</label>
                <input type="text" name="jobExperience" value={formData.jobExperience} onChange={handleChange} placeholder="e.g. 2 years" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Last Salary</label>
                <input type="text" name="lastSalary" value={formData.lastSalary} onChange={handleChange} placeholder="e.g. ₹25,000/month" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Last Employer Mobile</label>
                <input type="tel" name="lastEmployerMobile" value={formData.lastEmployerMobile} onChange={handleChange} placeholder="Contact number" className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Reference By</label>
                <input type="text" name="referenceBy" value={formData.referenceBy} onChange={handleChange} placeholder="Name (if any)" className={inputClass} />
              </div>
            </div>
            <div>
              <label className={labelClass}>Reason For Leaving</label>
              <input type="text" name="reasonForLeaving" value={formData.reasonForLeaving} onChange={handleChange} placeholder="Brief reason" className={inputClass} />
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="w-full flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white font-bold text-sm shadow-md transition-all cursor-pointer disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
              <span>{submitting ? 'Submitting Application...' : 'Submit Enquiry'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
