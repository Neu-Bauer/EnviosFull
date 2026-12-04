import { BrowserRouter, Routes, Route, useLocation, Navigate } from 'react-router-dom';
import { useState, type JSX } from 'react';
import { ToastProvider } from './contexts/toastContext';
import { ThemeProvider } from './contexts/themeContext';

import Login from './pages/login/Login.js';
import ProtectedRoute from './pages/home/components/ProtectedRoute.js';
import GestorEnviosFull from './pages/mercadoFull/GestorEnviosFull.js';
import ConfigModal from './components/ConfigModal.js';

const limparSessao = () => {
  localStorage.removeItem('wms_token');
  localStorage.removeItem('wms_refresh_token');
  localStorage.removeItem('wms_user');
  localStorage.removeItem('wms_cargo');
  localStorage.removeItem('wms_permissoes');
  localStorage.removeItem('wms_tenant');
  localStorage.removeItem('wms_modulos');
  localStorage.removeItem('wms_superadmin');
};

function modulosDaEmpresa(): string[] {
  try {
    return JSON.parse(localStorage.getItem('wms_modulos') || '[]');
  } catch {
    return [];
  }
}

const { fetch: originalFetch } = window;
window.fetch = async (...args) => {
  const response = await originalFetch(...args);

  if (window.location.pathname !== '/login') {
    if (response.status === 401) {
      console.warn('⚠️ Sessão expirada ou acessada em outro local. Deslogando...');
      limparSessao();
      window.location.href = '/login';
    } else if (response.status === 403) {
      const clone = response.clone();
      clone.json().then((body) => {
        if (body?.code === 'TENANT_SUSPENSO') {
          limparSessao();

          sessionStorage.setItem('wms_aviso', 'O acesso da sua empresa foi suspenso. Fale com o suporte.');
          window.location.href = '/login';
        }
      }).catch(() => {});
    }
  }

  return response;
};

function LayoutComum({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const esconderHeader = location.pathname === '/login';
  const usuarioLogado = localStorage.getItem('wms_user') || 'Operador';
  const tenantNome = localStorage.getItem('wms_tenant') || '';
  const [showConfig, setShowConfig] = useState(false);

  const handleLogout = () => {
    limparSessao();
    window.location.href = '/login';
  };

  if (esconderHeader) {
    return (
      <div data-theme="ocean" className="min-h-screen bg-[#F6F8FC] text-slate-800 antialiased">
        {children}
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-[var(--bg-main)] text-[var(--text-main)] antialiased">
      <header className="sticky top-0 z-50 h-14 flex items-center justify-between px-4 md:px-6 bg-[var(--header-bg)] border-b border-[var(--header-border)] backdrop-blur-xl">
        <span className="flex items-center gap-2 font-bold text-sm uppercase tracking-wide text-[var(--text-main)]">
          <img src="/logo.png" alt="" className="h-6 w-6" />
          Gestor de Envios Full
        </span>
        <div className="flex items-center gap-4">
          {tenantNome && (
            <span className="text-xs text-[var(--text-muted)] hidden sm:inline truncate max-w-[160px]">
              {tenantNome}
            </span>
          )}
          <span className="text-xs font-semibold text-[var(--text-main)]">{usuarioLogado}</span>
          <button
            onClick={() => setShowConfig(true)}
            title="Configurações"
            className="text-[var(--text-muted)] hover:text-[var(--text-main)] transition"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" d="M9.594 3.94c.09-.542.56-.94 1.11-.94h2.593c.55 0 1.02.398 1.11.94l.213 1.281c.063.374.313.686.645.87.074.04.147.083.22.127.324.196.72.257 1.075.124l1.217-.456a1.125 1.125 0 0 1 1.37.49l1.296 2.247a1.125 1.125 0 0 1-.26 1.431l-1.003.827c-.293.24-.438.613-.431.992a6.759 6.759 0 0 1 0 .255c-.007.378.138.75.43.99l1.005.828c.424.35.534.954.26 1.43l-1.298 2.247a1.125 1.125 0 0 1-1.369.491l-1.217-.456c-.355-.133-.75-.072-1.076.124a6.57 6.57 0 0 1-.22.128c-.331.183-.581.495-.644.869l-.213 1.28c-.09.543-.56.941-1.11.941h-2.594c-.55 0-1.019-.398-1.11-.94l-.213-1.281c-.062-.374-.312-.686-.644-.87a6.52 6.52 0 0 1-.22-.127c-.325-.196-.72-.257-1.076-.124l-1.217.456a1.125 1.125 0 0 1-1.369-.49l-1.297-2.247a1.125 1.125 0 0 1 .26-1.431l1.004-.827c.292-.24.437-.613.43-.992a6.932 6.932 0 0 1 0-.255c.007-.378-.138-.75-.43-.99l-1.004-.828a1.125 1.125 0 0 1-.26-1.43l1.297-2.247a1.125 1.125 0 0 1 1.37-.491l1.216.456c.356.133.751.072 1.076-.124.072-.044.146-.086.22-.128.332-.183.582-.495.644-.869l.214-1.281Z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" /></svg>
          </button>
          <button
            onClick={handleLogout}
            title="Sair do sistema"
            className="text-xs font-bold text-rose-500 hover:text-rose-600 transition"
          >
            Sair
          </button>
        </div>
      </header>

      <main>{children}</main>

      {showConfig && <ConfigModal onClose={() => setShowConfig(false)} />}
    </div>
  );
}

function RouteGuard({ permissoesObrigatorias, modulosObrigatorios, children }: {
  permissoesObrigatorias: string[],
  modulosObrigatorios?: string[],
  children: JSX.Element,
}) {
  const permissoesSalvas = localStorage.getItem('wms_permissoes');
  const permissoes: string[] = permissoesSalvas ? JSON.parse(permissoesSalvas) : [];
  const modulos = modulosDaEmpresa();

  const temPermissao = permissoes.some(p => permissoesObrigatorias.some(obrigatoria => p.startsWith(obrigatoria)));
  const temModulo = !modulosObrigatorios || modulosObrigatorios.some(m => modulos.includes(m));

  if (!temPermissao || !temModulo) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <ToastProvider>
          <LayoutComum>
            <Routes>
              <Route path="/login" element={<Login />} />
              <Route element={<ProtectedRoute />}>
                <Route path="/" element={
                  <RouteGuard permissoesObrigatorias={['full']} modulosObrigatorios={['full']}>
                    <GestorEnviosFull />
                  </RouteGuard>
                } />
              </Route>
            </Routes>
          </LayoutComum>
        </ToastProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}

export default App;
