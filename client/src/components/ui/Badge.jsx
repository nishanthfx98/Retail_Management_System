import { cn } from '@/utils/cn';

const badgeVariants = {
  debt: 'bg-red-50 text-red-700 border-red-200',
  credit: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  settled: 'bg-slate-100 text-slate-700 border-slate-200',
  partial: 'bg-amber-50 text-amber-800 border-amber-200',
  navy: 'bg-slate-900 text-white border-slate-900',
  outline: 'bg-white text-slate-700 border-slate-300',
};

export function Badge({ children, variant = 'settled', className = '' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
        badgeVariants[variant] || badgeVariants.settled,
        className
      )}
    >
      {children}
    </span>
  );
}
