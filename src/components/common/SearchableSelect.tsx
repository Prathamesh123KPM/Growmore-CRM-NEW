import React, { useState, useRef, useEffect } from 'react';
import { Search, ChevronDown, Check, Users, X } from 'lucide-react';

export interface SearchableOption {
  id: string;
  label: string;
  sub?: string;
  badge?: string;
  icon?: any;
}

interface SearchableSelectProps {
  id?: string;
  ariaLabel?: string;
  disabled?: boolean;
  label?: string;
  icon?: any;
  placeholder?: string;
  searchPlaceholder?: string;
  value?: string;
  onChange?: (val: string) => void;
  options: (string | SearchableOption)[];
  className?: string;
  buttonClassName?: string;
  allOptionLabel?: string;
  showAllOption?: boolean;
  allowCustomValue?: boolean;
  dropdownClassName?: string;
  // Multi-select support
  isMulti?: boolean;
  selectedValues?: string[];
  onMultiChange?: (values: string[]) => void;
}

export function SearchableSelect({
  id,
  ariaLabel,
  disabled = false,
  label = 'Item',
  icon: Icon,
  placeholder,
  searchPlaceholder,
  value,
  onChange,
  options,
  className = '',
  buttonClassName = '',
  allOptionLabel,
  showAllOption = true,
  allowCustomValue = false,
  dropdownClassName = '',
  isMulti = false,
  selectedValues = [],
  onMultiChange
}: SearchableSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [alignRight, setAlignRight] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setQuery('');
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const normalizedOptions: SearchableOption[] = options.map(opt => {
    if (typeof opt === 'string') {
      return { id: opt, label: opt };
    }
    return opt;
  });

  const q = query.trim().toLowerCase();
  const filteredOptions = normalizedOptions
    .filter(opt => {
      if (!q) return true;
      return (
        opt.label.toLowerCase().includes(q) ||
        opt.id.toLowerCase().includes(q) ||
        (opt.sub && opt.sub.toLowerCase().includes(q))
      );
    })
    .sort((a, b) => {
      const aLabel = a.label.toLowerCase();
      const bLabel = b.label.toLowerCase();
      if (q) {
        const rank = (lbl: string, sub?: string) => {
          if (lbl === q) return 0;
          if (lbl.startsWith(q)) return 1;
          if (lbl.split(/[\s\-_/]+/).some(w => w.startsWith(q))) return 2;
          if (lbl.includes(q)) return 3;
          if (sub && sub.toLowerCase().includes(q)) return 4;
          return 5;
        };
        const rDiff = rank(aLabel, a.sub) - rank(bLabel, b.sub);
        if (rDiff !== 0) return rDiff;
      }
      return a.label.localeCompare(b.label, undefined, { sensitivity: 'base' });
    });

  const hasExactQueryMatch = Boolean(
    q && normalizedOptions.some(opt => opt.label.trim().toLowerCase() === q || opt.id.trim().toLowerCase() === q)
  );

  // Calculate Display Label for Single or Multi select
  let displayLabel = '';
  if (isMulti) {
    if (!selectedValues || selectedValues.length === 0) {
      displayLabel = placeholder || `All ${label}s (${normalizedOptions.length})`;
    } else if (selectedValues.length === 1) {
      const single = normalizedOptions.find(o => o.id === selectedValues[0] || o.label === selectedValues[0]);
      displayLabel = single ? single.label : selectedValues[0];
    } else {
      displayLabel = `${selectedValues.length} ${label}s Selected`;
    }
  } else {
    const selectedOption = normalizedOptions.find(o => o.id === value || o.label === value);
    displayLabel = selectedOption
      ? selectedOption.label
      : value && value !== 'All'
      ? value
      : placeholder || `All ${label}s (${normalizedOptions.length})`;
  }

  const handleToggleMulti = (id: string) => {
    if (!onMultiChange) return;
    if (selectedValues.includes(id)) {
      onMultiChange(selectedValues.filter(v => v !== id));
    } else {
      onMultiChange([...selectedValues, id]);
    }
  };

  const handleSelectAll = () => {
    if (!onMultiChange) return;
    if (selectedValues.length === normalizedOptions.length) {
      onMultiChange([]);
    } else {
      onMultiChange(normalizedOptions.map(o => o.id));
    }
  };

  return (
    <div ref={wrapperRef} onKeyDown={e => { if (e.key === 'Escape') { setIsOpen(false); setQuery(''); wrapperRef.current?.querySelector('button')?.focus(); } }} className={`crm-searchable-select relative inline-block min-w-0 ${className}`}>
      <button
        id={id}
        type="button"
        disabled={disabled}
        aria-expanded={isOpen}
        aria-label={ariaLabel || label}
        onKeyDown={e => { if (e.key === 'Escape') { setIsOpen(false); setQuery(''); } }}
        onClick={() => {
          if (disabled) return;
          const rect = wrapperRef.current?.getBoundingClientRect();
          if (rect) setAlignRight(window.innerWidth - rect.left < 336 && rect.right > 336);
          setIsOpen(v => {
            if (v) setQuery('');
            return !v;
          });
        }}
        className={`text-xs font-bold bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg min-h-10 px-3 py-2 text-slate-800 dark:text-slate-100 flex items-center justify-between gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#00AFD1]/30 focus:border-[#00AFD1] transition-colors shadow-2xs ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer hover:bg-slate-100/80 dark:hover:bg-slate-700'} ${buttonClassName}`}
      >
        <span className="flex items-center gap-1.5 min-w-0 truncate">
          {Icon ? <Icon className="w-3.5 h-3.5 text-[#00AFD1] shrink-0" /> : isMulti && <Users className="w-3.5 h-3.5 text-[#00AFD1] shrink-0" />}
          <span className="truncate">{displayLabel}</span>
          {isMulti && selectedValues.length > 1 && (
            <span className="px-1.5 py-0.5 bg-[#00AFD1] text-white rounded-full text-[9px] font-black font-mono">
              {selectedValues.length}
            </span>
          )}
        </span>
        <ChevronDown className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform duration-200 ${isOpen ? 'rotate-180' : 'rotate-0'}`} />
      </button>

      {isOpen && (
        <div className={`absolute top-full ${alignRight ? 'right-0' : 'left-0'} mt-1.5 ${dropdownClassName || 'w-72 sm:w-80'} max-w-[calc(100vw-2rem)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl z-[100] p-2 space-y-1.5 animate-in fade-in zoom-in-95 duration-150 font-sans`}>
          <div className="relative flex items-center gap-1">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                aria-label={`Search ${label.toLowerCase()}`}
                placeholder={searchPlaceholder || `Search ${label.toLowerCase()}...`}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full text-xs bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-7 py-1.5 text-slate-800 font-semibold focus:outline-none focus:border-[#00AFD1] transition-all"
              />
              {query && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setQuery('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          <div className="max-h-[min(14rem,50vh)] overflow-y-auto overscroll-contain sidebar-scrollbar space-y-0.5">
            {showAllOption && (
              <button
                type="button"
                onClick={() => {
                  if (isMulti && onMultiChange) {
                    onMultiChange([]);
                  } else if (onChange) {
                    onChange('All');
                  }
                  if (!isMulti) setIsOpen(false);
                  setQuery('');
                }}
                className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-between ${
                  isMulti
                    ? selectedValues.length === 0
                      ? 'bg-[#00AFD1]/10 text-[#00AFD1]'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                    : value === 'All' || !value
                    ? 'bg-[#00AFD1]/10 text-[#00AFD1]'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <span>{allOptionLabel || `All ${label}s`}</span>
                <span className="text-[10px] text-slate-400 font-mono">({normalizedOptions.length})</span>
              </button>
            )}

            {filteredOptions.length === 0 && !(allowCustomValue && q) ? (
              <p className="text-[11px] text-slate-400 p-2 text-center">No {label.toLowerCase()} found</p>
            ) : (
              <>
                {allowCustomValue && q && !hasExactQueryMatch && !isMulti && (
                  <button
                    type="button"
                    onClick={() => {
                      if (onChange) onChange(query.trim());
                      setIsOpen(false);
                      setQuery('');
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors cursor-pointer mb-1"
                  >
                    + Use &ldquo;{query.trim()}&rdquo;
                  </button>
                )}
                {filteredOptions.map(opt => {
                const isSelected = isMulti
                  ? selectedValues.includes(opt.id) || selectedValues.includes(opt.label)
                  : value === opt.id || value === opt.label;

                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      if (isMulti) {
                        handleToggleMulti(opt.id);
                      } else {
                        if (onChange) onChange(opt.id);
                        setIsOpen(false);
                        setQuery('');
                      }
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer flex items-center justify-between ${
                      isSelected ? 'bg-[#00AFD1]/10 text-[#00AFD1]' : 'hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate pr-1">
                      {isMulti && (
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => {}} // handled by button onClick
                          className="rounded border-slate-300 text-[#00AFD1] focus:ring-[#00AFD1] cursor-pointer"
                        />
                      )}
                      <div className="truncate">
                        <span className="block truncate">{opt.label}</span>
                        {opt.sub && <span className="text-[10px] text-slate-400 font-normal block truncate">{opt.sub}</span>}
                      </div>
                    </div>
                    {!isMulti && isSelected && <Check className="w-3.5 h-3.5 text-[#00AFD1] shrink-0" />}
                  </button>
                );
              })}
              </>
            )}
          </div>

          {isMulti && selectedValues.length > 0 && (
            <div className="pt-1 border-t border-slate-100 flex items-center justify-between text-[10px]">
              <span className="text-slate-400 font-medium">{selectedValues.length} selected</span>
              <button
                type="button"
                onClick={() => onMultiChange && onMultiChange([])}
                className="text-[#00AFD1] hover:underline font-bold"
              >
                Clear all
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
