import supabase from '../../../core/config/supabaseClient';

const CACHE_KEY = 'otd_orders_cache_v2';
let memoryCache = null;
let inflight = null;

const STAGE_TABLE_MAP = [
  ['material_check', 'otd_material_check'],
  ['embroidery_marking_cutting', 'otd_marking_cutting'],
  ['embroidery_sample_approval', 'otd_emb_sample_approval'],
  ['full_embroidery', 'otd_embroidery'],
  ['final_cutting_karigar_allotment', 'otd_karigar_allotment'],
  ['stitching_completed', 'otd_stitching'],
  ['first_qc_alterations_cleared', 'otd_first_qc'],
  ['finishing_final_qc_passed', 'otd_final_qc'],
  ['trial_packing_pickup', 'otd_trial_packing'],
  ['alteration', 'otd_alteration'],
  ['final_trial_delivered_return', 'otd_final_delivery']
];

export const getCachedOrders = () => {
  if (memoryCache) return memoryCache;
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (raw) {
      memoryCache = JSON.parse(raw);
      return memoryCache;
    }
  } catch {
    /* ignore */
  }
  return null;
};

const lightweight = (orders) =>
  orders.map((o) => ({
    ...o,
    designImages: (o.designImages || []).filter((i) => !String(i).startsWith('data:')),
    inspirationImages: (o.inspirationImages || []).filter((i) => !String(i).startsWith('data:'))
  }));

const setCachedOrders = (orders) => {
  memoryCache = orders;
  try {
    const json = JSON.stringify(lightweight(orders));
    if (json.length > 2_000_000) return;
    sessionStorage.setItem(CACHE_KEY, json);
  } catch {
    /* quota exceeded – memory cache still works */
  }
};

const mapMeasurementsFromDb = (m) => {
  if (!m) {
    return { hasUpper: true, hasLower: true, upper: {}, lower: {} };
  }
  return {
    hasUpper: m.has_upper !== false,
    hasLower: m.has_lower !== false,
    upper: {
      chest: m.chest || '',
      upperChest: m.upper_chest || '',
      waist: m.waist || '',
      belly: m.belly || '',
      hip: m.hip || '',
      shoulder: m.shoulder || '',
      armhole: m.armhole || '',
      bicep: m.bicep || '',
      elbow: m.elbow || '',
      wrist: m.wrist || '',
      sleeveLength: m.sleeve_length || '',
      frontNeck: m.front_neck || '',
      backNeck: m.back_neck || '',
      underBust: m.under_bust || '',
      dartPoint: m.dart_point || '',
      blouseLength: m.blouse_length || '',
      kurtiLength: m.kurti_length || '',
      topLength: m.top_length || '',
      jacketLength: m.jacket_length || '',
      fullLength: m.full_length || ''
    },
    lower: {
      pantWaist: m.pant_waist || '',
      hip: m.lower_hip || '',
      thigh: m.thigh || '',
      knee: m.knee || '',
      calf: m.calf || '',
      crotch: m.crotch || '',
      pantLength: m.pant_length || '',
      pantFlare: m.pant_flare || '',
      skirtLength: m.skirt_length || '',
      skirtFlare: m.skirt_flare || '',
      bottomRounding: m.bottom_rounding || '',
      crotchRounding: m.crotch_rounding || ''
    }
  };
};

const mapDesignSheetFromDb = (ds) => {
  if (!ds) return undefined;
  return {
    status: ds.is_completed ? 'Completed' : (ds.status || 'Pending'),
    fabricName: ds.fabric_name || '',
    fabricMeters: ds.fabric_meters || '',
    embMaterial: ds.emb_material || '',
    embMaterialColor: ds.emb_material_color || '',
    embProcess: ds.emb_process || 'Hand',
    lining: ds.lining || '',
    fusingType: ds.fusing_type || '',
    padded: ds.padded || 'No',
    paddedDetails: ds.padded_details || '',
    shoulderPads: ds.shoulder_pads || 'No',
    canCan: ds.can_can || 'No',
    canCanDetails: ds.can_can_details || '',
    boning: ds.boning || 'No',
    boningDetails: ds.boning_details || '',
    measurementNotes: ds.measurement_notes || '',
    flareMeters: ds.flare_meters || '',
    fitType: ds.fit_type || 'Slim Fit',
    dartType: ds.dart_type || 'Princess Seam',
    zip: ds.zip || 'Side Concealed',
    hookEye: ds.hook_eye || 'Handmade',
    trim: ds.trim || '',
    tassel: ds.tassel || '',
    buttonColor: ds.button_color || '',
    kaajColor: ds.kaaj_color || '',
    hangerStraps: Boolean(ds.hanger_straps),
    sameAsPicture: ds.same_as_picture || 'Yes',
    extraDesignSpec: ds.extra_design_spec || '',
    hemFinish: ds.hem_finish || 'Bakram Fold',
    kachaTrial: ds.kacha_trial || 'Yes',
    interlock: ds.interlock || 'Yes',
    expectedCuttingDate: ds.expected_cutting_date || '',
    components: ds.components || '',
    updatedBy: ds.updated_by || '',
    updatedAt: ds.updated_at || ''
  };
};

const mapStageRowToData = (stageId, r) => {
  if (!r) return undefined;
  const base = { remarks: r.remarks || '' };
  if (stageId === 'material_check') {
    return { ...base, dyeStatus: r.dye_status || '', materialReadyDate: r.material_ready_date || '' };
  }
  if (stageId === 'embroidery_marking_cutting') {
    return { ...base, cuttingMaster: r.cutting_master || '', cuttingDate: r.cutting_date || '' };
  }
  if (stageId === 'embroidery_sample_approval') {
    return { ...base, approvalStatus: r.approval_status || '', sampleDate: r.sample_date || '' };
  }
  if (stageId === 'full_embroidery') {
    return { ...base, karigarName: r.karigar_name || '', embroideryStatus: r.embroidery_status || '' };
  }
  if (stageId === 'final_cutting_karigar_allotment') {
    return { ...base, karigarName: r.karigar_name || '', allotmentDate: r.allotment_date || '' };
  }
  if (stageId === 'stitching_completed') {
    return { ...base, karigarName: r.karigar_name || '', stitchingStatus: r.stitching_status || '' };
  }
  if (stageId === 'first_qc_alterations_cleared' || stageId === 'finishing_final_qc_passed') {
    return { ...base, qcStatus: r.qc_status || '', qcBy: r.qc_by || '' };
  }
  if (stageId === 'trial_packing_pickup') {
    return { ...base, trialStatus: r.trial_status || '', packingStatus: r.packing_status || '' };
  }
  if (stageId === 'alteration') {
    return { ...base, status: r.status || '', karigarName: r.karigar_name || '' };
  }
  if (stageId === 'final_trial_delivered_return') {
    return { ...base, finalTrialDone: r.final_trial_done || '', deliveryDone: r.delivery_done || '', deliveryStatus: r.delivery_status || '', paymentStatus: r.payment_status || '', deliveredAt: r.delivered_at || '' };
  }
  return base;
};

export const fetchOrders = async () => {
  if (inflight) return inflight;
  inflight = (async () => {
    const [ordersRes, imagesRes, measRes, dsRes, ...stageResults] = await Promise.all([
      supabase.from('otd_orders').select('*').order('created_at', { ascending: false }),
      supabase.from('otd_order_images').select('order_id, image_type, image_url, sort_order').order('sort_order', { ascending: true }),
      supabase.from('otd_order_measurements').select('*'),
      supabase.from('otd_design_sheet').select('*'),
      ...STAGE_TABLE_MAP.map(([, table]) => supabase.from(table).select('*'))
    ]);

    if (ordersRes.error) throw ordersRes.error;

    const imagesByOrder = new Map();
    (imagesRes.data || []).forEach((img) => {
      if (!imagesByOrder.has(img.order_id)) {
        imagesByOrder.set(img.order_id, { design: [], inspiration: [] });
      }
      const bucket = imagesByOrder.get(img.order_id);
      if (img.image_type === 'inspiration') bucket.inspiration.push(img.image_url);
      else bucket.design.push(img.image_url);
    });

    const measByOrder = new Map((measRes.data || []).map((m) => [m.order_id, m]));
    const dsByOrder = new Map((dsRes.data || []).map((ds) => [ds.order_id, ds]));

    const stageDataByOrder = new Map();
    STAGE_TABLE_MAP.forEach(([stageId], idx) => {
      (stageResults[idx]?.data || []).forEach((r) => {
        if (!stageDataByOrder.has(r.order_id)) stageDataByOrder.set(r.order_id, {});
        stageDataByOrder.get(r.order_id)[stageId] = mapStageRowToData(stageId, r);
      });
    });

    const orders = (ordersRes.data || []).map((o) => {
      const imgs = imagesByOrder.get(o.id) || { design: [], inspiration: [] };
      return {
        id: o.id,
        clientName: o.client_name || '',
        mobile: o.mobile || '',
        city: o.city || '',
        designName: o.design_name || '',
        skuCode: o.sku_code || '',
        description: o.description || '',
        size: o.size || '',
        note: o.note || '',
        embroidery: o.embroidery || 'Yes',
        trialDate: o.trial_date || '',
        deliveryDate: o.delivery_date || '',
        currentStageId: o.current_stage_id || 'material_check',
        currentStageIndex: o.current_stage_index ?? 0,
        isDelivered: Boolean(o.is_delivered),
        isAlterationStopped: Boolean(o.is_alteration_stopped),
        isDelivered: Boolean(o.is_delivered),
        pcTargetDate: o.pc_target_date || '',
        pcRemarks: o.pc_remarks || '',
        pcLastUpdated: o.pc_last_updated || null,
        pcUpdatedBy: o.pc_updated_by || '',
        createdByUserId: o.created_by_user_id || '',
        createdByName: o.created_by_name || '',
        createdAt: o.created_at,
        updatedAt: o.updated_at,
        designImages: imgs.design,
        inspirationImages: imgs.inspiration,
        measurements: mapMeasurementsFromDb(measByOrder.get(o.id)),
        designSheet: mapDesignSheetFromDb(dsByOrder.get(o.id)),
        stageData: stageDataByOrder.get(o.id) || {},
        history: []
      };
    });

    setCachedOrders(orders);
    return orders;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
};

export const syncOrdersCache = (orders) => setCachedOrders(orders);

const buildMeasurementsRow = (orderId, m = {}) => {
  const u = m.upper || {};
  const l = m.lower || {};
  return {
    order_id: orderId,
    has_upper: m.hasUpper !== false,
    has_lower: m.hasLower !== false,
    chest: u.chest || '',
    upper_chest: u.upperChest || '',
    waist: u.waist || '',
    belly: u.belly || '',
    hip: u.hip || '',
    shoulder: u.shoulder || '',
    armhole: u.armhole || '',
    bicep: u.bicep || '',
    elbow: u.elbow || '',
    wrist: u.wrist || '',
    sleeve_length: u.sleeveLength || '',
    front_neck: u.frontNeck || '',
    back_neck: u.backNeck || '',
    under_bust: u.underBust || '',
    dart_point: u.dartPoint || '',
    blouse_length: u.blouseLength || '',
    kurti_length: u.kurtiLength || '',
    top_length: u.topLength || '',
    jacket_length: u.jacketLength || '',
    full_length: u.fullLength || '',
    pant_waist: l.pantWaist || '',
    lower_hip: l.hip || '',
    thigh: l.thigh || '',
    knee: l.knee || '',
    calf: l.calf || '',
    crotch: l.crotch || '',
    pant_length: l.pantLength || '',
    pant_flare: l.pantFlare || '',
    skirt_length: l.skirtLength || '',
    skirt_flare: l.skirtFlare || '',
    bottom_rounding: l.bottomRounding || '',
    crotch_rounding: l.crotchRounding || '',
    updated_at: new Date().toISOString()
  };
};

const buildDesignSheetRow = (orderId, ds) => ({
  order_id: orderId,
  is_completed: ds.status === 'Completed',
  status: ds.status || 'Pending',
  fabric_name: ds.fabricName || '',
  fabric_meters: ds.fabricMeters || '',
  emb_material: ds.embMaterial || '',
  emb_material_color: ds.embMaterialColor || '',
  emb_process: ds.embProcess || 'Hand',
  lining: ds.lining || '',
  fusing_type: ds.fusingType || '',
  padded: ds.padded || 'No',
  padded_details: ds.paddedDetails || '',
  shoulder_pads: ds.shoulderPads || 'No',
  can_can: ds.canCan || 'No',
  can_can_details: ds.canCanDetails || '',
  boning: ds.boning || 'No',
  boning_details: ds.boningDetails || '',
  measurement_notes: ds.measurementNotes || '',
  flare_meters: ds.flareMeters || '',
  fit_type: ds.fitType || 'Slim Fit',
  dart_type: ds.dartType || 'Princess Seam',
  zip: ds.zip || 'Side Concealed',
  hook_eye: ds.hookEye || 'Handmade',
  trim: ds.trim || '',
  tassel: ds.tassel || '',
  button_color: ds.buttonColor || '',
  kaaj_color: ds.kaajColor || '',
  hanger_straps: Boolean(ds.hangerStraps),
  same_as_picture: ds.sameAsPicture || 'Yes',
  extra_design_spec: ds.extraDesignSpec || '',
  hem_finish: ds.hemFinish || 'Bakram Fold',
  kacha_trial: ds.kachaTrial || 'Yes',
  interlock: ds.interlock || 'Yes',
  expected_cutting_date: ds.expectedCuttingDate || '',
  components: ds.components || '',
  updated_by: ds.updatedBy || '',
  updated_at: ds.updatedAt || new Date().toISOString()
});

const buildStagePayload = (orderId, stageId, sd = {}, isCompleted = false) => {
  const base = {
    order_id: orderId,
    is_completed: isCompleted,
    remarks: sd.remarks || '',
    updated_at: new Date().toISOString()
  };
  if (stageId === 'material_check') {
    return { ...base, dye_status: sd.dyeStatus || '', material_ready_date: sd.materialReadyDate || '' };
  }
  if (stageId === 'embroidery_marking_cutting') {
    return { ...base, cutting_master: sd.cuttingMaster || '', cutting_date: sd.cuttingDate || '' };
  }
  if (stageId === 'embroidery_sample_approval') {
    return { ...base, approval_status: sd.approvalStatus || '', sample_date: sd.sampleDate || '' };
  }
  if (stageId === 'full_embroidery') {
    return { ...base, karigar_name: sd.karigarName || '', embroidery_status: sd.embroideryStatus || '' };
  }
  if (stageId === 'final_cutting_karigar_allotment') {
    return { ...base, karigar_name: sd.karigarName || '', allotment_date: sd.allotmentDate || '' };
  }
  if (stageId === 'stitching_completed') {
    return { ...base, karigar_name: sd.karigarName || '', stitching_status: sd.stitchingStatus || '' };
  }
  if (stageId === 'first_qc_alterations_cleared' || stageId === 'finishing_final_qc_passed') {
    return { ...base, qc_status: sd.qcStatus || '', qc_by: sd.qcBy || '' };
  }
  if (stageId === 'trial_packing_pickup') {
    return { ...base, trial_status: sd.trialStatus || '', packing_status: sd.packingStatus || '' };
  }
  if (stageId === 'alteration') {
    return { ...base, status: sd.status || '', karigar_name: sd.karigarName || '' };
  }
  if (stageId === 'final_trial_delivered_return') {
    return { ...base, final_trial_done: sd.finalTrialDone || '', delivery_done: sd.deliveryDone || '', delivery_status: sd.deliveryStatus || '', payment_status: sd.paymentStatus || '', delivered_at: sd.deliveredAt || '' };
  }
  return base;
};

export const saveOrder = async (order) => {
  const idx = Number(order.currentStageIndex ?? 0);
  const { error: orderErr } = await supabase.from('otd_orders').upsert({
    id: order.id,
    client_name: order.clientName || '',
    mobile: order.mobile || '',
    city: order.city || '',
    design_name: order.designName || '',
    sku_code: order.skuCode || '',
    description: order.description || '',
    size: order.size || '',
    note: order.note || '',
    embroidery: order.embroidery || 'Yes',
    trial_date: order.trialDate || '',
    delivery_date: order.deliveryDate || '',
    current_stage_id: order.currentStageId || 'material_check',
    current_stage_index: idx,
    is_delivered: idx >= 10,
    is_alteration_stopped: Boolean(order.isAlterationStopped),
    is_delivered: Boolean(order.isDelivered),
    pc_target_date: order.pcTargetDate || '',
    pc_remarks: order.pcRemarks || '',
    pc_last_updated: order.pcLastUpdated || null,
    pc_updated_by: order.pcUpdatedBy || '',
    updated_at: new Date().toISOString()
  });
  if (orderErr) throw orderErr;

  const ops = [];
  if (order.measurements) {
    ops.push(supabase.from('otd_order_measurements').upsert(buildMeasurementsRow(order.id, order.measurements)));
  }
  if (order.designSheet) {
    ops.push(supabase.from('otd_design_sheet').upsert(buildDesignSheetRow(order.id, order.designSheet)));
  }
  STAGE_TABLE_MAP.forEach(([stageId, table], sIdx) => {
    const sd = order.stageData?.[stageId];
    if (sd || sIdx <= idx) {
      ops.push(supabase.from(table).upsert(buildStagePayload(order.id, stageId, sd || {}, sIdx < idx)));
    }
  });

  const results = await Promise.all(ops);
  const firstErr = results.find((r) => r?.error)?.error;
  if (firstErr) throw firstErr;
};

export const insertOrder = async (order) => {
  const { error: orderErr } = await supabase.from('otd_orders').insert({
    id: order.id,
    client_name: order.clientName || '',
    mobile: order.mobile || '',
    city: order.city || '',
    design_name: order.designName || '',
    sku_code: order.skuCode || '',
    description: order.description || '',
    size: order.size || '',
    note: order.note || '',
    embroidery: order.embroidery || 'Yes',
    trial_date: order.trialDate || '',
    delivery_date: order.deliveryDate || '',
    current_stage_id: order.currentStageId || 'material_check',
    current_stage_index: order.currentStageIndex ?? 0,
    is_delivered: false,
    created_by_user_id: order.createdByUserId || '',
    created_by_name: order.createdByName || '',
    created_at: order.createdAt || new Date().toISOString(),
    updated_at: new Date().toISOString()
  });
  if (orderErr) throw orderErr;

  const ops = [
    supabase.from('otd_order_measurements').upsert(buildMeasurementsRow(order.id, order.measurements || {})),
    supabase.from('otd_material_check').upsert(buildStagePayload(order.id, 'material_check', {}, false))
  ];

  const imgs = [];
  (order.designImages || []).forEach((imgUrl, i) => {
    if (imgUrl) imgs.push({ order_id: order.id, image_type: 'design', image_url: imgUrl, sort_order: i });
  });
  (order.inspirationImages || []).forEach((imgUrl, i) => {
    if (imgUrl) imgs.push({ order_id: order.id, image_type: 'inspiration', image_url: imgUrl, sort_order: i });
  });
  if (imgs.length) ops.push(supabase.from('otd_order_images').insert(imgs));

  const results = await Promise.all(ops);
  const firstErr = results.find((r) => r?.error)?.error;
  if (firstErr) throw firstErr;
};

export const removeOrder = async (id) => {
  const { error } = await supabase.from('otd_orders').delete().eq('id', id);
  if (error) throw error;
};

export const generateNextOrderId = (orders) => {
  let highestNum = 1000;
  orders.forEach((order) => {
    const match = order.id.match(/SG-(\d+)/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > highestNum) highestNum = num;
    }
  });
  return `SG-${highestNum + 1}`;
};
