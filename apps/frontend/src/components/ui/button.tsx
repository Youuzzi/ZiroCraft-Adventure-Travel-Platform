import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type ButtonVariant = 'primary' | 'secondary' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'border border-transparent bg-brand-700 text-white shadow-control hover:bg-brand-900 active:bg-brand-900',
  secondary:
    'border border-slate-200 bg-white text-slate-900 shadow-control hover:bg-slate-50 active:bg-slate-100',
  ghost:
    'border border-transparent bg-transparent text-slate-700 hover:bg-slate-100 active:bg-slate-200',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'min-h-9 gap-2 px-3 text-xs',
  md: 'min-h-10 gap-2 px-4 text-sm',
  lg: 'min-h-12 gap-2.5 px-5 text-sm',
  icon: 'size-10 p-0',
};

export function buttonStyles({
  variant = 'primary',
  size = 'md',
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}): string {
  return cn(
    'inline-flex shrink-0 items-center justify-center rounded-control font-medium transition-colors duration-fast ease-travel disabled:pointer-events-none disabled:opacity-50',
    'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
    variantClasses[variant],
    sizeClasses[size],
    className,
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

export function Button({
  variant = 'primary',
  size = 'md',
  className,
  type = 'button',
  ...props
}: ButtonProps) {
  return <button className={buttonStyles({ variant, size, className })} type={type} {...props} />;
}
