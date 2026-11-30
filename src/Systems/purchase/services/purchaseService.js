import supabase from '../../../core/config/supabaseClient';

const TABLE = 'purchase_indents';
const APPROVALS_TABLE = 'purchase_approvals';
const LOCAL_KEY = 'sainy_purchase_indents_v1';
const LOCAL_APPROVALS_KEY = 'sainy_purchase_approvals_v1';

const readLocal = () => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
  } catch {
    return [];
  }
};

const writeLocal = (rows) => {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(rows));
  } catch {
    /* ignore */
  }
};

const readLocalApprovals = () => {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_APPROVALS_KEY) || '[]');
  } catch {
    return [];
  }
};

const writeLocalApprovals = (rows) => {
  try {
    localStorage.setItem(LOCAL_APPROVALS_KEY, JSON.stringify(rows));
  } catch {
    /* ignore */
  }
};

export const generateNextIndentNumber = (indents = []) => {
  let maxNum = 1000;
  indents.forEach((item) => {
    const m = String(item?.indentNumber || '').match(/IND-(\d+)/i);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  });
  return `IND-${maxNum + 1}`;
};

const mapIndentRow = (r) => ({
  id: r.id,
  indentNumber: r.indent_number || r.indentNumber,
  indentDate: r.indent_date || r.indentDate,
  requester: r.requester,
  priority: r.priority,
  requiredDate: r.required_date || r.requiredDate,
  materialName: r.material_name || r.materialName,
  color: r.color,
  size: r.size,
  uom: r.uom,
  quantity: r.quantity,
  approvedQuantity: r.approved_quantity ?? r.approvedQuantity ?? r.quantity,
  attachmentUrl: r.attachment_url || r.attachmentUrl,
  attachmentName: r.attachment_name || r.attachmentName,
  specification: r.specification,
  currentStage: r.current_stage || r.currentStage || 'approval',
  status: r.status || 'Pending Approval',
  vendorType: r.vendor_type || r.vendorType || '',
  vendorId: r.vendor_id || r.vendorId || '',
  vendorName: r.vendor_name || r.vendorName || '',
  vendorPhone: r.vendor_phone || r.vendorPhone || '',
  vendorAddress: r.vendor_address || r.vendorAddress || '',
  vendorGst: r.vendor_gst || r.vendorGst || '',
  vendorContactPerson: r.vendor_contact_person || r.vendorContactPerson || '',
  rate: r.rate ?? r.quotation_rate ?? r.quotationRate ?? null,
  quotationRate: r.rate ?? r.quotation_rate ?? r.quotationRate ?? null,
  deliveryDate: r.delivery_date || r.deliveryDate || '',
  paymentTerm: r.payment_term || r.paymentTerm || '',
  paymentTermCustom: r.payment_term_custom || r.paymentTermCustom || '',
  vendorSelectionRemarks: r.vendor_selection_remarks || r.vendorSelectionRemarks || '',
  vendorSelectedBy: r.vendor_selected_by || r.vendorSelectedBy || '',
  vendorSelectedAt: r.vendor_selected_at || r.vendorSelectedAt || null,
  threePartyQuotations: r.three_party_quotations || r.threePartyQuotations || null,
  approvalRemarks: r.approval_remarks || r.approvalRemarks || '',
  approvedBy: r.approved_by || r.approvedBy || '',
  approvedAt: r.approved_at || r.approvedAt || null,
  createdAt: r.created_at || r.createdAt
});

export const fetchIndents = async () => {
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    const rows = (data || []).map(mapIndentRow);
    writeLocal(rows);
    return rows;
  } catch {
    return readLocal();
  }
};

export const createIndent = async (indent) => {
  let savedRow = {
    id: indent.id || `IND-${Date.now()}`,
    indentNumber: indent.indentNumber || generateNextIndentNumber(readLocal()),
    indentDate: indent.indentDate,
    requester: indent.requester,
    priority: indent.priority,
    requiredDate: indent.requiredDate,
    materialName: indent.materialName,
    color: indent.color,
    size: indent.size,
    uom: indent.uom,
    quantity: Number(indent.quantity) || 0,
    attachmentUrl: indent.attachmentUrl || '',
    attachmentName: indent.attachmentName || '',
    specification: indent.specification || '',
    currentStage: 'approval',
    status: 'Pending Approval',
    vendorType: '',
    approvalRemarks: '',
    approvedBy: '',
    approvedAt: null,
    createdAt: new Date().toISOString()
  };

  try {
    const { data, error } = await supabase
      .from(TABLE)
      .insert({
        indent_number: null, // Auto-assigned by PostgreSQL purchase_indent_seq trigger
        indent_date: savedRow.indentDate || null,
        requester: savedRow.requester,
        priority: savedRow.priority,
        required_date: savedRow.requiredDate || null,
        material_name: savedRow.materialName,
        color: savedRow.color || null,
        size: savedRow.size || null,
        uom: savedRow.uom || null,
        quantity: savedRow.quantity,
        attachment_url: savedRow.attachmentUrl || null,
        attachment_name: savedRow.attachmentName || null,
        specification: savedRow.specification || null,
        current_stage: 'approval',
        status: 'Pending Approval'
      })
      .select()
      .single();

    if (error) throw error;
    if (data) {
      savedRow = {
        ...savedRow,
        id: data.id,
        indentNumber: data.indent_number,
        currentStage: data.current_stage || 'approval',
        status: data.status || 'Pending Approval',
        createdAt: data.created_at
      };
    }
  } catch {
    // Fallback to localStorage if purchase_indents table is not yet created
  }

  const existing = readLocal();
  writeLocal([savedRow, ...existing]);
  return savedRow;
};

/**
 * Fetch indents eligible for Approval stage:
 * - Current stage: 'approval'
 * - Status: 'Pending Approval' OR 'Hold'
 * Also returns decision history (Approved / Rejected) for review log.
 */
export const fetchApprovalIndents = async () => {
  try {
    const { data, error } = await supabase
      .from(TABLE)
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    const rows = (data || []).map(mapIndentRow);
    writeLocal(rows);
    return rows;
  } catch {
    return readLocal();
  }
};

/**
 * Submit approval action on an indent:
 * - status: 'Approved' | 'Hold' | 'Rejected'
 * - vendorType: 'Regular' | 'Three Party Approval'
 * - remarks: string
 * - approverName: string
 *
 * Rules:
 * - If Approved: current_stage moves to 'vendor_selection', status = 'Approved'
 * - If Hold: current_stage stays 'approval', status = 'Hold' (stays on approval page)
 * - If Rejected: current_stage stays 'approval', status = 'Rejected' (does NOT move forward)
 */
export const submitApproval = async ({ indentId, status, vendorType, approvedQuantity, remarks, approverName }) => {
  const approvedAt = new Date().toISOString();
  const nextStage = status === 'Approved' ? 'vendor_selection' : 'approval';

  const approvalRecord = {
    id: `appr-${Date.now()}`,
    indent_id: indentId,
    decision: status,
    vendor_type: vendorType,
    approved_quantity: approvedQuantity !== undefined && approvedQuantity !== '' ? Number(approvedQuantity) : null,
    remarks: remarks || '',
    approved_by: approverName || 'Approver',
    approved_at: approvedAt
  };

  // 1. Try to record approval in purchase_approvals table
  try {
    await supabase.from(APPROVALS_TABLE).insert({
      indent_id: indentId,
      decision: status,
      vendor_type: vendorType,
      approved_quantity: approvalRecord.approved_quantity,
      remarks: remarks || '',
      approved_by: approverName || 'Approver',
      approved_at: approvedAt
    });
  } catch {
    /* fallback to local storage */
  }

  // 2. Update purchase_indents table
  const { error: updateErr } = await supabase
    .from(TABLE)
    .update({
      status: status,
      current_stage: nextStage,
      vendor_type: vendorType,
      approved_quantity: approvalRecord.approved_quantity,
      approval_remarks: remarks || '',
      approved_by: approverName || 'Approver',
      approved_at: approvedAt
    })
    .eq('id', indentId);

  if (updateErr) {
    console.error('Supabase submitApproval failed:', updateErr);
    throw new Error(updateErr.message || 'Failed to update approval');
  }

  // 3. Update localStorage cache
  const localIndents = readLocal();
  const updatedIndents = localIndents.map((item) => {
    if (item.id === indentId || item.indentNumber === indentId) {
      return {
        ...item,
        status,
        currentStage: nextStage,
        vendorType,
        approvedQuantity: approvalRecord.approved_quantity ?? item.quantity,
        approvalRemarks: remarks || '',
        approvedBy: approverName || 'Approver',
        approvedAt
      };
    }
    return item;
  });
  writeLocal(updatedIndents);

  const localApprovals = readLocalApprovals();
  writeLocalApprovals([approvalRecord, ...localApprovals]);

  return {
    success: true,
    indentId,
    status,
    nextStage,
    vendorType,
    approvedQuantity: approvalRecord.approved_quantity,
    approvalRecord
  };
};

/**
 * Update vendor selection on an approved indent (Regular or Three Party)
 */
export const updateVendorSelection = async ({
  indentId,
  vendorId,
  vendorName,
  vendorPhone,
  vendorAddress,
  vendorGst,
  vendorContactPerson,
  rate,
  quotationRate,
  deliveryDate,
  paymentTerm,
  paymentTermCustom,
  remarks,
  selectedBy,
  threePartyQuotations = null,
  nextStage = null
}) => {
  const selectedAt = new Date().toISOString();
  const effectiveRate = rate !== undefined && rate !== '' && rate !== null
    ? Number(rate)
    : (quotationRate !== undefined && quotationRate !== '' && quotationRate !== null ? Number(quotationRate) : null);

  const updatePayload = {
    vendor_id: vendorId || null,
    vendor_name: vendorName || '',
    vendor_phone: vendorPhone || '',
    vendor_address: vendorAddress || '',
    vendor_gst: vendorGst || '',
    vendor_contact_person: vendorContactPerson || '',
    rate: effectiveRate,
    delivery_date: deliveryDate || null,
    payment_term: paymentTerm || '',
    payment_term_custom: paymentTermCustom || '',
    vendor_selection_remarks: remarks || '',
    vendor_selected_by: selectedBy || 'Purchaser',
    vendor_selected_at: selectedAt
  };

  if (threePartyQuotations) {
    updatePayload.three_party_quotations = threePartyQuotations;
  }
  if (nextStage) {
    updatePayload.current_stage = nextStage;
  }

  // Update Supabase and throw error if it fails
  const { error } = await supabase
    .from(TABLE)
    .update(updatePayload)
    .eq('id', indentId);

  if (error) {
    console.error('Supabase vendor update failed:', error);
    throw new Error(error.message || 'Database update failed');
  }

  // Update localStorage cache
  const localIndents = readLocal();
  const updatedIndents = localIndents.map((item) => {
    if (item.id === indentId || item.indentNumber === indentId) {
      return {
        ...item,
        vendorId,
        vendorName,
        vendorPhone,
        vendorAddress,
        vendorGst,
        vendorContactPerson,
        rate: effectiveRate,
        quotationRate: effectiveRate,
        deliveryDate: deliveryDate || '',
        paymentTerm: paymentTerm || '',
        paymentTermCustom: paymentTermCustom || '',
        vendorSelectionRemarks: remarks || '',
        vendorSelectedBy: selectedBy || 'Purchaser',
        vendorSelectedAt: selectedAt,
        ...(threePartyQuotations ? { threePartyQuotations } : {}),
        ...(nextStage ? { currentStage: nextStage } : {})
      };
    }
    return item;
  });
  writeLocal(updatedIndents);

  return { success: true, indentId, vendorName };
};

/**
 * Approve a specific winning vendor from Three Party quotations and route to PO
 */
export const approveThreePartyVendor = async ({
  indentId,
  winningVendor,
  decisionRemarks = '',
  approverName = 'Approver'
}) => {
  const approvedAt = new Date().toISOString();

  const updatePayload = {
    current_stage: 'po',
    vendor_id: winningVendor.vendorId || null,
    vendor_name: winningVendor.vendorName || '',
    vendor_phone: winningVendor.phone || '',
    vendor_address: winningVendor.address || '',
    vendor_gst: winningVendor.gstNo || '',
    vendor_contact_person: winningVendor.contactPerson || '',
    rate: winningVendor.rate !== undefined && winningVendor.rate !== '' ? Number(winningVendor.rate) : null,
    delivery_date: winningVendor.deliveryDate || null,
    payment_term: winningVendor.paymentTerm === 'Custom' ? (winningVendor.paymentTermCustom || 'Custom') : (winningVendor.paymentTerm || ''),
    payment_term_custom: winningVendor.paymentTermCustom || '',
    three_party_approved_by: approverName,
    three_party_approved_at: approvedAt,
    three_party_approval_remarks: decisionRemarks
  };

  const { error } = await supabase
    .from(TABLE)
    .update(updatePayload)
    .eq('id', indentId);

  if (error) {
    console.error('Supabase three party approval update failed:', error);
    throw new Error(error.message || 'Database update failed');
  }

  // Update localStorage cache
  const localIndents = readLocal();
  const updatedIndents = localIndents.map((item) => {
    if (item.id === indentId || item.indentNumber === indentId) {
      return {
        ...item,
        currentStage: 'po',
        vendorId: winningVendor.vendorId,
        vendorName: winningVendor.vendorName,
        vendorPhone: winningVendor.phone,
        vendorAddress: winningVendor.address,
        vendorGst: winningVendor.gstNo,
        vendorContactPerson: winningVendor.contactPerson,
        rate: updatePayload.rate,
        quotationRate: updatePayload.rate,
        deliveryDate: winningVendor.deliveryDate,
        paymentTerm: updatePayload.payment_term,
        paymentTermCustom: winningVendor.paymentTermCustom,
        threePartyApprovedBy: approverName,
        threePartyApprovedAt: approvedAt,
        threePartyApprovalRemarks: decisionRemarks
      };
    }
    return item;
  });
  writeLocal(updatedIndents);

  return { success: true, indentId, winningVendor };
};

const PO_LOCAL_KEY = 'sainy_purchase_orders_v1';

export const readLocalPOs = () => {
  try {
    return JSON.parse(localStorage.getItem(PO_LOCAL_KEY) || '[]');
  } catch {
    return [];
  }
};

const writeLocalPOs = (rows) => {
  try {
    localStorage.setItem(PO_LOCAL_KEY, JSON.stringify(rows));
  } catch {
    /* ignore */
  }
};

export const generateNextPONumber = () => {
  const pos = readLocalPOs();
  let maxNum = 1000;
  pos.forEach((p) => {
    const m = String(p?.poNumber || '').match(/PO-(\d+)/i);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
  });
  return `PO-${maxNum + 1}`;
};

/**
 * Generate and create a finalized Purchase Order (PO)
 */
export const createPurchaseOrder = async ({
  indentId,
  poNumber,
  vendorId,
  vendorName,
  vendorContactPerson,
  vendorPhone,
  vendorAddress,
  vendorGst,
  materialName,
  specification,
  color,
  quantity,
  uom,
  rate,
  subtotal,
  taxPercent = 5,
  taxAmount = 0,
  grandTotal,
  deliveryDate,
  paymentTerm,
  notes,
  createdBy = 'Purchaser'
}) => {
  const createdAt = new Date().toISOString();
  const finalPoNumber = poNumber || generateNextPONumber();

  const poRecord = {
    id: `po-${Date.now()}`,
    poNumber: finalPoNumber,
    indentId,
    vendorId,
    vendorName,
    vendorContactPerson,
    vendorPhone,
    vendorAddress,
    vendorGst,
    materialName,
    specification,
    color,
    quantity: Number(quantity),
    uom,
    rate: Number(rate),
    subtotal: Number(subtotal),
    taxPercent: Number(taxPercent),
    taxAmount: Number(taxAmount),
    grandTotal: Number(grandTotal),
    deliveryDate,
    paymentTerm,
    notes,
    createdBy,
    createdAt
  };

  // 1. Try to record in Supabase purchase_orders table if exists
  try {
    await supabase.from('purchase_orders').insert({
      po_number: finalPoNumber,
      indent_id: indentId,
      vendor_id: vendorId,
      vendor_name: vendorName,
      material_name: materialName,
      quantity: Number(quantity),
      uom,
      rate: Number(rate),
      grand_total: Number(grandTotal),
      delivery_date: deliveryDate,
      payment_term: paymentTerm,
      notes,
      created_by: createdBy,
      created_at: createdAt
    });
  } catch {
    /* fallback to local storage */
  }

  // 2. Advance the indent's stage in purchase_indents table to vendor_follow_up
  const { error: indentUpdateErr } = await supabase
    .from(TABLE)
    .update({
      current_stage: 'vendor_follow_up',
      po_number: finalPoNumber,
      material_name: materialName,
      quantity: Number(quantity),
      rate: Number(rate),
      delivery_date: deliveryDate,
      payment_term: paymentTerm,
      po_created_at: createdAt,
      po_created_by: createdBy
    })
    .eq('id', indentId);

  if (indentUpdateErr) {
    console.error('Supabase PO indent stage update failed:', indentUpdateErr);
    throw new Error(indentUpdateErr.message || 'Failed to update indent stage');
  }

  // 3. Update localStorage indents
  const localIndents = readLocal();
  const updatedIndents = localIndents.map((item) => {
    if (item.id === indentId || item.indentNumber === indentId) {
      return {
        ...item,
        currentStage: 'vendor_follow_up',
        poNumber: finalPoNumber,
        materialName,
        quantity: Number(quantity),
        rate: Number(rate),
        quotationRate: Number(rate),
        deliveryDate,
        paymentTerm,
        poCreatedAt: createdAt,
        poCreatedBy: createdBy
      };
    }
    return item;
  });
  writeLocal(updatedIndents);

  // 4. Save to PO storage
  const pos = readLocalPOs();
  writeLocalPOs([poRecord, ...pos]);

  return { success: true, poNumber: finalPoNumber, poRecord };
};

// Compress image files to WebP (max 1600px, quality 0.78) to save Supabase bucket storage
const compressImageToWebp = (file, maxDim = 1600, quality = 0.78) =>
  new Promise((resolve) => {
    if (!file || !file.type?.startsWith('image/')) {
      resolve(file);
      return;
    }
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(objUrl);
            if (blob && blob.size < file.size) {
              const webpName = file.name.replace(/\.[^.]+$/, '') + '.webp';
              resolve(new File([blob], webpName, { type: 'image/webp' }));
            } else {
              resolve(file);
            }
          },
          'image/webp',
          quality
        );
      } catch {
        URL.revokeObjectURL(objUrl);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(file);
    };
    img.src = objUrl;
  });

export const uploadIndentAttachment = async (file, indentNumber) => {
  if (!file) return { url: '', name: '' };
  try {
    const processedFile = await compressImageToWebp(file);
    const cleanName = `indents/${indentNumber || 'draft'}-${Date.now()}-${processedFile.name.replace(/[^a-zA-Z0-9.-]/g, '_')}`;
    const { error } = await supabase.storage.from('purchase-attachments').upload(cleanName, processedFile, {
      contentType: processedFile.type || 'application/octet-stream',
      cacheControl: '31536000',
      upsert: true
    });
    if (error) throw error;
    const { data } = supabase.storage.from('purchase-attachments').getPublicUrl(cleanName);
    return { url: data.publicUrl, name: processedFile.name };
  } catch {
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = (e) => resolve({ url: e.target?.result || '', name: file.name });
      reader.onerror = () => resolve({ url: '', name: file.name });
      reader.readAsDataURL(file);
    });
  }
};
