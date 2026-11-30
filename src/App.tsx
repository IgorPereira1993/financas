import { useState, useMemo, useEffect } from 'react';
import { useStore } from './store/useStore';
import { isOverdue, isDueSoon } from './utils/formatters';
import { useSyncOnline } from './hooks/useSyncOnline';
import LoginPage from './components/LoginPage';
import Layout, { type Page } from './components/Layout';
import Dashboard from './components/Dashboard';
import IncomesPage from './components/IncomesPage';
import ExpensesPage from './components/ExpensesPage';
import CardsPage from './components/CardsPage';
import GoalsPage from './components/GoalsPage';
import ReportsPage from './components/ReportsPage';
import CalendarPage from './components/CalendarPage';
import SettingsPage from './components/SettingsPage';

export default function App() {
  const { currentUser, authReady, initializeAuth, expenses, cards, goals, settings, persistenceError, clearPersistenceError } = useStore();
  const [currentPage, setCurrentPage] = useState<Page>(() =>
    new URLSearchParams(window.location.search).has('resetPassword') ||
    new URLSearchParams(window.location.hash.slice(1)).get('type') === 'recovery'
      ? 'settings'
      : 'dashboard'
  );
  const dark = settings.darkMode;

  // Sincronizar dados quando internet volta
  useSyncOnline();

  useEffect(() => {
    void initializeAuth();
  }, [initializeAuth]);

  // Apply dark mode to document
  useEffect(() => {
    if (dark) {
      document.documentElement.classList.add('dark');
      document.body.style.background = '#030712';
    } else {
      document.documentElement.classList.remove('dark');
      document.body.style.background = '';
    }
  }, [dark]);

  // Generate alerts
  const alerts = useMemo(() => {
    const list: { type: string; message: string }[] = [];
    
    // Overdue expenses
    expenses.filter(e => e.status === 'pending' && isOverdue(e.dueDate)).forEach(e => {
      list.push({ type: 'overdue', message: `Conta vencida: ${e.description} — R$ ${e.value.toFixed(2)}` });
    });

    // Due soon expenses
    expenses.filter(e => e.status === 'pending' && isDueSoon(e.dueDate, 3) && !isOverdue(e.dueDate)).forEach(e => {
      list.push({ type: 'warning', message: `A vencer: ${e.description} — R$ ${e.value.toFixed(2)}` });
    });

    // Cards near limit
    cards.forEach(card => {
      const cardExpenses = expenses.filter(ex => ex.cardId === card.id);
      const usedTotal = cardExpenses.reduce((s, ex) => s + ex.value, 0);
      const pct = (usedTotal / card.limit) * 100;
      if (pct >= 80) {
        list.push({ type: 'warning', message: `Cartão ${card.name} com ${pct.toFixed(0)}% do limite utilizado` });
      }
    });

    // Goals completed
    goals.filter(g => g.currentValue >= g.targetValue).forEach(g => {
      list.push({ type: 'success', message: `Meta atingida: ${g.name} 🎉` });
    });

    return list;
  }, [expenses, cards, goals]);

  if (!authReady) {
    return <div className="min-h-screen flex items-center justify-center text-sm text-gray-500">Verificando sessão...</div>;
  }

  if (!currentUser) {
    return (
      <>
        {persistenceError && (
          <div role="alert" className="fixed top-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 shadow-lg">
            <span className="break-words">{persistenceError}</span>
            <button type="button" onClick={clearPersistenceError} className="font-semibold hover:underline">Fechar</button>
          </div>
        )}
        <LoginPage />
      </>
    );
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard': return <Dashboard onNavigate={setCurrentPage} />;
      case 'incomes': return <IncomesPage />;
      case 'expenses': return <ExpensesPage />;
      case 'cards': return <CardsPage />;
      case 'goals': return <GoalsPage />;
      case 'reports': return <ReportsPage />;
      case 'calendar': return <CalendarPage />;
      case 'settings': return <SettingsPage />;
      default: return <Dashboard onNavigate={setCurrentPage} />;
    }
  };

  return (
    <>
      {persistenceError && (
        <div role="alert" className="fixed top-4 left-1/2 z-50 flex w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 items-start justify-between gap-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 shadow-lg">
          <span className="break-words">{persistenceError}</span>
          <button type="button" onClick={clearPersistenceError} className="font-semibold hover:underline">Fechar</button>
        </div>
      )}
      <Layout currentPage={currentPage} onNavigate={setCurrentPage} alerts={alerts}>
        {renderPage()}
      </Layout>
    </>
  );
}
