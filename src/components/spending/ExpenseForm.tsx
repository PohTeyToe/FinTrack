import { useState, useCallback } from 'react';
import { useDispatch } from 'react-redux';
import { addExpense } from '../../store/expensesSlice';
import { ExpenseCategory, CATEGORY_CONFIG } from '../../types';
import { formatCurrency, toDayString } from '../../utils/formatters';
import { Input, Button, Slip, StartsOwn } from '../common';
import { useBook, useOwn } from '../../hooks/useOwn';

interface ExpenseFormProps {
  initialDate?: string;
  /** Called with the new expense's YYYY-MM-DD date */
  onSuccess?: (date: string) => void;
}

const MAX_AMOUNT = 100_000;

const ExpenseForm = ({ initialDate, onSuccess }: ExpenseFormProps) => {
  const dispatch = useDispatch();
  const own = useOwn();
  const example = useBook() === 'example';
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('other');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(initialDate ?? toDayString(new Date()));

  const isTooHigh = parseFloat(amount) > MAX_AMOUNT;
  const isValid = parseFloat(amount) > 0 && !isTooHigh;

  const handleSubmit = useCallback((e: React.FormEvent) => {
    e.preventDefault();

    if (!isValid) return;

    const expense = {
      amount: parseFloat(amount),
      category,
      description: description.trim() || CATEGORY_CONFIG[category].label,
      date,
    };
    own(`Added ${expense.description}, ${formatCurrency(expense.amount)}.`, () => dispatch(addExpense(expense)));

    // Reset form
    setAmount('');
    setDescription('');
    setCategory('other');
    setDate(toDayString(new Date()));

    onSuccess?.(date);
  }, [amount, isValid, category, description, date, dispatch, own, onSuccess]);

  const categories = Object.entries(CATEGORY_CONFIG) as [ExpenseCategory, typeof CATEGORY_CONFIG[ExpenseCategory]][];

  return (
    <form onSubmit={handleSubmit}>
      {example && <StartsOwn />}
      {/* The slip being filled in turns into the paper of its category */}
      <div className={`form-slip tone-${category}`}>
        <Input
          label="Amount"
          type="number"
          inputMode="decimal"
          placeholder="0.00"
          min="0.01"
          max={MAX_AMOUNT}
          step="0.01"
          error={isTooHigh ? `Up to ${formatCurrency(MAX_AMOUNT)}.` : undefined}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          leftIcon={<span className="narrow text-3xl font-extrabold">$</span>}
          className="narrow text-4xl font-extrabold"
        />
        <div className="mt-4 grid gap-4 items-start sm:grid-cols-[1fr_11rem]">
          <Input
            label="Description (optional)"
            type="text"
            placeholder={`e.g., ${CATEGORY_CONFIG[category].label}`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={100}
          />
          <Input
            label="Date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            min="2000-01-01"
            max={toDayString(new Date())}
            required
          />
        </div>
      </div>

      <fieldset className="mt-5">
        <legend className="mb-1.5 text-sm font-bold">Category</legend>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
          {categories.map(([key, config]) => (
            <button
              key={key}
              type="button"
              aria-pressed={category === key}
              onClick={() => setCategory(key)}
              className={`flex flex-col items-center gap-1.5 border-2 py-3 text-[13px] font-semibold ${
                category === key ? 'border-ink bg-ink text-paper' : 'border-rule hover:border-ink'
              }`}
            >
              <Slip category={key} className="h-8 w-8" />
              <span className="narrow tracking-tight sm:tracking-normal">{config.label.split(' ')[0]}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <Button type="submit" size="lg" className="mt-6 w-full" disabled={!isValid}>
        Add expense
      </Button>
    </form>
  );
};

export default ExpenseForm;
