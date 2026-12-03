'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Image as ImageIcon,
  LayoutGrid,
  Pencil,
  Pin,
  Plus,
  Search,
  Star,
  X,
} from 'lucide-react';
import { Workspace } from '@/domains/knowledge/types';
import { useKnowledgeStore } from '@/domains/knowledge/store/useKnowledgeStore';
import {
  CareerHubAspect,
  CareerHubCardSize,
  useUiStore,
} from '@/domains/ui/store/useUiStore';
import { useSyncStore } from '@/domains/sync/store/useSyncStore';
import { getKnowledgeRepository } from '@/infrastructure/persistence/repositoryFactory';
import { CareerAppearanceModal } from './CareerAppearanceModal';

const ASPECT_OPTIONS: Array<{ id: CareerHubAspect; label: string; ratioClass: string }> = [
  { id: 'poster', label: 'Pôster', ratioClass: 'aspect-[2/3]' },
  { id: 'portrait', label: 'Retrato', ratioClass: 'aspect-[3/4]' },
  { id: 'square', label: 'Quadrado', ratioClass: 'aspect-square' },
  { id: 'landscape', label: 'Paisagem', ratioClass: 'aspect-[16/10]' },
];

const SIZE_OPTIONS: Array<{ id: CareerHubCardSize; label: string; gridMin: string; gridMax: string }> = [
  { id: 'sm', label: 'P', gridMin: '160px', gridMax: '200px' },
  { id: 'md', label: 'M', gridMin: '215px', gridMax: '268px' },
  { id: 'lg', label: 'G', gridMin: '275px', gridMax: '340px' },
];

type HubFilter = 'all' | 'pinned' | 'favorite';

interface CareerPosterCardProps {
  workspace: Workspace;
  aspectClass: string;
  cloudUserId: string | null;
  onEnter: () => void;
  onTogglePin: () => void;
  onToggleFavorite: () => void;
  onCustomize: () => void;
}

function CareerPosterCard({
  workspace,
  aspectClass,
  cloudUserId,
  onEnter,
  onTogglePin,
  onToggleFavorite,
  onCustomize,
}: CareerPosterCardProps) {
  const [coverUrl, setCoverUrl] = useState<string | null>(null);

  useEffect(() => {
    const blobId = workspace.coverBlobId;
    if (!blobId) {
      setCoverUrl(null);
      return;
    }

    let active = true;
    let objectUrl: string | null = null;

    getKnowledgeRepository()
      .getBlob(blobId)
      .then((blob) => {
        if (!active || !blob) return;
        objectUrl = URL.createObjectURL(blob);
        setCoverUrl(objectUrl);
      });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [workspace.coverBlobId, cloudUserId]);

  const accent = workspace.color || '#6366f1';
  const posClass =
    workspace.coverPosition === 'top'
      ? 'object-top'
      : workspace.coverPosition === 'bottom'
      ? 'object-bottom'
      : 'object-center';

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onEnter}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onEnter();
        }
      }}
      style={{
        background: coverUrl
          ? '#0F1115'
          : `radial-gradient(circle at 22% 16%, ${accent}66 0%, ${accent}22 46%, #141821 100%)`,
        borderColor: workspace.isPinned ? `${accent}aa` : 'rgba(63, 63, 70, 0.55)',
      }}
      className={`group relative w-full cursor-pointer overflow-hidden rounded-[22px] border shadow-lg transition-all duration-200 hover:-translate-y-1 hover:shadow-2xl focus:outline-none focus:ring-2 focus:ring-indigo-500 ${aspectClass}`}
    >
      {/* Fundo: Capa em tela cheia ou arte limpa com ícone/título */}
      {coverUrl ? (
        <img
          src={coverUrl}
          alt={workspace.name}
          draggable={false}
          className={`h-full w-full transition-transform duration-300 group-hover:scale-[1.03] ${
            workspace.coverFit === 'contain' ? 'object-contain p-1.5' : 'object-cover'
          } ${posClass}`}
        />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center p-5 text-center">
          <div
            style={{
              backgroundColor: `${accent}24`,
              borderColor: `${accent}55`,
            }}
            className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl border text-3xl shadow-inner transition-transform duration-200 group-hover:scale-105"
          >
            {workspace.icon || '🎯'}
          </div>
          <h3 className="line-clamp-3 text-base font-extrabold tracking-tight text-zinc-100">
            {workspace.name}
          </h3>
          {workspace.description && (
            <p className="mt-1.5 line-clamp-2 text-[11.5px] leading-snug text-zinc-300/80">
              {workspace.description}
            </p>
          )}
        </div>
      )}

      {/* Borda luminosa sutil no hover */}
      <div
        className="pointer-events-none absolute inset-0 rounded-[22px] ring-1 ring-inset ring-white/10 transition group-hover:ring-white/25"
      />

      {/* Ação Topo-Esquerda: Fixar em primeiro */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onTogglePin();
        }}
        title={workspace.isPinned ? 'Desafixar do início' : 'Fixar em primeiro'}
        className={`absolute left-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-md transition ${
          workspace.isPinned
            ? 'bg-indigo-600/90 text-white shadow-md hover:bg-indigo-500'
            : 'bg-black/45 text-white/80 opacity-0 hover:bg-black/70 hover:text-white group-hover:opacity-100'
        }`}
      >
        <Pin className="h-3.5 w-3.5" />
      </button>

      {/* Ação Topo-Direita: Favoritar (estilo referência) */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleFavorite();
        }}
        title={workspace.isFavorite ? 'Remover dos favoritos' : 'Favoritar carreira'}
        className={`absolute right-3 top-3 z-10 flex h-8 w-8 items-center justify-center rounded-full backdrop-blur-md transition ${
          workspace.isFavorite
            ? 'bg-amber-400/95 text-zinc-950 shadow-md hover:bg-amber-300'
            : 'bg-black/45 text-white/85 hover:bg-black/70 hover:text-amber-300'
        }`}
      >
        <Star className={`h-4 w-4 ${workspace.isFavorite ? 'fill-current' : ''}`} />
      </button>

      {/* Legenda inferior sutil (apenas se houver capa e o usuário não tiver ocultado o texto) */}
      {coverUrl && !workspace.hideOverlayTitle && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 pb-3.5 pt-10">
          <p className="truncate text-sm font-bold tracking-tight text-white drop-shadow">
            {workspace.name}
          </p>
          {workspace.description && (
            <p className="mt-0.5 truncate text-[11px] text-zinc-200/85">
              {workspace.description}
            </p>
          )}
        </div>
      )}

      {/* Ações sutis no rodapé ao passar o mouse: Capa/Editar e Entrar */}
      <div className="absolute bottom-3 right-3 z-10 flex items-center gap-1.5 opacity-0 transition group-hover:opacity-100">
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onCustomize();
          }}
          title={coverUrl ? 'Editar carreira e capa' : 'Adicionar imagem de capa / editar'}
          className="flex h-8 items-center gap-1 rounded-full bg-black/65 px-2.5 text-[11px] font-medium text-zinc-100 backdrop-blur-md transition hover:bg-indigo-600"
        >
          {coverUrl ? <Pencil className="h-3 w-3" /> : <ImageIcon className="h-3 w-3" />}
          <span>{coverUrl ? 'Editar' : 'Capa'}</span>
        </button>
        <span
          className="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-zinc-950 shadow"
          aria-hidden="true"
        >
          <ArrowUpRight className="h-4 w-4" />
        </span>
      </div>
    </div>
  );
}

export function CareerHubView() {
  const { workspaces, selectWorkspace, updateWorkspace, setViewMode } = useKnowledgeStore();
  const {
    preferences,
    updatePreferences,
    setCareerHubOpen,
    clearTransientCanvasUi,
    addToast,
  } = useUiStore();
  const cloudUserId = useSyncStore((s) => s.user?.id ?? null);

  const [filter, setFilter] = useState<HubFilter>('all');
  const [search, setSearch] = useState('');
  const [modalState, setModalState] = useState<{
    open: boolean;
    mode: 'create' | 'edit';
    workspace: Workspace | null;
  }>({ open: false, mode: 'create', workspace: null });

  const aspectId = preferences.careerHubAspect ?? 'poster';
  const sizeId = preferences.careerHubCardSize ?? 'md';

  const aspectMeta = ASPECT_OPTIONS.find((a) => a.id === aspectId) ?? ASPECT_OPTIONS[0];
  const sizeMeta = SIZE_OPTIONS.find((s) => s.id === sizeId) ?? SIZE_OPTIONS[1];

  const sortedAndFiltered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...workspaces]
      .filter((ws) => {
        if (filter === 'pinned' && !ws.isPinned) return false;
        if (filter === 'favorite' && !ws.isFavorite) return false;
        if (q && !ws.name.toLowerCase().includes(q) && !(ws.description ?? '').toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (Boolean(a.isPinned) !== Boolean(b.isPinned)) return a.isPinned ? -1 : 1;
        if (Boolean(a.isFavorite) !== Boolean(b.isFavorite)) return a.isFavorite ? -1 : 1;
        return a.createdAt - b.createdAt;
      });
  }, [workspaces, filter, search]);

  const handleEnterCareer = async (wsId: string) => {
    clearTransientCanvasUi();
    await selectWorkspace(wsId);
    setViewMode('canvas');
    setCareerHubOpen(false);
  };

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto bg-[#0F1115] px-6 py-7 md:px-10">
      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-6">
        {/* Cabeçalho da Vitrine */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-zinc-800/80 pb-5">
          <div>
            <div className="flex items-center gap-2 text-indigo-400">
              <LayoutGrid className="h-4 w-4" />
              <span className="text-[11px] font-semibold uppercase tracking-wider">
                Início • Carreiras & Módulos
              </span>
            </div>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-zinc-100 md:text-2xl">
              Escolha onde continuar seus estudos
            </h1>
          </div>

          {/* Controles sutis de Formato, Tamanho e Criação */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Formato do card */}
            <div
              className="flex items-center gap-0.5 rounded-xl border border-zinc-800 bg-[#141820] p-0.5"
              title="Formato dos cards"
            >
              {ASPECT_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updatePreferences({ careerHubAspect: opt.id })}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-medium transition ${
                    aspectId === opt.id
                      ? 'bg-indigo-600/25 text-indigo-200 ring-1 ring-indigo-500/40'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {/* Tamanho do card */}
            <div
              className="flex items-center gap-0.5 rounded-xl border border-zinc-800 bg-[#141820] p-0.5"
              title="Tamanho dos cards"
            >
              {SIZE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => updatePreferences({ careerHubCardSize: opt.id })}
                  className={`h-7 w-7 rounded-lg text-[11px] font-semibold transition ${
                    sizeId === opt.id
                      ? 'bg-indigo-600/25 text-indigo-200 ring-1 ring-indigo-500/40'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setModalState({ open: true, mode: 'create', workspace: null })}
              className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-500"
            >
              <Plus className="h-3.5 w-3.5" /> Nova Carreira
            </button>
          </div>
        </div>

        {/* Barra de filtros + busca rápida */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: 'all', label: `Todas (${workspaces.length})` },
                { id: 'pinned', label: 'Fixadas' },
                { id: 'favorite', label: 'Favoritas' },
              ] as const
            ).map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setFilter(pill.id)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  filter === pill.id
                    ? 'bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-500/40'
                    : 'bg-[#161920] text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {workspaces.length > 3 && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrar carreira..."
                className="w-full rounded-full border border-zinc-800 bg-[#161920] py-1.5 pl-8 pr-7 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Grade de Cards das Carreiras */}
        <div
          style={{
            gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${sizeMeta.gridMin}), ${sizeMeta.gridMax}))`,
          }}
          className="grid gap-5"
        >
          {sortedAndFiltered.map((ws) => (
            <CareerPosterCard
              key={ws.id}
              workspace={ws}
              aspectClass={aspectMeta.ratioClass}
              cloudUserId={cloudUserId}
              onEnter={() => handleEnterCareer(ws.id)}
              onTogglePin={async () => {
                const next = !ws.isPinned;
                await updateWorkspace(ws.id, { isPinned: next });
                addToast(
                  { message: next ? `"${ws.name}" fixada em primeiro` : `"${ws.name}" desafixada` },
                  1800
                );
              }}
              onToggleFavorite={async () => {
                const next = !ws.isFavorite;
                await updateWorkspace(ws.id, { isFavorite: next });
                addToast(
                  {
                    message: next
                      ? `"${ws.name}" adicionada aos favoritos`
                      : `"${ws.name}" removida dos favoritos`,
                  },
                  1800
                );
              }}
              onCustomize={() =>
                setModalState({ open: true, mode: 'edit', workspace: ws })
              }
            />
          ))}

          {/* Card pontilhado para adicionar nova carreira */}
          {filter === 'all' && !search.trim() && (
            <button
              type="button"
              onClick={() => setModalState({ open: true, mode: 'create', workspace: null })}
              className={`group flex w-full flex-col items-center justify-center gap-2.5 rounded-[22px] border border-dashed border-zinc-800 bg-[#14171F]/60 p-5 text-zinc-400 transition hover:border-indigo-500/60 hover:bg-indigo-500/[0.06] hover:text-indigo-200 ${aspectMeta.ratioClass}`}
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-zinc-800 bg-[#181C24] text-zinc-300 transition group-hover:border-indigo-500/50 group-hover:bg-indigo-600/20 group-hover:text-indigo-200">
                <Plus className="h-5 w-5" />
              </span>
              <span className="text-xs font-semibold">Adicionar Carreira</span>
              <span className="text-center text-[10.5px] text-zinc-500">
                Com capa personalizada
              </span>
            </button>
          )}
        </div>

        {sortedAndFiltered.length === 0 && (
          <div className="rounded-2xl border border-zinc-800/80 bg-[#14171F] py-12 text-center">
            <p className="text-sm font-medium text-zinc-300">
              Nenhuma carreira encontrada neste filtro.
            </p>
            <button
              type="button"
              onClick={() => {
                setFilter('all');
                setSearch('');
              }}
              className="mt-3 rounded-xl bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
            >
              Mostrar todas
            </button>
          </div>
        )}
      </div>

      <CareerAppearanceModal
        isOpen={modalState.open}
        mode={modalState.mode}
        workspace={modalState.workspace}
        previewAspect={aspectId}
        onClose={() => setModalState((s) => ({ ...s, open: false }))}
      />
    </div>
  );
}