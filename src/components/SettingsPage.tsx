import { useState } from 'react';
import { useStore } from '../store/useStore';
import { User, Shield, Moon, Sun, Trash2, AlertTriangle } from 'lucide-react';

export default function SettingsPage() {
  const { users, currentUser, updateUser, toggleDarkMode, resetAllData, requestPasswordReset, updatePassword, settings: { darkMode } } = useStore();
  const dark = darkMode;

  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [recoveryMessage, setRecoveryMessage] = useState('');
  const [recoveryMode] = useState(() =>
    new URLSearchParams(window.location.search).has('resetPassword') ||
    window.location.hash.includes('type=recovery')
  );
  const [names, setNames] = useState<Record<string, string>>({
    ...(currentUser ? { [currentUser.id]: currentUser.name } : {}),
  });
  const [feedback, setFeedback] = useState<Record<string, string>>({});
  const [showReset, setShowReset] = useState(false);

  const showFeedback = (id: string, msg: string) => {
    setFeedback(f => ({ ...f, [id]: msg }));
    setTimeout(() => setFeedback(f => ({ ...f, [id]: '' })), 3000);
  };

  const handleSaveName = async (userId: string) => {
    const name = (names[userId] || '').trim();
    if (!name) return;
    try {
      await updateUser(userId, { name });
      showFeedback(userId + '-name', 'Nome atualizado!');
    } catch {
      showFeedback(userId + '-name', 'Não foi possível salvar o nome.');
    }
  };

  const handleSendPasswordReset = async () => {
    if (!currentUser?.email) return;
    try {
      await requestPasswordReset(currentUser.email);
      setRecoveryMessage('Enviamos um link de redefinição para seu e-mail.');
    } catch (error) {
      console.error('Erro ao solicitar redefinição de senha:', error);
      setRecoveryMessage('Não foi possível enviar o link. Tente novamente.');
    }
  };

  const handleUpdatePassword = async () => {
    if (newPassword.length < 8) {
      setRecoveryMessage('A senha deve ter pelo menos 8 caracteres.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setRecoveryMessage('As senhas não coincidem.');
      return;
    }
    try {
      await updatePassword(newPassword);
      setNewPassword('');
      setConfirmNewPassword('');
      setRecoveryMessage('Senha alterada com sucesso.');
      window.history.replaceState(null, '', window.location.pathname);
    } catch (error) {
      console.error('Erro ao atualizar senha:', error);
      setRecoveryMessage('Não foi possível atualizar a senha. Solicite um novo link.');
    }
  };

  const handleResetData = async () => {
    await resetAllData();
    window.location.reload();
  };

  const card = `rounded-2xl ${dark ? 'bg-gray-900 border-gray-800' : 'bg-white border-gray-100'} border shadow-sm p-5`;
  const getRoleLabel = (user: typeof users[number]) => {
    if (user.role === 'husband') return 'Marido';
    if (user.role === 'wife') return 'Esposa';
    return 'Pessoa';
  };

  return (
    <div className="space-y-5 max-w-2xl">
      {/* Appearance */}
      <div className={card}>
        <div className="flex items-center gap-3 mb-4">
          <div className={`p-2 rounded-xl ${dark ? 'bg-gray-800' : 'bg-gray-100'}`}>
            {dark ? <Moon size={18} className="text-yellow-400" /> : <Sun size={18} className="text-orange-500" />}
          </div>
          <h2 className={`font-bold ${dark ? 'text-white' : 'text-gray-800'}`}>Aparência</h2>
        </div>
        <div className={`flex items-center justify-between p-4 rounded-xl ${dark ? 'bg-gray-800' : 'bg-gray-50'}`}>
          <div>
            <p className={`font-medium text-sm ${dark ? 'text-white' : 'text-gray-800'}`}>Tema Escuro</p>
            <p className={`text-xs mt-0.5 ${dark ? 'text-gray-400' : 'text-gray-500'}`}>{dark ? 'Tema escuro ativado' : 'Tema claro ativado'}</p>
          </div>
          <button onClick={toggleDarkMode} className={`relative w-12 h-6 rounded-full transition-colors cursor-pointer ${dark ? 'bg-blue-500' : 'bg-gray-300'}`}>
            <div className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow-sm transition-transform ${dark ? 'translate-x-6' : 'translate-x-0'}`} />
          </button>
        </div>
      </div>

      {/* User profiles */}
      {users.map(user => (
        <div key={user.id} className={card}>
          <div className="flex items-center gap-3 mb-5">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center text-2xl" style={{ background: user.color + '20' }}>
              {user.avatar}
            </div>
            <div>
              <h2 className={`font-bold ${dark ? 'text-white' : 'text-gray-800'}`}>{user.name}</h2>
              <p className="text-xs" style={{ color: user.color }}>{getRoleLabel(user)}</p>
            </div>
            {currentUser?.id === user.id && (
              <span className={`ml-auto text-xs px-2 py-1 rounded-full ${dark ? 'bg-blue-900/40 text-blue-300' : 'bg-blue-100 text-blue-600'}`}>
                Você
              </span>
            )}
          </div>

          {/* Name */}
          {currentUser?.id === user.id && <div className="mb-4">
            <label className={`block text-xs font-medium mb-1.5 ${dark ? 'text-gray-300' : 'text-gray-700'}`}>
              <User size={12} className="inline mr-1" /> Nome de Exibição
            </label>
            <div className="flex gap-2">
              <input
                type="text" value={names[user.id] ?? user.name} onChange={e => setNames(n => ({ ...n, [user.id]: e.target.value }))}
                className={`flex-1 px-3 py-2.5 rounded-xl border text-sm outline-none ${dark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200'}`}
              />
              <button onClick={() => handleSaveName(user.id)} className="px-4 py-2.5 rounded-xl bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium transition-colors cursor-pointer">
                Salvar
              </button>
            </div>
            {feedback[user.id + '-name'] && (
              <p className="text-green-500 text-xs mt-1">{feedback[user.id + '-name']}</p>
            )}
          </div>}

          {currentUser?.id === user.id && !recoveryMode && (
            <div>
              <button onClick={handleSendPasswordReset} className={`flex items-center gap-2 text-sm font-medium ${dark ? 'text-blue-300' : 'text-blue-600'}`}>
                <Shield size={14} /> Enviar link para redefinir a senha
              </button>
              {recoveryMessage && <p role="status" className="text-xs mt-2 text-blue-500">{recoveryMessage}</p>}
            </div>
          )}
        </div>
      ))}

      {recoveryMode && (
        <div className={card}>
          <h2 className={`font-bold mb-3 ${dark ? 'text-white' : 'text-gray-800'}`}>Definir nova senha</h2>
          <div className="space-y-3">
            <input type="password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} placeholder="Nova senha (mínimo 8 caracteres)" className={`w-full px-3 py-2.5 rounded-xl border text-sm outline-none ${dark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200'}`} />
            <input type="password" autoComplete="new-password" value={confirmNewPassword} onChange={e => setConfirmNewPassword(e.target.value)} placeholder="Confirmar nova senha" className={`w-full px-3 py-2.5 rounded-xl border text-sm outline-none ${dark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-gray-50 border-gray-200'}`} />
            <button onClick={handleUpdatePassword} className="w-full py-2.5 rounded-xl bg-blue-500 hover:bg-blue-600 text-white text-sm font-medium">Salvar nova senha</button>
            {recoveryMessage && <p role="status" className="text-xs text-blue-500">{recoveryMessage}</p>}
          </div>
        </div>
      )}

      <div className={card}>
        <div className="flex items-center gap-3 mb-4">
          <div className={`p-2 rounded-xl ${dark ? 'bg-gray-800' : 'bg-gray-100'}`}>
            <User size={18} className="text-blue-500" />
          </div>
          <h2 className={`font-bold ${dark ? 'text-white' : 'text-gray-800'}`}>Convidar membros da família</h2>
        </div>

        <p className={`text-sm ${dark ? 'text-gray-300' : 'text-gray-600'}`}>
          Compartilhe esta chave com a pessoa. Ela deve criar a própria conta com o e-mail dela e informar a chave no campo “Chave de convite”.
        </p>
        <p className={`mt-3 rounded-xl px-4 py-3 font-mono text-lg font-bold tracking-wider ${dark ? 'bg-gray-800 text-blue-300' : 'bg-blue-50 text-blue-700'}`}>
          {currentUser?.familyKey || 'Chave não disponível'}
        </p>
      </div>

      {/* Danger zone */}
      <div className={`rounded-2xl border ${dark ? 'bg-gray-900 border-red-900' : 'bg-white border-red-200'} shadow-sm p-5`}>
        <div className="flex items-center gap-3 mb-4">
          <div className="p-2 rounded-xl bg-red-100">
            <AlertTriangle size={18} className="text-red-500" />
          </div>
          <h2 className={`font-bold ${dark ? 'text-white' : 'text-gray-800'}`}>Zona de Perigo</h2>
        </div>
        <p className={`text-sm mb-4 ${dark ? 'text-gray-400' : 'text-gray-500'}`}>
          Esta ação irá apagar todos os dados salvos (receitas, despesas, cartões, metas) e restaurar os dados de demonstração. Esta ação não pode ser desfeita.
        </p>
        {!showReset ? (
          <button onClick={() => setShowReset(true)} className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-red-500 text-red-500 hover:bg-red-50 text-sm font-medium transition-colors cursor-pointer">
            <Trash2 size={16} /> Resetar Todos os Dados
          </button>
        ) : (
          <div className={`p-4 rounded-xl ${dark ? 'bg-red-900/20' : 'bg-red-50'}`}>
            <p className="text-sm text-red-600 dark:text-red-400 font-medium mb-3">Tem certeza? Esta ação é irreversível!</p>
            <div className="flex gap-3">
              <button onClick={handleResetData} className="flex-1 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white text-sm font-medium transition-colors cursor-pointer">
                Sim, Resetar
              </button>
              <button onClick={() => setShowReset(false)} className={`flex-1 py-2.5 rounded-xl border text-sm font-medium cursor-pointer ${dark ? 'border-gray-700 text-gray-300' : 'border-gray-200 text-gray-600'}`}>
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Info */}
      <div className={`${card} text-center`}>
        <div className="text-3xl mb-2">💰</div>
        <p className={`font-bold ${dark ? 'text-white' : 'text-gray-800'}`}>FinançasFamília</p>
        <p className={`text-xs mt-1 ${dark ? 'text-gray-500' : 'text-gray-400'}`}>Versão 1.0.0 • Controle Financeiro Familiar</p>
        <p className={`text-xs mt-1 ${dark ? 'text-gray-600' : 'text-gray-300'}`}>Sessão Supabase Auth com acesso aos dados protegido por RLS</p>
      </div>
    </div>
  );
}
