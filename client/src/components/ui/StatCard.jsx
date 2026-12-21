import { cn } from '@/utils/cn';

const accents = {
  navy: 'border-l-4 border-l-slate-900',
  debt: 'border-l-4 border-l-red-600',
  credit: 'border-l-4 border-l-emerald-600',
  blue: 'border-l-4 border-l-blue-700',
};

const valueColors = {
  navy: 'text-slate-900',
  debt: 'text-red-700',
  credit: 'text-emerald-700',
  blue: 'text-slate-900',
};

export function StatCard({ title, value, subtitle = '', icon: Icon, tone = 'navy' }) {
  return (
    <div
      className={cn(
        'rounded-xl border border-slate-200 bg-white p-4 shadow-2xs',
        accents[tone] || accents.navy
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
          <p className={cn('mt-1.5 text-2xl font-bold tracking-tight tabular-nums', valueColors[tone] || valueColors.navy)}>
            {value}
          </p>
          {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
        </div>
        {Icon && (
          <div className="rounded-lg bg-slate-100 p-2 text-slate-700 shrink-0">
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </div>
  );
}
