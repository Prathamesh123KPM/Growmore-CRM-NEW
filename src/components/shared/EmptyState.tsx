import React from 'react';
import { FileX2, Search, Plus, Inbox, AlertCircle } from 'lucide-react';

type EmptyStateType = 'no-data' | 'no-results' | 'no-leads' | 'no-tasks' | 'no-messages' | 'error';

interface EmptyStateProps {
  type?: EmptyStateType;
  title?: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  secondaryAction?: { label: string; onClick: () => void };
  icon?: React.ReactNode;
  className?: string;
}

const DEFAULTS: Record<EmptyStateType, { title: string; description: string; icon: React.ReactNode; defaultAction?: { label: string; onClick: () => void } }> = {
  'no-data': {
    title: 'Nothing here yet',
    description: 'Add your first entry or adjust filters to get started.',
    icon: <FileX2 className="w-10 h-10 text-slate-300" />,
    defaultAction: {
      label: 'Explore Dashboard',
      onClick: () => {
        const url = new URL(window.location.href);
        url.searchParams.set('view', 'dashboard');
        window.location.href = url.toString();
      },
    },
  },
  'no-results': {
    title: 'No results found',
    description: 'Try adjusting your search query or reset your filters.',
    icon: <Search className="w-10 h-10 text-slate-300" />,
    defaultAction: {
      label: 'Reset Filters',
      onClick: () => {
        window.dispatchEvent(new CustomEvent('clear-all-filters'));
      },
    },
  },
  'no-leads': {
    title: 'No leads match your filters',
    description: 'Clear filters or create a new lead to get started.',
    icon: <Search className="w-10 h-10 text-slate-300" />,
    defaultAction: {
      label: 'Create New Lead',
      onClick: () => {
        window.dispatchEvent(new CustomEvent('open-new-lead-modal'));
      },
    },
  },
  'no-tasks': {
    title: 'No tasks assigned',
    description: 'Create a task to track follow-ups, calls, and site visits.',
    icon: <Plus className="w-10 h-10 text-slate-300" />,
    defaultAction: {
      label: 'Create Task',
      onClick: () => {
        window.dispatchEvent(new CustomEvent('open-new-task-modal'));
      },
    },
  },
  'no-messages': {
    title: 'No conversations yet',
    description: 'Start a direct chat or message leads from the directory.',
    icon: <Inbox className="w-10 h-10 text-slate-300" />,
    defaultAction: {
      label: 'Start Conversation',
      onClick: () => {
        window.dispatchEvent(new CustomEvent('open-new-chat'));
      },
    },
  },
  'error': {
    title: 'Something went wrong',
    description: 'Please try refreshing the page or contact support.',
    icon: <AlertCircle className="w-10 h-10 text-rose-300" />,
    defaultAction: {
      label: 'Refresh Page',
      onClick: () => {
        window.location.reload();
      },
    },
  },
};

export function EmptyState({ type = 'no-data', title, description, action, secondaryAction, icon, className = '' }: EmptyStateProps) {
  const defaults = DEFAULTS[type];
  const finalAction = action ?? defaults.defaultAction;

  return (
    <div className={`flex flex-col items-center justify-center py-16 px-6 text-center ${className}`}>
      <div className="w-20 h-20 rounded-2xl bg-slate-50 border border-slate-100 flex items-center justify-center mb-4">
        {icon ?? defaults.icon}
      </div>
      <h3 className="text-sm font-bold text-slate-800 mb-1">{title ?? defaults.title}</h3>
      <p className="text-xs text-slate-500 max-w-xs">{description ?? defaults.description}</p>
      {finalAction && (
        <button
          type="button"
          onClick={finalAction.onClick}
          className="mt-4 px-4 py-2 rounded-xl bg-[#00AFD1] hover:bg-[#0098b8] text-white text-xs font-bold transition-all shadow-xs cursor-pointer active:scale-95 whitespace-nowrap"
        >
          {finalAction.label}
        </button>
      )}
      {secondaryAction && (
        <button
          type="button"
          onClick={secondaryAction.onClick}
          className="mt-2 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
        >
          {secondaryAction.label}
        </button>
      )}
    </div>
  );
}
