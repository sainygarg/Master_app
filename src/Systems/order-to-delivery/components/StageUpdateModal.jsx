import React, { useState, useEffect } from 'react';
import {
  X,
  Check,
  Save,
  ArrowRight,
  Sparkles,
  Calendar,
  Clock,
  FileText,
  User,
  Scissors,
  PackageCheck,
  Tag
} from 'lucide-react';
import { STAGES, getNextStageIndex } from '../types/stages';
import { maskCustomerMobile } from '../utils/privacy';
import { CollapsibleDesignSheetPanel } from './CollapsibleDesignSheetPanel';

export const StageUpdateModal = ({
  isOpen,
  onClose,
  order,
  currentUser,
  stageId,
  onSaveOnly,
  onSaveAndAdvance
}) => {
  const currentStage = STAGES.find(s => s.id === stageId) || STAGES[0];
  const currentStageIndex = STAGES.findIndex(s => s.id === stageId);
  const nextStageIndex = order ? getNextStageIndex(order, currentStageIndex) : -1;
  const nextStage = STAGES[nextStageIndex];

  // Local state for editing fields in this stage
  const [formData, setFormData] = useState({});

  useEffect(() => {
    if (order && stageId) {
      const existingData = { ...(order.stageData?.[stageId] || {}) };
      // Older records saved before a conditional "Type" existed: infer it from the date that is filled
      (STAGES.find((s) => s.id === stageId)?.fields || []).forEach((f) => {
        if (f.showIf && !existingData[f.showIf.key] && existingData[f.key]) {
          existingData[f.showIf.key] = f.showIf.equals;
        }
        if (f.type === 'select' && f.options && existingData[f.key]) {
          const matched = f.options.find(
            (opt) => opt.toLowerCase() === String(existingData[f.key]).trim().toLowerCase()
          );
          if (matched) existingData[f.key] = matched;
        }
      });
      console.log('[StageUpdateModal] loaded stageData:', { orderId: order.id, stageId, existingData });
      setFormData(existingData);
    }
  }, [order, stageId, isOpen]);

  if (!isOpen || !order) return null;

  const handleChange = (key, value) => {
    setFormData(prev => {
      const next = { ...prev, [key]: value };
      // Switching the Type clears the dependent field that is now hidden, so no stale value is saved
      currentStage.fields.forEach((f) => {
        if (f.showIf && f.showIf.key === key && f.showIf.equals !== value) next[f.key] = '';
      });
      return next;
    });
  };

  const isFieldVisible = (field) => !field.showIf || formData[field.showIf.key] === field.showIf.equals;

  const handleSaveDraft = (e) => {
    e.preventDefault();
    onSaveOnly(order.id, stageId, formData);
    onClose();
  };

  const handleAdvance = (e) => {
    e.preventDefault();
    const missing = (currentStage?.fields || []).filter(
      (f) => f.required && !String(formData[f.key] ?? '').trim()
    );
    if (missing.length > 0) {
      alert(`Please fill all mandatory fields: ${missing.map((f) => f.label).join(', ')}`);
      return;
    }
    onSaveAndAdvance(order.id, stageId, formData);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
      <div className="bg-[#FAF8F5] border border-[#E2D5C3] rounded-2xl w-full max-w-2xl max-h-[92vh] flex flex-col shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">

        {/* Modal Header */}
        <div className="px-4 py-3.5 sm:px-6 sm:py-4 bg-white border-b border-[#E8DFD3] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center space-x-3 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#5B172E] text-white flex items-center justify-center font-serif font-bold text-sm sm:text-base shadow-xs shrink-0">
              {currentStageIndex + 1}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <h2 className="font-serif text-base sm:text-lg font-bold text-[#431021] truncate">
                  Update: {currentStage.name}
                </h2>
                <span className="px-2 py-0.5 text-xs font-bold rounded-md bg-[#F3ECE2] text-[#9B783E] shrink-0">
                  {order.id}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-stone-500 truncate">
                Client: <strong>{order.clientName}</strong> • {order.designName}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 text-stone-400 hover:text-stone-700 hover:bg-stone-100 rounded-lg transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body / Stage Fields Form */}
        <form className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 text-xs scrollbar-thin">

          {/* Customer & Order Details (read-only) */}
          <div className="p-3 rounded-xl bg-white border border-[#E8DFD3] shadow-xs">
            <div className="text-[10px] font-bold uppercase tracking-widest text-stone-400 mb-2">Customer &amp; Order Details</div>
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs">
              {[
                ['Client', order.clientName],
                ['Mobile', maskCustomerMobile(order.mobile, currentUser)],
                ['City', order.city],
                ['Design', order.designName],
                ['Size', order.size],
                ['Target Delivery', order.deliveryDate],
                ['Trial Date', order.trialDate],
                ['Embroidery', order.embroidery || 'Yes']
              ].map(([k, v]) => (
                <div key={k} className="min-w-0">
                  <dt className="text-stone-400">{k}</dt>
                  <dd className="font-semibold text-stone-800 truncate" title={v || ''}>{v || 'N/A'}</dd>
                </div>
              ))}
            </dl>
          </div>

          {/* Collapsible Atelier Design Sheet (Disabled / Read-Only, Collapsed by default) */}
          <CollapsibleDesignSheetPanel order={order} defaultOpen={false} />

          {/* Dynamic Stage Input Fields */}
          <div className="bg-white p-5 rounded-xl border border-[#E8DFD3] shadow-xs space-y-4">
            <h3 className="font-serif font-bold text-sm text-[#431021] border-b pb-2 flex items-center gap-2">
              <PackageCheck className="w-4 h-4 text-[#9B783E]" />
              <span>{currentStage.name} Parameters</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {currentStage.fields.filter(isFieldVisible).map((field) => {
                const val = formData[field.key] || '';

                if (field.type === 'select') {
                  return (
                    <div key={field.key} className={!field.halfWidth && field.options.length > 3 ? 'sm:col-span-2' : ''}>
                      <label className="block font-semibold text-stone-700 mb-1">
                        {field.label} {field.required && <span className="text-red-500">*</span>}
                      </label>
                      <select
                        value={val}
                        onChange={(e) => handleChange(field.key, e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-[#FAF8F5] border border-[#DECDB8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#5B172E]/30 text-stone-800 font-medium"
                      >
                        <option value="">-- Select Option --</option>
                        {field.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }

                if (field.type === 'date') {
                  return (
                    <div key={field.key}>
                      <label className="block font-semibold text-stone-700 mb-1">
                        {field.label} {field.required && <span className="text-red-500">*</span>}
                      </label>
                      <input
                        type="date"
                        value={val}
                        onChange={(e) => handleChange(field.key, e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-[#FAF8F5] border border-[#DECDB8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#5B172E]/30 text-stone-800 font-medium"
                      />
                    </div>
                  );
                }

                if (field.type === 'textarea') {
                  return (
                    <div key={field.key} className="sm:col-span-2">
                      <label className="block font-semibold text-stone-700 mb-1">
                        {field.label} {field.required && <span className="text-red-500">*</span>}
                      </label>
                      <textarea
                        rows={2}
                        value={val}
                        onChange={(e) => handleChange(field.key, e.target.value)}
                        placeholder={field.placeholder || `Enter ${field.label}...`}
                        className="w-full px-3 py-2 text-xs bg-[#FAF8F5] border border-[#DECDB8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#5B172E]/30 text-stone-800"
                      />
                    </div>
                  );
                }

                // Default text input
                return (
                  <div key={field.key} className={field.placeholder && field.placeholder.length > 30 ? 'sm:col-span-2' : ''}>
                    <label className="block font-semibold text-stone-700 mb-1">
                      {field.label} {field.required && <span className="text-red-500">*</span>}
                    </label>
                    <input
                      type="text"
                      value={val}
                      onChange={(e) => handleChange(field.key, e.target.value)}
                      placeholder={field.placeholder || `Enter ${field.label}...`}
                      className="w-full px-3 py-2 text-xs bg-[#FAF8F5] border border-[#DECDB8] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#5B172E]/30 text-stone-800"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Footer Actions inside Popup */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 border-t border-[#E8DFD3]">
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto px-4 py-2 rounded-xl text-xs font-semibold text-stone-600 hover:bg-stone-100 transition-colors order-2 sm:order-1"
            >
              Cancel
            </button>

            <div className="flex items-center gap-2 w-full sm:w-auto order-1 sm:order-2">
              {/* Save & Advance to Next Stage (or Stop & Move to History if Alteration Status is No) */}
              <button
                type="button"
                onClick={handleAdvance}
                className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white transition-all ${
                  stageId === 'alteration' && formData.status === 'No'
                    ? 'bg-amber-700 hover:bg-amber-800 shadow-xs cursor-pointer'
                    : 'bg-gradient-to-r from-[#5B172E] via-[#6B1B37] to-[#802243] hover:from-[#431021] hover:to-[#5B172E] shadow-xs hover:shadow cursor-pointer'
                }`}
                title={
                  stageId === 'alteration' && formData.status === 'No'
                    ? 'Stop order at Alteration stage and move to History'
                    : nextStage
                    ? `Save and move to Stage ${nextStageIndex + 1}: ${nextStage.name}`
                    : 'Finalize Delivery'
                }
              >
                <span>
                  {stageId === 'alteration'
                    ? formData.status === 'No'
                      ? 'Stop & Move to History'
                      : 'Move to Final Delivery'
                    : 'Save & Advance'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

        </form>

      </div>
    </div>
  );
};

