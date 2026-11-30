import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import { supabase } from '../lib/supabase';
import {
  fetchExpenses,
  fetchIncomes,
  fetchCards,
  fetchGoals,
} from '../services/supabaseService';
import type {
  User, Income, Expense, CreditCard, FinancialGoal,
  Category, InstallmentGroup, AppSettings
} from '../types';

const DEFAULT_CATEGORIES: Category[] = [
  // Income
  { id: 'cat-sal', name: 'Salário', type: 'income', icon: '💼', color: '#10b981' },
  { id: 'cat-free', name: 'Freelance', type: 'income', icon: '💻', color: '#6366f1' },
  { id: 'cat-venda', name: 'Venda', type: 'income', icon: '🛒', color: '#f59e0b' },
  { id: 'cat-invest', name: 'Investimentos', type: 'income', icon: '📈', color: '#3b82f6' },
  { id: 'cat-outros-in', name: 'Outros', type: 'income', icon: '💰', color: '#8b5cf6' },
  // Expense
  { id: 'cat-alim', name: 'Alimentação', type: 'expense', icon: '🍔', color: '#ef4444' },
  { id: 'cat-farm', name: 'Farmácia', type: 'expense', icon: '💊', color: '#ec4899' },
  { id: 'cat-comb', name: 'Combustível', type: 'expense', icon: '⛽', color: '#f97316' },
  { id: 'cat-ener', name: 'Energia', type: 'expense', icon: '⚡', color: '#eab308' },
  { id: 'cat-agua', name: 'Água', type: 'expense', icon: '💧', color: '#06b6d4' },
  { id: 'cat-inter', name: 'Internet', type: 'expense', icon: '🌐', color: '#8b5cf6' },
  { id: 'cat-alug', name: 'Aluguel', type: 'expense', icon: '🏠', color: '#6366f1' },
  { id: 'cat-esc', name: 'Escola', type: 'expense', icon: '📚', color: '#3b82f6' },
  { id: 'cat-saude', name: 'Saúde', type: 'expense', icon: '🏥', color: '#10b981' },
  { id: 'cat-lazer', name: 'Lazer', type: 'expense', icon: '🎮', color: '#f59e0b' },
  { id: 'cat-cart', name: 'Cartão de Crédito', type: 'expense', icon: '💳', color: '#64748b' },
  { id: 'cat-outros-ex', name: 'Outros', type: 'expense', icon: '📦', color: '#94a3b8' },
];

const DEFAULT_USERS: User[] = [];

function loadFromStorage<T>(key: string, defaultValue: T): T {
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : defaultValue;
  } catch {
    return defaultValue;
  }
}

function saveToStorage<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // ignore
  }
}

function describeDatabaseError(error: { code?: string; message: string; details?: string; hint?: string }): string {
  return [
    error.code ? `Código ${error.code}` : '',
    error.message,
    error.details,
    error.hint ? `Dica: ${error.hint}` : '',
  ].filter(Boolean).join(' — ');
}

function mapProfile(row: Record<string, unknown>): User {
  return {
    id: String(row.id),
    name: String(row.name ?? ''),
    email: typeof row.email === 'string' ? row.email : undefined,
    username: typeof row.username === 'string' ? row.username : undefined,
    familyId: typeof row.family_id === 'string' ? row.family_id : undefined,
    familyKey: typeof row.family_key === 'string' ? row.family_key : undefined,
    role: typeof row.role === 'string' ? row.role : 'member',
    avatar: typeof row.avatar === 'string' ? row.avatar : '👤',
    color: typeof row.color === 'string' ? row.color : '#3b82f6',
  };
}

interface StoreState {
  // Auth
  currentUser: User | null;
  authReady: boolean;
  persistenceError: string | null;
  clearPersistenceError: () => void;
  users: User[];
  familyId: string;
  familyKey: string;
  initializeAuth: () => Promise<void>;
  login: (identifier: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  bootstrapFamily: (args: { name: string; username: string; email?: string; password: string; familyName: string; familyKey: string }) => Promise<'authenticated' | 'confirmation-required' | false>;
  resendConfirmation: (email: string) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  resetAllData: () => Promise<void>;
  loadRemoteData: (userId: string) => Promise<void>;
  updateUser: (id: string, data: Partial<User>) => Promise<void>;

  // Data
  categories: Category[];
  incomes: Income[];
  expenses: Expense[];
  cards: CreditCard[];
  goals: FinancialGoal[];
  installmentGroups: InstallmentGroup[];

  // Settings
  settings: AppSettings;
  toggleDarkMode: () => void;

  // Income actions
  addIncome: (income: Omit<Income, 'id' | 'createdAt'>) => void;
  updateIncome: (id: string, income: Partial<Income>) => void;
  deleteIncome: (id: string) => void;

  // Expense actions
  addExpense: (expense: Omit<Expense, 'id' | 'createdAt'>) => void;
  addInstallments: (group: Omit<InstallmentGroup, 'id' | 'createdAt'>, startDate: string) => void;
  updateExpense: (id: string, expense: Partial<Expense>) => void;
  deleteExpense: (id: string) => void;
  toggleExpenseStatus: (id: string) => void;

  // Card actions
  addCard: (card: Omit<CreditCard, 'id' | 'createdAt'>) => void;
  updateCard: (id: string, card: Partial<CreditCard>) => void;
  deleteCard: (id: string) => void;

  // Goal actions
  addGoal: (goal: Omit<FinancialGoal, 'id' | 'createdAt'>) => void;
  updateGoal: (id: string, goal: Partial<FinancialGoal>) => void;
  deleteGoal: (id: string) => void;
  contributeToGoal: (id: string, amount: number) => void;
}

export const useStore = create<StoreState>((set, get) => ({
  currentUser: null,
  authReady: false,
  persistenceError: null,
  clearPersistenceError: () => set({ persistenceError: null }),
  users: DEFAULT_USERS,
  familyId: '',
  familyKey: '',
  categories: DEFAULT_CATEGORIES,
  incomes: loadFromStorage('incomes', []),
  expenses: loadFromStorage('expenses', []),
  cards: loadFromStorage('cards', []),
  goals: loadFromStorage('goals', []),
  installmentGroups: loadFromStorage('installmentGroups', []),
  settings: loadFromStorage('settings', { darkMode: false, currency: 'BRL', language: 'pt-BR' }),

  initializeAuth: async () => {
    try {
      localStorage.removeItem('users');
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      if (!data.session) {
        set({ currentUser: null, users: [], familyId: '', familyKey: '' });
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from('users')
        .select('*')
        .eq('auth_user_id', data.session.user.id)
        .single();
      if (profileError) throw profileError;

      const user = mapProfile(profile);
      const { data: familyUsers, error: familyUsersError } = await supabase
        .from('users')
        .select('*')
        .eq('family_id', user.familyId);
      if (familyUsersError) throw familyUsersError;

      const users = (familyUsers ?? []).map(row => mapProfile(row as Record<string, unknown>));
      set({ currentUser: user, users, familyId: user.familyId || '', familyKey: user.familyKey || '' });
      await get().loadRemoteData(user.id);
    } catch (err) {
      console.error('Erro ao restaurar sessão do Supabase:', err);
      set({
        currentUser: null,
        users: [],
        persistenceError: `Não foi possível carregar sua conta: ${err instanceof Error ? err.message : 'erro inesperado'}`,
      });
    } finally {
      set({ authReady: true });
    }
  },

  login: async (identifier, password) => {
    const email = identifier.trim().toLowerCase();
    set({ persistenceError: null });
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      if (error.message.includes('Email not confirmed')) {
        set({ persistenceError: 'Confirme seu e-mail pelo link enviado antes de entrar.' });
        return false;
      }
      if (error.message.includes('Invalid login credentials')) return false;
      throw error;
    }
    if (!data.user) return false;

    const { data: profile, error: profileError } = await supabase
      .from('users')
      .select('*')
      .eq('auth_user_id', data.user.id)
      .single();
    if (profileError) {
      await supabase.auth.signOut();
      throw profileError;
    }

    const user = mapProfile(profile);
    set({ currentUser: user, familyId: user.familyId || '', familyKey: user.familyKey || '', persistenceError: null });
    await get().loadRemoteData(user.id);
    return true;
  },

  logout: async () => {
    const { error } = await supabase.auth.signOut();
    if (error) {
      set({ persistenceError: `Não foi possível encerrar a sessão: ${describeDatabaseError(error)}` });
      return;
    }
    set({ currentUser: null, users: [], incomes: [], expenses: [], cards: [], goals: [], installmentGroups: [], familyId: '', familyKey: '', persistenceError: null });
  },

  bootstrapFamily: async ({ name, username, email, password, familyName, familyKey }) => {
    const cleanName = name.trim();
    const cleanEmail = (email || username || '').trim().toLowerCase();
    const cleanFamilyName = familyName.trim();
    const cleanFamilyKey = familyKey.trim().toUpperCase();
    if (!cleanName || !cleanEmail || password.length < 8 || (!cleanFamilyKey && !cleanFamilyName)) return false;
    set({ persistenceError: null });

    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: window.location.origin,
        data: {
          name: cleanName,
          username: (username || cleanEmail.split('@')[0]).trim().toLowerCase(),
          family_name: cleanFamilyName,
          family_key: cleanFamilyKey || null,
        },
      },
    });
    if (error) {
      set({ persistenceError: `Não foi possível criar a conta: ${describeDatabaseError(error)}` });
      return false;
    }
    if (!data.session || !data.user) {
      set({ persistenceError: null });
      return 'confirmation-required';
    }

    const { data: profile, error: profileError } = await supabase
      .from('users')
      .select('*')
      .eq('auth_user_id', data.user.id)
      .single();
    if (profileError) {
      await supabase.auth.signOut();
      set({ persistenceError: `Conta criada, mas o perfil não foi criado: ${describeDatabaseError(profileError)}` });
      return false;
    }

    const user = mapProfile(profile);
    const { data: familyUsers, error: familyUsersError } = await supabase
      .from('users')
      .select('*')
      .eq('family_id', user.familyId);
    if (familyUsersError) throw familyUsersError;

    set({
      currentUser: user,
      users: (familyUsers ?? []).map(row => mapProfile(row as Record<string, unknown>)),
      familyId: user.familyId || '',
      familyKey: user.familyKey || '',
      persistenceError: null,
    });
    await get().loadRemoteData(user.id);
    return 'authenticated';
  },

  requestPasswordReset: async (email) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: `${window.location.origin}/?resetPassword=1`,
    });
    if (error) throw error;
  },

  resendConfirmation: async (email) => {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim().toLowerCase(),
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) throw error;
  },

  updatePassword: async (password) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) throw error;
  },

  resetAllData: async () => {
    const { users } = get();
    const userIds = users.map(u => u.id);

    try {
      const results = await Promise.all([
        supabase.from('incomes').delete().in('user_id', userIds),
        supabase.from('expenses').delete().in('user_id', userIds),
        supabase.from('credit_cards').delete().in('user_id', userIds),
        supabase.from('financial_goals').delete().in('user_id', userIds),
        supabase.from('installment_groups').delete().in('user_id', userIds),
      ]);
      const failedResult = results.find(result => result.error);
      if (failedResult?.error) throw failedResult.error;
    } catch (err) {
      console.error('Erro ao limpar dados no Supabase:', err);
      set({ persistenceError: 'Não foi possível limpar os dados no banco.' });
      return;
    }

    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) throw signOutError;
    for (const key of ['users', 'familyId', 'familyKey', 'incomes', 'expenses', 'cards', 'goals', 'installmentGroups']) {
      localStorage.removeItem(key);
    }
    set({
      currentUser: null,
      familyId: '',
      familyKey: '',
      incomes: [],
      expenses: [],
      cards: [],
      goals: [],
      installmentGroups: [],
      settings: { darkMode: false, currency: 'BRL', language: 'pt-BR' },
      users: DEFAULT_USERS,
      authReady: true,
    });
    saveToStorage('incomes', []);
    saveToStorage('expenses', []);
    saveToStorage('cards', []);
    saveToStorage('goals', []);
    saveToStorage('installmentGroups', []);
    saveToStorage('settings', { darkMode: false, currency: 'BRL', language: 'pt-BR' });
  },

  loadRemoteData: async (userId) => {
    try {
      const { data: currentProfile, error: profileError } = await supabase
        .from('users')
        .select('family_id')
        .eq('id', userId)
        .single();
      if (profileError) throw profileError;

      const { data: familyProfiles, error: familyProfilesError } = await supabase
        .from('users')
        .select('*')
        .eq('family_id', currentProfile.family_id);
      if (familyProfilesError) throw familyProfilesError;

      const familyUsers = (familyProfiles ?? []).map(row => mapProfile(row as Record<string, unknown>));
      const dataByUser = await Promise.all(familyUsers.map(async familyUser => {
        const [incomes, expenses, cards, goals] = await Promise.all([
          fetchIncomes(familyUser.id),
          fetchExpenses(familyUser.id),
          fetchCards(familyUser.id),
          fetchGoals(familyUser.id),
        ]);
        return { incomes, expenses, cards, goals };
      }));
      const incomes = dataByUser.flatMap(data => data.incomes);
      const expenses = dataByUser.flatMap(data => data.expenses);
      const cards = dataByUser.flatMap(data => data.cards);
      const goals = dataByUser.flatMap(data => data.goals);
      const familyUserIds = new Set(familyUsers.map(familyUser => familyUser.id));

      const currentState = get();
      const localIncomes = currentState.incomes.filter(item => familyUserIds.has(item.userId));
      const localExpenses = currentState.expenses.filter(item => familyUserIds.has(item.userId));
      const localCards = currentState.cards.filter(item => familyUserIds.has(item.userId));
      const localGoals = currentState.goals.filter(item => familyUserIds.has(item.userId));

      const mergedIncomes = [...localIncomes, ...incomes.filter(item => !localIncomes.some(local => local.id === item.id))];
      const mergedExpenses = [...localExpenses, ...expenses.filter(item => !localExpenses.some(local => local.id === item.id))];
      const mergedCards = [...localCards, ...cards.filter(item => !localCards.some(local => local.id === item.id))];
      const mergedGoals = [...localGoals, ...goals.filter(item => !localGoals.some(local => local.id === item.id))];

      saveToStorage('incomes', mergedIncomes);
      saveToStorage('expenses', mergedExpenses);
      saveToStorage('cards', mergedCards);
      saveToStorage('goals', mergedGoals);

      set({ users: familyUsers, incomes: mergedIncomes, expenses: mergedExpenses, cards: mergedCards, goals: mergedGoals });
    } catch (err) {
      console.error('Erro ao carregar dados do Supabase:', err);
      set({ persistenceError: 'Não foi possível carregar os dados salvos no banco.' });
    }
  },

  updateUser: async (id, data) => {
    try {
      if (get().currentUser?.id !== id) {
        throw new Error('Só é permitido alterar o próprio perfil.');
      }
      const { error } = await supabase
        .from('users')
        .update({
          name: data.name,
          avatar: data.avatar,
          color: data.color,
        })
        .eq('id', id);

      if (error) throw error;

      set(state => {
        const users = state.users.map(u => u.id === id ? { ...u, ...data } : u);
        const currentUser = state.currentUser?.id === id ? { ...state.currentUser, ...data } : state.currentUser;
        return { users, currentUser, persistenceError: null };
      });
    } catch (err) {
      console.error('Erro ao atualizar usuário:', err);
      set({ persistenceError: `Não foi possível atualizar o perfil: ${err instanceof Error ? err.message : 'erro inesperado'}` });
      throw err;
    }
  },

  toggleDarkMode: () => {
    set(state => {
      const settings = { ...state.settings, darkMode: !state.settings.darkMode };
      saveToStorage('settings', settings);
      return { settings };
    });
  },

  addIncome: async (income) => {
    const newIncome: Income = { ...income, id: uuidv4(), createdAt: new Date().toISOString() };
    
    try {
      const { error } = await supabase
        .from('incomes')
        .insert([{
          id: newIncome.id,
          date: newIncome.date,
          value: newIncome.value,
          description: newIncome.description,
          category_id: newIncome.categoryId,
          user_id: newIncome.userId,
          notes: newIncome.notes,
          created_at: newIncome.createdAt,
        }]);

      if (error) {
        console.error('❌ Erro ao adicionar renda no Supabase:', error.message);
        console.error('Detalhes:', error);
        throw error;
      } else {
        console.log('✅ Renda adicionada com sucesso ao Supabase');
      }
    } catch (err) {
      console.error('Erro ao adicionar renda no Supabase, usando apenas localStorage:', err);
      set({ persistenceError: 'Receita salva apenas neste dispositivo; não foi possível gravar no banco.' });
    }

    set(state => {
      const incomes = [...state.incomes, newIncome];
      saveToStorage('incomes', incomes);
      return { incomes };
    });
  },

  updateIncome: async (id, income) => {
    try {
      const { error } = await supabase
        .from('incomes')
        .update({
          date: income.date,
          value: income.value,
          description: income.description,
          category_id: income.categoryId,
          notes: income.notes,
        })
        .eq('id', id);

      if (error) throw error;
    } catch (err) {
      console.error('Erro ao atualizar renda:', err);
      set({ persistenceError: 'Receita atualizada apenas neste dispositivo; não foi possível gravar no banco.' });
    }

    set(state => {
      const incomes = state.incomes.map(i => i.id === id ? { ...i, ...income } : i);
      saveToStorage('incomes', incomes);
      return { incomes };
    });
  },

  deleteIncome: async (id) => {
    try {
      const { error } = await supabase
        .from('incomes')
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (err) {
      console.error('Erro ao deletar renda:', err);
      set({ persistenceError: 'Receita removida apenas deste dispositivo; não foi possível atualizar o banco.' });
    }

    set(state => {
      const incomes = state.incomes.filter(i => i.id !== id);
      saveToStorage('incomes', incomes);
      return { incomes };
    });
  },

  addExpense: async (expense) => {
    const newExpense: Expense = { ...expense, id: uuidv4(), createdAt: new Date().toISOString() };
    
    try {
      const { error } = await supabase
        .from('expenses')
        .insert([{
          id: newExpense.id,
          purchase_date: newExpense.purchaseDate,
          due_date: newExpense.dueDate,
          value: newExpense.value,
          description: newExpense.description,
          category_id: newExpense.categoryId,
          payment_method: newExpense.paymentMethod,
          user_id: newExpense.userId,
          status: newExpense.status,
          notes: newExpense.notes,
          installment_group_id: newExpense.installmentGroupId,
          installment_number: newExpense.installmentNumber,
          total_installments: newExpense.totalInstallments,
          card_id: newExpense.cardId,
          created_at: newExpense.createdAt,
        }]);

      if (error) {
        console.error('❌ Erro ao adicionar despesa no Supabase:', error.message);
        console.error('Detalhes:', error);
        throw error;
      } else {
        console.log('✅ Despesa adicionada com sucesso ao Supabase');
      }
    } catch (err) {
      console.error('Erro ao adicionar despesa no Supabase, usando apenas localStorage:', err);
      set({ persistenceError: 'Despesa salva apenas neste dispositivo; não foi possível gravar no banco.' });
    }

    set(state => {
      const expenses = [...state.expenses, newExpense];
      saveToStorage('expenses', expenses);
      return { expenses };
    });
  },

  addInstallments: async (group, startDate) => {
    const groupId = uuidv4();
    const fullGroup: InstallmentGroup = { ...group, id: groupId, createdAt: new Date().toISOString() };
    const newExpenses: Expense[] = [];
    const fmt = (d: Date) => d.toISOString().split('T')[0];

    for (let i = 0; i < group.totalInstallments; i++) {
      const dueDate = new Date(startDate);
      dueDate.setMonth(dueDate.getMonth() + i);
      newExpenses.push({
        id: uuidv4(),
        purchaseDate: startDate,
        dueDate: fmt(dueDate),
        value: group.installmentValue,
        description: `${group.description} (${i + 1}/${group.totalInstallments})`,
        categoryId: group.categoryId,
        paymentMethod: group.paymentMethod,
        userId: group.userId,
        status: 'pending',
        installmentGroupId: groupId,
        installmentNumber: i + 1,
        totalInstallments: group.totalInstallments,
        cardId: group.cardId,
        createdAt: new Date().toISOString(),
      });
    }

    try {
      const { error: groupError } = await supabase
        .from('installment_groups')
        .insert([{
          id: fullGroup.id,
          description: fullGroup.description,
          total_value: fullGroup.totalValue,
          total_installments: fullGroup.totalInstallments,
          installment_value: fullGroup.installmentValue,
          category_id: fullGroup.categoryId,
          payment_method: fullGroup.paymentMethod,
          user_id: fullGroup.userId,
          card_id: fullGroup.cardId,
          start_date: fullGroup.startDate,
          created_at: fullGroup.createdAt,
        }]);

      if (groupError) throw groupError;

      const { error: expenseError } = await supabase
        .from('expenses')
        .insert(newExpenses.map(exp => ({
          id: exp.id,
          purchase_date: exp.purchaseDate,
          due_date: exp.dueDate,
          value: exp.value,
          description: exp.description,
          category_id: exp.categoryId,
          payment_method: exp.paymentMethod,
          user_id: exp.userId,
          status: exp.status,
          notes: exp.notes,
          installment_group_id: exp.installmentGroupId,
          installment_number: exp.installmentNumber,
          total_installments: exp.totalInstallments,
          card_id: exp.cardId,
          created_at: exp.createdAt,
        })));

      if (expenseError) throw expenseError;
    } catch (err) {
      console.error('Erro ao adicionar parcelado:', err);
      set({ persistenceError: 'Parcelas salvas apenas neste dispositivo; não foi possível gravar no banco.' });
    }

    set(state => {
      const expenses = [...state.expenses, ...newExpenses];
      const installmentGroups = [...state.installmentGroups, fullGroup];
      saveToStorage('expenses', expenses);
      saveToStorage('installmentGroups', installmentGroups);
      return { expenses, installmentGroups };
    });
  },

  updateExpense: async (id, expense) => {
    try {
      const { error } = await supabase
        .from('expenses')
        .update({
          purchase_date: expense.purchaseDate,
          due_date: expense.dueDate,
          value: expense.value,
          description: expense.description,
          category_id: expense.categoryId,
          payment_method: expense.paymentMethod,
          status: expense.status,
          notes: expense.notes,
        })
        .eq('id', id);

      if (error) throw error;
    } catch (err) {
      console.error('Erro ao atualizar despesa:', err);
      set({ persistenceError: 'Despesa atualizada apenas neste dispositivo; não foi possível gravar no banco.' });
    }

    set(state => {
      const expenses = state.expenses.map(e => e.id === id ? { ...e, ...expense } : e);
      saveToStorage('expenses', expenses);
      return { expenses };
    });
  },

  deleteExpense: async (id) => {
    try {
      const { error } = await supabase
        .from('expenses')
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (err) {
      console.error('Erro ao deletar despesa:', err);
      set({ persistenceError: 'Despesa removida apenas deste dispositivo; não foi possível atualizar o banco.' });
    }

    set(state => {
      const expenses = state.expenses.filter(e => e.id !== id);
      saveToStorage('expenses', expenses);
      return { expenses };
    });
  },

  toggleExpenseStatus: async (id) => {
    const state = get();
    const expense = state.expenses.find(e => e.id === id);
    if (!expense) return;

    const newStatus: Expense['status'] = expense.status === 'paid' ? 'pending' : 'paid';

    try {
      const { error } = await supabase
        .from('expenses')
        .update({ status: newStatus })
        .eq('id', id);

      if (error) throw error;
    } catch (err) {
      console.error('Erro ao atualizar status:', err);
      set({ persistenceError: 'Status alterado apenas neste dispositivo; não foi possível gravar no banco.' });
    }

    set(state => {
      const expenses = state.expenses.map(e =>
        e.id === id ? { ...e, status: newStatus } : e
      );
      saveToStorage('expenses', expenses);
      return { expenses };
    });
  },

  addCard: async (card) => {
    const newCard: CreditCard = { ...card, id: uuidv4(), createdAt: new Date().toISOString() };
    
    try {
      const { error } = await supabase
        .from('credit_cards')
        .insert([{
          id: newCard.id,
          name: newCard.name,
          credit_limit: newCard.limit,
          closing_day: newCard.closingDay,
          due_day: newCard.dueDay,
          color: newCard.color,
          user_id: newCard.userId,
          created_at: newCard.createdAt,
        }]);

      if (error) throw error;
    } catch (err) {
      console.error('Erro ao adicionar cartão:', err);
      set({ persistenceError: 'Cartão salvo apenas neste dispositivo; não foi possível gravar no banco.' });
    }

    set(state => {
      const cards = [...state.cards, newCard];
      saveToStorage('cards', cards);
      return { cards };
    });
  },

  updateCard: async (id, card) => {
    try {
      const { error } = await supabase
        .from('credit_cards')
        .update({
          name: card.name,
          credit_limit: card.limit,
          closing_day: card.closingDay,
          due_day: card.dueDay,
          color: card.color,
        })
        .eq('id', id);

      if (error) throw error;
    } catch (err) {
      console.error('Erro ao atualizar cartão:', err);
      set({ persistenceError: 'Cartão atualizado apenas neste dispositivo; não foi possível gravar no banco.' });
    }

    set(state => {
      const cards = state.cards.map(c => c.id === id ? { ...c, ...card } : c);
      saveToStorage('cards', cards);
      return { cards };
    });
  },

  deleteCard: async (id) => {
    try {
      const { error } = await supabase
        .from('credit_cards')
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (err) {
      console.error('Erro ao deletar cartão:', err);
      set({ persistenceError: 'Cartão removido apenas deste dispositivo; não foi possível atualizar o banco.' });
    }

    set(state => {
      const cards = state.cards.filter(c => c.id !== id);
      saveToStorage('cards', cards);
      return { cards };
    });
  },

  addGoal: async (goal) => {
    const newGoal: FinancialGoal = { ...goal, id: uuidv4(), createdAt: new Date().toISOString() };
    
    try {
      const { error } = await supabase
        .from('financial_goals')
        .insert([{
          id: newGoal.id,
          name: newGoal.name,
          target_value: newGoal.targetValue,
          current_value: newGoal.currentValue,
          target_date: newGoal.targetDate,
          description: newGoal.description,
          icon: newGoal.icon,
          color: newGoal.color,
          user_id: newGoal.userId,
          created_at: newGoal.createdAt,
        }]);

      if (error) throw error;
    } catch (err) {
      console.error('Erro ao adicionar meta:', err);
      set({ persistenceError: 'Meta salva apenas neste dispositivo; não foi possível gravar no banco.' });
    }

    set(state => {
      const goals = [...state.goals, newGoal];
      saveToStorage('goals', goals);
      return { goals };
    });
  },

  updateGoal: async (id, goal) => {
    try {
      const { error } = await supabase
        .from('financial_goals')
        .update({
          name: goal.name,
          target_value: goal.targetValue,
          current_value: goal.currentValue,
          target_date: goal.targetDate,
          description: goal.description,
          icon: goal.icon,
          color: goal.color,
        })
        .eq('id', id);

      if (error) throw error;
    } catch (err) {
      console.error('Erro ao atualizar meta:', err);
      set({ persistenceError: 'Meta atualizada apenas neste dispositivo; não foi possível gravar no banco.' });
    }

    set(state => {
      const goals = state.goals.map(g => g.id === id ? { ...g, ...goal } : g);
      saveToStorage('goals', goals);
      return { goals };
    });
  },

  deleteGoal: async (id) => {
    try {
      const { error } = await supabase
        .from('financial_goals')
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (err) {
      console.error('Erro ao deletar meta:', err);
      set({ persistenceError: 'Meta removida apenas deste dispositivo; não foi possível atualizar o banco.' });
    }

    set(state => {
      const goals = state.goals.filter(g => g.id !== id);
      saveToStorage('goals', goals);
      return { goals };
    });
  },

  contributeToGoal: async (id, amount) => {
    const state = get();
    const goal = state.goals.find(g => g.id === id);
    if (!goal) return;

    const newValue = Math.min(goal.currentValue + amount, goal.targetValue);

    try {
      const { error } = await supabase
        .from('financial_goals')
        .update({ current_value: newValue })
        .eq('id', id);

      if (error) throw error;
    } catch (err) {
      console.error('Erro ao contribuir à meta:', err);
      set({ persistenceError: 'Contribuição salva apenas neste dispositivo; não foi possível gravar no banco.' });
    }

    set(state => {
      const goals = state.goals.map(g => g.id === id ? { ...g, currentValue: newValue } : g);
      saveToStorage('goals', goals);
      return { goals };
    });
  },
}));
