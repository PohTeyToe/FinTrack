import { ButtonHTMLAttributes, forwardRef } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary';
  size?: 'md' | 'lg';
}

const VARIANTS = {
  primary: 'bg-ink text-paper enabled:hover:bg-paper enabled:hover:text-ink',
  secondary: 'bg-transparent text-ink enabled:hover:bg-ink enabled:hover:text-paper',
};

const SIZES = {
  md: 'h-11 px-5 text-[15px]',
  lg: 'h-[52px] px-6 text-base',
};

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'primary', size = 'md', type = 'button', className = '', ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full border-2 border-ink font-bold
        transition-colors duration-100 disabled:cursor-not-allowed disabled:border-transparent disabled:bg-rule disabled:text-muted
        ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...props}
    />
  )
);

Button.displayName = 'Button';

export default Button;
