import React, { useEffect, useState } from 'react';
import {
  FileText,
  CheckCircle2,
  Clock,
  RotateCcw,
  Building2,
  Search,
  Phone,
  Calendar,
  CreditCard,
  Layers,
  ArrowUpRight,
  Check,
  X,
  Printer,
  Sparkles,
  MapPin,
  Tag,
  Hash
} from 'lucide-react';
import { fetchIndents, createPurchaseOrder, generateNextPONumber } from '../services/purchaseService';
import { fetchMasters, getCachedMasters } from '../../order-to-delivery/utils/masterDirectoryService';
import { useUnifiedAuth } from '../../../core/auth/UnifiedAuthContext';
import { useToastAlert } from '../../../core/context/ToastAlertContext';
import { canModify, isApexAdmin } from '../../order-to-delivery/utils/userAuthService';

export default function PO() {
  const { user } = useUnifiedAuth();
  const { showToast } = useToastAlert();
  const canEdit = isApexAdmin(user) || canModify(user, '/purchase/po');

  const [indents, setIndents] = useState([]);
  const [historyIndents, setHistoryIndents] = useState([]);
  const [activeTab, setActiveTab] = useState('pending'); // 'pending' | 'history'
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Settings Vendor Master List
  const [vendorList, setVendorList] = useState(() => getCachedMasters('vendor') || []);

  // PO Template Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedIndent, setSelectedIndent] = useState(null);
  const [poNumber, setPoNumber] = useState('');

  // Vendor Details (Locked / Auto-filled from selected vendor)
  const [selectedVendorId, setSelectedVendorId] = useState('');
  const [vendorName, setVendorName] = useState('');
  const [vendorContactPerson, setVendorContactPerson] = useState('');
  const [vendorPhone, setVendorPhone] = useState('');
  const [vendorAddress, setVendorAddress] = useState('');
  const [vendorGst, setVendorGst] = useState('');
  const [vendorPaymentTerm, setVendorPaymentTerm] = useState('');

  // Indent Details (Editable in PO Template)
  const [materialName, setMaterialName] = useState('');
  const [specification, setSpecification] = useState('');
  const [color, setColor] = useState('');
  const [quantity, setQuantity] = useState('');
  const [uom, setUom] = useState('Meters');
  const [rate, setRate] = useState('');
  const [deliveryDate, setDeliveryDate] = useState('');
  const [taxPercent, setTaxPercent] = useState(5);
  const [poNotes, setPoNotes] = useState('');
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

      // Pending Tab: Indents ready for PO creation (currentStage === 'po')
      const poReady = (allIndents || []).filter((i) => i.currentStage === 'po');
      setIndents(poReady);

      // History Tab: Indents that have moved past PO (to vendor_follow_up, receiving, qc, etc.)
      const pastPO = (allIndents || []).filter(
        (i) => i.poNumber || ['vendor_follow_up', 'receiving', 'quality_check', 'return', 'completed'].includes(i.currentStage)
      );
      setHistoryIndents(pastPO);
    } catch (e) {
      console.error('Error loading PO queue:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Open PO Template Modal for an indent
  const openPoModal = (indent) => {
    setSelectedIndent(indent);
    setPoNumber(generateNextPONumber());

    // Auto-fill Vendor Details (Locked)
    setSelectedVendorId(indent.vendorId || indent.vendorName || '');
    setVendorName(indent.vendorName || '');
    setVendorContactPerson(indent.vendorContactPerson || '');
    setVendorPhone(indent.vendorPhone || '');
    setVendorAddress(indent.vendorAddress || '');
    setVendorGst(indent.vendorGst || '');
    setVendorPaymentTerm(indent.paymentTerm || '');

    // Auto-fill Indent Details (Editable)
    setMaterialName(indent.materialName || '');
    setSpecification(indent.specification || '');
    setColor(indent.color || '');
    setQuantity(indent.approvedQuantity || indent.quantity || '');
    setUom(indent.uom || 'Meters');
    setRate(indent.rate !== null && indent.rate !== undefined ? String(indent.rate) : (indent.quotationRate ? String(indent.quotationRate) : ''));
    setDeliveryDate(indent.deliveryDate || '');
    setTaxPercent(5);
    setPoNotes(`Ref Indent: ${indent.indentNumber}. Please supply as per agreed specifications.`);

    setIsModalOpen(true);
  };

  const closePoModal = () => {
    setIsModalOpen(false);
    setSelectedIndent(null);
  };

  // When user selects a different vendor from top dropdown, auto-fill vendor details
  const handleVendorDropdownChange = (chosenId) => {
    setSelectedVendorId(chosenId);
    if (!chosenId) {
      setVendorName('');
      setVendorContactPerson('');
      setVendorPhone('');
      setVendorAddress('');
      setVendorGst('');
      return;
    }

    const matched = vendorList.find((v) => String(v.id) === String(chosenId) || v.name === chosenId);
    if (matched) {
      setVendorName(matched.name || '');
      setVendorContactPerson(matched.contactPerson || '');
      setVendorPhone(matched.phone || '');
      setVendorAddress(matched.address || '');
      setVendorGst(matched.gstNo || '');
    } else {
      setVendorName(chosenId);
    }
  };

  // Calculations
  const numQty = parseFloat(quantity) || 0;
  const numRate = parseFloat(rate) || 0;
  const subtotal = numQty * numRate;
  const numTaxPercent = parseFloat(taxPercent) || 0;
  const taxAmount = (subtotal * numTaxPercent) / 100;
  const grandTotal = subtotal + taxAmount;

  // Handle PO Generation Submission
  const handleGeneratePoSubmit = async (e) => {
    e.preventDefault();
    if (!selectedIndent) return;

    if (!vendorName) {
      showToast('Please select a valid vendor for the Purchase Order.', 'error');
      return;
    }
    if (!materialName.trim()) {
      showToast('Material Name is required in the PO.', 'error');
      return;
    }
    if (!numQty || numQty <= 0) {
      showToast('Please enter a valid order quantity.', 'error');
      return;
    }
    if (!numRate || numRate <= 0) {
      showToast('Please enter a valid rate per unit.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await createPurchaseOrder({
        indentId: selectedIndent.id,
        poNumber,
        vendorId: selectedVendorId,
        vendorName,
        vendorContactPerson,
        vendorPhone,
        vendorAddress,
        vendorGst,
        materialName: materialName.trim(),
        specification: specification.trim(),
        color: color.trim(),
        quantity: numQty,
        uom,
        rate: numRate,
        subtotal,
        taxPercent: numTaxPercent,
        taxAmount,
        grandTotal,
        deliveryDate,
        paymentTerm: vendorPaymentTerm,
        notes: poNotes.trim(),
        createdBy: user?.name || user?.username || 'Purchaser'
      });

      showToast(`Purchase Order ${res.poNumber} created successfully! Moved to Vendor Follow-up.`, 'success');
      closePoModal();
      loadData();
    } catch (err) {
      showToast('Error generating Purchase Order: ' + err.message, 'error');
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
      item.vendorName?.toLowerCase().includes(q) ||
      item.poNumber?.toLowerCase().includes(q) ||
      item.requester?.toLowerCase().includes(q) ||
      item.vendorType?.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-serif text-2xl font-bold text-[#431021]">Purchase Orders (PO)</h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#F3ECE2] text-[#5B172E] border border-[#DECDB8]">
              Stage 5
            </span>
          </div>
          <p className="text-xs text-stone-500 mt-1">
            Indents ready for PO creation. Regular vendor indents arrive directly from Stage 3; Three Party indents arrive after Stage 4 sign-off.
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
            <span className="font-medium">Pending PO Generation</span>
            <FileText className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-stone-900 font-serif">{indents.length}</div>
          <div className="text-[11px] text-amber-700 mt-1">Ready for purchase order</div>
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
            <span className="font-medium">History (PO Created)</span>
            <Layers className="w-4 h-4 text-[#9B783E]" />
          </div>
          <div className="text-2xl font-bold text-[#5B172E] font-serif">{historyIndents.length}</div>
          <div className="text-[11px] text-[#9B783E] mt-1">Processed PO logs</div>
        </button>

        <div className="p-4 rounded-xl border border-[#E8DFD3] bg-white">
          <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
            <span>From Regular Direct</span>
            <Building2 className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-bold text-blue-800 font-serif">
            {indents.filter((i) => (i.vendorType || '').toLowerCase() === 'regular').length}
          </div>
          <div className="text-[11px] text-stone-500 mt-1">Direct from Vendor Selection</div>
        </div>

        <div className="p-4 rounded-xl border border-[#E8DFD3] bg-white">
          <div className="flex items-center justify-between text-xs text-stone-500 mb-1">
            <span>From Three-Party Sign-Off</span>
            <Building2 className="w-4 h-4 text-purple-500" />
          </div>
          <div className="text-2xl font-bold text-purple-800 font-serif">
            {indents.filter((i) => (i.vendorType || '').toLowerCase().includes('party')).length}
          </div>
          <div className="text-[11px] text-stone-500 mt-1">Approved via Stage 4 evaluation</div>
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
              placeholder="Search by indent, vendor, material..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-[#E8DFD3] bg-stone-50/50 focus:bg-white focus:outline-hidden"
            />
          </div>
        </div>
      </div>

      {/* Indents PO Queue Table */}
      <div className="bg-white rounded-2xl border border-[#E8DFD3] shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-stone-500">Loading PO queue...</div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center text-stone-400">
            <CheckCircle2 className="w-10 h-10 mx-auto mb-2 text-stone-300" />
            <div className="text-sm font-semibold text-stone-700">
              {activeTab === 'pending' ? 'No Indents Pending PO Generation' : 'No Processed PO Records'}
            </div>
            <p className="text-xs text-stone-500 mt-1">
              {activeTab === 'pending'
                ? 'Regular indents with assigned vendors and approved Three Party indents will appear here automatically.'
                : 'Purchase orders generated from this stage appear here.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#FAF8F5] text-stone-500 uppercase text-[10px] tracking-wider border-b border-[#E8DFD3]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Indent No.</th>
                  {activeTab === 'history' && <th className="px-4 py-3 font-semibold">PO No.</th>}
                  <th className="px-4 py-3 font-semibold">Material &amp; Spec</th>
                  <th className="px-4 py-3 font-semibold">Qty &amp; UOM</th>
                  <th className="px-4 py-3 font-semibold">Vendor Name</th>
                  <th className="px-4 py-3 font-semibold">Rate</th>
                  <th className="px-4 py-3 font-semibold">Delivery Date</th>
                  <th className="px-4 py-3 font-semibold">Payment Term</th>
                  <th className="px-4 py-3 font-semibold">Routing Type</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DFD3]/60">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-[#FDFBF7]">
                    <td className="px-4 py-3 whitespace-nowrap">
                      {activeTab === 'pending' ? (
                        canEdit ? (
                          <button
                            type="button"
                            onClick={() => openPoModal(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-[#5B172E] text-white hover:bg-[#431021] transition-all shadow-2xs cursor-pointer active:scale-95"
                          >
                            <FileText className="w-3.5 h-3.5 text-[#C5A059]" />
                            <span>Generate PO</span>
                          </button>
                        ) : (
                          <span className="text-stone-400 text-[11px] italic">View only</span>
                        )
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <Check className="w-3 h-3" />
                          <span>Generated</span>
                        </span>
                      )}
                    </td>

                    <td className="px-4 py-3 font-mono font-bold text-[#5B172E]">
                      {item.indentNumber}
                    </td>

                    {activeTab === 'history' && (
                      <td className="px-4 py-3 font-mono font-bold text-stone-800">
                        {item.poNumber || '—'}
                      </td>
                    )}

                    <td className="px-4 py-3">
                      <div className="font-semibold text-stone-900">{item.materialName}</div>
                      {item.color && (
                        <div className="text-[10px] text-stone-500">Color: {item.color}</div>
                      )}
                    </td>

                    <td className="px-4 py-3 font-mono font-medium text-stone-700">
                      {Number(item.approvedQuantity || item.quantity).toLocaleString()} {item.uom}
                    </td>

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

                    <td className="px-4 py-3 text-stone-700 font-medium">
                      {item.paymentTerm || '—'}
                    </td>

                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        (item.vendorType || '').toLowerCase().includes('party')
                          ? 'bg-purple-100 text-purple-800 border border-purple-200'
                          : 'bg-blue-100 text-blue-800 border border-blue-200'
                      }`}>
                        {(item.vendorType || '').toLowerCase().includes('party') ? 'Three Party' : 'Regular'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* =========================================================================
          INTERACTIVE PURCHASE ORDER (PO) TEMPLATE MODAL
          - Top Vendor Dropdown: auto-fills locked vendor details
          - Vendor Details: Read-only / locked
          - Indent Details: Fully editable with live totals calculation
      ========================================================================= */}
      {isModalOpen && selectedIndent && (
        <div className="fixed inset-0 z-50 flex items-start justify-center p-3 sm:p-4 pt-4 sm:pt-8 pb-6 overflow-y-auto">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-2xs transition-opacity" onClick={closePoModal} />
          <div className="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-[#DECDB8] overflow-hidden z-10 my-0 animate-in fade-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="p-4 px-6 bg-gradient-to-r from-[#FAF6F0] via-[#F6EFE6] to-[#F3ECE2] border-b border-[#E8DFD3] flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-serif font-bold text-base text-[#431021] flex items-center gap-2">
                    <FileText className="w-4 h-4 text-[#9B783E]" />
                    <span>Purchase Order (PO) Template</span>
                  </h3>
                  <span className="px-2 py-0.5 text-xs font-mono font-bold bg-[#5B172E] text-white rounded-md">
                    {poNumber}
                  </span>
                </div>
                <p className="text-[11px] text-stone-500 mt-0.5">
                  Indent Reference: <strong className="text-[#5B172E] font-mono">{selectedIndent.indentNumber}</strong> • Requester: {selectedIndent.requester}
                </p>
              </div>
              <button
                type="button"
                onClick={closePoModal}
                className="p-1.5 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-200/50 cursor-pointer transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body / PO Document Template */}
            <form onSubmit={handleGeneratePoSubmit} className="p-5 sm:p-6 space-y-5 max-h-[82vh] overflow-y-auto text-xs">
              
              {/* SECTION 1: TOP VENDOR SELECTION DROPDOWN */}
              <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#DECDB8] space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2 border-b border-[#E8DFD3]">
                  <label className="font-serif font-bold text-xs text-[#431021] uppercase tracking-wide flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-[#9B783E]" />
                    <span>Select Vendor (From Master Directory) *</span>
                  </label>
                  <span className="text-[10px] text-stone-500">
                    Selecting vendor auto-fills locked vendor credentials below.
                  </span>
                </div>

                <select
                  required
                  value={selectedVendorId || vendorName}
                  onChange={(e) => handleVendorDropdownChange(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-[#DECDB8] bg-white text-stone-900 font-bold focus:outline-hidden focus:border-[#9B783E] shadow-2xs cursor-pointer"
                >
                  <option value="">-- Choose Vendor --</option>
                  {vendorList.map((v) => (
                    <option key={v.id || v.name} value={v.id || v.name}>
                      {v.name} {v.phone ? `(${v.phone})` : ''}
                    </option>
                  ))}
                </select>

                {/* LOCKED VENDOR DETAILS (User CANNOT modify vendor details here) */}
                <div className="pt-2">
                  <div className="text-[10px] uppercase font-bold text-stone-400 tracking-wider mb-2">
                    Vendor Details (Locked / Master Verified)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <div>
                      <span className="block text-[10px] text-stone-500 font-medium">Vendor Name</span>
                      <input
                        type="text"
                        readOnly
                        disabled
                        value={vendorName}
                        placeholder="Vendor company"
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-[#DECDB8] bg-[#F5EFE6]/70 text-stone-700 font-bold cursor-not-allowed text-xs"
                      />
                    </div>

                    <div>
                      <span className="block text-[10px] text-stone-500 font-medium">Contact Person</span>
                      <input
                        type="text"
                        readOnly
                        disabled
                        value={vendorContactPerson}
                        placeholder="Contact person"
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-[#DECDB8] bg-[#F5EFE6]/70 text-stone-700 cursor-not-allowed text-xs"
                      />
                    </div>

                    <div>
                      <span className="block text-[10px] text-stone-500 font-medium">Phone Number</span>
                      <input
                        type="text"
                        readOnly
                        disabled
                        value={vendorPhone}
                        placeholder="Phone"
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-[#DECDB8] bg-[#F5EFE6]/70 text-stone-700 font-mono cursor-not-allowed text-xs"
                      />
                    </div>

                    <div>
                      <span className="block text-[10px] text-stone-500 font-medium">GSTIN</span>
                      <input
                        type="text"
                        readOnly
                        disabled
                        value={vendorGst}
                        placeholder="GST Number"
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-[#DECDB8] bg-[#F5EFE6]/70 text-stone-700 font-mono cursor-not-allowed text-xs"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <span className="block text-[10px] text-stone-500 font-medium">Full Address</span>
                      <input
                        type="text"
                        readOnly
                        disabled
                        value={vendorAddress}
                        placeholder="Address"
                        className="w-full mt-0.5 px-2.5 py-1.5 rounded-lg border border-[#DECDB8] bg-[#F5EFE6]/70 text-stone-700 cursor-not-allowed text-xs"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* SECTION 2: INDENT & LINE ITEM DETAILS (USER CAN MODIFY THESE) */}
              <div className="p-4 rounded-xl bg-white border border-[#DECDB8] space-y-3">
                <div className="flex items-center justify-between pb-2 border-b border-[#E8DFD3]">
                  <span className="font-serif font-bold text-xs text-[#431021] uppercase tracking-wide">
                    Line Item &amp; Indent Details (Editable)
                  </span>
                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    Live Totals Calculation
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-bold text-stone-700 mb-1">
                      Material Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={materialName}
                      onChange={(e) => setMaterialName(e.target.value)}
                      placeholder="e.g. Silk Georgette"
                      className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-white focus:outline-hidden text-xs font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-stone-700 mb-1">
                      Color / Shade
                    </label>
                    <input
                      type="text"
                      value={color}
                      onChange={(e) => setColor(e.target.value)}
                      placeholder="e.g. Ivory / Red"
                      className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-white focus:outline-hidden text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-stone-700 mb-1">
                      Unit of Measure (UOM)
                    </label>
                    <input
                      type="text"
                      value={uom}
                      onChange={(e) => setUom(e.target.value)}
                      placeholder="Meters / Pcs"
                      className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-white focus:outline-hidden text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-stone-700 mb-1">
                      Order Quantity *
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.1"
                      required
                      value={quantity}
                      onChange={(e) => setQuantity(e.target.value)}
                      placeholder="0.0"
                      className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-white focus:outline-hidden text-xs font-bold text-[#431021]"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-stone-700 mb-1">
                      Rate / Unit (₹) *
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      required
                      value={rate}
                      onChange={(e) => setRate(e.target.value)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-white focus:outline-hidden text-xs font-bold text-[#5B172E]"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-stone-700 mb-1">
                      Delivery Date
                    </label>
                    <input
                      type="date"
                      value={deliveryDate}
                      onChange={(e) => setDeliveryDate(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-white focus:outline-hidden text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-stone-700 mb-1">
                      GST / Tax (%)
                    </label>
                    <select
                      value={taxPercent}
                      onChange={(e) => setTaxPercent(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-white focus:outline-hidden text-xs font-medium cursor-pointer"
                    >
                      <option value="0">0% (Nil)</option>
                      <option value="5">5% (Fabrics)</option>
                      <option value="12">12% (Apparel &gt; ₹1k)</option>
                      <option value="18">18% (Standard Services)</option>
                    </select>
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-[10px] font-bold text-stone-700 mb-1">
                      Specification &amp; Quality Notes
                    </label>
                    <input
                      type="text"
                      value={specification}
                      onChange={(e) => setSpecification(e.target.value)}
                      placeholder="Quality specs, weave count, GSM, shrinkage..."
                      className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-white focus:outline-hidden text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* SECTION 3: COMMERCIAL TOTALS & TERMS */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-7 space-y-3">
                  <div>
                    <label className="block text-[10px] font-bold text-stone-700 mb-1">
                      PO Terms, Conditions &amp; Dispatch Instructions
                    </label>
                    <textarea
                      rows={3}
                      value={poNotes}
                      onChange={(e) => setPoNotes(e.target.value)}
                      placeholder="Payment terms, delivery gate instructions, inspection terms..."
                      className="w-full px-3 py-2 rounded-xl border border-[#DECDB8] bg-white focus:outline-hidden text-xs resize-none"
                    />
                  </div>
                  <div className="text-[11px] text-stone-500 bg-[#FAF8F5] p-2.5 rounded-xl border border-[#E8DFD3]">
                    Payment Term: <strong>{vendorPaymentTerm || 'Standard Credit'}</strong>
                  </div>
                </div>

                {/* Totals Summary Box */}
                <div className="sm:col-span-5 bg-[#FAF8F5] border border-[#DECDB8] rounded-xl p-3.5 space-y-2">
                  <span className="font-serif font-bold text-xs text-[#431021] block pb-1 border-b border-[#E8DFD3]">
                    Amount Summary
                  </span>
                  <div className="flex items-center justify-between text-xs text-stone-600">
                    <span>Subtotal ({numQty} {uom}):</span>
                    <span className="font-mono font-bold">₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-stone-600">
                    <span>Tax ({numTaxPercent}%):</span>
                    <span className="font-mono font-bold">₹{taxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="pt-2 border-t border-[#DECDB8] flex items-center justify-between text-sm">
                    <span className="font-serif font-bold text-[#431021]">Grand Total:</span>
                    <span className="font-mono font-black text-[#5B172E] text-base">
                      ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="pt-3 border-t border-stone-200 flex items-center justify-between">
                <button
                  type="button"
                  onClick={closePoModal}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 hover:bg-stone-100 transition-colors cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl text-xs font-bold text-white bg-[#5B172E] hover:bg-[#431021] shadow-xs cursor-pointer transition-all disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                      <span>Generating Purchase Order...</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Finalize &amp; Generate PO ({poNumber})</span>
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
