'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Layers,
  BookOpen,
  BrainCircuit,
  Search,
  Plus,
  Sun,
  Moon,
  Database,
  PanelLeftClose,
  PanelLeftOpen,
  Maximize2,
  Minimize2,
  SlidersHorizontal,
  Settings2,
  FileText,
  Cloud,
  CloudOff,
  RefreshCw,
  AlertCircle,
  LayoutGrid,
  Pin,
  Star,
} from 'lucide-react';
import { useKnowledgeStore } from '@/domains/knowledge/store/useKnowledgeStore';
import { useUiStore } from '@/domains/ui/store/useUiStore';
import { useSyncStore } from '@/domains/sync/store/useSyncStore';
import { getSupabaseClient } from '@/infrastructure/persistence/supabase/supabaseClient';
import { getHybridSyncRepository } from '@/infrastructure/persistence/repositoryFactory';
import { clearCardPreviewCache } from '@/domains/canvas/components/CardRichPreview';
import { KnowledgeCanvas } from '@/domains/canvas/components/KnowledgeCanvas';
import { CareerHubView } from '@/domains/workspace/components/CareerHubView';
import { BookModeView } from '@/domains/book/components/BookModeView';
import { ReviewPanel } from '@/domains/review/components/ReviewPanel';
import { KnowledgeEditorDrawer } from '@/domains/knowledge/components/KnowledgeEditor';
import { CommandSearch } from '@/domains/search/components/CommandSearch';
import { HierarchyTree } from '@/domains/hierarchy/components/HierarchyTree';
import { FocusTimerWidget } from '@/domains/review/components/FocusTimerWidget';
import { PdfStudyPanel } from '@/domains/pdf/components/PdfStudyPanel';
import { BackupModal } from './BackupModal';
import { PreferencesModal } from './PreferencesModal';
import { WorkspaceManagerModal } from './WorkspaceManagerModal';
import { CloudAuthModal } from './CloudAuthModal';
import { UiOverlays } from './UiOverlays';

export function AppShell() {
  const {
    isReady,
    bootstrap,
    reloadFromRepository,
    viewMode,
    setViewMode,
    setSearchOpen,
    workspaces,
    activeWorkspaceId,
    selectWorkspace,
    createWorkspace,
    cardsById,
    activeCardId,
  } = useKnowledgeStore();

  const {
    theme,
    preferences,
    updatePreferences,
    hydrateUi,
    toggleTheme,
    isCareerHubOpen,
    setCareerHubOpen,
    isBackupOpen,
    setBackupOpen,
    setPreferencesOpen,
    isPdfReaderOpen,
    togglePdfReader,
    setPdfReaderOpen,
    sidebarCollapsed,
    toggleSidebar,
    zenMode,
    toggleZenMode,
    setZenMode,
    addToast,
    openConfirm,
    hasUnsavedEditorChanges,
    clearTransientCanvasUi,
  } = useUiStore();

  const {
    user: cloudUser,
    status: syncStatus,
    pendingCount,
    setAuthModalOpen,
  } = useSyncStore();

  const [creatingWorkspace, setCreatingWorkspace] = useState(false);
  const [workspaceDraft, setWorkspaceDraft] = useState('');
  const [isWorkspaceManagerOpen, setIsWorkspaceManagerOpen] = useState(false);

  // Controle suave da largura e responsividade do Leitor de PDF (Tela Dividida)
  const mainAreaRef = useRef<HTMLDivElement>(null);
  const pdfSide = preferences.pdfSide;
  const [pdfWidthPct, setPdfWidthPct] = useState(preferences.pdfWidthPct || 42);
  const [isResizingPdf, setIsResizingPdf] = useState(false);
  const [mobileSplitTab, setMobileSplitTab] = useState<'pdf' | 'workspace'>('pdf');
  const latestPdfWidthRef = useRef(pdfWidthPct);
  latestPdfWidthRef.current = pdfWidthPct;

  useEffect(() => {
    if (!isResizingPdf) {
      setPdfWidthPct(preferences.pdfWidthPct || 42);
    }
  }, [preferences.pdfWidthPct, isResizingPdf]);

  useEffect(() => {
    hydrateUi();
    bootstrap();
  }, [hydrateUi, bootstrap]);

  useEffect(() => {
    if (activeCardId && isCareerHubOpen) {
      setCareerHubOpen(false);
    }
  }, [activeCardId, isCareerHubOpen, setCareerHubOpen]);

  // Ciclo de vida da Nuvem: restaura sessão Supabase, sincroniza ao abrir/voltar para a aba e ouve online/offline
  useEffect(() => {
    const client = getSupabaseClient();
    const hybrid = getHybridSyncRepository();
    if (!client || !hybrid) return;

    const unsubscribeRemote = hybrid.onRemoteDataApplied(({ settingsChanged }) => {
      clearCardPreviewCache();
      if (settingsChanged) hydrateUi();
      void reloadFromRepository();
    });

    client.auth.getSession().then(({ data }) => {
      const u = data.session?.user;
      if (u) {
        useSyncStore.getState().setUser({ id: u.id, email: u.email ?? '' });
        void hybrid.syncNow();
      } else {
        useSyncStore.getState().setUser(null);
      }
    });

    const { data: authSub } = client.auth.onAuthStateChange((_event, session) => {
      const u = session?.user;
      if (u) {
        useSyncStore.getState().setUser({ id: u.id, email: u.email ?? '' });
        void hybrid.syncNow();
      } else {
        useSyncStore.getState().setUser(null);
      }
    });

    const handleOnline = () => {
      if (useSyncStore.getState().user) void hybrid.syncNow();
    };
    const handleOffline = () => {
      if (useSyncStore.getState().user) useSyncStore.getState().setStatus('offline');
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && useSyncStore.getState().user) {
        void hybrid.syncNow();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      unsubscribeRemote();
      authSub.subscription.unsubscribe();
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [hydrateUi, reloadFromRepository]);

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setViewMode(viewMode === 'book' ? 'canvas' : 'book');
      } else if ((e.metaKey || e.ctrlKey) && e.key === '\\') {
        e.preventDefault();
        toggleSidebar();
      } else if (e.key === 'Escape' && zenMode) {
        setZenMode(false);
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, [viewMode, setViewMode, toggleSidebar, zenMode, setZenMode]);

  // Arraste da divisória da Tela Dividida PDF <-> Canvas
  const handleDividerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsResizingPdf(true);
  };

  const handleDividerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isResizingPdf || !mainAreaRef.current) return;
    const rect = mainAreaRef.current.getBoundingClientRect();
    const rawPct =
      pdfSide === 'right'
        ? ((rect.right - e.clientX) / rect.width) * 100
        : ((e.clientX - rect.left) / rect.width) * 100;
    const clamped = Math.max(24, Math.min(70, rawPct));
    const rounded = Math.round(clamped * 10) / 10;
    latestPdfWidthRef.current = rounded;
    setPdfWidthPct(rounded);
  };

  const handleDividerPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isResizingPdf) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignora
    }
    setIsResizingPdf(false);
    updatePreferences({ pdfWidthPct: latestPdfWidthRef.current });
  };

  const handleCreateWorkspace = async () => {
    const name = workspaceDraft.trim();
    if (!name) {
      setCreatingWorkspace(false);
      return;
    }
    await createWorkspace(name);
    setWorkspaceDraft('');
    setCreatingWorkspace(false);
    addToast({ message: `Área "${name}" criada`, variant: 'success' });
  };

  if (!isReady) {
    return (
      <div className="flex h-screen items-center justify-center bg-[#0F1115] text-sm text-zinc-400">
        Carregando Knowledge Canvas...
      </div>
    );
  }

  const totalCards = Object.keys(cardsById).length;
  const showSidebar = !sidebarCollapsed && !zenMode;

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#0F1115] text-zinc-100">
      {/* Sidebar Hierárquica estilo WhatsApp Web */}
      {showSidebar && (
        <aside className="flex w-[296px] shrink-0 flex-col border-r border-zinc-800/80 bg-[#12151B]">
          <div className="flex items-center justify-between border-b border-zinc-800/80 px-4 py-3.5">
            <span className="text-sm font-semibold tracking-tight text-zinc-100">
              Knowledge Canvas
            </span>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              title={
                cloudUser
                  ? `Conectado como ${cloudUser.email} — clique para gerenciar sincronização`
                  : 'Conectar ao Supabase para sincronizar na nuvem'
              }
              className={`flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold transition ${
                !cloudUser
                  ? 'border-zinc-700/80 bg-zinc-800/80 text-zinc-300 hover:border-indigo-500/60 hover:text-indigo-200'
                  : syncStatus === 'syncing'
                  ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-300'
                  : syncStatus === 'error'
                  ? 'border-rose-500/50 bg-rose-500/15 text-rose-300'
                  : syncStatus === 'offline'
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
              }`}
            >
              {!cloudUser ? (
                <>
                  <CloudOff className="h-3 w-3" /> LOCAL
                </>
              ) : syncStatus === 'syncing' ? (
                <>
                  <RefreshCw className="h-3 w-3 animate-spin" /> SYNC
                </>
              ) : syncStatus === 'error' ? (
                <>
                  <AlertCircle className="h-3 w-3" /> ERRO
                </>
              ) : syncStatus === 'offline' ? (
                <>
                  <CloudOff className="h-3 w-3" /> OFFLINE
                </>
              ) : (
                <>
                  <Cloud className="h-3 w-3" />
                  NUVEM{pendingCount > 0 ? ` (${pendingCount})` : ''}
                </>
              )}
            </button>
          </div>

          {isCareerHubOpen ? (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="flex items-center justify-between border-b border-zinc-800/60 px-3 py-2.5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
                  <LayoutGrid className="h-3.5 w-3.5" /> Carreiras ({workspaces.length})
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setIsWorkspaceManagerOpen(true)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800 bg-[#181C24] text-zinc-300 transition hover:border-indigo-500 hover:text-indigo-300"
                    title="Gerenciar Carreiras e Módulos"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setSearchOpen(true)}
                    className="flex h-7 w-7 items-center justify-center rounded-lg border border-zinc-800 bg-[#181C24] text-zinc-400 transition hover:border-indigo-500 hover:text-indigo-300"
                    title="Busca Global e Comandos (Ctrl+K)"
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex-1 space-y-1 overflow-y-auto px-2.5 py-2.5">
                {[...workspaces]
                  .sort((a, b) => {
                    if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1;
                    if (Boolean(a.isFavorite) !== Boolean(b.isFavorite))
                      return a.isFavorite ? -1 : 1;
                    return a.createdAt - b.createdAt;
                  })
                  .map((ws) => (
                    <button
                      key={ws.id}
                      type="button"
                      onClick={async () => {
                        clearTransientCanvasUi();
                        await selectWorkspace(ws.id);
                        setViewMode('canvas');
                        setCareerHubOpen(false);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs text-zinc-200 transition hover:bg-[#1A1E28]"
                    >
                      <span
                        style={{ borderColor: `${ws.color || '#6366f1'}66` }}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border bg-[#181C24] text-sm"
                      >
                        {ws.icon || '🎯'}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-medium">{ws.name}</span>
                      {ws.isFavorite && (
                        <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />
                      )}
                      {ws.isPinned && <Pin className="h-3 w-3 shrink-0 text-indigo-400" />}
                    </button>
                  ))}
              </div>
            </div>
          ) : (
            <>
              <div className="border-b border-zinc-800/60 px-3 py-2.5">
                <div className="flex items-center gap-1.5">
                  <select
                    value={activeWorkspaceId ?? ''}
                    onChange={(e) => {
                      const nextWorkspaceId = e.target.value;
                      if (nextWorkspaceId === activeWorkspaceId) return;
                      const runSwitch = () => {
                        clearTransientCanvasUi();
                        selectWorkspace(nextWorkspaceId);
                      };
                      if (hasUnsavedEditorChanges) {
                        openConfirm({
                          title: 'Descartar alterações não salvas?',
                          description:
                            'Há edições pendentes no card atual. Deseja trocar de área de trabalho e descartá-las?',
                          confirmLabel: 'Trocar área',
                          variant: 'danger',
                          onConfirm: runSwitch,
                        });
                        return;
                      }
                      runSwitch();
                    }}
                    className="min-w-0 flex-1 rounded-xl border border-zinc-800 bg-[#181C24] px-2.5 py-2 text-xs font-medium text-zinc-200 focus:border-indigo-500 focus:outline-none"
                  >
                    {workspaces.map((ws) => (
                      <option key={ws.id} value={ws.id}>
                        {ws.icon} {ws.name}
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => setIsWorkspaceManagerOpen(true)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-[#181C24] text-zinc-300 transition hover:border-indigo-500 hover:text-indigo-300"
                    title="Gerenciar Carreiras e Módulos (criar, editar, excluir)"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => setCreatingWorkspace((v) => !v)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-[#181C24] text-zinc-300 transition hover:border-indigo-500 hover:text-indigo-300"
                    title="Criar nova carreira / módulo rápido"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setSearchOpen(true)}
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-zinc-800 bg-[#181C24] text-zinc-400 transition hover:border-indigo-500 hover:text-indigo-300"
                    title="Busca Global e Comandos (Ctrl+K)"
                  >
                    <Search className="h-3.5 w-3.5" />
                  </button>
                </div>

                {creatingWorkspace && (
                  <div className="mt-2 flex items-center gap-1.5 rounded-xl border border-indigo-500/50 bg-[#0F1115] p-1.5">
                    <input
                      autoFocus
                      value={workspaceDraft}
                      onChange={(e) => setWorkspaceDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCreateWorkspace();
                        if (e.key === 'Escape') setCreatingWorkspace(false);
                      }}
                      placeholder="Nome da área..."
                      className="w-full bg-transparent px-2 py-1 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                    />
                    <button
                      onClick={handleCreateWorkspace}
                      className="rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-indigo-500"
                    >
                      Criar
                    </button>
                  </div>
                )}
              </div>

              <HierarchyTree />
            </>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-zinc-800/80 px-3 py-2.5">
            <span className="text-[11px] text-zinc-500">
              {totalCards} {totalCards === 1 ? 'card' : 'cards'}
            </span>
            <span className="h-3 w-px bg-zinc-800" />
            <button
              onClick={() => setBackupOpen(true)}
              className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-300 transition hover:bg-zinc-800 hover:text-zinc-100"
              title="Exportar ou restaurar backup local"
            >
              <Database className="h-3.5 w-3.5 text-indigo-400" /> Backup
            </button>
          </div>
        </aside>
      )}

      {/* Área Principal */}
      <div className="relative flex flex-1 flex-col overflow-hidden">
        {!zenMode ? (
          <header className="relative z-30 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-zinc-800/80 bg-[#12151B]/90 px-3 backdrop-blur-md">
            {/* ESQUERDA: Sidebar + Abas (só ícones, expandem no hover) + Ferramentas do Canvas */}
            <div className="flex min-w-0 items-center gap-2">
              <button
                onClick={toggleSidebar}
                className="shrink-0 rounded-lg p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-zinc-100"
                title={
                  sidebarCollapsed
                    ? 'Mostrar barra lateral (Ctrl+\\)'
                    : 'Recolher barra lateral (Ctrl+\\)'
                }
              >
                {sidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>

              {/* Botão de retorno rápido ao Hub de Carreiras */}
              <button
                type="button"
                onClick={() => {
                  if (isCareerHubOpen) return;
                  const goHub = () => {
                    clearTransientCanvasUi();
                    setCareerHubOpen(true);
                  };
                  if (hasUnsavedEditorChanges) {
                    openConfirm({
                      title: 'Descartar alterações não salvas?',
                      description:
                        'Há edições pendentes no card atual. Deseja voltar à tela de Carreiras e descartá-las?',
                      confirmLabel: 'Ir para Carreiras',
                      variant: 'danger',
                      onConfirm: goHub,
                    });
                    return;
                  }
                  goHub();
                }}
                title="Tela inicial de Carreiras"
                className={`group flex shrink-0 items-center rounded-xl border px-2 py-1.5 text-xs font-medium transition-all duration-200 ${
                  isCareerHubOpen
                    ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
                    : 'border-zinc-800 bg-[#0F1115] text-zinc-300 hover:border-indigo-500/60 hover:text-white'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                <span
                  className={`overflow-hidden whitespace-nowrap transition-all duration-200 ease-out ${
                    isCareerHubOpen
                      ? 'ml-1.5 max-w-[80px] opacity-100'
                      : 'max-w-0 opacity-0 group-hover:ml-1.5 group-hover:max-w-[80px] group-hover:opacity-100'
                  }`}
                >
                  Carreiras
                </span>
              </button>

              {!isCareerHubOpen && (
                <>
                  {/* Seletor de Visão: somente ícones, expande o rótulo suavemente no hover */}
                  <div className="flex shrink-0 items-center gap-0.5 rounded-xl border border-zinc-800 bg-[#0F1115] p-0.5">
                    {[
                      { id: 'canvas', label: 'Canvas Visual', icon: Layers },
                      { id: 'book', label: 'Modo Livro', icon: BookOpen },
                      { id: 'review', label: 'Revisão', icon: BrainCircuit },
                    ].map(({ id, label, icon: Icon }) => {
                      const active = viewMode === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => setViewMode(id as typeof viewMode)}
                          title={label}
                          className={`group flex items-center rounded-lg px-2 py-1.5 text-xs font-medium transition-all duration-200 ${
                            active
                              ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/40'
                              : 'text-zinc-400 hover:bg-zinc-800/70 hover:text-zinc-100'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" />
                          <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-200 ease-out group-hover:ml-1.5 group-hover:max-w-[110px] group-hover:opacity-100">
                            {label}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* SLOT UNIFICADO: O KnowledgeCanvas injeta sua barra de ferramentas aqui */}
                  <div id="kc-header-tools-slot" className="flex items-center" />
                </>
              )}
            </div>

            {/* DIREITA: PDF Tela Dividida + Foco + Preferências + Zen + Tema */}
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={togglePdfReader}
                title="Abrir / Fechar Leitor de PDF lado a lado"
                className={`group flex items-center rounded-xl border px-2 py-1.5 text-xs font-medium transition-all duration-200 ${
                  isPdfReaderOpen
                    ? 'border-rose-500/45 bg-rose-500/15 text-rose-300'
                    : 'border-zinc-800 bg-[#181C24] text-zinc-300 hover:border-indigo-500/60 hover:text-zinc-100'
                }`}
              >
                <FileText className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                <span
                  className={`overflow-hidden whitespace-nowrap transition-all duration-200 ease-out ${
                    isPdfReaderOpen
                      ? 'ml-1.5 max-w-[60px] opacity-100'
                      : 'max-w-0 opacity-0 group-hover:ml-1.5 group-hover:max-w-[60px] group-hover:opacity-100'
                  }`}
                >
                  PDF
                </span>
              </button>

              <FocusTimerWidget />

              <button
                onClick={() => setPreferencesOpen(true)}
                className="rounded-xl border border-zinc-800 bg-[#181C24] p-1.5 text-zinc-300 transition hover:border-indigo-500/60 hover:text-zinc-100"
                title="Preferências de Conforto & Layout"
              >
                <SlidersHorizontal className="h-3.5 w-3.5 text-indigo-400" />
              </button>

              <button
                onClick={toggleZenMode}
                className="group flex items-center rounded-xl border border-zinc-800 bg-[#181C24] px-2 py-1.5 text-xs font-medium text-zinc-300 transition-all duration-200 hover:border-indigo-500/60 hover:text-zinc-100"
                title="Modo Zen (Tela limpa sem distrações)"
              >
                <Maximize2 className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-200 ease-out group-hover:ml-1.5 group-hover:max-w-[40px] group-hover:opacity-100">
                  Zen
                </span>
              </button>

              <button
                onClick={toggleTheme}
                className="group flex items-center rounded-xl border border-zinc-800 bg-[#181C24] px-2 py-1.5 text-xs font-medium text-zinc-300 transition-all duration-200 hover:border-indigo-500/60 hover:text-zinc-100"
                title={
                  theme === 'dark'
                    ? 'Alternar para Paper Mode (Diurno)'
                    : 'Alternar para Dark Mode (Noturno)'
                }
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-200 ease-out group-hover:ml-1.5 group-hover:max-w-[50px] group-hover:opacity-100">
                      Paper
                    </span>
                  </>
                ) : (
                  <>
                    <Moon className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                    <span className="max-w-0 overflow-hidden whitespace-nowrap opacity-0 transition-all duration-200 ease-out group-hover:ml-1.5 group-hover:max-w-[55px] group-hover:opacity-100">
                      Escuro
                    </span>
                  </>
                )}
              </button>
            </div>
          </header>
        ) : (
          <button
            onClick={() => setZenMode(false)}
            className={`fixed z-50 flex items-center gap-1.5 rounded-xl border border-zinc-800 bg-[#161920]/90 px-3 py-1.5 text-xs font-medium text-zinc-300 shadow-xl backdrop-blur-md transition hover:border-indigo-500 hover:text-white ${
              isPdfReaderOpen
                ? pdfSide === 'left'
                  ? 'right-4 top-3'
                  : 'left-4 top-3'
                : 'left-4 top-3'
            }`}
            title="Sair do Modo Zen (Esc)"
          >
            <Minimize2 className="h-3.5 w-3.5 text-indigo-400" /> Sair do Zen (Esc)
          </button>
        )}

        {/* ABAS RESPONSIVAS EM TELAS PEQUENAS (< 768px): alterna sem desmontar o iframe do PDF */}
        {isPdfReaderOpen && (
          <div className="flex shrink-0 items-center gap-1 border-b border-zinc-800/80 bg-[#12151B] px-3 py-1.5 md:hidden">
            <button
              type="button"
              onClick={() => setMobileSplitTab('pdf')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
                mobileSplitTab === 'pdf'
                  ? 'bg-rose-500/20 text-rose-200 ring-1 ring-rose-500/40'
                  : 'text-zinc-400 hover:bg-zinc-800/60'
              }`}
            >
              <FileText className="h-3.5 w-3.5" /> Leitor PDF
            </button>
            <button
              type="button"
              onClick={() => setMobileSplitTab('workspace')}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
                mobileSplitTab === 'workspace'
                  ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/40'
                  : 'text-zinc-400 hover:bg-zinc-800/60'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />{' '}
              {viewMode === 'book' ? 'Livro' : viewMode === 'review' ? 'Revisão' : 'Canvas'}
            </button>
          </div>
        )}

        {/* ÁREA DE CONTEÚDO: Mesma ordem DOM sempre (alterna lado via flex-row-reverse sem recarregar o PDF) */}
        <div
          ref={mainAreaRef}
          className={`relative flex flex-1 overflow-hidden ${
            pdfSide === 'right' ? 'md:flex-row-reverse' : 'md:flex-row'
          } ${isResizingPdf ? 'select-none' : ''}`}
        >
          {isPdfReaderOpen && (
            <>
              <div
                style={{ ['--kc-pdf-width' as string]: `${pdfWidthPct}%` }}
                className={`h-full shrink-0 overflow-hidden md:block md:w-[var(--kc-pdf-width)] ${
                  mobileSplitTab === 'pdf' ? 'w-full' : 'hidden'
                }`}
              >
                <PdfStudyPanel
                  isResizing={isResizingPdf}
                  onClose={() => setPdfReaderOpen(false)}
                />
              </div>

              {/* Divisória arrastável entre PDF e Área Principal (desktop/tablet) */}
              <div
                onPointerDown={handleDividerPointerDown}
                onPointerMove={handleDividerPointerMove}
                onPointerUp={handleDividerPointerUp}
                onPointerCancel={handleDividerPointerUp}
                title="Arraste para redimensionar a tela dividida"
                className={`group relative z-20 hidden w-1.5 shrink-0 cursor-col-resize items-center justify-center transition-colors md:flex ${
                  isResizingPdf ? 'bg-indigo-500' : 'bg-zinc-800/80 hover:bg-indigo-500/70'
                }`}
              >
                <div className="h-8 w-0.5 rounded-full bg-zinc-500/60 group-hover:bg-white" />
              </div>
            </>
          )}

          <div
            className={`relative min-w-0 flex-1 overflow-hidden md:block ${
              isPdfReaderOpen && mobileSplitTab === 'pdf' ? 'hidden' : 'block'
            }`}
          >
            {isCareerHubOpen ? (
              <CareerHubView />
            ) : (
              <>
                {viewMode === 'canvas' && <KnowledgeCanvas />}
                {viewMode === 'book' && <BookModeView />}
                {viewMode === 'review' && <ReviewPanel />}
              </>
            )}
          </div>
        </div>
      </div>

      <KnowledgeEditorDrawer />
      <CommandSearch />
      <WorkspaceManagerModal
        isOpen={isWorkspaceManagerOpen}
        onClose={() => setIsWorkspaceManagerOpen(false)}
      />
      <CloudAuthModal />
      <BackupModal isOpen={isBackupOpen} onClose={() => setBackupOpen(false)} />
      <PreferencesModal />
      <UiOverlays />
    </div>
  );
}