import { useState } from 'react';
import { useStore } from '../store/useStore';
import { Eye, EyeOff, TrendingUp, ShieldCheck } from 'lucide-react';

export default function LoginPage() {
  const familyKey = useStore(s => s.familyKey);
  const bootstrapFamily = useStore(s => s.bootstrapFamily);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [familyCode, setFamilyCode] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showSetupForm, setShowSetupForm] = useState(false);
  const [canResendConfirmation, setCanResendConfirmation] = useState(false);
  const login = useStore(s => s.login);
  const resendConfirmation = useStore(s => s.resendConfirmation);
  const requestPasswordReset = useStore(s => s.requestPasswordReset);
  const settings = useStore(s => s.settings);
  const dark = settings.darkMode;

  const isSetupMode = showSetupForm;

  const handleCreateFamily = async () => {
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanUsername = username.trim() || cleanEmail.split('@')[0] || 'familia';
    const cleanFamilyName = familyName.trim();
    const cleanFamilyCode = familyCode.trim().toUpperCase();

    if (!cleanName || !cleanEmail || (!cleanFamilyCode && !cleanFamilyName)) {
      setError('Preencha nome, e-mail e informe o nome da família ou uma chave de convite.');
      return;
    }
    if (!cleanEmail.includes('@') || !cleanEmail.includes('.')) {
      setError('Informe um e-mail válido para o acesso inicial.');
      return;
    }
    if (password.length < 8) {
      setError('A senha deve ter pelo menos 8 caracteres.');
      return;
    }

    try {
      setError('');
      setNotice('');
      setCanResendConfirmation(false);
      const ok = await bootstrapFamily({
        name: cleanName,
        username: cleanUsername,
        email: cleanEmail,
        password,
        familyName: cleanFamilyName,
        familyKey: cleanFamilyCode,
      });

      if (ok === 'confirmation-required') {
        setCanResendConfirmation(true);
        setNotice('Se este cadastro ainda não foi confirmado, use o link do e-mail. Se já confirmou, entre com seu e-mail e senha ou redefina a senha.');
      } else if (!ok) {
        setError(useStore.getState().persistenceError || 'Não foi possível criar a conta. Verifique os dados e tente novamente.');
      }
    } catch (err) {
      console.error('Erro ao salvar acesso inicial:', err);
      setError('Não foi possível salvar no banco. Verifique sua conexão e tente novamente.');
    }
  };

  const handleResendConfirmation = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Informe o e-mail usado no cadastro.');
      return;
    }

    try {
      await resendConfirmation(cleanEmail);
      setError('');
      setNotice('Solicitação enviada. Verifique sua caixa de entrada e a pasta de spam.');
    } catch (err) {
      console.error('Erro ao reenviar confirmação de e-mail:', err);
      setError(`Não foi possível reenviar a confirmação: ${err instanceof Error ? err.message : 'erro inesperado'}`);
    }
  };

  const handleLogin = async () => {
    const cleanUsername = username.trim();
    if (!cleanUsername) {
      setError('Informe o nome de usuário.');
      return;
    }
    if (!password) {
      setError('Informe a senha.');
      return;
    }

    try {
      setError('');
      setNotice('');
      const ok = await login(cleanUsername, password);
      if (!ok) {
        setError('Usuário ou senha inválidos.');
      }
    } catch (err) {
      console.error('Erro ao validar login:', err);
      setError('Não foi possível verificar seus dados. Tente novamente.');
    }
  };

  const handlePasswordReset = async () => {
    const cleanEmail = username.trim().toLowerCase();
    if (!cleanEmail) {
      setError('Informe seu e-mail para receber o link de redefinição.');
      return;
    }
    try {
      await requestPasswordReset(cleanEmail);
      setError('');
      setNotice('Se o e-mail estiver cadastrado, enviaremos um link para redefinir a senha.');
    } catch (err) {
      console.error('Erro ao solicitar redefinição de senha:', err);
      setError('Não foi possível solicitar a redefinição agora. Tente novamente.');
    }
  };

  return (
    <div className={`min-h-screen flex items-center justify-center p-4 ${dark ? 'bg-gray-950' : 'bg-gradient-to-br from-blue-50 via-indigo-50 to-purple-50'}`}>
      <div className={`w-full max-w-md rounded-3xl shadow-2xl overflow-hidden ${dark ? 'bg-gray-900' : 'bg-white'}`}>
        <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-8 text-center">
          <div className="flex items-center justify-center gap-3 mb-3">
            <div className="bg-white/20 rounded-2xl p-3">
              <TrendingUp className="text-white" size={32} />
            </div>
          </div>
          <h1 className="text-2xl font-bold text-white">FinançasFamília</h1>
          <p className="text-blue-200 text-sm mt-1">Controle financeiro familiar</p>
        </div>

        <div className="p-8">
          {isSetupMode ? (
            <>
              <div className="flex items-center justify-between gap-2 mb-4 text-blue-600">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={18} />
                  <p className="font-semibold text-sm">Criar primeiro acesso da família</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSetupForm(false)}
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 underline"
                >
                  Voltar ao login
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-2 text-gray-700">Seu nome</label>
                  <input value={name} onChange={e => setName(e.target.value)} placeholder="Ex: João" className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-white text-gray-900" />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2 text-gray-700">E-mail para login</label>
                  <input type="email" autoComplete="email" value={email} onChange={e => { setEmail(e.target.value); setCanResendConfirmation(false); }} placeholder="Ex: joao@email.com" className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-white text-gray-900" />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2 text-gray-700">Nome de usuário</label>
                  <input value={username} onChange={e => setUsername(e.target.value)} placeholder="Opcional: joao" className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-white text-gray-900" />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2 text-gray-700">Nome da família</label>
                  <input value={familyName} onChange={e => setFamilyName(e.target.value)} placeholder="Obrigatório para criar uma família nova" className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-white text-gray-900" />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2 text-gray-700">Chave de convite (opcional)</label>
                  <input value={familyCode} onChange={e => setFamilyCode(e.target.value.toUpperCase())} placeholder="Informe para entrar em uma família existente" className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-white text-gray-900 uppercase" />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-2 text-gray-700">Senha (mínimo 8 caracteres)</label>
                  <div className="relative">
                    <input type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Mínimo 8 caracteres" className="w-full px-4 py-3 rounded-xl border border-gray-200 bg-white text-gray-900 pr-12" />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500">{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button>
                  </div>
                </div>

                {error && <p className="text-red-500 text-xs">{error}</p>}
                {notice && <p role="status" className="text-green-600 text-xs">{notice}</p>}

                {canResendConfirmation && (
                  <button type="button" onClick={handleResendConfirmation} className="w-full text-sm font-medium text-blue-600 hover:text-blue-700 underline">
                    Reenviar e-mail de confirmação
                  </button>
                )}

                <button onClick={handleCreateFamily} className="w-full py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 transition-all duration-200 shadow-lg shadow-blue-200">
                  Criar acesso inicial
                </button>
              </div>
            </>
          ) : (
            <>
              <p className={`text-center text-sm font-medium mb-6 ${dark ? 'text-gray-300' : 'text-gray-600'}`}>
                Quem está acessando?
              </p>

              <div className="mb-4">
                <label className={`block text-sm font-medium mb-2 ${dark ? 'text-gray-300' : 'text-gray-700'}`}>
                  E-mail
                </label>
                <input
                  type="email"
                  autoComplete="email"
                  value={username}
                  onChange={e => { setUsername(e.target.value); setError(''); }}
                  onKeyDown={e => e.key === 'Enter' && handleLogin()}
                  placeholder="Digite seu e-mail"
                  className={`w-full px-4 py-3 rounded-xl border outline-none transition-all ${
                    dark
                      ? 'bg-gray-800 border-gray-600 text-white placeholder-gray-400 focus:border-blue-500'
                      : 'bg-white border-gray-200 text-gray-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-100'
                  }`}
                />
              </div>

              <div className="mb-4">
                <label className={`block text-sm font-medium mb-2 ${dark ? 'text-gray-300' : 'text-gray-700'}`}>
                  Senha
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={e => { setPassword(e.target.value); setError(''); }}
                    onKeyDown={e => e.key === 'Enter' && handleLogin()}
                    placeholder="Digite sua senha"
                    className={`w-full px-4 py-3 rounded-xl border pr-12 outline-none transition-all ${
                      dark
                        ? 'bg-gray-800 border-gray-600 text-white placeholder-gray-400 focus:border-blue-500'
                        : 'bg-white border-gray-200 text-gray-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-100'
                    }`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className={`absolute right-3 top-1/2 -translate-y-1/2 ${dark ? 'text-gray-400 hover:text-gray-200' : 'text-gray-400 hover:text-gray-600'}`}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {error && <p className="text-red-500 text-xs mt-2">{error}</p>}
                {notice && <p role="status" className="text-green-600 text-xs mt-2">{notice}</p>}
              </div>

              <button onClick={handleLogin} className="w-full py-3 rounded-xl font-semibold text-white bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 transition-all duration-200 shadow-lg shadow-blue-200">
                Entrar
              </button>

              <button type="button" onClick={handlePasswordReset} className={`w-full mt-3 text-sm font-medium ${dark ? 'text-blue-300' : 'text-blue-600'}`}>
                Esqueci minha senha
              </button>

              <button
                type="button"
                onClick={() => { setShowSetupForm(true); setError(''); setNotice(''); }}
                className={`w-full mt-3 py-3 rounded-xl border font-semibold transition-all ${dark ? 'border-gray-700 bg-gray-800 text-gray-200 hover:bg-gray-700' : 'border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100'}`}
              >
                Criar primeiro acesso
              </button>

              <p className={`text-center text-xs mt-4 ${dark ? 'text-gray-500' : 'text-gray-400'}`}>
                Chave da família: <strong>{familyKey || 'não definida'}</strong>
              </p>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
