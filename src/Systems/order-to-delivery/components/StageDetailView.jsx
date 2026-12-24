import React, { useState, useEffect } from 'react';
import { LoadingState, LoadingRow } from './LoadingState';
import {
  PackageCheck,
  Scissors,
  Sparkles,
  UserCheck,
  CheckSquare,
  ClipboardCheck,
  ShieldCheck,
  ShoppingBag,
  CheckCircle2,
  Calendar,
  Phone,
  Ruler,
  Eye,
  ArrowRight,
  AlertCircle,
  FileText,
  Clock,
  Save,
  Check,
  History as HistoryIcon,
  Hourglass,
  Tag,
  Edit3,
  Layers,
  Zap
} from 'lucide-react';
import { STAGES, isStageSkipped } from '../types/stages';
import { StageUpdateModal } from './StageUpdateModal';
import { CustomerPhoneDisplay } from '../utils/privacy';
import { fetchMasters, getCachedMasters } from '../utils/masterDirectoryService';
import { getStagePlannedTime, getStageActualTime, formatPlanned, formatDelay } from '../utils/stageTiming';
import { canModify, isApexAdmin } from '../utils/userAuthService';

export const StageDetailView = ({
  orders = [],
  loading = false,
  selectedStageId = STAGES[0].id,
  currentUser,
  onSelectStage,
  onUpdateStageData,
  onAdvanceStage,
  onViewOrderDetails,
  onOpenMeasurements
}) => {
  const isCuttingPage = selectedStageId === 'cutting';
  const isMarkingPage = selectedStageId === 'marking';
  const effectiveStageId = (isCuttingPage || isMarkingPage) ? 'embroidery_marking_cutting' : selectedStageId;

  const currentStage = STAGES.find(s => s.id === effectiveStageId) || STAGES[0];
  const currentStageIndex = STAGES.findIndex(s => s.id === effectiveStageId);

  const matchesEmbroiderySplit = (o) => {
    if (isCuttingPage) return String(o.embroidery || 'Yes').trim().toLowerCase() === 'yes';
    if (isMarkingPage) return String(o.embroidery || '').trim().toLowerCase() === 'no';
    return true;
  };

  // Check if current user has modify permission for this stage
  const canEditStage = isApexAdmin(currentUser) || canModify(currentUser, effectiveStageId);

  // Stage TAT master (used to compute the Planned date)
  const [tatConfig, setTatConfig] = useState(() => getCachedMasters("tat") || []);
  useEffect(() => {
    fetchMasters("tat").then(setTatConfig).catch(() => setTatConfig([]));
  }, []);

  // Sub-tabs: 'pending' vs 'history'
  const [stageTab, setStageTab] = useState('pending'); // 'pending' | 'history'

  // Popup Modal State for updating stage inputs (AS REQUESTED)
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [selectedOrderForUpdate, setSelectedOrderForUpdate] = useState(null);

  const isFinalDeliveryDone = (o) =>
    String(o.stageData?.final_trial_delivered_return?.deliveryDone || '').trim().toLowerCase() === 'yes';

  // Orders currently pending at this stage
  // If order was stopped in alteration (Status = No) or delivered in final_trial_delivered_return, it is no longer pending
  const pendingOrders = orders.filter(
    (o) =>
      ((isCuttingPage || isMarkingPage)
        ? o.currentStageIndex <= currentStageIndex && matchesEmbroiderySplit(o)
        : o.currentStageId === effectiveStageId) &&
      !(effectiveStageId === 'alteration' && o.isAlterationStopped) &&
      !(effectiveStageId === 'final_trial_delivered_return' && isFinalDeliveryDone(o))
  );

  // Orders that have passed or completed this stage in the past
  // Both Yes (advanced to Final Delivery) and No (stopped in Alteration) appear in History
  const historyOrders = orders.filter((o) => {
    if (!matchesEmbroiderySplit(o)) return false;
    if (isStageSkipped(o, effectiveStageId)) return false;

    // Special check for Alteration stage: both advanced (Yes) and stopped (No) orders
    if (effectiveStageId === 'alteration') {
      if (o.isAlterationStopped) return true;
      if (o.currentStageIndex > currentStageIndex) return true;
      if (o.stageData?.alteration?.status && o.currentStageId !== 'alteration') return true;
      return false;
    }

    if (effectiveStageId === 'final_trial_delivered_return' && isFinalDeliveryDone(o)) {
      return true;
    }

    return (
      o.currentStageIndex > currentStageIndex ||
      (o.stageData && o.stageData[effectiveStageId] && o.currentStageId !== effectiveStageId)
    );
  });

  const handleOpenUpdateModal = (order) => {
    // Orders in history cannot be updated; only pending orders can be updated
    if (stageTab === 'history') return;
    setSelectedOrderForUpdate(order);
    setIsUpdateModalOpen(true);
  };

  const handleSaveStageDataOnly = (orderId, stgId, updatedFields) => {
    onUpdateStageData(orderId, stgId, updatedFields);
  };

  const handleSaveAndAdvanceStage = (orderId, stgId, updatedFields) => {
    onAdvanceStage(orderId, stgId, updatedFields);
  };

  return (
    <div className="space-y-3">
      {/* COMBINED STAGE HEADER & PENDING / HISTORY TABS */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 pb-2.5 border-b border-[#E8DFD3]">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-8 h-8 rounded-xl bg-[#5B172E] text-white flex items-center justify-center font-serif font-bold text-sm shadow-xs shrink-0">
            {currentStageIndex + 1}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-lg sm:text-xl font-bold text-[#431021] leading-tight">
                {isCuttingPage ? 'Cutting' : isMarkingPage ? 'Marking' : currentStage.name}
              </h2>
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white border border-[#DECDB8] text-stone-700 shadow-2xs shrink-0">
                Active: <strong className="text-[#5B172E] font-bold">{pendingOrders.length}</strong>
              </span>
            </div>
            <p className="text-xs text-stone-500 mt-0.5 truncate">
              {currentStage.description}
            </p>
          </div>
        </div>

        {/* Inline Pending & History Switcher */}
        <div className="inline-flex items-center bg-white p-1 rounded-xl border border-[#E8DFD3] shadow-2xs self-start lg:self-auto shrink-0">
          <button
            onClick={() => setStageTab('pending')}
            className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${stageTab === 'pending'
                ? 'bg-[#5B172E] text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
              }`}
          >
            <Hourglass className="w-3.5 h-3.5" />
            <span>Pending ({pendingOrders.length})</span>
          </button>

          <button
            onClick={() => setStageTab('history')}
            className={`flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${stageTab === 'history'
                ? 'bg-[#5B172E] text-white shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
              }`}
          >
            <HistoryIcon className="w-3.5 h-3.5" />
            <span>History ({historyOrders.length})</span>
          </button>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 1. PENDING TAB                                            */}
      {/* TABLE FOR DESKTOP (MD+) / CARDS FOR MOBILE PHONES (< MD)  */}
      {/* ========================================================= */}
      {stageTab === 'pending' && (
        (

          <>
            {/* DESKTOP SPREADSHEET TABLE (HIDDEN ON PHONES < md) */}
            <div className="hidden md:block bg-white rounded-2xl border border-[#E8DFD3] shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF7F2] border-b border-[#E8DFD3] text-[11px] font-bold uppercase tracking-wider text-stone-600 whitespace-nowrap">

                      {/* 1ST COLUMN: ALL ACTION BUTTONS IN ONE ROW */}
                      <th className="py-3.5 px-3 bg-[#FAF7F2] border-r border-[#DECDB8] text-[#431021] font-extrabold min-w-[135px]">
                        <span className="inline-flex items-center gap-1"><Zap className="w-3.5 h-3.5 text-[#9B783E]" />Actions</span>
                      </th>

                      <th className="py-3.5 px-4 min-w-[170px]">Order ID & Client</th>
                      <th className="py-3.5 px-4 min-w-[190px]">Design & Size</th>
                      <th className="py-3.5 px-4 min-w-[140px]">Target Dates</th>
                      <th className="py-3.5 px-4 min-w-[170px]">Planned Date</th>

                      {/* DEDICATED COLUMN HEADERS FOR DISPLAYING EACH STAGE FIELD THAT HAS DATA */}
                      {currentStage.fields
                        .filter((field) => pendingOrders.some((order) => {
                          const val = order.stageData?.[selectedStageId]?.[field.key];
                          return val !== undefined && val !== null && String(val).trim() !== '';
                        }))
                        .map((field) => (
                          <th key={field.key} className="py-3.5 px-4 min-w-[170px] bg-stone-50/70 border-l border-[#EFE7DC]">
                            <span className="text-[#5B172E] font-bold">{field.label}</span>
                          </th>
                        ))}

                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE7DC]">
                    {pendingOrders.map((order) => {
                      const daysToDelivery = Math.ceil((new Date(order.deliveryDate) - new Date()) / (1000 * 60 * 60 * 24));
                      const stageVals = order.stageData?.[selectedStageId] || {};

                      // Check if PC target date has passed current date
                      const todayStr = new Date().toISOString().split('T')[0];
                      const isPcDatePassed = Boolean(order.pcTargetDate && order.pcTargetDate < todayStr);

                      return (
                        <tr
                          key={order.id}
                          className={`transition-colors ${
                            isPcDatePassed
                              ? 'bg-rose-100/90 hover:bg-rose-200/80 border-l-[6px] border-l-rose-600 animate-pulse'
                              : 'hover:bg-[#FCFAF7]'
                          }`}
                        >

                          {/* 1ST COLUMN: ALL ACTION BUTTONS IN ONE ROW */}
                          <td className="py-2.5 px-3 bg-white border-r border-[#DECDB8] align-middle whitespace-nowrap">
                            <div className="flex items-center gap-1.5">
                              {/* Update Button (Guarded by modify permission) */}
                              {canEditStage ? (
                                <button
                                  onClick={() => handleOpenUpdateModal(order)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-white bg-gradient-to-r from-[#5B172E] to-[#802243] hover:from-[#431021] hover:to-[#5B172E] shadow-2xs transition-all active:scale-98 shrink-0"
                                  title="Update Stage Parameters"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Update</span>
                                </button>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold bg-stone-100 text-stone-500 border border-stone-200">
                                  <span>View Only</span>
                                </span>
                              )}

                              {/* View Button (Eye Icon Only, No Text) */}
                              <button
                                onClick={() => onViewOrderDetails(order, !canEditStage)}
                                className="p-1.5 rounded-lg text-stone-600 hover:text-[#5B172E] bg-white border border-[#DECDB8] hover:bg-[#FAF5EE] shadow-2xs transition-all shrink-0 flex items-center justify-center"
                                title="View Order Details"
                              >
                                <Eye className="w-4 h-4 text-[#5B172E]" />
                              </button>
                            </div>
                          </td>

                          {/* Order ID & Client */}
                          <td className="py-3 px-4 align-middle">
                            <button
                              onClick={() => onViewOrderDetails(order)}
                              className="font-bold text-sm text-[#5B172E] hover:underline"
                            >
                              {order.id}
                            </button>
                            <div className="font-semibold text-stone-900 text-xs mt-0.5">
                              {order.clientName}
                            </div>
                            <div className="mt-0.5">
                              <CustomerPhoneDisplay mobile={order.mobile} currentUser={currentUser} />
                            </div>
                            <span className="text-[10px] text-stone-400 font-medium block">
                              {order.city}
                            </span>
                          </td>

                          {/* Design & Size (Unique Distinct Couture Image) */}
                          <td className="py-3 px-4 align-middle">
                            <div className="flex items-center gap-2.5">
                              {order.designImages?.[0] ? (
                                <img
                                  src={order.designImages[0]}
                                  alt={order.designName}
                                  className="w-11 h-11 rounded-lg object-cover border border-[#DECDB8] shadow-2xs shrink-0 cursor-pointer"
                                  onClick={() => onViewOrderDetails(order)}
                                />
                              ) : (
                                <div className="w-11 h-11 rounded-lg bg-[#FAF5EE] text-[#9B783E] flex items-center justify-center font-serif font-bold text-xs border border-[#DECDB8] shrink-0">
                                  SG
                                </div>
                              )}
                              <div className="min-w-0">
                                <p className="font-semibold text-stone-800 text-xs truncate max-w-[150px]">
                                  {order.designName}
                                </p>
                                <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded bg-[#FAF5EE] text-[#9B783E] font-bold text-[10px] border border-[#DECDB8]">
                                  Size: {order.size}
                                </span>
                              </div>
                            </div>
                          </td>

                          {/* Target Dates */}
                          <td className="py-3 px-4 align-middle whitespace-nowrap">
                            <div className="text-[11px] text-stone-600">
                              Delivery: <strong className="text-stone-900">{order.deliveryDate}</strong>
                            </div>
                            <div className="text-[11px] text-stone-500">
                              Trial: {order.trialDate || 'N/A'}
                            </div>
                            <span className={`inline-block mt-1 px-1.5 py-0.2 rounded text-[10px] font-bold ${daysToDelivery <= 3
                                ? 'bg-rose-100 text-rose-700'
                                : daysToDelivery <= 7
                                  ? 'bg-amber-100 text-amber-700'
                                  : 'bg-emerald-100 text-emerald-700'
                              }`}>
                              {daysToDelivery > 0 ? `${daysToDelivery} days left` : 'Due'}
                            </span>
                          </td>

                          {/* Planned Date (stage entry + Stage TAT) */}
                          <td className="py-3 px-4 align-middle whitespace-nowrap">
                            {(() => {
                              const planned = getStagePlannedTime(order, selectedStageId, tatConfig);
                              const overdue = planned && planned.getTime() < Date.now();
                              return (
                                <>
                                  <div className="text-[11px] font-semibold text-stone-800">{formatPlanned(planned)}</div>
                                  {overdue && (
                                    <span className="inline-block mt-1 px-1.5 py-0.2 rounded text-[10px] font-bold bg-rose-100 text-rose-700">
                                      Overdue
                                    </span>
                                  )}
                                </>
                              );
                            })()}
                          </td>

                          {/* PURE DISPLAY COLUMNS (ONLY SHOW FIELDS THAT HAVE AT LEAST ONE FILLED VALUE) */}
                          {currentStage.fields
                            .filter((field) => pendingOrders.some((o) => {
                              const val = o.stageData?.[selectedStageId]?.[field.key];
                              return val !== undefined && val !== null && String(val).trim() !== '';
                            }))
                            .map((field) => {
                            const val = stageVals[field.key];

                            return (
                              <td key={field.key} className="py-3 px-4 border-l border-[#EFE7DC] align-middle">
                                {val ? (
                                  field.type === 'select' ? (
                                    <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${val.toLowerCase().includes('yes') || val.toLowerCase().includes('passed') || val.toLowerCase().includes('approved')
                                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                        : val.toLowerCase().includes('no') || val.toLowerCase().includes('rework') || val.toLowerCase().includes('failed')
                                          ? 'bg-rose-100 text-rose-800 border border-rose-200'
                                          : 'bg-amber-100 text-amber-800 border border-amber-200'
                                      }`}>
                                      {val}
                                    </span>
                                  ) : (
                                    <span className="font-medium text-stone-800 line-clamp-2" title={val}>
                                      {val}
                                    </span>
                                  )
                                ) : (
                                  <span className="text-[11px] text-stone-300 italic">
                                    — Not filled
                                  </span>
                                )}
                              </td>
                            );
                          })}

                        </tr>
                      );
                    })}
                  
                {loading && <LoadingRow colSpan={6} />}
                {!loading && pendingOrders.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-12 px-4 text-center bg-white">
                      <div className="font-serif text-base font-bold text-[#431021]">No Orders Currently Pending</div>
                      <p className="text-xs text-stone-500 max-w-md mx-auto mt-1">All orders in this stage have been cleared! You can review past orders under the History tab.</p>
                    </td>
                  </tr>
                )}
              </tbody>
                </table>
              </div>
            </div>

            {/* MOBILE ATELIER CARDS (SPECIALLY OPTIMIZED FOR PHONES < md) */}
            <div className="md:hidden space-y-3.5">
              {loading && <LoadingState />}
              {!loading && pendingOrders.length === 0 && (<div className="p-8 text-center bg-white rounded-2xl border border-[#E8DFD3] text-xs text-stone-500">No Orders Currently Pending in this stage.</div>)}
              {pendingOrders.map((order) => {
                const daysToDelivery = Math.ceil((new Date(order.deliveryDate) - new Date()) / (1000 * 60 * 60 * 24));
                const stageVals = order.stageData?.[selectedStageId] || {};

                // Check if PC target date has passed current date
                const todayStr = new Date().toISOString().split('T')[0];
                const isPcDatePassed = Boolean(order.pcTargetDate && order.pcTargetDate < todayStr);

                return (
                  <div
                    key={order.id}
                    className={`rounded-2xl border p-4 shadow-xs space-y-3 animate-in fade-in duration-150 transition-colors ${
                      isPcDatePassed
                        ? 'bg-rose-100/90 border-rose-400 border-l-[6px] border-l-rose-600 animate-pulse'
                        : 'bg-white border-[#E8DFD3]'
                    }`}
                  >
                    {/* Top Row: Order ID, Client, Countdown Badge */}
                    <div className="flex items-start justify-between gap-2 border-b border-[#F0E6D8] pb-2.5">
                      <div>
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => onViewOrderDetails(order)}
                            className="font-serif font-bold text-base text-[#5B172E] hover:underline"
                          >
                            {order.id}
                          </button>
                          <span className="text-xs font-semibold text-stone-800">
                            {order.clientName}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 text-xs text-stone-500">
                          <CustomerPhoneDisplay mobile={order.mobile} currentUser={currentUser} />
                          <span>•</span>
                          <span>{order.city}</span>
                        </div>
                      </div>

                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${daysToDelivery <= 3
                          ? 'bg-rose-100 text-rose-700'
                          : daysToDelivery <= 7
                            ? 'bg-amber-100 text-amber-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}>
                        {daysToDelivery > 0 ? `${daysToDelivery}d left` : 'Due'}
                      </span>
                    </div>

                    {/* Middle Row: Image, Design Name & Target Dates */}
                    <div className="flex items-center gap-3">
                      {order.designImages?.[0] ? (
                        <img
                          src={order.designImages[0]}
                          alt={order.designName}
                          className="w-14 h-14 rounded-xl object-cover border border-[#DECDB8] shadow-2xs shrink-0 cursor-pointer"
                          onClick={() => onViewOrderDetails(order)}
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-xl bg-[#FAF5EE] text-[#9B783E] flex items-center justify-center font-serif font-bold text-sm border border-[#DECDB8] shrink-0">
                          SG
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-stone-800 text-xs line-clamp-1">
                          {order.designName}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          <span className="px-1.5 py-0.2 rounded bg-[#FAF5EE] text-[#9B783E] font-bold text-[10px] border border-[#DECDB8]">
                            Size: {order.size}
                          </span>
                          <span className="text-[10px] text-stone-500">
                            Delivery: <strong>{order.deliveryDate}</strong>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Current Stage Parameters Panel */}
                    <div className="bg-[#FAF8F5] p-3 rounded-xl border border-[#EAE2D5] space-y-1.5 text-xs">
                      <div className="text-[10px] font-bold text-[#9B783E] uppercase tracking-wider mb-1 flex items-center gap-1">
                        <Layers className="w-3 h-3" />
                        <span>{currentStage.name} Parameters</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {currentStage.fields.map((field) => {
                          const val = stageVals[field.key];
                          return (
                            <div key={field.key} className="flex items-baseline justify-between gap-2 border-b border-[#F5EFE6] pb-1 last:border-none">
                              <span className="text-stone-500 text-[11px] font-medium shrink-0">
                                {field.label}:
                              </span>
                              <span className="text-right font-semibold text-stone-800 text-[11px] truncate max-w-[180px]">
                                {val ? (
                                  field.type === 'select' ? (
                                    <span className={`inline-block px-1.5 py-0.2 rounded text-[10px] font-bold ${val.toLowerCase().includes('yes') || val.toLowerCase().includes('passed') || val.toLowerCase().includes('approved')
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : val.toLowerCase().includes('no') || val.toLowerCase().includes('rework') || val.toLowerCase().includes('failed')
                                          ? 'bg-rose-100 text-rose-800'
                                          : 'bg-amber-100 text-amber-800'
                                      }`}>
                                      {val}
                                    </span>
                                  ) : val
                                ) : (
                                  <span className="text-stone-300 italic font-normal">—</span>
                                )}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Touch-Friendly Action Buttons */}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => handleOpenUpdateModal(order)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-[#5B172E] to-[#802243] hover:from-[#431021] hover:to-[#5B172E] shadow-2xs active:scale-98 transition-all"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Update</span>
                      </button>

                      <button
                        onClick={() => onViewOrderDetails(order, false)}
                        className="p-2 rounded-xl text-stone-700 bg-white border border-[#DECDB8] hover:bg-[#FAF5EE] shadow-2xs flex items-center justify-center shrink-0"
                        title="View Order Details"
                      >
                        <Eye className="w-4 h-4 text-[#5B172E]" />
                      </button>
                    </div>

                  </div>
                );
              })}
            </div>
          </>
        )
      )}

      {/* ========================================================= */}
      {/* 2. HISTORY TAB                                            */}
      {/* ========================================================= */}
      {stageTab === 'history' && (
        (

          <>
            {/* DESKTOP HISTORY TABLE (HIDDEN ON PHONES < md) */}
            <div className="hidden md:block bg-white rounded-2xl border border-[#E8DFD3] shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF7F2] border-b border-[#E8DFD3] text-[11px] font-bold uppercase tracking-wider text-stone-600 whitespace-nowrap">

                      {/* 1ST COLUMN: STRICTLY ACTIONS */}
                      <th className="py-3.5 px-3 bg-[#FAF7F2] border-r border-[#DECDB8] text-[#431021] font-extrabold min-w-[75px]">
                        <span className="inline-flex items-center gap-1"><Zap className="w-3.5 h-3.5 text-[#9B783E]" />Actions</span>
                      </th>

                      {/* BASE COLUMNS */}
                      <th className="py-3.5 px-4 min-w-[170px]">Order ID & Client</th>
                      <th className="py-3.5 px-4 min-w-[180px]">Design & Size</th>

                      {/* STAGE-SPECIFIC PARAMETER COLUMNS (Always displayed for this stage) */}
                      {currentStage.fields.map((field) => (
                        <th key={field.key} className="py-3.5 px-4 min-w-[150px] bg-[#F7F2EB] border-l border-[#DECDB8] text-[#5B172E] font-bold">
                          {field.label}
                        </th>
                      ))}

                      <th className="py-3.5 px-4 min-w-[150px]">Current Status</th>
                      <th className="py-3.5 px-4 min-w-[160px]">Planned</th>
                      <th className="py-3.5 px-4 min-w-[160px]">Actual</th>
                      <th className="py-3.5 px-4 min-w-[120px]">Time Delay</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFE7DC]">
                    {historyOrders.map((order) => {
                      const currentStg = STAGES[order.currentStageIndex] || STAGES[0];
                      const stageVals = order.stageData?.[selectedStageId] || {};

                      return (
                        <tr key={order.id} className="hover:bg-[#FCFAF7] transition-colors">

                          {/* 1ST COLUMN: ACTIONS (READ ONLY FOR HISTORY) */}
                          <td className="py-2.5 px-3 bg-white border-r border-[#DECDB8] align-middle whitespace-nowrap">
                            <button
                              onClick={() => onViewOrderDetails(order, true)}
                              className="p-1.5 rounded-lg text-stone-600 hover:text-[#5B172E] bg-white border border-[#DECDB8] hover:bg-[#FAF5EE] shadow-2xs transition-all flex items-center justify-center"
                              title="View Order Details (Read-Only)"
                            >
                              <Eye className="w-4 h-4 text-[#5B172E]" />
                            </button>
                          </td>

                          {/* Order ID & Client */}
                          <td className="py-3 px-4 align-middle">
                            <button
                              onClick={() => onViewOrderDetails(order)}
                              className="font-bold text-sm text-[#5B172E] hover:underline"
                            >
                              {order.id}
                            </button>
                            <div className="font-semibold text-stone-900 text-xs mt-0.5">
                              {order.clientName}
                            </div>
                            <div className="mt-0.5">
                              <CustomerPhoneDisplay mobile={order.mobile} currentUser={currentUser} />
                            </div>
                          </td>

                          {/* Design & Size */}
                          <td className="py-3 px-4 align-middle">
                            <div className="flex items-center gap-2">
                              {order.designImages?.[0] && (
                                <img
                                  src={order.designImages[0]}
                                  alt={order.designName}
                                  className="w-9 h-9 rounded-md object-cover border border-[#DECDB8]"
                                />
                              )}
                              <div>
                                <div className="font-semibold text-stone-800 text-xs">{order.designName}</div>
                                <span className="text-[10px] text-stone-500">Size: {order.size || '—'}</span>
                              </div>
                            </div>
                          </td>

                          {/* STAGE-SPECIFIC RECORDED DATA (Filled in pending stage) */}
                          {currentStage.fields.map((field) => {
                            const rawVal = stageVals[field.key] ?? order[field.key] ?? order.stageData?.[field.key];
                            const valStr = rawVal !== undefined && rawVal !== null ? String(rawVal).trim() : '';

                            if (!valStr) {
                              return (
                                <td key={field.key} className="py-3 px-4 border-l border-[#EFE7DC] align-middle text-stone-400">
                                  —
                                </td>
                              );
                            }

                            // Render badges for status/select type fields
                            if (field.type === 'select') {
                              const isPositive = ['Yes', 'Received', 'Approved by Designer', 'Approved by Client', 'Completed', 'Yes - Stitching Completed', 'Cleared', 'Approved'].some(p => valStr.toLowerCase().includes(p.toLowerCase()));
                              const isWarning = ['In Process', 'Partially Received', 'In Progress', 'In Transit', 'On Adda Frame', 'Allotted', 'Pending'].some(p => valStr.toLowerCase().includes(p.toLowerCase()));
                              
                              return (
                                <td key={field.key} className="py-3 px-4 border-l border-[#EFE7DC] align-middle whitespace-nowrap">
                                  <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                                    isPositive
                                      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                      : isWarning
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : 'bg-stone-100 text-stone-700 border-stone-200'
                                  }`}>
                                    {valStr}
                                  </span>
                                </td>
                              );
                            }

                            // Render dates cleanly
                            if (field.type === 'date') {
                              return (
                                <td key={field.key} className="py-3 px-4 border-l border-[#EFE7DC] align-middle whitespace-nowrap font-medium text-stone-800">
                                  {valStr}
                                </td>
                              );
                            }

                            // Text / Textarea remarks
                            return (
                              <td key={field.key} className="py-3 px-4 border-l border-[#EFE7DC] align-middle max-w-[220px]">
                                <div className="text-xs text-stone-800 line-clamp-2" title={valStr}>
                                  {valStr}
                                </div>
                              </td>
                            );
                          })}

                          {/* Current Status */}
                          <td className="py-3 px-4 align-middle whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Cleared Stage</span>
                            </span>
                            <div className="text-[10px] text-stone-400 mt-1">
                              Now in: Stage {order.currentStageIndex + 1}
                            </div>
                          </td>

                          {/* Planned / Actual / Time Delay */}
                          {(() => {
                            const planned = getStagePlannedTime(order, selectedStageId, tatConfig);
                            const actual = getStageActualTime(order, selectedStageId);
                            const delay = formatDelay(planned, actual);
                            return (
                              <>
                                <td className="py-3 px-4 align-middle whitespace-nowrap text-[11px] text-stone-800">{formatPlanned(planned)}</td>
                                <td className="py-3 px-4 align-middle whitespace-nowrap text-[11px] text-stone-800">{formatPlanned(actual)}</td>
                                <td className="py-3 px-4 align-middle whitespace-nowrap">
                                  <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    delay.label === '—'
                                      ? 'text-stone-400'
                                      : delay.late
                                        ? 'bg-rose-100 text-rose-700 border border-rose-200'
                                        : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                                  }`}>
                                    {delay.label}
                                  </span>
                                </td>
                              </>
                            );
                          })()}

                        </tr>
                      );
                    })}
                  
                {loading && <LoadingRow colSpan={7 + currentStage.fields.length} />}
                {!loading && historyOrders.length === 0 && (
                  <tr>
                    <td colSpan={7 + currentStage.fields.length} className="py-12 px-4 text-center bg-white">
                      <div className="font-serif text-base font-bold text-[#431021]">No Historical Orders</div>
                      <p className="text-xs text-stone-500 max-w-md mx-auto mt-1">Orders that advance from this stage will be preserved in this history log.</p>
                    </td>
                  </tr>
                )}
              </tbody>
                </table>
              </div>
            </div>

            {/* MOBILE HISTORY CARDS (< md) */}
            <div className="md:hidden space-y-3">
              {loading && <LoadingState />}
              {!loading && historyOrders.length === 0 && (<div className="p-8 text-center bg-white rounded-2xl border border-[#E8DFD3] text-xs text-stone-500">No Historical Orders for this stage yet.</div>)}
              {historyOrders.map((order) => {
                const stageVals = order.stageData?.[selectedStageId] || {};

                return (
                  <div
                    key={order.id}
                    className="bg-white rounded-2xl border border-[#E8DFD3] p-4 shadow-xs space-y-2.5"
                  >
                    <div className="flex items-center justify-between border-b border-[#F0E6D8] pb-2">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => onViewOrderDetails(order)}
                          className="font-serif font-bold text-sm text-[#5B172E] hover:underline"
                        >
                          {order.id}
                        </button>
                        <span className="text-xs font-semibold text-stone-800">{order.clientName}</span>
                      </div>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        <Check className="w-2.5 h-2.5 text-emerald-600" />
                        <span>Cleared</span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-stone-700 font-medium break-words min-w-0 flex-1">{order.designName}</span>
                      <span className="text-stone-500 font-bold shrink-0">Size: {order.size || '—'}</span>
                    </div>

                    {/* Planned / Actual / Time Delay */}
                    {(() => {
                      const planned = getStagePlannedTime(order, selectedStageId, tatConfig);
                      const actual = getStageActualTime(order, selectedStageId);
                      const delay = formatDelay(planned, actual);
                      return (
                        <div className="bg-[#FAF8F5] p-2.5 rounded-xl border border-[#EAE2D5] space-y-1 text-[11px]">
                          <div className="flex justify-between"><span className="text-stone-500">Planned:</span><span className="font-medium text-stone-800">{formatPlanned(planned)}</span></div>
                          <div className="flex justify-between"><span className="text-stone-500">Actual:</span><span className="font-medium text-stone-800">{formatPlanned(actual)}</span></div>
                          <div className="flex justify-between"><span className="text-stone-500">Time Delay:</span><span className={`font-bold ${delay.late ? 'text-rose-700' : 'text-emerald-700'}`}>{delay.label}</span></div>
                        </div>
                      );
                    })()}

                    {/* Past Stage Values */}
                    <div className="bg-[#FAF8F5] p-2.5 rounded-xl border border-[#EAE2D5] space-y-1.5 text-xs">
                      <div className="text-[10px] uppercase font-bold text-stone-400 tracking-wider">Stage Inputs Recorded</div>
                      {currentStage.fields.map((field) => {
                        const rawVal = stageVals[field.key] ?? order[field.key] ?? order.stageData?.[field.key];
                        const valStr = rawVal !== undefined && rawVal !== null ? String(rawVal).trim() : '—';
                        return (
                          <div key={field.key} className="flex justify-between text-[11px] gap-2 min-w-0">
                            <span className="text-stone-500 shrink-0">{field.label}:</span>
                            <span className="font-medium text-stone-800 text-right break-words min-w-0">{valStr}</span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Actions (History Read-Only) */}
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        onClick={() => onViewOrderDetails(order, true)}
                        className="flex-1 py-1.5 rounded-lg text-xs font-semibold bg-white text-[#5B172E] border border-[#DECDB8] hover:bg-[#FAF5EE]"
                      >
                        View Job Sheet
                      </button>
                      <button
                        onClick={() => onOpenMeasurements(order, true)}
                        className="p-1.5 rounded-lg text-stone-600 border border-[#DECDB8] hover:bg-[#FAF5EE]"
                        title="View Measurements (Read-Only)"
                      >
                        <Ruler className="w-4 h-4 text-[#9B783E]" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )
      )}

      {/* STAGE UPDATE POPUP MODAL (AS REQUESTED) */}
      <StageUpdateModal
        isOpen={isUpdateModalOpen}
        onClose={() => {
          setIsUpdateModalOpen(false);
          setSelectedOrderForUpdate(null);
        }}
        order={selectedOrderForUpdate}
        currentUser={currentUser}
        stageId={selectedStageId}
        onSaveOnly={handleSaveStageDataOnly}
        onSaveAndAdvance={handleSaveAndAdvanceStage}
      />

    </div>
  );
};