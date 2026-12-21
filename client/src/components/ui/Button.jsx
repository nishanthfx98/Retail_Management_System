import { cn } from '@/utils/cn';

const variants = {
  primary: 'bg-slate-900 text-white hover:bg-slate-800 border-slate-900 shadow-xs',
  secondary: 'bg-slate-100 text-slate-900 hover:bg-slate-200 border-slate-200',
  outline: 'bg-white text-slate-700 hover:bg-slate-50 border-slate-300 shadow-2xs',
  ghost: 'bg-transparent text-slate-700 hover:bg-slate-100 border-transparent',
  danger: 'bg-red-600 text-white hover:bg-red-700 border-red-600',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700 border-emerald-600',
};

const sizes = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-9.5 px-4 text-sm',
  lg: 'h-11 px-5 text-sm font-semibold',
};

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  disabled = false,
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg border font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap',
        variants[variant] || variants.primary,
        sizes[size] || sizes.md,
        className
      )}
      {...props}
    >
      {children}
    </button>
  );
}
