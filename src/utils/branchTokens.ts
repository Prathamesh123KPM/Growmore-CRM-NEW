/**
 * Branch Design Tokens for WCAG AA / AAA Contrast Compliance
 * Provides normalized branch names, color metadata, and CSS class tokens
 * ensuring minimum 4.5:1 (normal text) and 7:1 (AAA) contrast ratios across light and dark modes.
 */

export type StandardBranch = 'Boisar' | 'Virar' | 'Palghar' | 'Saphale' | 'Head Office' | 'Company HQ';

export interface BranchTokenMeta {
  key: string;
  label: string;
  shortLabel: string;
  headName: string;
  chipClass: string;
  tailwindLight: string;
  tailwindDark: string;
}

export const BRANCH_TOKENS: Record<string, BranchTokenMeta> = {
  Boisar: {
    key: 'Boisar',
    label: 'Boisar Branch',
    shortLabel: 'Boisar',
    headName: 'Pooja Pandey',
    chipClass: 'chip-branch-boisar',
    tailwindLight: 'bg-blue-50 text-blue-700 border-blue-200',
    tailwindDark: 'dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-700/60',
  },
  Virar: {
    key: 'Virar',
    label: 'Virar Branch',
    shortLabel: 'Virar',
    headName: 'Arvind Sharma',
    chipClass: 'chip-branch-virar',
    tailwindLight: 'bg-purple-50 text-purple-700 border-purple-200',
    tailwindDark: 'dark:bg-purple-950/70 dark:text-purple-300 dark:border-purple-700/60',
  },
  Palghar: {
    key: 'Palghar',
    label: 'Palghar Branch',
    shortLabel: 'Palghar',
    headName: 'Shubham Pandey',
    chipClass: 'chip-branch-palghar',
    tailwindLight: 'bg-amber-50 text-amber-800 border-amber-200',
    tailwindDark: 'dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-700/60',
  },
  Saphale: {
    key: 'Saphale',
    label: 'Saphale Branch',
    shortLabel: 'Saphale',
    headName: 'Nandani Yadav',
    chipClass: 'chip-branch-saphale',
    tailwindLight: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    tailwindDark: 'dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-700/60',
  },
  'Head Office': {
    key: 'Head Office',
    label: 'Company HQ',
    shortLabel: 'HQ',
    headName: 'Sandeep Sharma',
    chipClass: 'chip-branch-hq',
    tailwindLight: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    tailwindDark: 'dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-700/60',
  },
  'Company HQ': {
    key: 'Company HQ',
    label: 'Company HQ',
    shortLabel: 'HQ',
    headName: 'Sandeep Sharma',
    chipClass: 'chip-branch-hq',
    tailwindLight: 'bg-indigo-50 text-indigo-800 border-indigo-200',
    tailwindDark: 'dark:bg-indigo-950/70 dark:text-indigo-300 dark:border-indigo-700/60',
  },
};

export function normalizeBranchName(branch?: string | null): string {
  if (!branch) return 'Boisar';
  const b = branch.toLowerCase();
  if (b.includes('boisar')) return 'Boisar';
  if (b.includes('virar')) return 'Virar';
  if (b.includes('palghar')) return 'Palghar';
  if (b.includes('saphale')) return 'Saphale';
  if (b.includes('hq') || b.includes('head') || b.includes('company')) return 'Company HQ';
  return branch;
}

export function getBranchChipClasses(branch?: string | null): string {
  const norm = normalizeBranchName(branch);
  const token = BRANCH_TOKENS[norm];
  if (token) {
    return `chip-branch ${token.chipClass}`;
  }
  return 'chip-branch bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800/80 dark:text-slate-200 dark:border-slate-700';
}
