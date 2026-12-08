import { useState, useEffect } from 'react';
import api from '../services/api.js';
import { useTheme } from '../contexts/themeContext.js';
import { useToast } from '../contexts/toastContext.js';

interface Cargo { id: number; nome: string; }
interface Usuario { id: number; username: string; cargoId: number | null; }

const TEMAS: { valor: 'ocean' | 'midnight' | 'coffee'; label: string; swatch: string }[] = [
  { valor: 'ocean', label: 'Claro', swatch: '#F6F8FC' },
  { valor: 'midnight', label: 'Escuro', swatch: '#0f172a' },
  { valor: 'coffee', label: 'Coffee', swatch: '#3E2723' },
];

export default function ConfigModal({ onClose }: { onClose: () => void }) {
  const { theme, setTheme } = useTheme();
  const toast = useToast();

  const [aba, setAba] = useState<'aparencia' | 'usuarios'>('aparencia');

  const podeGerenciarUsuarios = (() => {
    try {
      const permissoes: string[] = JSON.parse(localStorage.getItem('wms_permissoes') || '[]');
      return permissoes.includes('acessos:usuarios');
    } catch {
      return false;
    }
  })();

  const [cargos, setCargos] = useState<Cargo[]>([]);
  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [carregando, setCarregando] = useState(false);

  const [novoUsername, setNovoUsername] = useState('');
  const [novaSenha, setNovaSenha] = useState('');
  const [verSenha, setVerSenha] = useState(false);
  const [novoCargoId, setNovoCargoId] = useState('');
  const [salvando, setSalvando] = useState(false);

  const carregarUsuarios = async () => {
    setCarregando(true);
    try {
      const { data } = await api.get('/cargos');
      setCargos(data.cargos || []);
      setUsuarios(data.usuarios || []);
      if (!novoCargoId && data.cargos?.[0]) setNovoCargoId(String(data.cargos[0].id));
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Erro ao carregar usuários.');
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    if (aba === 'usuarios' && podeGerenciarUsuarios) carregarUsuarios();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aba]);

  const handleCriarUsuario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!novoUsername.trim() || !novaSenha.trim()) return toast.error('Informe usuário e senha.');
    setSalvando(true);
    try {
      await api.post('/usuarios', { username: novoUsername.trim(), senha: novaSenha, cargoId: novoCargoId || null });
      toast.success('Usuário criado com sucesso!');
      setNovoUsername(''); setNovaSenha('');
      await carregarUsuarios();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Erro ao criar usuário.');
    } finally {
      setSalvando(false);
    }
  };

  const handleExcluirUsuario = async (id: number, username: string) => {
    const confirmado = await toast.confirm(`Remover o usuário "${username}"?`);
    if (!confirmado) return;
    try {
      await api.delete(`/usuarios/${id}`);
      toast.success('Usuário removido.');
      await carregarUsuarios();
    } catch (err: any) {
      toast.error(err.response?.data?.error || 'Erro ao remover usuário.');
    }
  };

  return (
    <div className="fixed inset-0 z-[200] w-screen h-screen flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
      <div className="bg-[var(--bg-panel)] rounded-2xl shadow-2xl w-full max-w-md overflow-hidden max-h-[85vh] flex flex-col">
        <div className="bg-[var(--bg-main)] p-4 border-b border-[var(--border-color)] flex justify-between items-center">
          <h3 className="font-bold text-[var(--text-main)]">Configurações</h3>
          <button onClick={onClose} className="text-[var(--text-muted)] hover:text-[var(--text-main)]">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>

        <div className="flex border-b border-[var(--border-color)]">
          <button
            onClick={() => setAba('aparencia')}
            className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-wide ${aba === 'aparencia' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-[var(--text-muted)]'}`}
          >
            Aparência
          </button>
          {podeGerenciarUsuarios && (
            <button
              onClick={() => setAba('usuarios')}
              className={`flex-1 py-2.5 text-xs font-bold uppercase tracking-wide ${aba === 'usuarios' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-[var(--text-muted)]'}`}
            >
              Usuários
            </button>
          )}
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          {aba === 'aparencia' && (
            <div className="grid grid-cols-3 gap-3">
              {TEMAS.map((t) => (
                <button
                  key={t.valor}
                  onClick={() => setTheme(t.valor)}
                  className={`flex flex-col items-center gap-2 p-3 rounded-xl border-2 transition ${theme === t.valor ? 'border-blue-600' : 'border-[var(--border-color)]'}`}
                >
                  <span className="w-10 h-10 rounded-full border border-black/10" style={{ background: t.swatch }} />
                  <span className="text-xs font-bold text-[var(--text-main)]">{t.label}</span>
                </button>
              ))}
            </div>
          )}

          {aba === 'usuarios' && podeGerenciarUsuarios && (
            <div className="flex flex-col gap-4">
              <form onSubmit={handleCriarUsuario} className="flex flex-col gap-2 bg-[var(--bg-main)] p-3 rounded-xl border border-[var(--border-color)]">
                <input type="text" value={novoUsername} onChange={(e) => setNovoUsername(e.target.value)} placeholder="Usuário" className="w-full border rounded-lg p-2.5 text-sm focus:ring-2 focus:ring-blue-500" />
                <div className="relative">
                  <input type={verSenha ? 'text' : 'password'} autoComplete="new-password" value={novaSenha} onChange={(e) => setNovaSenha(e.target.value)} placeholder="Senha" className="w-full border rounded-lg p-2.5 pr-10 text-sm focus:ring-2 focus:ring-blue-500" />
                  <button type="button" tabIndex={-1} onClick={() => setVerSenha((v) => !v)} title={verSenha ? 'Ocultar senha' : 'Mostrar senha'} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-main)]">
                    {verSenha ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M3.98 8.223A10.477 10.477 0 001.934 12C3.226 16.338 7.244 19.5 12 19.5c.993 0 1.953-.138 2.863-.395M6.228 6.228A10.45 10.45 0 0112 4.5c4.756 0 8.773 3.162 10.065 7.498a10.523 10.523 0 01-4.293 5.774M6.228 6.228L3 3m3.228 3.228l3.65 3.65m7.894 7.894L21 21m-3.228-3.228l-3.65-3.65m0 0a3 3 0 10-4.243-4.243m4.242 4.242L9.88 9.88" /></svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M2.036 12.322a1.012 1.012 0 010-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                    )}
                  </button>
                </div>
                <select value={novoCargoId} onChange={(e) => setNovoCargoId(e.target.value)} className="w-full border rounded-lg p-2.5 text-sm bg-[var(--bg-panel)] focus:ring-2 focus:ring-blue-500">
                  {cargos.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                </select>
                <button type="submit" disabled={salvando} className="w-full bg-blue-600 text-white font-bold py-2.5 rounded-lg hover:bg-blue-700 disabled:opacity-60 text-sm">
                  {salvando ? 'Salvando…' : 'Adicionar usuário'}
                </button>
              </form>

              <div className="flex flex-col gap-2">
                {carregando && <p className="text-sm text-[var(--text-muted)] text-center py-2">Carregando…</p>}
                {!carregando && usuarios.length === 0 && <p className="text-sm text-[var(--text-muted)] text-center py-2">Nenhum usuário cadastrado ainda.</p>}
                {usuarios.map((u) => (
                  <div key={u.id} className="flex items-center justify-between border border-[var(--border-color)] rounded-lg p-2.5">
                    <div>
                      <p className="font-bold text-sm text-[var(--text-main)]">{u.username}</p>
                      <p className="text-xs text-[var(--text-muted)]">{cargos.find((c) => c.id === u.cargoId)?.nome || 'Sem cargo'}</p>
                    </div>
                    <button onClick={() => handleExcluirUsuario(u.id, u.username)} className="text-xs font-bold text-red-600 hover:underline">Remover</button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
