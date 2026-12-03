'use client';

import React, { useEffect, useState } from 'react';
import {
  Cloud,
  CloudOff,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  LogOut,
  Mail,
  Lock,
  X,
  HardDrive,
  ShieldCheck,
} from 'lucide-react';
import {
  getSupabaseClient,
  isSupabaseConfigured,
} from '@/infrastructure/persistence/supabase/supabaseClient';
import { useSyncStore } from '@/domains/sync/store/useSyncStore';
import { useUiStore } from '@/domains/ui/store/useUiStore';

function translateAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return 'E-mail ou senha incorretos.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Confirme o link enviado ao seu e-mail antes de entrar (ou desative "Confirm email" no painel do Supabase).';
  }
  if (lower.includes('user already registered')) {
    return 'Este e-mail já está cadastrado. Use a aba "Entrar".';
  }
  if (lower.includes('password should be at least')) {
    return 'A senha precisa ter no mínimo 6 caracteres.';
  }
  return message;
}

export function CloudAuthModal() {
  const {
    isAuthModalOpen,
    setAuthModalOpen,
    user,
    setUser,
    status,
    lastSyncedAt,
    pendingCount,
    errorMessage,
    triggerManualSync,
  } = useSyncStore();
  const { addToast, setCareerHubOpen } = useUiStore();

  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  useEffect(() => {
    if (!isAuthModalOpen) {
      setLocalError(null);
      setInfoNotice(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAuthModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isAuthModalOpen, setAuthModalOpen]);

  if (!isAuthModalOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getSupabaseClient();
    if (!client) return;

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setLocalError('Preencha e-mail e senha.');
      return;
    }

    setBusy(true);
    setLocalError(null);
    setInfoNotice(null);

    try {
      if (mode === 'login') {
        const { data, error } = await client.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          setLocalError(translateAuthError(error.message));
          return;
        }
        if (data.user) {
          setUser({ id: data.user.id, email: data.user.email ?? cleanEmail });
          addToast({ message: 'Conectado à nuvem do Supabase!', variant: 'success' });
          setPassword('');
          await triggerManualSync();
          setCareerHubOpen(true);
          setAuthModalOpen(false);
        }
      } else {
        const { data, error } = await client.auth.signUp({
          email: cleanEmail,
          password,
        });
        if (error) {
          setLocalError(translateAuthError(error.message));
          return;
        }
        if (data.session && data.user) {
          setUser({ id: data.user.id, email: data.user.email ?? cleanEmail });
          addToast({ message: 'Conta criada e sincronização ativada!', variant: 'success' });
          setPassword('');
          await triggerManualSync();
          setCareerHubOpen(true);
          setAuthModalOpen(false);
        } else {
          setInfoNotice(
            'Conta criada! Verifique sua caixa de entrada para confirmar o e-mail e depois clique em Entrar.'
          );
          setMode('login');
        }
      }
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    const client = getSupabaseClient();
    if (!client) return;
    setBusy(true);
    try {
      await client.auth.signOut();
      setUser(null);
      addToast({
        message: 'Desconectado da nuvem. Seus dados continuam salvos localmente.',
        variant: 'default',
      });
    } finally {
      setBusy(false);
    }
  };

  const lastSyncLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      })
    : 'Ainda não sincronizado';

  return (
    <div
      onClick={() => setAuthModalOpen(false)}
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-800 bg-[#161920] shadow-2xl"
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-zinc-800/80 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-xl ${
                user
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-indigo-500/15 text-indigo-400'
              }`}
            >
              {user ? <Cloud className="h-4 w-4" /> : <CloudOff className="h-4 w-4" />}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                Sincronização na Nuvem
              </h3>
              <p className="text-[11px] text-zinc-400">
                Offline-first no navegador + backup vivo no Supabase
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAuthModalOpen(false)}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Corpo */}
        <div className="space-y-4 p-5">
          {!configured ? (
            <div className="space-y-3 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-200">
              <div className="flex items-center gap-2 font-semibold">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-400" />
                <span>Variáveis do Supabase não detectadas</span>
              </div>
              <p className="leading-relaxed text-amber-200/85">
                Adicione <code className="rounded bg-black/30 px-1">NEXT_PUBLIC_SUPABASE_URL</code> e{' '}
                <code className="rounded bg-black/30 px-1">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> no
                arquivo <code className="rounded bg-black/30 px-1">.env.local</code> na raiz do
                projeto e reinicie o servidor (<code className="rounded bg-black/30 px-1">npm run dev</code>).
              </p>
            </div>
          ) : user ? (
            <div className="space-y-3.5">
              {/* Cartão da conta conectada */}
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.07] p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" /> Conectado ao Supabase
                    </span>
                    <p className="mt-0.5 truncate text-xs font-medium text-zinc-100">
                      {user.email}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-lg border border-zinc-800 bg-[#0F1115] px-2 py-1 text-[10.5px] font-medium text-zinc-300">
                    {status === 'syncing'
                      ? 'Sincronizando...'
                      : status === 'offline'
                      ? 'Offline'
                      : status === 'error'
                      ? 'Erro no sync'
                      : 'Ativo'}
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-emerald-500/15 pt-2.5 text-[11px] text-zinc-400">
                  <span>Última sincronização: {lastSyncLabel}</span>
                  {pendingCount > 0 && (
                    <span className="font-medium text-amber-300">
                      {pendingCount} pendente(s)
                    </span>
                  )}
                </div>
              </div>

              {errorMessage && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-200">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                  <span>{errorMessage}</span>
                </div>
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={status === 'syncing'}
                  onClick={() => triggerManualSync()}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${status === 'syncing' ? 'animate-spin' : ''}`}
                  />
                  Sincronizar Agora
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleSignOut}
                  className="flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#0F1115] px-3 py-2 text-xs font-medium text-zinc-300 transition hover:border-rose-500/50 hover:text-rose-300"
                >
                  <LogOut className="h-3.5 w-3.5" /> Sair
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
              {/* Alternador Entrar / Criar Conta */}
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-zinc-800 bg-[#0F1115] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setLocalError(null);
                  }}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                    mode === 'login'
                      ? 'bg-indigo-600/25 text-indigo-200 ring-1 ring-indigo-500/40'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Entrar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('signup');
                    setLocalError(null);
                  }}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                    mode === 'signup'
                      ? 'bg-indigo-600/25 text-indigo-200 ring-1 ring-indigo-500/40'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  Criar Conta
                </button>
              </div>

              <div className="space-y-2">
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="email"
                    autoFocus
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Seu e-mail"
                    className="w-full rounded-xl border border-zinc-800 bg-[#0F1115] py-2 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Senha (mínimo 6 caracteres)"
                    className="w-full rounded-xl border border-zinc-800 bg-[#0F1115] py-2 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>

              {localError && (
                <div className="flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-2.5 text-[11.5px] text-rose-200">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                  <span>{localError}</span>
                </div>
              )}

              {infoNotice && (
                <div className="flex items-start gap-2 rounded-xl border border-emerald-500/35 bg-emerald-500/10 p-2.5 text-[11.5px] text-emerald-200">
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>{infoNotice}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-indigo-600 py-2 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-50"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {busy
                  ? 'Aguarde...'
                  : mode === 'login'
                  ? 'Conectar e Sincronizar'
                  : 'Criar Conta e Ativar Nuvem'}
              </button>
            </form>
          )}

          {/* Aviso de economia de cota */}
          <div className="flex items-start gap-2 rounded-xl border border-zinc-800/80 bg-[#0F1115] p-3 text-[11px] leading-relaxed text-zinc-400">
            <HardDrive className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
            <span>
              Cards, mapas, tópicos, desenhos, imagens, capas e ícones sincronizam na nuvem.{' '}
              <strong className="text-zinc-200">PDFs e áudios pesados</strong> ficam apenas locais
              para manter seu plano gratuito leve.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}