import { InputHTMLAttributes, ReactNode, forwardRef, useId } from 'react';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  leftIcon?: ReactNode;
}

/** A box on a slip. Its error stands on white, so it reads on every paper color */
const Input = forwardRef<HTMLInputElement, InputProps>(({ label, error, leftIcon, className = '', ...props }, ref) => {
  const id = useId();
  return (
    <div className="w-full min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-bold">{label}</label>
      <div className="relative">
        {leftIcon && (
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center pl-3.5">{leftIcon}</div>
        )}
        <input
          id={id}
          ref={ref}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-message` : undefined}
          className={`w-full rounded-none border-2 bg-paper py-3 pr-3 text-ink placeholder:text-muted
            ${leftIcon ? 'pl-10' : 'pl-3.5'} ${error ? 'border-loss' : 'border-ink'} ${className}`}
          {...props}
        />
      </div>
      {error && (
        <p id={`${id}-message`} role="alert" className="mt-1.5 bg-paper px-2 py-1 text-sm font-bold text-loss">{error}</p>
      )}
    </div>
  );
});

Input.displayName = 'Input';

export default Input;
