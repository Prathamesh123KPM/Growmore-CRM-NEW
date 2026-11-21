import React from 'react';
import { getBranchChipClasses, normalizeBranchName, BRANCH_TOKENS } from '../../utils/branchTokens';
import { MapPin } from 'lucide-react';

interface BranchChipProps {
  branch?: string | null;
  label?: React.ReactNode;
  showIcon?: boolean;
  className?: string;
  size?: 'xs' | 'sm' | 'md';
}

export const BranchChip: React.FC<BranchChipProps> = ({
  branch,
  label,
  showIcon = false,
  className = '',
  size = 'xs'
}) => {
  const norm = normalizeBranchName(branch);
  const token = BRANCH_TOKENS[norm];
  const chipClasses = getBranchChipClasses(branch);

  const sizeClasses = {
    xs: 'text-[10px] px-2 py-0.5',
    sm: 'text-xs px-2.5 py-0.5',
    md: 'text-xs px-3 py-1 font-bold'
  }[size];

  const displayLabel = label ?? (token ? token.label : (branch || 'Branch'));

  return (
    <span className={`${chipClasses} ${sizeClasses} ${className}`}>
      {showIcon && <MapPin className="w-3 h-3 shrink-0 opacity-80" />}
      <span>{displayLabel}</span>
    </span>
  );
};

export default BranchChip;
