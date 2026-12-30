import { create } from 'zustand';
import { ExpenseCategoryVModel } from '../types/expense.types';
import { expenseApi } from '../api/expenseApi';

interface ExpenseState {
  categories: ExpenseCategoryVModel[];
  isLoadingCategories: boolean;

  fetchCategories: () => Promise<void>;
  reset: () => void;
}

export const useExpenseStore = create<ExpenseState>((set) => ({
  categories: [],
  isLoadingCategories: false,

  fetchCategories: async () => {
    set({ isLoadingCategories: true });
    try {
      const data = await expenseApi.getCategories();
      set({ categories: Array.isArray(data) ? data : [], isLoadingCategories: false });
    } catch (error) {
      console.warn('Failed to fetch expense categories:', error);
      set({ categories: [], isLoadingCategories: false });
    }
  },

  reset: () => {
    set({ categories: [], isLoadingCategories: false });
  },
}));
