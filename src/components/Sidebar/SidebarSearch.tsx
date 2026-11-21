import React, { useEffect, useRef, useState } from 'react';
import { Search, X, Command } from 'lucide-react';

interface SidebarSearchProps {
  searchQuery: string;
  onSearchChange: (query: string) => void;
  isCollapsed: boolean;
}

export default function SidebarSearch({
  searchQuery,
  onSearchChange,
  isCollapsed,
}: SidebarSearchProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isFocused, setIsFocused] = useState(false);

  // Global keyboard shortcuts: `/` to focus when outside inputs/modals
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/') return;

      const target = e.target as HTMLElement | null;
      const isInputLike = target && (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable ||
        target.getAttribute('contenteditable') === 'true' ||
        Boolean(target.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]'))
      );

      const isModalOpen = typeof document !== 'undefined' && Boolean(
        document.querySelector('[role="dialog"]') ||
        document.querySelector('.fixed.inset-0')
      );

      if (isInputLike || isModalOpen || document.activeElement === inputRef.current) {
        return;
      }

      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // ── COLLAPSED: pulsing icon search button ──
  if (isCollapsed) {
    return (
      <div className="px-2 py-2 flex justify-center">
        <button
          type="button"
          onClick={() => {
            // Can't focus hidden input — user must expand first.
            // Show the label at least.
          }}
          className={`relative w-10 h-10 rounded-xl flex items-center justify-center transition-all duration-200 cursor-pointer group/search ${
            searchQuery
              ? 'bg-[#00AFD1]/15 text-[#00AFD1]'
              : 'bg-slate-800/60 text-slate-500 hover:text-[#00AFD1] hover:bg-slate-800'
          }`}
          title="Search menus (expand sidebar to type)"
        >
          <Search className="w-4 h-4 transition-colors group-hover/search:text-[#00AFD1]" />
          {/* Active query indicator dot */}
          {searchQuery && (
            <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#00AFD1] shadow-[0_0_6px_#00AFD1] sidebar-status-dot" />
          )}
        </button>
      </div>
    );
  }

  // ── EXPANDED: glassmorphism search bar ──
  return (
    <div className="px-3 py-2">
      <div
        className={`relative flex items-center rounded-xl transition-all duration-200 ${
          isFocused
            ? 'shadow-[0_0_0_2px_rgba(0,175,209,0.35),0_0_12px_rgba(0,175,209,0.1)] bg-slate-800/90'
            : 'bg-slate-800/50 hover:bg-slate-800/70'
        } border ${isFocused ? 'border-[#00AFD1]/40' : 'border-slate-700/40 hover:border-slate-600/60'}`}
      >
        <Search
          className={`absolute left-3 w-3.5 h-3.5 pointer-events-none transition-colors duration-200 ${
            isFocused ? 'text-[#00AFD1]' : 'text-slate-500'
          }`}
        />

        <input
          ref={inputRef}
          type="text"
          value={searchQuery}
          onChange={e => onSearchChange(e.target.value)}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          placeholder="Search menus…"
          className="w-full bg-transparent border-none outline-none pl-9 pr-10 py-2 text-[12px] text-slate-200 placeholder-slate-500 font-medium"
          spellCheck={false}
          autoComplete="off"
        />

        {/* Right: clear button OR keyboard shortcut chip */}
        <div className="absolute right-2.5 flex items-center">
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="w-5 h-5 flex items-center justify-center rounded-md bg-slate-700/60 text-slate-400 hover:text-white hover:bg-slate-700 transition-all cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          ) : (
            <div className="flex items-center gap-0.5">
              <kbd className="flex items-center gap-0.5 px-1.5 py-0.5 rounded-md bg-slate-700/50 border border-slate-600/40 text-[9px] font-mono text-slate-500 leading-none">
                <Command className="w-2.5 h-2.5" />
                K
              </kbd>
            </div>
          )}
        </div>
      </div>

      {/* Search hint */}
      {isFocused && !searchQuery && (
        <p className="text-[9.5px] text-slate-600 mt-1.5 px-1 font-medium">
          Type to filter across all {10} sections
        </p>
      )}
    </div>
  );
}
