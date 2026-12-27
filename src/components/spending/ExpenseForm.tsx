import { useState, useCallback } from 'react';
import { useDispatch } from 'react-redux';
import { addExpense } from '../../store/expensesSlice';
import { ExpenseCategory, CATEGORY_CONFIG } from '../../types';
import { formatCurrency, toDayString } from '../../utils/formatters';
import { Input, Button, useNotice } from '../common';

interface ExpenseFormProps {
  initialDate?: string;
  /** Called with the new expense's YYYY-MM-DD date */
  onSuccess?: (date: string) => void;
}

const MAX_AMOUNT = 100_000;

const ExpenseForm = ({ initialDate, onSuccess }: ExpenseFormProps) => {
  const dispatch = useDispatch();
  const announce = useNotice();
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
      description: description || CATEGORY_CONFIG[category].label,
      date,
    };
    announce(`Added ${expense.description}, ${formatCurrency(expense.amount)}.`, () => dispatch(addExpense(expense)));

    // Reset form
    setAmount('');
    setDescription('');
    setCategory('other');
    setDate(toDayString(new Date()));

    onSuccess?.(date);
  }, [amount, isValid, category, description, date, dispatch, announce, onSuccess]);

  const categories = Object.entries(CATEGORY_CONFIG) as [ExpenseCategory, typeof CATEGORY_CONFIG[ExpenseCategory]][];

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Amount */}
      <Input
        label="Amount"
        type="number"
        placeholder="0.00"
        min="0.01"
        max={MAX_AMOUNT}
        step="0.01"
        error={isTooHigh ? `Up to ${formatCurrency(MAX_AMOUNT)}.` : undefined}
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        leftIcon={<span className="text-gray-500 text-lg">$</span>}
      />

      {/* Category */}
      <div>
        <label className="block text-sm font-medium text-gray-300 mb-2">
          Category
        </label>
        <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
          {categories.map(([key, config]) => (
            <button
              key={key}
              type="button"
              aria-pressed={category === key}
              onClick={() => setCategory(key)}
              className={`
                p-3 rounded-xl border transition-all duration-200 text-center
                ${
                  category === key
                    ? 'border-accent bg-accent/10 text-white'
                    : 'border-dark-500 bg-dark-700 text-gray-400 hover:border-dark-400'
                }
              `}
            >
              <span className="text-2xl block mb-1">{config.icon}</span>
              <span className="text-xs">{config.label.split(' ')[0]}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Description */}
      <Input
        label="Description (optional)"
        type="text"
        placeholder={`e.g., ${CATEGORY_CONFIG[category].label}`}
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        maxLength={100}
      />

      {/* Date */}
      <Input
        label="Date"
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        min="2000-01-01"
        max={toDayString(new Date())}
        required
      />

      {/* Submit */}
      <Button
        type="submit"
        variant="primary"
        className="w-full"
        disabled={!isValid}
      >
        Add Expense
      </Button>
    </form>
  );
};

export default ExpenseForm;

