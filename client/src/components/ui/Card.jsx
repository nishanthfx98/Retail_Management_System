import { cn } from '@/utils/cn';

export function Card({ children, className = '', ...props }) {
  return (
    <div
      className={cn('rounded-xl border border-slate-200 bg-white shadow-2xs', className)}
      {...props}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '' }) {
  return (
    <div className={cn('flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4', className)}>
      {children}
    </div>
  );
}

export function CardTitle({ children, className = '' }) {
  return <h3 className={cn('text-base font-semibold text-slate-900', className)}>{children}</h3>;
}

export function CardContent({ children, className = '' }) {
  return <div className={cn('p-5', className)}>{children}</div>;
}
