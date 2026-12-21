import { cn } from '@/utils/cn';

export function Label({ children, className = '', required = false, ...props }) {
  return (
    <label className={cn('block text-xs font-semibold uppercase tracking-wide text-slate-600 mb-1.5', className)} {...props}>
      {children}
      {required && <span className="text-red-600 ml-0.5">*</span>}
    </label>
  );
}

const controlBase =
  'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10 disabled:bg-slate-100 disabled:text-slate-500';

export function Input({ className = '', ...props }) {
  return <input className={cn(controlBase, className)} {...props} />;
}

export function Select({ className = '', children, ...props }) {
  return (
    <select className={cn(controlBase, className)} {...props}>
      {children}
    </select>
  );
}

export function Textarea({ className = '', rows = 2, ...props }) {
  return <textarea rows={rows} className={cn(controlBase, 'resize-y', className)} {...props} />;
}
