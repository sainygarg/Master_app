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
  Hash,
  Download,
  AlertCircle
} from 'lucide-react';
import { fetchPOStageIndents as fetchIndents, fetchIndents as fetchAllIndents, groupIndentsByNumber, createPurchaseOrder, generateNextPONumber } from '../services/purchaseService';
import { fetchMasters, getCachedMasters } from '../../order-to-delivery/utils/masterDirectoryService';
import { useUnifiedAuth } from '../../../core/auth/UnifiedAuthContext';
import { useToastAlert } from '../../../core/context/ToastAlertContext';
import { canModify, isApexAdmin } from '../../order-to-delivery/utils/userAuthService';

export default function PO() {
  const { user } = useUnifiedAuth();
  const { showToast } = useToastAlert();
  const canEdit = isApexAdmin(user) || canModify(user, '/purchase/po');

  const poParam = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('po') : null;
  const [sharedPoItems, setSharedPoItems] = useState(null);

  useEffect(() => {
    if (!poParam) return;
    fetchAllIndents()
      .then((all) => {
        const matched = (all || []).filter(
          (i) => String(i.poNumber || '').toLowerCase() === poParam.toLowerCase()
        );
        setSharedPoItems(matched);
      })
      .catch(() => setSharedPoItems([]));
  }, [poParam]);

  const [indents, setIndents] = useState([]);
  const [historyIndents, setHistoryIndents] = useState([]);
  const [activeTab, setActiveTab] = useState('template'); // 'template' | 'history'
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
  const [poItems, setPoItems] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const allIndents = await fetchIndents();

      // Pending Tab: Indents ready for PO creation (currentStage === 'po'), grouped by indentNumber
      const poReady = groupIndentsByNumber(
        (allIndents || []).filter((i) => i.currentStage === 'po')
      );
      setIndents(poReady);

      // History Tab: Indents that have moved past PO (to vendor_follow_up, receiving, qc, etc.)
      const pastPO = groupIndentsByNumber(
        (allIndents || []).filter(
          (i) => i.poNumber || ['vendor_follow_up', 'receiving', 'quality_check', 'return', 'completed'].includes(i.currentStage)
        )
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

  // Handle selection of indent from the top selector dropdown
  const handleIndentSelect = (indentId) => {
    if (!indentId) {
      setSelectedIndent(null);
      setSelectedVendorId('');
      setVendorName('');
      setVendorContactPerson('');
      setVendorPhone('');
      setVendorAddress('');
      setVendorGst('');
      setVendorPaymentTerm('');
      setMaterialName('');
      setSpecification('');
      setColor('');
      setQuantity('');
      setUom('');
      setRate('');
      setDeliveryDate('');
      setPoItems([]);
      return;
    }

    const matched = (indents || []).find((i) => String(i.id) === String(indentId) || i.indentNumber === indentId);
    if (!matched) return;

    setSelectedIndent(matched);
    setPoNumber(generateNextPONumber());

    // Auto-fill Vendor Details (Locked)
    setSelectedVendorId(matched.vendorId || matched.vendorName || '');
    setVendorName(matched.vendorName || '');
    setVendorContactPerson(matched.vendorContactPerson || '');
    setVendorPhone(matched.vendorPhone || '');
    setVendorAddress(matched.vendorAddress || '');
    setVendorGst(matched.vendorGst || '');
    setVendorPaymentTerm(matched.paymentTerm || '');

    // Auto-fill Indent Details (Editable)
    setMaterialName(matched.materialName || '');
    setSpecification(matched.specification || '');
    setColor(matched.color || '');
    setQuantity(matched.approvedQuantity || matched.quantity || '');
    setUom(matched.uom || 'Meters');
    setRate(matched.rate !== null && matched.rate !== undefined ? String(matched.rate) : (matched.quotationRate ? String(matched.quotationRate) : ''));
    setDeliveryDate(matched.deliveryDate || '');
    setTaxPercent(5);
    setPoNotes(`Ref Indent: ${matched.indentNumber}. Please supply strictly as per specifications.`);
    setPoItems(
      (matched.items || [matched]).map((it) => ({
        id: it.id,
        materialName: it.materialName || '',
        color: it.color || '',
        reqQty: it.quantity || 0,
        approvedQty: it.approvedQuantity || it.quantity || 0,
        quantity: it.approvedQuantity || it.quantity || '',
        uom: it.uom || 'Meters',
        rate: it.rate !== null && it.rate !== undefined ? String(it.rate) : (it.quotationRate ? String(it.quotationRate) : '')
      }))
    );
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

  const handlePoItemChange = (idx, field, value) => {
    setPoItems((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  // Calculations (aggregated across all selected materials for the chosen vendor)
  const selectedPoItems = poItems.filter((it) => it.selected !== false);
  const numTaxPercent = parseFloat(taxPercent) || 0;
  const subtotal = selectedPoItems.length > 0
    ? selectedPoItems.reduce((sum, it) => sum + (parseFloat(it.quantity) || 0) * (parseFloat(it.rate) || 0), 0)
    : 0;
  const taxAmount = (subtotal * numTaxPercent) / 100;
  const grandTotal = subtotal + taxAmount;

  // Distinct vendors that have indents ready for PO generation
  const availableVendors = React.useMemo(() => {
    const seen = new Set();
    const list = [];
    (indents || []).forEach((i) => {
      const name = (i.vendorName || '').trim();
      if (name && !seen.has(name.toLowerCase())) {
        seen.add(name.toLowerCase());
        list.push(name);
      }
    });
    return list;
  }, [indents]);

  const handleVendorSelect = (chosenVendorName) => {
    if (!chosenVendorName) {
      handleIndentSelect('');
      return;
    }
    const vendorIndents = (indents || []).filter(
      (i) => (i.vendorName || '').trim().toLowerCase() === chosenVendorName.toLowerCase()
    );
    if (vendorIndents.length === 0) return;

    const first = vendorIndents[0];
    setSelectedIndent(first);
    setPoNumber(generateNextPONumber());
    setSelectedVendorId(first.vendorId || first.vendorName || '');
    setVendorName(first.vendorName || '');
    setVendorContactPerson(first.vendorContactPerson || '');
    setVendorPhone(first.vendorPhone || '');
    setVendorAddress(first.vendorAddress || '');
    setVendorGst(first.vendorGst || '');
    setVendorPaymentTerm(first.paymentTerm || '');
    setDeliveryDate(first.deliveryDate || '');
    setTaxPercent(5);

    const indentNums = vendorIndents.map((i) => i.indentNumber).filter(Boolean);
    setPoNotes(`Ref Indents: ${indentNums.join(', ')}. Please supply strictly as per specifications.`);

    const flattened = [];
    vendorIndents.forEach((ind) => {
      (ind.items || [ind]).forEach((it) => {
        flattened.push({
          id: it.id,
          indentNumber: ind.indentNumber,
          materialName: it.materialName || '',
          color: it.color || '',
          reqQty: it.quantity || 0,
          approvedQty: it.approvedQuantity || it.quantity || 0,
          quantity: it.approvedQuantity || it.quantity || '',
          uom: it.uom || 'Meters',
          rate: it.rate !== null && it.rate !== undefined ? String(it.rate) : (it.quotationRate ? String(it.quotationRate) : ''),
          selected: true
        });
      });
    });
    setPoItems(flattened);
  };

  // Print / PDF Handler
  const handlePrintPo = () => {
    window.print();
  };

  // Handle PO Generation Submission
  const handleGeneratePoSubmit = async (e) => {
    e.preventDefault();
    if (!selectedIndent) return;

    if (!vendorName) {
      showToast('Please select a valid vendor for the Purchase Order.', 'error');
      return;
    }
    if (selectedPoItems.length === 0) {
      showToast('Please select at least one item for the Purchase Order.', 'error');
      return;
    }
    for (let i = 0; i < selectedPoItems.length; i++) {
      const it = selectedPoItems[i];
      if (!it.materialName?.trim()) {
        showToast(`Item #${i + 1}: Material Name is required.`, 'error');
        return;
      }
      if (!parseFloat(it.quantity) || parseFloat(it.quantity) <= 0) {
        showToast(`Item #${i + 1}: Please enter a valid order quantity.`, 'error');
        return;
      }
      if (!parseFloat(it.rate) || parseFloat(it.rate) <= 0) {
        showToast(`Item #${i + 1}: Please enter a valid rate per unit.`, 'error');
        return;
      }
    }

    setSubmitting(true);
    try {
      const firstItem = selectedPoItems[0] || {};
      const res = await createPurchaseOrder({
        indentId: selectedIndent.id,
        indentNumber: selectedIndent.indentNumber,
        poItems: selectedPoItems,
        poNumber,
        vendorId: selectedVendorId,
        vendorName,
        vendorContactPerson,
        vendorPhone,
        vendorAddress,
        vendorGst,
        materialName: (firstItem.materialName || materialName).trim(),
        specification: specification.trim(),
        color: (firstItem.color || color).trim(),
        quantity: parseFloat(firstItem.quantity) || parseFloat(quantity) || 0,
        uom: firstItem.uom || uom,
        rate: parseFloat(firstItem.rate) || parseFloat(rate) || 0,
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
      handleIndentSelect('');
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
    if (poParam) {
    if (sharedPoItems === null) {
      return (
        <div className="py-6 px-4 text-center text-xs text-stone-500">
          Loading Purchase Order {poParam}...
        </div>
      );
    }
    if (sharedPoItems.length === 0) {
      return (
        <div className="py-6 px-4 text-center text-xs text-stone-500">
          Purchase Order <strong>{poParam}</strong> not found.
        </div>
      );
    }
    const first = sharedPoItems[0] || {};
    const subtotal = sharedPoItems.reduce(
      (s, it) => s + Number(it.quantity ?? it.approvedQuantity ?? 0) * Number(it.rate ?? 0),
      0
    );
    const taxAmt = sharedPoItems.reduce(
      (s, it) =>
        s + (Number(it.quantity ?? it.approvedQuantity ?? 0) * Number(it.rate ?? 0) * Number(it.tax ?? 0)) / 100,
      0
    );
    const grand = subtotal + taxAmt;
    const poDate = first.createdAt
      ? new Date(first.createdAt).toLocaleDateString('en-GB')
      : new Date().toLocaleDateString('en-GB');

    return (
      <div className="printable-paper max-w-5xl mx-auto bg-white border border-[#DECDB8] rounded-2xl p-4 sm:p-6 shadow-sm print:border-0 print:shadow-none">
        <div className="flex justify-end mb-4 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-bold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Download / Print PDF</span>
          </button>
        </div>
        <div className="text-center pb-4">
          <h1 className="font-serif text-2xl sm:text-3xl font-black text-[#431021]">SAINY COUTURE</h1>
          <p className="text-[10px] uppercase tracking-[0.25em] text-stone-500 mt-1">
            Luxury Haute Couture Atelier • Procurement Desk
          </p>
        </div>
        <div className="flex flex-wrap justify-between items-end gap-2 pb-3 border-b-2 border-[#431021]">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#431021]">PURCHASE ORDER</h2>
            <p className="text-[10px] uppercase text-stone-500">Original for Trader / Transporter / Supplier</p>
          </div>
          <div className="text-right text-xs">
            <div className="font-bold text-[#431021]">PO No: {poParam}</div>
            <div className="text-stone-500">PO Date: {poDate}</div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5 text-xs">
          <div className="border border-[#E8DFD3] rounded-xl p-4 bg-[#FAF6F0]/40 space-y-1">
            <div className="text-[10px] uppercase font-bold text-stone-500">Vendor</div>
            <div className="font-bold text-sm text-[#431021]">{first.vendorName || '—'}</div>
            <div>Address: {first.vendorAddress || '—'}</div>
            <div>GSTIN: {first.vendorGst || '—'}</div>
            <div>Contact: {first.vendorPhone || '—'}</div>
            <div>Payment Term: {first.paymentTerm || '—'}</div>
          </div>
          <div className="border border-[#E8DFD3] rounded-xl p-4 bg-[#FAF6F0]/40 space-y-1">
            <div className="text-[10px] uppercase font-bold text-stone-500">Ship To:</div>
            <div className="font-bold text-sm text-[#431021]">SAINY COUTURE ATELIER</div>
            <div>Main Avenue, Civil Lines, Raipur, CG - 492001</div>
            <div>GSTIN: 22AAAAA0000A1Z5</div>
            <div>Expected Delivery: <strong>{first.deliveryDate || '—'}</strong></div>
          </div>
        </div>
        <div className="mt-5 border border-[#E8DFD3] rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[640px] print:min-w-0">
            <thead>
              <tr className="bg-[#FAF6F0] border-b border-[#E8DFD3] text-[10px] uppercase text-stone-600">
                <th className="py-2 px-3">S.No</th>
                <th className="py-2 px-3">Indent No.</th>
                <th className="py-2 px-3">Material</th>
                <th className="py-2 px-3">Color</th>
                <th className="py-2 px-3 text-right">PO Qty</th>
                <th className="py-2 px-3">UOM</th>
                <th className="py-2 px-3 text-right">Rate</th>
                <th className="py-2 px-3 text-right">Tax</th>
                <th className="py-2 px-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DFD3]">
              {sharedPoItems.map((it, idx) => {
                const q = Number(it.quantity ?? it.approvedQuantity ?? 0);
                const r = Number(it.rate ?? 0);
                const t = Number(it.tax ?? 0);
                return (
                  <tr key={it.id}>
                    <td className="py-2 px-3">{idx + 1}</td>
                    <td className="py-2 px-3 font-mono">{it.indentNumber || '—'}</td>
                    <td className="py-2 px-3 font-semibold">{it.materialName || '—'}</td>
                    <td className="py-2 px-3">{it.color || '—'}</td>
                    <td className="py-2 px-3 text-right">{q}</td>
                    <td className="py-2 px-3">{it.uom || '—'}</td>
                    <td className="py-2 px-3 text-right">₹{r}</td>
                    <td className="py-2 px-3 text-right">{t}%</td>
                    <td className="py-2 px-3 text-right font-bold">₹{(q * r * (1 + t / 100)).toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-5 flex justify-end">
          <div className="w-full sm:w-72 border border-[#E8DFD3] rounded-xl p-4 bg-[#FAF6F0]/40 space-y-1.5 text-xs">
            <div className="flex justify-between"><span>Taxable Subtotal:</span><span>₹{subtotal.toFixed(2)}</span></div>
            <div className="flex justify-between"><span>Tax Amount:</span><span>₹{taxAmt.toFixed(2)}</span></div>
            <div className="flex justify-between pt-2 border-t border-[#E8DFD3] font-black text-sm text-[#431021]">
              <span>Grand Total:</span><span>₹{grand.toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
      item.indentNumber?.toLowerCase().includes(q) ||
      item.materialName?.toLowerCase().includes(q) ||
      item.vendorName?.toLowerCase().includes(q) ||
      item.poNumber?.toLowerCase().includes(q) ||
      item.requester?.toLowerCase().includes(q) ||
      item.vendorType?.toLowerCase().includes(q)
    );
  });

  if (poParam) {
    if (sharedPoItems === null) {
      return (
        <div className="py-6 px-4 text-center text-xs text-stone-500">
          Loading Purchase Order {poParam}...
        </div>
      );
    }
    if (sharedPoItems.length === 0) {
      return (
        <div className="py-6 px-4 text-center text-xs text-stone-500">
          Purchase Order <strong>{poParam}</strong> not found.
        </div>
      );
    }
    const first = sharedPoItems[0] || {};
    const subtotal = sharedPoItems.reduce(
      (s, it) => s + Number(it.quantity ?? it.approvedQuantity ?? 0) * Number(it.rate ?? 0),
      0
    );
    const taxAmt = sharedPoItems.reduce(
      (s, it) =>
        s + (Number(it.quantity ?? it.approvedQuantity ?? 0) * Number(it.rate ?? 0) * Number(it.tax ?? 0)) / 100,
      0
    );
    const grand = subtotal + taxAmt;
    const poDate = first.createdAt
      ? new Date(first.createdAt).toLocaleDateString('en-GB')
      : new Date().toLocaleDateString('en-GB');

    return (
      <div className="printable-paper max-w-5xl mx-auto bg-white border border-[#DECDB8] rounded-2xl p-4 sm:p-6 shadow-sm print:border-0 print:shadow-none">
        <div className="flex justify-end mb-4 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-bold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Download / Print PDF</span>
          </button>
        </div>
        <div className="text-center pb-4">
          <h1 className="font-serif text-2xl sm:text-3xl font-black text-[#431021]">SAINY COUTURE</h1>
          <p className="text-[10px] uppercase tracking-[0.25em] text-stone-500 mt-1">
            Luxury Haute Couture Atelier • Procurement Desk
          </p>
        </div>
        <div className="flex flex-wrap justify-between items-end gap-2 pb-3 border-b-2 border-[#431021]">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#431021]">PURCHASE ORDER</h2>
            <p className="text-[10px] uppercase text-stone-500">Original for Trader / Transporter / Supplier</p>
          </div>
          <div className="text-right text-xs">
            <div className="font-bold text-[#431021]">PO No: {poParam}</div>
            <div className="text-stone-500">PO Date: {poDate}</div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5 text-xs">
          <div className="border border-[#E8DFD3] rounded-xl p-4 bg-[#FAF6F0]/40 space-y-1">
            <div className="text-[10px] uppercase font-bold text-stone-500">Vendor</div>
            <div className="font-bold text-sm text-[#431021]">{first.vendorName || '—'}</div>
            <div>Address: {first.vendorAddress || '—'}</div>
            <div>GSTIN: {first.vendorGst || '—'}</div>
            <div>Contact: {first.vendorPhone || '—'}</div>
            <div>Payment Term: {first.paymentTerm || '—'}</div>
          </div>
          <div className="border border-[#E8DFD3] rounded-xl p-4 bg-[#FAF6F0]/40 space-y-1">
            <div className="text-[10px] uppercase font-bold text-stone-500">Ship To:</div>
            <div className="font-bold text-sm text-[#431021]">SAINY COUTURE ATELIER</div>
            <div>Main Avenue, Civil Lines, Raipur, CG - 492001</div>
            <div>GSTIN: 22AAAAA0000A1Z5</div>
            <div>Expected Delivery: <strong>{first.deliveryDate || '—'}</strong></div>
          </div>
        </div>
        <div className="mt-5 border border-[#E8DFD3] rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[640px] print:min-w-0">
            <thead>
              <tr className="bg-[#FAF6F0] border-b border-[#E8DFD3] text-[10px] uppercase text-stone-600">
                <th className="py-2 px-3">S.No</th>
                <th className="py-2 px-3">Indent No.</th>
                <th className="py-2 px-3">Material</th>
                <th className="py-2 px-3">Color</th>
                <th className="py-2 px-3 text-right">PO Qty</th>
                <th className="py-2 px-3">UOM</th>
                <th className="py-2 px-3 text-right">Rate</th>
                <th className="py-2 px-3 text-right">Tax</th>
                <th className="py-2 px-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DFD3]">
              {sharedPoItems.map((it, idx) => {
                const q = Number(it.quantity ?? it.approvedQuantity ?? 0);
                const r = Number(it.rate ?? 0);
                const t = Number(it.tax ?? 0);
                return (
                  <tr key={it.id}>
                    <td className="py-2 px-3">{idx + 1}</td>
                    <td className="py-2 px-3 font-mono">{it.indentNumber || '—'}</td>
                    <td className="py-2 px-3 font-semibold">{it.materialName || '—'}</td>
                    <td className="py-2 px-3">{it.color || '—'}</td>
                    <td className="py-2 px-3 text-right">{q}</td>
                    <td className="py-2 px-3">{it.uom || '—'}</td>
                    <td className="py-2 px-3 text-right">₹{r}</td>
                    <td className="py-2 px-3 text-right">{t}%</td>
                    <td className="py-2 px-3 text-right font-bold">₹{(q * r * (1 + t / 100)).toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-5 flex justify-end">
          <div className="w-full sm:w-72 border border-[#E8DFD3] rounded-xl p-4 bg-[#FAF6F0]/40 space-y-1.5 text-xs">
            <div className="flex justify-between"><span>Taxable Subtotal:</span><span>₹{subtotal.toFixed(2)}</span></div>
            <div className="flex justify-between"><span>Tax Amount:</span><span>₹{taxAmt.toFixed(2)}</span></div>
            <div className="flex justify-between pt-2 border-t border-[#E8DFD3] font-black text-sm text-[#431021]">
              <span>Grand Total:</span><span>₹{grand.toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3.5">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-serif text-2xl font-bold text-[#431021]">Purchase Orders (PO)</h1>
          </div>
          <p className="text-xs text-stone-500 mt-1">
            Generate and print official Purchase Orders. Select an approved indent below to auto-fill the PO document.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* View Mode Toggle: PO Template vs PO History */}
          <div className="flex items-center gap-1 p-1 bg-stone-100 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('template')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'template'
                  ? 'bg-white text-[#5B172E] shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              PO Generator
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'history'
                  ? 'bg-white text-[#5B172E] shadow-2xs'
                  : 'text-stone-600 hover:text-stone-900'
              }`}
            >
              PO History ({historyIndents.length})
            </button>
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
      </div>

      {activeTab === 'template' ? (
        /* =========================================================================
            IN-PAGE PURCHASE ORDER & RECEIPT TEMPLATE
            Matching DRINQKART layout:
            - Top Actions Bar (Preview PDF / Print, Generate & Submit PO)
            - Atelier Header (SAINY COUTURE)
            - Dual Box Header: VENDOR (Party Dropdown + Auto-fill) and SHIP TO
            - Items Table (S.No, Indent Ref, Item Name, Req Qty, Approved Qty, PO Qty, Rate, Tax, Total)
            - Financial Summary & Authorized Signatory Receipt Footer
        ========================================================================= */
        <div className="bg-white rounded-2xl border border-[#DECDB8] shadow-sm overflow-hidden">
          
          {/* Top Actions Bar (Directly Above Document) */}
          <div className="p-4 px-6 bg-gradient-to-r from-[#FAF6F0] via-[#F6EFE6] to-[#F3ECE2] dark:bg-none dark:bg-[#191D24] border-b border-[#E8DFD3] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 print:hidden">
            <div>
              <span className="text-[10px] uppercase tracking-wider font-bold text-[#9B783E] block">
                Purchase Order Document Console
              </span>
              <p className="text-xs text-stone-600 font-medium">
                Select an approved indent in the dropdown below to auto-fill the PO template
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handlePrintPo}
                disabled={!selectedIndent}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-[#5B172E] bg-white border border-[#DECDB8] hover:bg-[#FAF6F0] transition-colors shadow-2xs cursor-pointer disabled:opacity-40"
              >
                <Printer className="w-3.5 h-3.5 text-[#9B783E]" />
                <span>Preview PDF / Print</span>
              </button>

              <button
                type="button"
                onClick={handleGeneratePoSubmit}
                disabled={submitting || !selectedIndent}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-xl text-xs font-bold text-white bg-[#5B172E] hover:bg-[#431021] shadow-xs cursor-pointer transition-all disabled:opacity-40"
              >
                {submitting ? (
                  <>
                    <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                    <span>Submitting PO...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Generate &amp; Submit PO</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <style>{`
            @page {
              size: A4 portrait;
              margin: 8mm;
            }
            @media print {
              html, body, #root, #root * {
                overflow: visible !important;
                height: auto !important;
              }
              body * {
                visibility: hidden !important;
              }
              #po-print-area, #po-print-area * {
                visibility: visible !important;
              }
              #po-print-area {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 98% !important;
                padding: 8px !important;
                margin: 0 !important;
                background: #ffffff !important;
                zoom: 0.80;
              }
              #po-print-area select {
                display: none !important;
              }
              #po-print-area table {
                width: 100% !important;
                min-width: 0 !important;
                table-layout: auto !important;
              }
              #po-print-area th,
              #po-print-area td {
                padding: 5px 6px !important;
              }
              #po-print-area .md\\:grid-cols-2 {
                grid-template-columns: repeat(2, minmax(0, 1fr)) !important;
              }
              #po-print-area .md\\:grid-cols-12 {
                grid-template-columns: repeat(12, minmax(0, 1fr)) !important;
              }
              #po-print-area .md\\:col-span-7 {
                grid-column: span 7 / span 7 !important;
              }
              #po-print-area .md\\:col-span-5 {
                grid-column: span 5 / span 5 !important;
              }
              #po-print-area input,
              #po-print-area select,
              #po-print-area textarea {
                border: none !important;
                background: transparent !important;
                box-shadow: none !important;
                appearance: none !important;
                -webkit-appearance: none !important;
                padding-left: 0 !important;
                padding-right: 0 !important;
              }
            }
          `}</style>
          <div id="po-print-area" className="p-6 sm:p-8 space-y-6">
            
            {/* Atelier Brand Center Title */}
            <div className="text-center pb-3 border-b border-stone-200">
              <h2 className="font-serif text-2xl sm:text-3xl font-extrabold text-[#431021] tracking-widest uppercase">
                SAINY COUTURE
              </h2>
              <span className="text-[10px] text-stone-500 tracking-wider uppercase font-medium">
                Luxury Haute Couture Atelier • Procurement Desk
              </span>
            </div>

            {/* Document Header Bar */}
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between pb-4 border-b-2 border-[#5B172E] gap-4">
              <div>
                <h3 className="font-serif text-xl font-bold text-[#431021] tracking-wide uppercase">
                  PURCHASE ORDER
                </h3>
                <span className="text-[10px] font-bold text-[#9B783E] uppercase tracking-wider block mt-0.5">
                  ORIGINAL FOR TRADER / TRANSPORTER / SUPPLIER
                </span>
              </div>

              <div className="sm:text-right space-y-1">
                <div className="text-xs font-bold text-stone-800">
                  PO No: <span className="font-mono text-[#5B172E] text-sm">{poNumber || '2026/PO-XXXX'}</span>
                </div>
                <div className="text-xs text-stone-600">
                  PO Date: <span className="font-semibold text-stone-900">{new Date().toLocaleDateString('en-GB')}</span>
                </div>
              </div>
            </div>

            {/* VENDOR & SHIP TO SECTION */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* LEFT CARD: VENDOR WITH PRIMARY DROPDOWN */}
              <div className="border border-[#DECDB8] rounded-xl p-4 bg-[#FAF8F5]/60 dark:bg-[#191D24] space-y-3">
                <div className="flex items-center justify-between border-b border-[#E8DFD3] pb-1.5">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#9B783E]">
                    VENDOR
                  </span>
                  {selectedIndent?.vendorType && (
                    <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      (selectedIndent.vendorType || '').toLowerCase().includes('party')
                        ? 'bg-purple-100 text-purple-800 border border-purple-200'
                        : 'bg-blue-100 text-blue-800 border border-blue-200'
                    }`}>
                      <Building2 className="w-3 h-3" />
                      <span>{selectedIndent.vendorType} Vendor</span>
                    </span>
                  )}
                </div>

                {/* Primary Dropdown: Select Vendor (only vendors with PO-ready indents) */}
                <div>
                  <select
                    value={vendorName || ''}
                    onChange={(e) => handleVendorSelect(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-[#DECDB8] bg-white text-[#5B172E] font-bold focus:outline-hidden focus:border-[#9B783E] shadow-2xs cursor-pointer"
                  >
                    <option value="">-- Select Vendor --</option>
                    {availableVendors.map((vName) => (
                      <option key={vName} value={vName}>
                        {vName}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Party Name (Retrieved from selected indent - No separate dropdown) */}
                <div className="pt-1">
                  <div className="text-[10px] font-bold uppercase text-stone-500 mb-0.5">
                    Party Name
                  </div>
                  <div className="font-bold text-sm text-[#431021]">
                    {vendorName ? (
                      <span className="flex items-center gap-1.5">
                        <span>{vendorName}</span>
                        {vendorPhone && (
                          <span className="text-xs font-mono font-normal text-stone-500">
                            ({vendorPhone})
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-stone-400 italic font-normal text-xs">
                        Select an indent above to view vendor
                      </span>
                    )}
                  </div>
                </div>

                {/* Auto-filled Vendor Details */}
                <div className="pt-2 border-t border-[#E8DFD3] text-xs text-stone-700 space-y-1">
                  <div>
                    <span className="font-semibold text-stone-500">Address: </span>
                    <span>{vendorAddress || '—'}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-stone-500">GSTIN: </span>
                    <span className="font-mono font-bold text-stone-800">{vendorGst || '—'}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-stone-500">Contact Name: </span>
                    <span>{vendorContactPerson || '—'}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-stone-500">Contact: </span>
                    <span className="font-mono">{vendorPhone || '—'}</span>
                  </div>
                  <div>
                    <span className="font-semibold text-stone-500">Payment Term: </span>
                    <span className="font-semibold text-[#5B172E]">{vendorPaymentTerm || '—'}</span>
                  </div>
                </div>
              </div>

              {/* RIGHT CARD: SHIP TO */}
              <div className="border border-[#DECDB8] rounded-xl p-4 bg-[#FAF8F5]/60 dark:bg-[#191D24] flex flex-col justify-between space-y-3">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#9B783E] block border-b border-[#E8DFD3] pb-1.5">
                    SHIP TO:
                  </span>

                  <div className="pt-2 text-xs text-stone-700 space-y-1.5">
                    <div className="font-serif font-bold text-base text-[#431021]">
                      SAINY COUTURE ATELIER
                    </div>
                    <div>
                      <span className="font-semibold text-stone-500">Address: </span>
                      <span>Sainy Couture Atelier, Main Avenue, Civil Lines, Raipur, Chhattisgarh - 492001</span>
                    </div>
                    <div>
                      <span className="font-semibold text-stone-500">GSTIN: </span>
                      <span className="font-mono font-bold text-stone-800">22AAAAA0000A1Z5</span>
                    </div>
                    <div>
                      <span className="font-semibold text-stone-500">Contact: </span>
                      <span className="font-mono">+91 1234567890</span>
                    </div>
                    <div>
                      <span className="font-semibold text-stone-500">Email: </span>
                      <span className="font-mono text-stone-800">purchase@sainycouture.com</span>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E8DFD3] flex items-center justify-between text-xs">
                  <span className="text-stone-500">Expected Delivery:</span>
                  <input
                    type="date"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="px-2.5 py-1 rounded-lg border border-[#DECDB8] bg-white text-xs font-semibold focus:outline-hidden"
                  />
                </div>
              </div>
            </div>

            {/* SORT & SELECTION STATUS BAR */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
              <div className="flex items-center gap-2 text-xs">
                <span className="text-stone-400 font-bold uppercase text-[10px]">Sort:</span>
                <span className="px-3 py-1 rounded-lg border border-[#DECDB8] bg-[#FAF8F5] text-stone-700 font-medium">
                  Sort by Name (A-Z)
                </span>
                <span className="px-3 py-1 rounded-lg border border-stone-200 bg-white text-stone-500">
                  Sort by Priority
                </span>
              </div>

              {selectedIndent && (
                <div className="text-xs text-stone-500">
                  Active Indent: <strong className="text-[#5B172E] font-mono">{selectedIndent.indentNumber}</strong> ({selectedIndent.requester})
                </div>
              )}
            </div>

            {/* ITEMS LIST TABLE */}
            <div className="border border-[#DECDB8] rounded-xl overflow-x-auto shadow-2xs">
              <table className="w-full text-xs text-left min-w-[820px]">
                <thead className="bg-[#FAF6F0] text-stone-600 uppercase text-[10px] tracking-wider border-b border-[#E8DFD3]">
                  <tr>
                    <th className="px-3 py-3 w-10 text-center font-bold">S.No</th>
                    <th className="px-3 py-3 font-bold w-24">Indent No.</th>
                    <th className="px-3 py-3 font-bold min-w-[180px]">Material Name</th>
                    <th className="px-3 py-3 font-bold w-24">Color</th>
                    <th className="px-3 py-3 font-bold w-24 text-right">Approved Qty</th>
                    <th className="px-3 py-3 font-bold w-28 text-right">PO Qty</th>
                    <th className="px-3 py-3 font-bold w-20">UOM</th>
                    <th className="px-3 py-3 font-bold w-28 text-right">Rate / Unit (₹)</th>
                    <th className="px-3 py-3 font-bold w-20 text-right">Tax (%)</th>
                    <th className="px-3 py-3 font-bold w-32 text-right">Total (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E8DFD3]/60 bg-white">
                  {!selectedIndent ? (
                    <tr>
                      <td colSpan={10} className="p-8 text-center text-stone-400">
                        <div className="font-semibold text-stone-600 mb-1">
                          Please select an indent above to view and edit the items list.
                        </div>
                        <p className="text-[11px] text-stone-400">
                          {indents.length} indents are currently ready for Purchase Order generation.
                        </p>
                      </td>
                    </tr>
                  ) : (
                    poItems.map((it, idx) => {
                      const rowQty = parseFloat(it.quantity) || 0;
                      const rowRate = parseFloat(it.rate) || 0;
                      const rowTotal = rowQty * rowRate * (1 + numTaxPercent / 100);
                      if (poParam) {
    if (sharedPoItems === null) {
      return (
        <div className="py-6 px-4 text-center text-xs text-stone-500">
          Loading Purchase Order {poParam}...
        </div>
      );
    }
    if (sharedPoItems.length === 0) {
      return (
        <div className="py-6 px-4 text-center text-xs text-stone-500">
          Purchase Order <strong>{poParam}</strong> not found.
        </div>
      );
    }
    const first = sharedPoItems[0] || {};
    const subtotal = sharedPoItems.reduce(
      (s, it) => s + Number(it.quantity ?? it.approvedQuantity ?? 0) * Number(it.rate ?? 0),
      0
    );
    const taxAmt = sharedPoItems.reduce(
      (s, it) =>
        s + (Number(it.quantity ?? it.approvedQuantity ?? 0) * Number(it.rate ?? 0) * Number(it.tax ?? 0)) / 100,
      0
    );
    const grand = subtotal + taxAmt;
    const poDate = first.createdAt
      ? new Date(first.createdAt).toLocaleDateString('en-GB')
      : new Date().toLocaleDateString('en-GB');

    return (
      <div className="printable-paper max-w-5xl mx-auto bg-white border border-[#DECDB8] rounded-2xl p-4 sm:p-6 shadow-sm print:border-0 print:shadow-none">
        <div className="flex justify-end mb-4 print:hidden">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5B172E] hover:bg-[#431021] text-white text-xs font-bold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Download / Print PDF</span>
          </button>
        </div>
        <div className="text-center pb-4">
          <h1 className="font-serif text-2xl sm:text-3xl font-black text-[#431021]">SAINY COUTURE</h1>
          <p className="text-[10px] uppercase tracking-[0.25em] text-stone-500 mt-1">
            Luxury Haute Couture Atelier • Procurement Desk
          </p>
        </div>
        <div className="flex flex-wrap justify-between items-end gap-2 pb-3 border-b-2 border-[#431021]">
          <div>
            <h2 className="font-serif text-lg font-bold text-[#431021]">PURCHASE ORDER</h2>
            <p className="text-[10px] uppercase text-stone-500">Original for Trader / Transporter / Supplier</p>
          </div>
          <div className="text-right text-xs">
            <div className="font-bold text-[#431021]">PO No: {poParam}</div>
            <div className="text-stone-500">PO Date: {poDate}</div>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5 text-xs">
          <div className="border border-[#E8DFD3] rounded-xl p-4 bg-[#FAF6F0]/40 space-y-1">
            <div className="text-[10px] uppercase font-bold text-stone-500">Vendor</div>
            <div className="font-bold text-sm text-[#431021]">{first.vendorName || '—'}</div>
            <div>Address: {first.vendorAddress || '—'}</div>
            <div>GSTIN: {first.vendorGst || '—'}</div>
            <div>Contact: {first.vendorPhone || '—'}</div>
            <div>Payment Term: {first.paymentTerm || '—'}</div>
          </div>
          <div className="border border-[#E8DFD3] rounded-xl p-4 bg-[#FAF6F0]/40 space-y-1">
            <div className="text-[10px] uppercase font-bold text-stone-500">Ship To:</div>
            <div className="font-bold text-sm text-[#431021]">SAINY COUTURE ATELIER</div>
            <div>Main Avenue, Civil Lines, Raipur, CG - 492001</div>
            <div>GSTIN: 22AAAAA0000A1Z5</div>
            <div>Expected Delivery: <strong>{first.deliveryDate || '—'}</strong></div>
          </div>
        </div>
        <div className="mt-5 border border-[#E8DFD3] rounded-xl overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[640px] print:min-w-0">
            <thead>
              <tr className="bg-[#FAF6F0] border-b border-[#E8DFD3] text-[10px] uppercase text-stone-600">
                <th className="py-2 px-3">S.No</th>
                <th className="py-2 px-3">Indent No.</th>
                <th className="py-2 px-3">Material</th>
                <th className="py-2 px-3">Color</th>
                <th className="py-2 px-3 text-right">PO Qty</th>
                <th className="py-2 px-3">UOM</th>
                <th className="py-2 px-3 text-right">Rate</th>
                <th className="py-2 px-3 text-right">Tax</th>
                <th className="py-2 px-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8DFD3]">
              {sharedPoItems.map((it, idx) => {
                const q = Number(it.quantity ?? it.approvedQuantity ?? 0);
                const r = Number(it.rate ?? 0);
                const t = Number(it.tax ?? 0);
                return (
                  <tr key={it.id}>
                    <td className="py-2 px-3">{idx + 1}</td>
                    <td className="py-2 px-3 font-mono">{it.indentNumber || '—'}</td>
                    <td className="py-2 px-3 font-semibold">{it.materialName || '—'}</td>
                    <td className="py-2 px-3">{it.color || '—'}</td>
                    <td className="py-2 px-3 text-right">{q}</td>
                    <td className="py-2 px-3">{it.uom || '—'}</td>
                    <td className="py-2 px-3 text-right">₹{r}</td>
                    <td className="py-2 px-3 text-right">{t}%</td>
                    <td className="py-2 px-3 text-right font-bold">₹{(q * r * (1 + t / 100)).toFixed(2)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="mt-5 flex justify-end">
          <div className="w-full sm:w-72 border border-[#E8DFD3] rounded-xl p-4 bg-[#FAF6F0]/40 space-y-1.5 text-xs">
            <div className="flex justify-between"><span>Taxable Subtotal:</span><span>₹{subtotal.toFixed(2)}</span></div>
            <div className="flex justify-between"><span>Tax Amount:</span><span>₹{taxAmt.toFixed(2)}</span></div>
            <div className="flex justify-between pt-2 border-t border-[#E8DFD3] font-black text-sm text-[#431021]">
              <span>Grand Total:</span><span>₹{grand.toFixed(2)}</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
                        <tr key={it.id || idx} className="hover:bg-amber-50/20">
                          <td className="px-3 py-3 text-center font-bold text-stone-500">{idx + 1}</td>

                          <td className="px-3 py-3 font-bold text-[#5B172E] whitespace-nowrap">
                            {it.indentNumber || '—'}
                          </td>

                          <td className="px-3 py-3">
                            <input
                              type="text"
                              required
                              value={it.materialName}
                              onChange={(e) => handlePoItemChange(idx, 'materialName', e.target.value)}
                              placeholder="Material name"
                              className="w-full px-2.5 py-1.5 rounded border border-[#DECDB8] font-bold text-stone-900 focus:outline-hidden text-xs"
                            />
                          </td>

                          <td className="px-3 py-3">
                            <input
                              type="text"
                              value={it.color}
                              onChange={(e) => handlePoItemChange(idx, 'color', e.target.value)}
                              placeholder="Color"
                              className="w-full px-2 py-1 rounded border border-[#DECDB8] text-stone-800 focus:outline-hidden text-xs"
                            />
                          </td>

                          <td className="px-3 py-3 text-right font-mono font-bold text-emerald-800">
                            {Number(it.approvedQty || 0).toLocaleString()}
                          </td>

                          <td className="px-3 py-3 text-right">
                            <input
                              type="number"
                              step="any"
                              min="0.1"
                              required
                              value={it.quantity}
                              onChange={(e) => handlePoItemChange(idx, 'quantity', e.target.value)}
                              className="w-20 px-2 py-1 text-right rounded border border-[#DECDB8] font-bold font-mono text-stone-900 focus:outline-hidden text-xs"
                            />
                          </td>

                          <td className="px-3 py-3">
                            <input
                              type="text"
                              value={it.uom}
                              onChange={(e) => handlePoItemChange(idx, 'uom', e.target.value)}
                              placeholder="UOM"
                              className="w-16 px-2 py-1 rounded border border-[#DECDB8] text-stone-700 focus:outline-hidden text-xs"
                            />
                          </td>

                          <td className="px-3 py-3 text-right">
                            <input
                              type="number"
                              step="any"
                              min="0"
                              required
                              value={it.rate}
                              onChange={(e) => handlePoItemChange(idx, 'rate', e.target.value)}
                              className="w-24 px-2 py-1 text-right rounded border border-[#DECDB8] font-bold font-mono text-[#5B172E] focus:outline-hidden text-xs"
                            />
                          </td>

                          <td className="px-3 py-3 text-right">
                            {idx === 0 ? (
                              <select
                                value={taxPercent}
                                onChange={(e) => setTaxPercent(e.target.value)}
                                className="px-2 py-1 rounded border border-[#DECDB8] bg-white text-xs font-medium cursor-pointer focus:outline-hidden"
                              >
                                <option value="0">0%</option>
                                <option value="5">5%</option>
                                <option value="12">12%</option>
                                <option value="18">18%</option>
                                <option value="28">28%</option>
                              </select>
                            ) : (
                              <span className="text-stone-500 font-mono text-xs">{numTaxPercent}%</span>
                            )}
                          </td>

                          <td className="px-3 py-3 text-right font-mono font-bold text-stone-900">
                            ₹{rowTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Bottom Remarks & Financial Summary */}
            {selectedIndent && (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-2">
                <div className="md:col-span-7 space-y-3">
                  <div>
                    <label className="block text-[10px] uppercase font-bold text-stone-600 mb-1">
                      Terms &amp; Special Notes
                    </label>
                    <textarea
                      rows={3}
                      value={poNotes}
                      onChange={(e) => setPoNotes(e.target.value)}
                      placeholder="Special instructions..."
                      className="w-full p-2.5 rounded-xl border border-[#DECDB8] bg-stone-50/50 focus:bg-white focus:outline-hidden text-xs resize-none"
                    />
                  </div>
                </div>

                <div className="md:col-span-5 bg-[#FAF8F5] border-2 border-[#DECDB8] rounded-xl p-4 space-y-2">
                  <div className="font-serif font-bold text-xs text-[#431021] pb-1.5 border-b border-[#E8DFD3] flex items-center justify-between">
                    <span>Summary of Charges</span>
                    <span className="text-[10px] font-mono text-stone-400">INR (₹)</span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-stone-600">
                    <span>Taxable Subtotal:</span>
                    <span className="font-mono font-bold text-stone-900">
                      ₹{subtotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs text-stone-600">
                    <span>Tax Amount ({numTaxPercent}% GST):</span>
                    <span className="font-mono font-bold text-stone-900">
                      ₹{taxAmount.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>

                  <div className="pt-2 border-t border-[#DECDB8] flex items-center justify-between">
                    <span className="font-serif font-bold text-sm text-[#431021]">Grand Total:</span>
                    <span className="font-mono font-black text-[#5B172E] text-lg">
                      ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Signatures & Seal (Receipt Style) */}
            <div className="pt-8 border-t border-stone-200 grid grid-cols-1 xs:grid-cols-2 gap-6 sm:gap-8 text-center text-xs">
              <div>
                <div className="h-14 border-b border-stone-300 flex items-end justify-center pb-1 text-stone-400 italic text-[11px]">
                  {vendorName ? `${vendorName} Sign & Stamp` : 'Supplier Signature'}
                </div>
                <div className="font-bold text-stone-700 mt-1">Vendor Acceptance</div>
                <div className="text-[10px] text-stone-400">Date &amp; Stamp</div>
              </div>

              <div>
                <div className="h-14 border-b border-stone-300 flex items-end justify-center pb-1">
                  <span className="font-serif font-bold text-[#5B172E] text-xs">
                    For SAINY COUTURE
                  </span>
                </div>
                <div className="font-bold text-stone-700 mt-1">Authorized Signatory</div>
                <div className="text-[10px] text-stone-400">Purchase Department</div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* =========================================================================
            PO HISTORY TAB
        ========================================================================= */
        <div className="bg-white rounded-2xl border border-[#DECDB8] shadow-xs overflow-hidden">
          <div className="p-4 border-b border-[#E8DFD3] flex items-center justify-between">
            <h3 className="font-serif font-bold text-sm text-[#431021]">Generated Purchase Orders Log</h3>
            <span className="text-xs text-stone-500">{historyIndents.length} total generated</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[#FAF8F5] text-stone-500 uppercase text-[10px] tracking-wider border-b border-[#E8DFD3]">
                <tr>
                  <th className="px-4 py-3 font-semibold">PO No.</th>
                  <th className="px-4 py-3 font-semibold">Indent No.</th>
                  <th className="px-4 py-3 font-semibold">Material &amp; Spec</th>
                  <th className="px-4 py-3 font-semibold">Qty &amp; UOM</th>
                  <th className="px-4 py-3 font-semibold">Vendor Name</th>
                  <th className="px-4 py-3 font-semibold">Rate</th>
                  <th className="px-4 py-3 font-semibold">Delivery Date</th>
                  <th className="px-4 py-3 font-semibold">Routing Type</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8DFD3]/60">
                {historyIndents.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-6 px-4 text-center text-stone-400">
                      No processed PO records found.
                    </td>
                  </tr>
                ) : (
                  historyIndents.map((item) => (
                    <tr key={item.id} className="hover:bg-[#FDFBF7]">
                      <td className="px-4 py-3 font-mono font-bold text-[#5B172E]">
                        {item.poNumber || '—'}
                      </td>
                      <td className="px-4 py-3 font-mono font-medium text-stone-700">
                        {item.indentNumber}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-stone-900">{item.materialName}</div>
                        {item.color && <div className="text-[10px] text-stone-500">Color: {item.color}</div>}
                      </td>
                      <td className="px-4 py-3 font-mono">
                        {Number(item.approvedQuantity || item.quantity).toLocaleString()} {item.uom}
                      </td>
                      <td className="px-4 py-3 font-bold text-stone-900">
                        {item.vendorName || '—'}
                      </td>
                      <td className="px-4 py-3 font-mono font-bold text-emerald-800">
                        {item.rate ? `₹${Number(item.rate).toLocaleString()}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-stone-700">
                        {item.deliveryDate || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[#F3ECE2] text-[#5B172E] border border-[#DECDB8]">
                          {item.vendorType || 'Regular'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Generated</span>
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
