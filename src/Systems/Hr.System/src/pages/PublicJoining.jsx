import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Send, UserCheck, Briefcase, User, Building2 } from 'lucide-react';
import supabase from '../../../../core/config/supabaseClient';

export default function PublicJoining() {
  const [searchParams] = useSearchParams();

  useEffect(() => {
    document.documentElement.classList.remove('dark');
    document.documentElement.setAttribute('data-theme', 'light');
    document.documentElement.style.colorScheme = 'light';
  }, []);
  const [formData, setFormData] = useState({
    enquiryNo: searchParams.get('enquiry') || '',
    nameAsPerAadhar: '',
    fatherName: '',
    dateOfJoining: '',
    designation: searchParams.get('post') || '',
    department: searchParams.get('dept') || '',
    mobileNo: '',
    familyMobileNo: '',
    email: '',
    currentAddress: '',
    aadharNo: '',
    panNo: '',
    bankAccountNo: '',
    ifscCode: '',
    bankName: '',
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
    if (!formData.nameAsPerAadhar.trim() || !formData.mobileNo.trim() || !formData.aadharNo.trim()) {
      setError('Please fill all required fields (*).');
      return;
    }

    try {
      setSubmitting(true);
      const joiningId = `SKA-${Date.now().toString().slice(-4)}`;
      const { error: insertErr } = await supabase.from('hr_joinings').insert([
        {
          ska_joining_id: joiningId,
          candidate_enquiry_no: formData.enquiryNo || null,
          name_as_per_aadhar: formData.nameAsPerAadhar.trim(),
          father_name: formData.fatherName.trim() || null,
          date_of_joining: formData.dateOfJoining || null,
          designation: formData.designation.trim() || null,
          department: formData.department.trim() || null,
          mobile_no: formData.mobileNo.trim(),
          family_mobile_no: formData.familyMobileNo.trim() || null,
          email: formData.email.trim() || null,
          current_address: formData.currentAddress.trim() || null,
          aadhar_no: formData.aadharNo.trim(),
          pan_no: formData.panNo.trim() || null,
          bank_account_no: formData.bankAccountNo.trim() || null,
          ifsc_code: formData.ifscCode.trim() || null,
          bank_name: formData.bankName.trim() || null,
          status: 'Active',
        },
      ]);

      if (insertErr) throw insertErr;
      setSubmitted(true);
    } catch (err) {
      setError(err.message || 'Failed to submit joining form. Please try again.');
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
          <h2 className="font-serif text-2xl font-bold text-[#431021]">Joining Form Submitted!</h2>
          <p className="text-sm text-stone-600 leading-relaxed">
            Welcome to Sainy Couture, <span className="font-semibold text-[#431021]">{formData.nameAsPerAadhar}</span>. Your joining details have been recorded.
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
        <div className="bg-gradient-to-r from-[#431021] via-[#5B172E] to-[#721D3A] text-white px-6 py-5 flex items-center justify-between gap-4 border-b border-[#C5A059]/30">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-white/10 border border-[#C5A059]/50 flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5 text-[#C5A059]" />
            </div>
            <div>
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#C5A059] block">
                Sainy Couture • HR Onboarding
              </span>
              <h1 className="font-serif text-xl sm:text-2xl font-bold tracking-tight">
                Employee Joining Form
              </h1>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-8 space-y-6">
          {error && (
            <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
              {error}
            </div>
          )}

          {/* Section 1: Personal Information */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2 border-b border-[#E8DFD3] pb-2">
              <User className="w-4 h-4 text-[#9B783E]" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#431021]">1. Personal Information</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className={labelClass}>Full Name (As per Aadhar) *</label>
                <input type="text" name="nameAsPerAadhar" value={formData.nameAsPerAadhar} onChange={handleChange} required className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Father's Name</label>
                <input type="text" name="fatherName" value={formData.fatherName} onChange={handleChange} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Mobile No. *</label>
                <input type="tel" name="mobileNo" value={formData.mobileNo} onChange={handleChange} required className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Family Mobile No.</label>
                <input type="tel" name="familyMobileNo" value={formData.familyMobileNo} onChange={handleChange} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Email Address</label>
                <input type="email" name="email" value={formData.email} onChange={handleChange} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Aadhar No. *</label>
                <input type="text" name="aadharNo" value={formData.aadharNo} onChange={handleChange} required className={inputClass} />
              </div>
            </div>
            <div>
              <label className={labelClass}>Current Address</label>
              <textarea name="currentAddress" value={formData.currentAddress} onChange={handleChange} rows={2} className={inputClass} />
            </div>
          </div>

          {/* Section 2: Employment Details */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2 border-b border-[#E8DFD3] pb-2">
              <Briefcase className="w-4 h-4 text-[#9B783E]" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#431021]">2. Employment Details</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <div>
                <label className={labelClass}>Date of Joining</label>
                <input type="date" name="dateOfJoining" value={formData.dateOfJoining} onChange={handleChange} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Designation</label>
                <input type="text" name="designation" value={formData.designation} onChange={handleChange} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Department</label>
                <input type="text" name="department" value={formData.department} onChange={handleChange} className={inputClass} />
              </div>
            </div>
          </div>

          {/* Section 3: Bank & KYC */}
          <div className="space-y-3.5">
            <div className="flex items-center gap-2 border-b border-[#E8DFD3] pb-2">
              <Building2 className="w-4 h-4 text-[#9B783E]" />
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#431021]">3. Bank &amp; KYC Details</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className={labelClass}>PAN No.</label>
                <input type="text" name="panNo" value={formData.panNo} onChange={handleChange} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Bank Account No.</label>
                <input type="text" name="bankAccountNo" value={formData.bankAccountNo} onChange={handleChange} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>IFSC Code</label>
                <input type="text" name="ifscCode" value={formData.ifscCode} onChange={handleChange} className={inputClass} />
              </div>
              <div>
                <label className={labelClass}>Bank Name</label>
                <input type="text" name="bankName" value={formData.bankName} onChange={handleChange} className={inputClass} />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-[#5B172E] hover:bg-[#431021] text-white font-bold text-sm shadow-md transition-all cursor-pointer disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? 'Submitting...' : 'Submit Joining Form'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
