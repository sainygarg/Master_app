import React, { useEffect, useState } from 'react';
import supabase from '../../../core/config/supabaseClient';
import {
  UserCheck,
  CheckCircle2,
  Clock,
  RotateCcw,
  Building2,
  Search,
  ArrowRight,
  ShieldCheck,
  Check,
  X,
  Phone,
  MapPin,
  FileText,
  DollarSign
} from 'lucide-react';
import { fetchVendorStageIndents as fetchIndents, groupIndentsByNumber, updateVendorSelection } from '../services/purchaseService';
import { fetchMasters, getCachedMasters } from '../../order-to-delivery/utils/masterDirectoryService';
import { useUnifiedAuth } from '../../../core/auth/UnifiedAuthContext';
import { useToastAlert } from '../../../core/context/ToastAlertContext';
import { canModify, isApexAdmin } from '../../order-to-delivery/utils/userAuthService';

export default function Vendor() {
  const { user } = useUnifiedAuth();
  const { showToast } = useToastAlert();
  const canEdit = isApexAdmin(user) || canModify(user, '/purchase/vendor-selection');

  const [indents, setIndents] = useState([]);
  const [historyIndents, setHistoryIndents] = useState([]);
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'history'
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Setting Vendors List
  const [vendorList, setVendorList] = useState(() => getCachedMasters('vendor') || []);

  // Update Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedIndent, setSelectedIndent] = useState(null);

  // Single Vendor Form State (for Regular indents)
  const [selectedVendorId, setSelectedVendorId] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [contactPerson, setContactPerson] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [gstNo, setGstNo] = useState('');
  const [rate, setRate] = useState('');
  const [itemRates, setItemRates] = useState({});
  const [deliveryDate, setDeliveryDate] = useState('');
  const [paymentTerm, setPaymentTerm] = useState('');
  const [paymentTermCustom, setPaymentTermCustom] = useState('');
  const [remarks, setRemarks] = useState('');

  // Three-Party Form State (for Three Party indents: 3 vertical columns)
  const initialThreeVendors = [
    { vendorId: '', vendorName: '', contactPerson: '', phone: '', address: '', gstNo: '', rate: '', deliveryDate: '', paymentTerm: '', paymentTermCustom: '', remarks: '' },
    { vendorId: '', vendorName: '', contactPerson: '', phone: '', address: '', gstNo: '', rate: '', deliveryDate: '', paymentTerm: '', paymentTermCustom: '', remarks: '' },
    { vendorId: '', vendorName: '', contactPerson: '', phone: '', address: '', gstNo: '', rate: '', deliveryDate: '', paymentTerm: '', paymentTermCustom: '', remarks: '' }
  ];
  const [threeVendors, setThreeVendors] = useState(initialThreeVendors);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [allIndents, allVendors] = await Promise.all([
        fetchIndents(),
        fetchMasters('vendor')
      ]);

      if (Array.isArray(allVendors)) {
        setVendorList(allVendors);
      }

      // Pending Tab: Indents currently in Stage 3 needing vendor selection
      const pendingForVendor = groupIndentsByNumber(
        (allIndents || []).filter(
          (i) => i.currentStage === 'vendor_selection' || (i.status === 'Approved' && !i.vendorName && i.currentStage !== 'approval' && i.currentStage !== 'three_party' && i.currentStage !== 'po')
        )
      );
      setIndents(pendingForVendor);

      // History Tab: Indents where vendor selection was completed (moved to three_party or po or beyond)
      const processedVendor = groupIndentsByNumber(
        (allIndents || []).filter(
          (i) => (i.currentStage === 'three_party' || i.currentStage === 'po' || i.vendorSelectedAt || (i.vendorName && i.currentStage !== 'vendor_selection' && i.currentStage !== 'approval'))
        )
      );
      setHistoryIndents(processedVendor);
    } catch (e) {
      console.error('Error loading vendor selection data:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openUpdateModal = (indent) => {
    setSelectedIndent(indent);
    const isThreeParty = (indent.vendorType || '').toLowerCase().includes('party');

    // Populate Single Vendor Form State
    setSelectedVendorId(indent.vendorId || '');
    setVendorName(indent.vendorName || '');
    setContactPerson(indent.vendorContactPerson || '');
    setPhone(indent.vendorPhone || '');
    setAddress(indent.vendorAddress || '');
    setGstNo(indent.vendorGst || '');
    const currentRate = indent.rate !== null && indent.rate !== undefined
      ? String(indent.rate)
      : (indent.quotationRate !== null && indent.quotationRate !== undefined ? String(indent.quotationRate) : '');
    setRate(currentRate);
    setDeliveryDate(indent.deliveryDate || '');
    setPaymentTerm(indent.paymentTerm || '');
    setPaymentTermCustom(indent.paymentTermCustom || '');
    setRemarks(indent.vendorSelectionRemarks || '');

    // Populate Three Party Form State
    if (isThreeParty && Array.isArray(indent.threePartyQuotations) && indent.threePartyQuotations.length === 3) {
      setThreeVendors(indent.threePartyQuotations.map((tv) => ({
        vendorId: tv.vendorId || '',
        vendorName: tv.vendorName || '',
        contactPerson: tv.contactPerson || '',
        phone: tv.phone || '',
        address: tv.address || '',
        gstNo: tv.gstNo || '',
        rate: tv.rate !== null && tv.rate !== undefined ? String(tv.rate) : (tv.quotationRate ? String(tv.quotationRate) : ''),
        deliveryDate: tv.deliveryDate || '',
        paymentTerm: tv.paymentTerm || '',
        paymentTermCustom: tv.paymentTermCustom || '',
        remarks: tv.remarks || ''
      })));
    } else {
      setThreeVendors([
        {
          vendorId: indent.vendorId || '',
          vendorName: indent.vendorName || '',
          contactPerson: indent.vendorContactPerson || '',
          phone: indent.vendorPhone || '',
          address: indent.vendorAddress || '',
          gstNo: indent.vendorGst || '',
          rate: currentRate,
          deliveryDate: indent.deliveryDate || '',
          paymentTerm: indent.paymentTerm || '',
          paymentTermCustom: indent.paymentTermCustom || '',
          remarks: ''
        },
        { vendorId: '', vendorName: '', contactPerson: '', phone: '', address: '', gstNo: '', rate: '', deliveryDate: '', paymentTerm: '', paymentTermCustom: '', remarks: '' },
        { vendorId: '', vendorName: '', contactPerson: '', phone: '', address: '', gstNo: '', rate: '', deliveryDate: '', paymentTerm: '', paymentTermCustom: '', remarks: '' }
      ]);
    }

    setIsModalOpen(true);
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setSelectedIndent(null);
    setSelectedVendorId('');
    setVendorName('');
    setContactPerson('');
    setPhone('');
    setAddress('');
    setGstNo('');
    setRate('');
    setDeliveryDate('');
    setPaymentTerm('');
    setPaymentTermCustom('');
    setRemarks('');
    setThreeVendors([
      { vendorId: '', vendorName: '', contactPerson: '', phone: '', address: '', gstNo: '', rate: '', deliveryDate: '', paymentTerm: '', paymentTermCustom: '', remarks: '' },
      { vendorId: '', vendorName: '', contactPerson: '', phone: '', address: '', gstNo: '', rate: '', deliveryDate: '', paymentTerm: '', paymentTermCustom: '', remarks: '' },
      { vendorId: '', vendorName: '', contactPerson: '', phone: '', address: '', gstNo: '', rate: '', deliveryDate: '', paymentTerm: '', paymentTermCustom: '', remarks: '' }
    ]);
  };

  // When vendor name dropdown is changed in Single Vendor mode
  const handleVendorSelectChange = (vendorIdentifier) => {
    if (!vendorIdentifier) {
      setSelectedVendorId('');
      setVendorName('');
      setContactPerson('');
      setPhone('');
      setAddress('');
      setGstNo('');
      return;
    }

    const matched = vendorList.find((v) => String(v.id) === String(vendorIdentifier) || v.name === vendorIdentifier);
    if (matched) {
      setSelectedVendorId(String(matched.id || matched.name));
      setVendorName(matched.name || '');
      setContactPerson(matched.contactPerson || '');
      setPhone(matched.phone || '');
      setAddress(matched.address || '');
      setGstNo(matched.gstNo || '');
    } else {
      setSelectedVendorId(vendorIdentifier);
      setVendorName(vendorIdentifier);
    }
  };

  // When vendor name dropdown is changed in Three-Party mode (colIdx 0, 1, or 2)
  const handleThreePartyVendorChange = (index, vendorIdentifier) => {
    const updated = [...threeVendors];
    const target = { ...updated[index] };

    if (!vendorIdentifier) {
      target.vendorId = '';
      target.vendorName = '';
      target.contactPerson = '';
      target.phone = '';
      target.address = '';
      target.gstNo = '';
    } else {
      const matched = vendorList.find((v) => String(v.id) === String(vendorIdentifier) || v.name === vendorIdentifier);
      if (matched) {
        target.vendorId = String(matched.id || matched.name);
        target.vendorName = matched.name || '';
        target.contactPerson = matched.contactPerson || '';
        target.phone = matched.phone || '';
        target.address = matched.address || '';
        target.gstNo = matched.gstNo || '';
      } else {
        target.vendorId = vendorIdentifier;
        target.vendorName = vendorIdentifier;
      }
    }
    updated[index] = target;
    setThreeVendors(updated);
  };

  // Update specific field for a 3-party vendor
  const handleThreePartyFieldChange = (index, field, value) => {
    const updated = [...threeVendors];
    updated[index] = { ...updated[index], [field]: value };
    setThreeVendors(updated);
  };

  // Get available vendors for column index excluding vendors already chosen in other columns
  const getAvailableVendorsForColumn = (columnIndex) => {
    const selectedInOtherCols = threeVendors
      .map((v, i) => (i !== columnIndex ? String(v.vendorId || v.vendorName) : null))
      .filter(Boolean);

    return vendorList.filter((v) => {
      const vid = String(v.id || v.name);
      return !selectedInOtherCols.includes(vid);
    });
  };

  const handleUpdateSubmit = async (e) => {
    e.preventDefault();
    if (!selectedIndent) return;

    const isThreeParty = (selectedIndent.vendorType || '').toLowerCase().includes('party');

    if (isThreeParty) {
      // Validate all 3 vendors are selected and have names & rates
      for (let i = 0; i < 3; i++) {
        if (!threeVendors[i].vendorName.trim()) {
          showToast(`Please select Vendor ${i + 1}.`, 'error');
          return;
        }
        if (!threeVendors[i].rate) {
          showToast(`Please enter Rate for Vendor ${i + 1}.`, 'error');
          return;
        }
      }

      // Ensure all 3 vendor names/IDs are distinct
      const names = threeVendors.map((v) => (v.vendorId || v.vendorName).trim().toLowerCase());
      if (new Set(names).size < 3) {
        showToast('All 3 vendors must be different vendors.', 'error');
        return;
      }

      setSubmitting(true);
      try {
        await updateVendorSelection({
          indentId: selectedIndent.id,
          indentNumber: selectedIndent.indentNumber,
          vendorId: threeVendors[0].vendorId,
          vendorName: threeVendors[0].vendorName.trim(),
          vendorContactPerson: threeVendors[0].contactPerson.trim(),
          vendorPhone: threeVendors[0].phone.trim(),
          vendorAddress: threeVendors[0].address.trim(),
          vendorGst: threeVendors[0].gstNo.trim(),
          rate: threeVendors[0].rate,
          deliveryDate: threeVendors[0].deliveryDate,
          paymentTerm: threeVendors[0].paymentTerm === 'Custom' ? (threeVendors[0].paymentTermCustom || 'Custom') : threeVendors[0].paymentTerm,
          paymentTermCustom: threeVendors[0].paymentTermCustom,
          remarks: `Three Party Quotes: V1 (${threeVendors[0].vendorName} @ ₹${threeVendors[0].rate || '—'}), V2 (${threeVendors[1].vendorName} @ ₹${threeVendors[1].rate || '—'}), V3 (${threeVendors[2].vendorName} @ ₹${threeVendors[2].rate || '—'})`,
          selectedBy: user?.name || user?.username || 'Purchaser',
          threePartyQuotations: threeVendors,
          nextStage: 'three_party'
        });

        showToast(`Three party vendors assigned for ${selectedIndent.indentNumber}! Moved to Three Party Approval.`, 'success');
        closeModal();
        loadData();
      } catch (err) {
        showToast('Error saving 3-party vendors: ' + err.message, 'error');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    // Regular Single Vendor Submission
    if (!vendorName.trim()) {
      showToast('Please select a vendor.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await updateVendorSelection({
        indentId: selectedIndent.id,
        indentNumber: selectedIndent.indentNumber,
        vendorId: selectedVendorId,
        vendorName: vendorName.trim(),
        vendorContactPerson: contactPerson.trim(),
        vendorPhone: phone.trim(),
        vendorAddress: address.trim(),
        vendorGst: gstNo.trim(),
        rate: Object.keys(itemRates).length > 0 ? undefined : rate,
        deliveryDate,
        paymentTerm: paymentTerm === 'Custom' ? (paymentTermCustom || 'Custom') : paymentTerm,
        paymentTermCustom,
        remarks: remarks.trim(),
        selectedBy: user?.name || user?.username || 'Purchaser',
        nextStage: 'po'
      });

      const itemList = selectedIndent.items || [selectedIndent];
      await Promise.all(
        itemList
          .filter((mat) => mat.id && (itemRates[mat.id] ?? mat.rateValue) !== undefined && (itemRates[mat.id] ?? mat.rateValue) !== '')
          .map((mat) =>
            supabase
              .from('purchase_indents')
              .update({ rate: Number(itemRates[mat.id] ?? mat.rateValue) })
              .eq('id', mat.id)
          )
      );

      showToast(`Vendor assigned successfully for ${selectedIndent.indentNumber}!`, 'success');
      closeModal();
      loadData();
    } catch (err) {
      showToast('Error assigning vendor: ' + err.message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const currentList = activeTab === 'pending' ? indents : historyIndents;

  const filtered = currentList.filter((item) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      item.indentNumber?.toLowerCase().includes(q) ||
      item.materialName?.toLowerCase().includes(q) ||
      item.requester?.toLowerCase().includes(q) ||
      item.vendorType?.toLowerCase().includes(q) ||
      item.vendorName?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-serif text-2xl font-bold text-[#431021]">Vendor Selection</h1>
          </div>
          <p className="text-xs text-stone-500 mt-1">
            Approved indents (Regular &amp; Three Party). Assign approved vendors and quotes.
          </p>
        </div>

        <button
          onClick={loadData}
          disabled={loading}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold text-stone-700 bg-white border border-[#E8DFD3] hover:bg-[#FDFBF7] shadow-2xs cursor-pointer disabled:opacity-50"
        >
          <RotateCcw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-[#9B783E]' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Metrics Banner */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('pending')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            activeTab === 'pending'
              ? 'bg-amber-50/70 border-amber-300 shadow-xs ring-1 ring-amber-300'
              : 'bg-white border-[#E8DFD3] hover:border-amber-200'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
            <span className="font-medium">Pending Assignment</span>
            <UserCheck className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-stone-900 font-serif">{indents.length}</div>
          <div className="text-[11px] text-amber-700 mt-1">Requires vendor details</div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('history')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            activeTab === 'history'
              ? 'bg-[#F3ECE2] border-[#DECDB8] shadow-xs ring-1 ring-[#DECDB8]'
              : 'bg-white border-[#E8DFD3] hover:border-[#DECDB8]'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
            <span className="font-medium">History (Assigned)</span>
            <Building2 className="w-4 h-4 text-[#9B783E]" />
          </div>
          <div className="text-2xl font-bold text-[#5B172E] font-serif">{historyIndents.length}</div>
          <div className="text-[11px] text-[#9B783E] mt-1">Vendors already assigned</div>
        </button>

        <div className="p-4 rounded-xl border border-[#E8DFD3] bg-white">
          <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
            <span>Regular Vendors</span>
            <Building2 className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-blue-800 font-serif">
            {indents.filter((i) => (i.vendorType || '').toLowerCase() === 'regular').length}
          </div>
          <div className="text-[11px] text-stone-500 mt-1">Direct to PO</div>
        </div>

        <div className="p-4 rounded-xl border border-[#E8DFD3] bg-white">
          <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
            <span>Three Party</span>
            <Building2 className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-2xl font-bold text-purple-800 font-serif">
            {indents.filter((i) => (i.vendorType || '').toLowerCase().includes('party')).length}
          </div>
          <div className="text-[11px] text-stone-500 mt-1">To Three Party Approval</div>
        </div>
      </div>

      {/* Tabs and Search Bar */}
      <div className="bg-white rounded-2xl border border-[#E8DFD3] p-4 shadow-2xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          {/* Tab buttons: strictly 2 tabs: Pending and History */}
          <div className="flex items-center gap-1.5 p-1 bg-stone-100/80 rounded-xl">
            <button
              onClick={() => setActiveTab('pending')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'pending'
                  ? 'bg-white text-[#5B172E] shadow-2xs font-bold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              Pending ({indents.length})
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-white text-[#5B172E] shadow-2xs font-bold'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              History ({historyIndents.length})
            </button>
          </div>

          {/* Search box */}
          <div className="relative min-w-[240px]">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by indent, material, vendor..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-[#E8DFD3] bg-stone-50/50 focus:bg-white focus:outline-hidden"
            />
          </div>
        </div>
      </div>

      {/* Indents Table */}
      <div className="bg-white rounded-2xl border border-[#E8DFD3] shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-stone-500">Loading vendor queue...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-stone-400">
            <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-stone-300" />
            <div className="text-sm font-semibold text-stone-700">
              {activeTab === 'pending' ? 'No Approved Indents Pending Vendor Selection' : 'No Processed Vendor Records'}
            </div>
            <p className="text-xs text-stone-500 mt-1">
              {activeTab === 'pending'
                ? 'When an indent is approved, it will appear here automatically.'
                : 'Indents with completed vendor assignments appear here.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#FAF6F0] text-stone-600 uppercase text-[10px] tracking-wider border-b border-[#E8DFD3]">
                <tr>
                  <th className="px-4 py-3 font-semibold text-left">Action</th>
                  <th className="px-4 py-3 font-semibold">Indent No.</th>
                  <th className="px-4 py-3 font-semibold">Material &amp; Spec</th>
                  <th className="px-4 py-3 font-semibold">Qty &amp; UOM</th>
                  <th className="px-4 py-3 font-semibold">Requester</th>
                  <th className="px-4 py-3 font-semibold">Vendor Type</th>
                  <th className="px-4 py-3 font-semibold">Approved By</th>
                  {activeTab === 'history' && (
                    <>
                      <th className="px-4 py-3 font-semibold">Assigned Vendor</th>
                      <th className="px-4 py-3 font-semibold">Rate</th>
                      <th className="px-4 py-3 font-semibold">Delivery Date</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DFD3]/60">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FDFBF7]">
                    {/* Action Column: Assign in Pending, Update in History */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      {canEdit ? (
                        <button
                          type="button"
                          onClick={() => openUpdateModal(item)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#5B172E] text-white hover:bg-[#431021] transition-all shadow-2xs cursor-pointer active:scale-95"
                        >
                          <Building2 className="w-3.5 h-3.5 text-[#C5A059]" />
                          <span>{activeTab === 'pending' ? 'Assign Vendor' : 'Update'}</span>
                        </button>
                      ) : (
                        <span className="text-stone-400 text-[11px] italic">View only</span>
                      )}
                    </td>

                    <td className="px-4 py-3 font-mono font-bold text-[#5B172E]">{item.indentNumber}</td>

                    <td className="px-4 py-3">
                      <div className="font-semibold text-stone-900">{item.materialName}</div>
                      {item.color && (
                        <div className="text-[10px] text-stone-500">Color: {item.color}</div>
                      )}
                    </td>

                    <td className="px-4 py-3 font-mono font-medium text-stone-700">
                      {Number(item.approvedQuantity || item.quantity).toLocaleString()} {item.uom}
                    </td>

                    <td className="px-4 py-3 font-medium text-stone-800">{item.requester}</td>

                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#F3ECE2] text-[#5B172E] border border-[#DECDB8]">
                        <Building2 className="w-3 h-3 text-[#9B783E]" />
                        {item.vendorType || 'Regular'}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-stone-600">
                      <div>{item.approvedBy || 'Approver'}</div>
                      <div className="text-[10px] text-stone-400">
                        {item.approvedAt ? new Date(item.approvedAt).toLocaleDateString() : ''}
                      </div>
                    </td>

                    {activeTab === 'history' && (
                      <>
                        <td className="px-4 py-3">
                          <div className="font-bold text-stone-900">{item.vendorName || '—'}</div>
                          {item.vendorPhone && (
                            <div className="text-[10px] text-stone-500">{item.vendorPhone}</div>
                          )}
                        </td>

                        <td className="px-4 py-3 font-mono font-bold text-emerald-800">
                          {item.rate ? `₹${Number(item.rate).toLocaleString()}` : (item.quotationRate ? `₹${Number(item.quotationRate).toLocaleString()}` : '—')}
                        </td>

                        <td className="px-4 py-3 text-stone-700">
                          {item.deliveryDate || '—'}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Vendor Selection & Details Modal */}
      {isModalOpen && selectedIndent && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-4 pt-4 sm:pt-8 pb-6 overflow-y-auto">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-2xs transition-opacity" onClick={closeModal} />
          <div className={`relative w-full ${
            (selectedIndent.vendorType || '').toLowerCase().includes('party') ? 'max-w-6xl' : 'max-w-2xl'
          } bg-white rounded-2xl shadow-2xl border border-[#DECDB8] overflow-hidden z-10 my-0 animate-in fade-in zoom-in-95 duration-150`}>
            
            {/* Modal Header */}
            <div className="p-4 px-6 bg-gradient-to-r from-[#FAF6F0] via-[#F6EFE6] to-[#F3ECE2] border-b border-[#E8DFD3] flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-serif font-bold text-base text-[#431021] flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#9B783E]" />
                    <span>
                      {(selectedIndent.vendorType || '').toLowerCase().includes('party')
                        ? 'Three Party Vendor Quotation & Selection'
                        : 'Assign Vendor & Details'}
                    </span>
                  </h3>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    (selectedIndent.vendorType || '').toLowerCase().includes('party')
                      ? 'bg-purple-100 text-purple-800 border border-purple-200'
                      : 'bg-blue-100 text-blue-800 border border-blue-200'
                  }`}>
                    {(selectedIndent.vendorType || '').toLowerCase().includes('party') ? 'Three Party' : 'Regular'}
                  </span>
                </div>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Indent: <strong className="text-[#5B172E] font-mono">{selectedIndent.indentNumber}</strong> • {selectedIndent.materialName} ({selectedIndent.approvedQuantity || selectedIndent.quantity} {selectedIndent.uom})
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/50 cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <form onSubmit={handleUpdateSubmit} className="p-5 sm:p-6 space-y-4 max-h-[82vh] overflow-y-auto text-xs">
              
              {/* IF THREE PARTY: 3 VERTICAL COLUMNS */}
              {(selectedIndent.vendorType || '').toLowerCase().includes('party') ? (
                <div className="space-y-4">
                  <div className="p-3 rounded-xl bg-purple-50/70 border border-purple-200 text-purple-900 flex items-center justify-between">
                    <div>
                      <span className="font-bold block text-xs">Three-Party Quotation Comparison</span>
                      <span className="text-[11px] text-purple-700">
                        Select 3 distinct vendors from Settings. A vendor selected in one column cannot be selected in the other two.
                      </span>
                    </div>
                    <span className="text-xs font-mono font-bold px-2 py-1 bg-white rounded-lg border border-purple-200 text-purple-800">
                      3 Columns Required
                    </span>
                  </div>

                  {/* 3 Vertical Columns Container */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
                    {[0, 1, 2].map((colIdx) => {
                      const v = threeVendors[colIdx];
                      const availableVendors = getAvailableVendorsForColumn(colIdx);

                      return (
                        <div
                          key={colIdx}
                          className="bg-[#FAF8F5] border border-[#DECDB8] rounded-2xl p-4 flex flex-col justify-start space-y-3.5 relative shadow-2xs"
                        >
                          {/* Column Header without recommendation / primary tag */}
                          <div className="flex items-center justify-between pb-2 border-b border-[#E8DFD3]">
                            <div className="flex items-center gap-2">
                              <span className="w-5 h-5 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-bold text-[10px]">
                                {colIdx + 1}
                              </span>
                              <span className="font-bold text-[#431021] text-xs">
                                Vendor {colIdx + 1}
                              </span>
                            </div>
                            {v.vendorName && (
                              <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                                Selected
                              </span>
                            )}
                          </div>

                          {/* Vendor Details */}
                          <div className="space-y-2.5">
                            {/* Vendor Name field with options (No separate dropdown) */}
                            <div>
                              <label className="block text-[10px] font-bold text-stone-700 mb-0.5 uppercase tracking-wide">
                                Vendor Name <span className="text-red-500">*</span>
                              </label>
                              <select
                                required
                                value={v.vendorId || v.vendorName}
                                onChange={(e) => handleThreePartyVendorChange(colIdx, e.target.value)}
                                className="w-full px-2.5 py-2 text-xs rounded-xl border border-[#DECDB8] bg-white text-stone-900 font-semibold focus:outline-hidden focus:border-[#9B783E] shadow-2xs cursor-pointer"
                              >
                                <option value="">-- Select Vendor {colIdx + 1} --</option>
                                {availableVendors.map((opt) => (
                                  <option key={opt.id || opt.name} value={opt.id || opt.name}>
                                    {opt.name} {opt.phone ? `(${opt.phone})` : ''}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] font-bold text-stone-600 mb-0.5">Contact Person</label>
                                <input
                                  type="text"
                                  readOnly
                                  disabled
                                  value={v.contactPerson}
                                  placeholder="Contact person"
                                  className="w-full px-2 py-1.5 rounded-lg border border-[#DECDB8] bg-[#F5EFE6]/60 text-stone-600 cursor-not-allowed text-xs"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-stone-600 mb-0.5">Phone Number</label>
                                <input
                                  type="text"
                                  readOnly
                                  disabled
                                  value={v.phone}
                                  placeholder="Phone"
                                  className="w-full px-2 py-1.5 rounded-lg border border-[#DECDB8] bg-[#F5EFE6]/60 text-stone-600 cursor-not-allowed text-xs"
                                />
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-stone-600 mb-0.5">GST Number</label>
                              <input
                                type="text"
                                readOnly
                                disabled
                                value={v.gstNo}
                                placeholder="GSTIN"
                                className="w-full px-2.5 py-1.5 rounded-lg border border-[#DECDB8] bg-[#F5EFE6]/60 text-stone-600 cursor-not-allowed text-xs font-mono"
                              />
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-stone-600 mb-0.5">Address</label>
                              <input
                                type="text"
                                readOnly
                                disabled
                                value={v.address}
                                placeholder="Address"
                                className="w-full px-2.5 py-1.5 rounded-lg border border-[#DECDB8] bg-[#F5EFE6]/60 text-stone-600 cursor-not-allowed text-xs"
                              />
                            </div>

                            {/* Rate / Unit */}
                            <div>
                              <label className="block text-[10px] font-bold text-stone-700 mb-0.5">
                                Rate / Unit (₹) <span className="text-red-500">*</span>
                              </label>
                              <input
                                type="number"
                                step="any"
                                min="0"
                                required
                                value={v.rate}
                                onChange={(e) => handleThreePartyFieldChange(colIdx, 'rate', e.target.value)}
                                placeholder="e.g. 450"
                                className="w-full px-2.5 py-1.5 rounded-lg border border-[#DECDB8] bg-white focus:outline-hidden text-xs font-bold text-[#5B172E]"
                              />
                            </div>

                            {/* Delivery Date */}
                            <div>
                              <label className="block text-[10px] font-bold text-stone-700 mb-0.5">
                                Delivery Date
                              </label>
                              <input
                                type="date"
                                value={v.deliveryDate}
                                onChange={(e) => handleThreePartyFieldChange(colIdx, 'deliveryDate', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-[#DECDB8] bg-white focus:outline-hidden text-xs"
                              />
                            </div>

                            {/* Payment Term */}
                            <div>
                              <label className="block text-[10px] font-bold text-stone-700 mb-0.5">
                                Payment Term
                              </label>
                              <div className="space-y-1.5">
                                <select
                                  value={v.paymentTerm}
                                  onChange={(e) => handleThreePartyFieldChange(colIdx, 'paymentTerm', e.target.value)}
                                  className="w-full px-2.5 py-1.5 rounded-lg border border-[#DECDB8] bg-white text-stone-900 focus:outline-hidden text-xs font-medium cursor-pointer"
                                >
                                  <option value="">-- Select Payment Term --</option>
                                  <option value="Advance">Advance</option>
                                  <option value="Full Payment">Full Payment</option>
                                  <option value="Custom">Custom</option>
                                </select>

                                {v.paymentTerm === 'Custom' ? (
                                  <input
                                    type="text"
                                    value={v.paymentTermCustom}
                                    onChange={(e) => handleThreePartyFieldChange(colIdx, 'paymentTermCustom', e.target.value)}
                                    placeholder="Specify custom payment terms..."
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#DECDB8] bg-white focus:outline-hidden text-xs"
                                  />
                                ) : (
                                  <div className="hidden md:block h-[30px]" aria-hidden="true" />
                                )}
                              </div>
                            </div>

                            <div>
                              <label className="block text-[10px] font-bold text-stone-600 mb-0.5">Remark</label>
                              <textarea
                                rows={2}
                                value={v.remarks}
                                onChange={(e) => handleThreePartyFieldChange(colIdx, 'remarks', e.target.value)}
                                placeholder="Add remark..."
                                className="w-full px-2.5 py-1.5 rounded-lg border border-[#DECDB8] bg-white focus:outline-hidden text-xs resize-none"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                /* IF REGULAR: SINGLE NORMAL DIV */
                <div className="space-y-4">
                  {/* Vendor Name field with options (No separate dropdown) */}
                  <div>
                    <label className="block text-xs font-bold text-stone-700 mb-1.5 uppercase tracking-wide">
                      Vendor Name <span className="text-red-500">*</span>
                    </label>
                    <select
                      required
                      value={selectedVendorId || vendorName}
                      onChange={(e) => handleVendorSelectChange(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-xs rounded-xl border border-[#DECDB8] bg-white text-stone-900 font-semibold focus:outline-hidden focus:border-[#9B783E] focus:ring-1 focus:ring-[#9B783E] shadow-2xs cursor-pointer"
                    >
                      <option value="">-- Choose Vendor from Settings --</option>
                      {vendorList.map((v) => (
                        <option key={v.id || v.name} value={v.id || v.name}>
                          {v.name} {v.phone ? `(${v.phone})` : ''}
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-stone-400 mt-1">
                      Selecting a vendor auto-populates contact person, phone, address, and GST.
                    </p>
                  </div>

                  {/* Prefilled / Auto-Populated Vendor Details (Disabled / Read-only) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-stone-600 font-bold mb-1">Contact Person</label>
                      <input
                        type="text"
                        readOnly
                        disabled
                        value={contactPerson}
                        placeholder="Contact person name"
                        className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#F5EFE6]/60 text-stone-600 cursor-not-allowed text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-stone-600 font-bold mb-1">Phone Number</label>
                      <input
                        type="text"
                        readOnly
                        disabled
                        value={phone}
                        placeholder="Mobile / phone"
                        className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#F5EFE6]/60 text-stone-600 cursor-not-allowed text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-stone-600 font-bold mb-1">GST Number</label>
                      <input
                        type="text"
                        readOnly
                        disabled
                        value={gstNo}
                        placeholder="GSTIN"
                        className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#F5EFE6]/60 text-stone-600 cursor-not-allowed text-xs font-mono"
                      />
                    </div>

                    <div>
                      <label className="block text-stone-600 font-bold mb-1">Delivery Date</label>
                      <input
                        type="date"
                        value={deliveryDate}
                        onChange={(e) => setDeliveryDate(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-white focus:outline-hidden text-xs"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-stone-600 font-bold mb-1">Address</label>
                    <input
                      type="text"
                      readOnly
                      disabled
                      value={address}
                      placeholder="Vendor full address"
                      className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-[#F5EFE6]/60 text-stone-600 cursor-not-allowed text-xs"
                    />
                  </div>

                  {/* Items Row-wise with Rate / Unit (₹) */}
                  <div className="space-y-1.5">
                    <label className="block text-stone-600 font-bold">
                      Items ({(selectedIndent.items || [selectedIndent]).length}) &amp; Rate / Unit (₹) <span className="text-red-500">*</span>
                    </label>
                    <div className="border border-[#DECDB8] rounded-xl overflow-hidden bg-white">
                      <table className="w-full text-xs">
                        <thead className="bg-[#FAF6F0] border-b border-[#E8DFD3] text-[10px] uppercase text-stone-500 font-bold">
                          <tr>
                            <th className="px-3 py-2 text-left w-8">#</th>
                            <th className="px-3 py-2 text-left">Material</th>
                            <th className="px-3 py-2 text-left">Qty</th>
                            <th className="px-3 py-2 text-left w-32">Rate / Unit (₹)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E8DFD3]">
                          {(() => {
                            const allItems = (selectedIndent.items || [selectedIndent]).filter(
                              (m) => m.status !== 'Hold'
                            );
                            if (activeTab === 'history') {
                              const rated = allItems.filter((m) => m.rate && Number(m.rate) > 0);
                              return rated.length > 0 ? rated : allItems;
                            }
                            const unrated = allItems.filter((m) => !m.rate || Number(m.rate) === 0);
                            return unrated.length > 0 ? unrated : allItems;
                          })().map((mat, idx) => (
                            <tr key={mat.id || idx} className="hover:bg-[#FAF6F0]/40">
                              <td className="px-3 py-2 font-semibold text-stone-500">{idx + 1}</td>
                              <td className="px-3 py-2">
                                <div className="font-semibold text-[#431021]">{mat.materialName}</div>
                                {mat.specification && (
                                  <div className="text-[11px] text-stone-500">{mat.specification}</div>
                                )}
                              </td>
                              <td className="px-3 py-2 font-semibold text-[#5B172E] whitespace-nowrap">
                                {Number(mat.approvedQuantity ?? mat.quantity ?? 0).toLocaleString()} {mat.uom}
                              </td>
                              <td className="px-3 py-2">
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  required={idx === 0}
                                  value={itemRates[mat.id] ?? mat.rateValue ?? mat.rate ?? ''}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setItemRates((prev) => ({ ...prev, [mat.id]: val }));
                                    mat.rateValue = val;
                                    if (idx === 0) setRate(val);
                                  }}
                                  placeholder="Rate (₹)"
                                  className="w-28 px-2.5 py-1.5 rounded-lg border border-[#DECDB8] bg-[#FAF6F0]/50 focus:bg-white focus:outline-hidden text-xs font-bold text-[#5B172E]"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Payment Term */}
                  <div>
                    <label className="block text-stone-600 font-bold mb-1">Payment Term</label>
                    <select
                      value={paymentTerm}
                      onChange={(e) => setPaymentTerm(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-white text-stone-900 focus:outline-hidden text-xs font-medium cursor-pointer"
                    >
                      <option value="">-- Select Payment Term --</option>
                      <option value="Advance">Advance</option>
                      <option value="Full Payment">Full Payment</option>
                      <option value="Custom">Custom</option>
                    </select>

                    {paymentTerm === 'Custom' && (
                      <input
                        type="text"
                        value={paymentTermCustom}
                        onChange={(e) => setPaymentTermCustom(e.target.value)}
                        placeholder="Specify custom payment terms..."
                        className="w-full mt-2 px-3 py-2 rounded-xl border border-[#DECDB8] bg-white focus:outline-hidden text-xs"
                      />
                    )}
                  </div>

                  {/* Remarks */}
                  <div>
                    <label className="block text-stone-600 font-bold mb-1">Remark</label>
                    <textarea
                      rows={2}
                      value={remarks}
                      onChange={(e) => setRemarks(e.target.value)}
                      placeholder="Add remark..."
                      className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-white focus:outline-hidden text-xs resize-none"
                    />
                  </div>
                </div>
              )}

              {/* Modal Actions */}
              <div className="pt-3 border-t border-stone-200 flex items-center justify-between">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 hover:bg-stone-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-[#5B172E] hover:bg-[#431021] shadow-xs cursor-pointer transition-all disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>
                        {(selectedIndent.vendorType || '').toLowerCase().includes('party')
                          ? 'Save Three Party Vendors'
                          : 'Save Vendor Selection'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
