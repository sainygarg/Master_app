import React, { useState, useRef, useEffect } from 'react';
import { Sun, Moon, Monitor, Check, ChevronDown } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

const OPTIONS = [
  { id: 'light', label: 'Light', short: 'Light', desc: 'Ivory & Royal Maroon', icon: Sun },
  { id: 'dark', label: 'Dark', short: 'Dark', desc: 'Burgundy Dark & Gold', icon: Moon },
  { id: 'system', label: 'System', short: 'System', desc: 'Matches device OS', icon: Monitor }
];

export default function ThemeSwitcher({ variant = 'dropdown', className = '' }) {
  const { themeMode, resolvedTheme, setThemeMode } = useTheme();
  const [open, setOpen] = useState(false);
  const containerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  if (variant === 'segmented') {
    return (
      <div
        role="radiogroup"
        aria-label="Theme mode"
        className={`inline-flex items-center p-1 rounded-xl border border-[#DECDB8] dark:border-[#452A36] bg-[#F3ECE2] dark:bg-[#26171E] gap-0.5 ${className}`}
      >
        {OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const active = themeMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setThemeMode(opt.id)}
              title={`${opt.label} Mode (${opt.desc})`}
              className={`flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex-1 ${
                active
                  ? 'bg-[#5B172E] dark:bg-[#7F2141] text-white shadow-xs ring-1 ring-[#C5A059]/40'
                  : 'text-stone-600 dark:text-[#C8B9AE] hover:text-[#5B172E] dark:hover:text-[#D4AF6A] hover:bg-white/70 dark:hover:bg-white/5'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{opt.short}</span>
            </button>
          );
        })}
      </div>
    );
  }

  if (variant === 'cards') {
    return (
      <div className={`grid grid-cols-1 sm:grid-cols-3 gap-3 ${className}`} role="radiogroup" aria-label="Theme mode">
        {OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const active = themeMode === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setThemeMode(opt.id)}
              className={`relative flex items-center justify-between gap-3 p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                active
                  ? 'border-[#5B172E] dark:border-[#C5A059] bg-[#FAF5EE] dark:bg-[#2F1D25] shadow-xs ring-2 ring-[#5B172E]/15 dark:ring-[#C5A059]/20'
                  : 'border-[#E8DFD3] dark:border-[#452A36] bg-[#FAF8F5] dark:bg-[#1E1217] hover:border-[#DECDB8]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                    active
                      ? 'bg-[#5B172E] dark:bg-[#7F2141] text-[#C5A059] border-[#C5A059]/40'
                      : 'bg-white dark:bg-[#26171E] text-[#9B783E] border-[#DECDB8] dark:border-[#452A36]'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#431021] dark:text-[#FAF4EC] truncate">
                    {opt.label} Mode
                  </div>
                  <div className="text-[11px] text-stone-500 dark:text-[#A6978E] truncate">
                    {opt.id === 'system' ? `Auto (${resolvedTheme})` : opt.desc}
                  </div>
                </div>
              </div>
              {active && (
                <span className="w-5 h-5 rounded-full bg-[#5B172E] dark:bg-[#C5A059] text-white dark:text-[#431021] flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3 stroke-[3]" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    );
  }

  // Default: compact dropdown menu for Headers
  const activeOption = OPTIONS.find((o) => o.id === themeMode) || OPTIONS[2];
  const ActiveIcon = activeOption.icon;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-haspopup="menu"
        aria-expanded={open}
        title={`Theme: ${activeOption.label} (${resolvedTheme})`}
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 sm:px-3 sm:py-1.5 rounded-xl border border-[#DECDB8] dark:border-[#452A36] bg-white dark:bg-[#26171E] text-[#431021] dark:text-[#FAF4EC] hover:bg-[#F3ECE2] dark:hover:bg-[#3A232D] text-xs font-bold shadow-2xs transition-colors cursor-pointer shrink-0"
      >
        <ActiveIcon className="w-4 h-4 text-[#9B783E] dark:text-[#D4AF6A] shrink-0" />
        <span className="hidden sm:inline">{activeOption.label}</span>
        <ChevronDown className={`w-3 h-3 text-stone-400 transition-transform hidden sm:inline ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-48 rounded-2xl border border-[#DECDB8] dark:border-[#452A36] bg-white dark:bg-[#1E1217] shadow-2xl p-1.5 z-50 animate-in fade-in zoom-in-95 duration-150"
        >
          <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-widest text-stone-400 dark:text-[#A6978E]">
            System Theme
          </div>
          {OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = themeMode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="menuitemradio"
                aria-checked={active}
                onClick={() => {
                  setThemeMode(opt.id);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-xs transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#5B172E] dark:bg-[#7F2141] text-white font-bold'
                    : 'text-stone-700 dark:text-[#E2D6CE] hover:bg-[#FAF5EE] dark:hover:bg-[#2A1F25] font-medium'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#E6C687]' : 'text-[#9B783E] dark:text-[#D4AF6A]'}`} />
                  <div className="text-left min-w-0">
                    <div className="leading-tight truncate">{opt.label} Mode</div>
                    <div className={`text-[10px] leading-tight truncate ${active ? 'text-white/75' : 'text-stone-400 dark:text-[#A6978E]'}`}>
                      {opt.id === 'system' ? `Auto (${resolvedTheme})` : opt.desc}
                    </div>
                  </div>
                </div>
                {active && <Check className="w-3.5 h-3.5 shrink-0" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
