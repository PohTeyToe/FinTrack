// Expense state management
import { createSlice, nanoid, PayloadAction } from '@reduxjs/toolkit';
import { Expense } from '../types';
import { sampleExpenses } from '../data/sampleData';

interface ExpensesState {
  expenses: Expense[];
  isLoading: boolean;
  error: string | null;
}

// Worked out when the state is first needed, so a reset after midnight ends at the new day
const initialState = (): ExpensesState => ({
  expenses: sampleExpenses(new Date()),
  isLoading: false,
  error: null,
});

const expensesSlice = createSlice({
  name: 'expenses',
  initialState,
  reducers: {
    // The id comes with the action, so the same step gives the same row in every tab
    addExpense: {
      prepare: (expense: Omit<Expense, 'id'>) => ({ payload: { ...expense, id: `exp-${nanoid()}` } }),
      reducer: (state, action: PayloadAction<Expense>) => {
        state.expenses.unshift(action.payload);
        state.expenses.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      },
    },
    updateExpense: (state, action: PayloadAction<Expense>) => {
      const index = state.expenses.findIndex(e => e.id === action.payload.id);
      if (index !== -1) {
        state.expenses[index] = action.payload;
        state.expenses.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      }
    },
    removeExpense: (state, action: PayloadAction<string>) => {
      state.expenses = state.expenses.filter(e => e.id !== action.payload);
    },
    setExpensesLoading: (state, action: PayloadAction<boolean>) => {
      state.isLoading = action.payload;
    },
    setExpensesError: (state, action: PayloadAction<string | null>) => {
      state.error = action.payload;
    },
    setExpenses: (state, action: PayloadAction<Expense[]>) => {
      state.expenses = action.payload;
    },
  },
});

export const {
  addExpense,
  updateExpense,
  removeExpense,
  setExpensesLoading,
  setExpensesError,
  setExpenses,
} = expensesSlice.actions;

export default expensesSlice.reducer;

