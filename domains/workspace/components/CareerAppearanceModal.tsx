'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Pin,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { Workspace } from '@/domains/knowledge/types';
import { useKnowledgeStore } from '@/domains/knowledge/store/useKnowledgeStore';
import { CareerHubAspect, useUiStore } from '@/domains/ui/store/useUiStore';
import { compressImageFileToWebpBlob } from '@/domains/knowledge/utils/inlineImageStorage';
import { getKnowledgeRepository } from '@/infrastructure/persistence/repositoryFactory';

const CAREER_ICONS = [
  '🎯',
  '⚖️',
  '📚',
  '🏛️',
  '🏦',
  '📊',
  '🛡️',
  '🧠',
  '💼',
  '🩺',
  '💻',
  '🎓',
];

const CAREER_COLORS = [
  '#6366f1',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
  '#a855f7',
  '#14b8a6',
  '#f97316',
  '#eab308',
  '#2563eb',
];

const ASPECT_CLASS: Record<CareerHubAspect, string> = {
  poster: 'aspect-[2/3]',
  portrait: 'aspect-[3/4]',
  square: 'aspect-square',
  landscape: 'aspect-[16/10]',
};

interface CareerAppearanceModalProps {
  isOpen: boolean;
  mode: 'create' | 'edit';
  workspace: Workspace | null;
  previewAspect: CareerHubAspect;
  onClose: () => void;
}

export function CareerAppearanceModal({
  isOpen,
  mode,
  workspace,
  previewAspect,
  onClose,
}: CareerAppearanceModalProps) {
  const { workspaces, createWorkspace, updateWorkspace, deleteWorkspace } =
    useKnowledgeStore();
  const { addToast, openConfirm } = useUiStore();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('🎯');
  const [color, setColor] = useState('#6366f1');
  const [coverBlobId, setCoverBlobId] = useState<string | null>(null);
  const [pendingBlob, setPendingBlob] = useState<Blob | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [coverFit, setCoverFit] = useState<'cover' | 'contain'>('cover');
  const [coverPosition, setCoverPosition] = useState<'center' | 'top' | 'bottom'>('center');
  const [hideOverlayTitle, setHideOverlayTitle] = useState(false);
  const [isPinned, setIsPinned] = useState(false);
  const [isFavorite, setIsFavorite] = useState(false);
  const [saving, setSaving] = useState(false);

  // Hidrata campos ao abrir
  useEffect(() => {
    if (!isOpen) return;

    if (mode === 'edit' && workspace) {
      setName(workspace.name);
      setDescription(workspace.description ?? '');
      setIcon(workspace.icon || '🎯');
      setColor(workspace.color || '#6366f1');
      setCoverBlobId(workspace.coverBlobId ?? null);
      setCoverFit(workspace.coverFit ?? 'cover');
      setCoverPosition(workspace.coverPosition ?? 'center');
      setHideOverlayTitle(Boolean(workspace.hideOverlayTitle));
      setIsPinned(Boolean(workspace.isPinned));
      setIsFavorite(Boolean(workspace.isFavorite));
    } else {
      setName('');
      setDescription('');
      setIcon('🎯');
      setColor('#6366f1');
      setCoverBlobId(null);
      setCoverFit('cover');
      setCoverPosition('center');
      setHideOverlayTitle(false);
      setIsPinned(false);
      setIsFavorite(false);
    }
    setPendingBlob(null);
    setPreviewUrl(null);
  }, [isOpen, mode, workspace]);

  // Carrega preview da capa salva ou da nova imagem selecionada
  useEffect(() => {
    if (!isOpen) return;

    let revokedUrl: string | null = null;
    let active = true;

    if (pendingBlob) {
      const url = URL.createObjectURL(pendingBlob);
      revokedUrl = url;
      setPreviewUrl(url);
      return () => {
        if (revokedUrl) URL.revokeObjectURL(revokedUrl);
      };
    }

    if (!coverBlobId) {
      setPreviewUrl(null);
      return;
    }

    getKnowledgeRepository()
      .getBlob(coverBlobId)
      .then((blob) => {
        if (!active || !blob) return;
        const url = URL.createObjectURL(blob);
        revokedUrl = url;
        setPreviewUrl(url);
      });

    return () => {
      active = false;
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [isOpen, pendingBlob, coverBlobId]);

  // Atalho Esc e colagem de imagem (Ctrl+V) direto no modal
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (!file) continue;
          e.preventDefault();
          const webp = await compressImageFileToWebpBlob(file, 1200, 0.86);
          setPendingBlob(webp);
          addToast({ message: 'Imagem colada na capa!', variant: 'success' }, 2000);
          return;
        }
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('paste', onPaste);
    };
  }, [isOpen, onClose, addToast]);

  if (!isOpen) return null;

  const handleSelectCoverFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const webp = await compressImageFileToWebpBlob(file, 1200, 0.86);
    setPendingBlob(webp);
  };

  const handleRemoveCover = () => {
    setPendingBlob(null);
    setCoverBlobId(null);
    setPreviewUrl(null);
    setHideOverlayTitle(false);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName || saving) return;

    setSaving(true);
    try {
      let finalBlobId = coverBlobId;
      if (pendingBlob) {
        finalBlobId = `ws-cover-${crypto.randomUUID()}`;
        await getKnowledgeRepository().saveBlob(finalBlobId, pendingBlob);
      }

      if (mode === 'create') {
        await createWorkspace(cleanName, icon, color, description, {
          coverBlobId: finalBlobId,
          coverFit,
          coverPosition,
          hideOverlayTitle: finalBlobId ? hideOverlayTitle : false,
          isPinned,
          isFavorite,
          autoSelect: false,
        });
        addToast({ message: `Carreira "${cleanName}" criada`, variant: 'success' });
      } else if (workspace) {
        await updateWorkspace(workspace.id, {
          name: cleanName,
          description,
          icon,
          color,
          coverBlobId: finalBlobId,
          coverFit,
          coverPosition,
          hideOverlayTitle: finalBlobId ? hideOverlayTitle : false,
          isPinned,
          isFavorite,
        });
        addToast({ message: `"${cleanName}" atualizada`, variant: 'success' });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = () => {
    if (!workspace || workspaces.length <= 1) return;
    openConfirm({
      title: `Excluir "${workspace.name}"?`,
      description:
        'Esta carreira será removida da vitrine inicial. Recomendamos exportar um Backup antes se quiser guardar uma cópia.',
      confirmLabel: 'Excluir carreira',
      variant: 'danger',
      onConfirm: async () => {
        const ok = await deleteWorkspace(workspace.id);
        if (ok) {
          addToast({ message: `"${workspace.name}" removida` });
          onClose();
        }
      },
    });
  };

  const posClass =
    coverPosition === 'top'
      ? 'object-top'
      : coverPosition === 'bottom'
      ? 'object-bottom'
      : 'object-center';

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[150] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-[#161920] shadow-2xl"
      >
        {/* Cabeçalho */}
        <div className="flex items-center justify-between border-b border-zinc-800/80 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-400">
              <ImageIcon className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-zinc-100">
                {mode === 'create' ? 'Nova Carreira / Módulo' : 'Personalizar Carreira'}
              </h3>
              <p className="text-[11px] text-zinc-400">
                Capa (upload ou Ctrl+V), cor, ícone, fixação e favorito
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Corpo */}
        <form
          onSubmit={handleSave}
          className="grid min-h-0 flex-1 grid-cols-1 gap-5 overflow-y-auto p-5 md:grid-cols-[200px_1fr]"
        >
          {/* Coluna Esquerda: Preview ao vivo do Card */}
          <div className="flex flex-col items-center gap-3">
            <div
              style={{
                background: previewUrl
                  ? '#0F1115'
                  : `radial-gradient(circle at 25% 15%, ${color}55 0%, ${color}22 45%, #12151B 100%)`,
                borderColor: `${color}66`,
              }}
              className={`relative w-full max-w-[200px] overflow-hidden rounded-2xl border shadow-xl ${ASPECT_CLASS[previewAspect]}`}
            >
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="Prévia da capa"
                  className={`h-full w-full ${
                    coverFit === 'contain' ? 'object-contain p-1' : 'object-cover'
                  } ${posClass}`}
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center p-4 text-center">
                  <span className="text-4xl drop-shadow">{icon || '🎯'}</span>
                  <p className="mt-3 line-clamp-2 text-sm font-bold text-zinc-100">
                    {name.trim() || 'Nome da Carreira'}
                  </p>
                  {description.trim() && (
                    <p className="mt-1 line-clamp-2 text-[10.5px] text-zinc-300/80">
                      {description.trim()}
                    </p>
                  )}
                </div>
              )}

              {/* Badges de Pin / Favorito no preview */}
              {isPinned && (
                <span className="absolute left-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-indigo-600/90 text-white shadow">
                  <Pin className="h-3.5 w-3.5" />
                </span>
              )}
              <span
                className={`absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full backdrop-blur-md ${
                  isFavorite
                    ? 'bg-amber-400/90 text-zinc-950'
                    : 'bg-black/45 text-white/85'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${isFavorite ? 'fill-current' : ''}`} />
              </span>

              {previewUrl && !hideOverlayTitle && (
                <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3 pb-3 pt-8">
                  <p className="truncate text-xs font-bold text-white">
                    {name.trim() || 'Nome da Carreira'}
                  </p>
                  {description.trim() && (
                    <p className="truncate text-[10px] text-zinc-300/90">{description.trim()}</p>
                  )}
                </div>
              )}
            </div>

            <div className="flex w-full max-w-[200px] flex-col gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-indigo-500/50 bg-indigo-600/15 px-3 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-600 hover:text-white"
              >
                <Upload className="h-3.5 w-3.5" />
                {previewUrl ? 'Trocar Capa' : 'Enviar Imagem'}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleSelectCoverFile}
              />
              {previewUrl && (
                <button
                  type="button"
                  onClick={handleRemoveCover}
                  className="rounded-xl border border-zinc-800 bg-[#0F1115] px-3 py-1.5 text-[11px] font-medium text-zinc-400 transition hover:border-rose-500/40 hover:text-rose-300"
                >
                  Remover capa
                </button>
              )}
              <p className="text-center text-[10px] text-zinc-500">
                Dica: também pode colar com Ctrl+V
              </p>
            </div>
          </div>

          {/* Coluna Direita: Campos e Opções */}
          <div className="flex flex-col gap-3.5">
            <div className="space-y-2">
              <label className="block text-[11px] font-medium text-zinc-400">
                Nome da Carreira / Módulo
              </label>
              <input
                autoFocus
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: INSS Técnico, IBGE, Banco do Brasil, MBA..."
                className="w-full rounded-xl border border-zinc-800 bg-[#0F1115] px-3 py-2 text-xs font-medium text-zinc-100 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
              />
              <input
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Subtítulo / observação opcional (ex: Edital 2026)"
                className="w-full rounded-xl border border-zinc-800 bg-[#0F1115] px-3 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            {/* Opções extras quando há capa */}
            {previewUrl && (
              <div className="space-y-2 rounded-xl border border-zinc-800/90 bg-[#12151B] p-3">
                <span className="block text-[10.5px] font-semibold uppercase tracking-wider text-zinc-400">
                  Ajuste da Capa
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex rounded-lg border border-zinc-800 bg-[#0F1115] p-0.5 text-[11px]">
                    {(
                      [
                        { id: 'cover', label: 'Preencher' },
                        { id: 'contain', label: 'Inteira' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCoverFit(opt.id)}
                        className={`rounded-md px-2 py-1 font-medium transition ${
                          coverFit === opt.id
                            ? 'bg-indigo-600 text-white'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {coverFit === 'cover' && (
                    <div className="flex rounded-lg border border-zinc-800 bg-[#0F1115] p-0.5 text-[11px]">
                      {(
                        [
                          { id: 'top', label: 'Topo' },
                          { id: 'center', label: 'Centro' },
                          { id: 'bottom', label: 'Base' },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setCoverPosition(opt.id)}
                          className={`rounded-md px-2 py-1 font-medium transition ${
                            coverPosition === opt.id
                              ? 'bg-indigo-600 text-white'
                              : 'text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setHideOverlayTitle((v) => !v)}
                  className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition ${
                    hideOverlayTitle
                      ? 'border-indigo-500/50 bg-indigo-500/15 text-indigo-200'
                      : 'border-zinc-800 bg-[#0F1115] text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  {hideOverlayTitle ? (
                    <EyeOff className="h-3.5 w-3.5 text-indigo-300" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 text-zinc-400" />
                  )}
                  {hideOverlayTitle
                    ? 'Texto sobre a capa oculto (arte limpa)'
                    : 'Ocultar texto sobre a capa (para artes que já têm título)'}
                </button>
              </div>
            )}

            {/* Fixar & Favoritar */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setIsPinned((v) => !v)}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                  isPinned
                    ? 'border-indigo-500/50 bg-indigo-600/20 text-indigo-200'
                    : 'border-zinc-800 bg-[#0F1115] text-zinc-300 hover:border-zinc-700'
                }`}
              >
                <Pin className="h-3.5 w-3.5" />
                {isPinned ? 'Fixada em primeiro' : 'Fixar em primeiro'}
              </button>

              <button
                type="button"
                onClick={() => setIsFavorite((v) => !v)}
                className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition ${
                  isFavorite
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-200'
                    : 'border-zinc-800 bg-[#0F1115] text-zinc-300 hover:border-zinc-700'
                }`}
              >
                <Star className={`h-3.5 w-3.5 ${isFavorite ? 'fill-amber-400 text-amber-400' : ''}`} />
                {isFavorite ? 'Favoritada' : 'Favoritar'}
              </button>
            </div>

            {/* Ícone */}
            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-zinc-400">Ícone</span>
              <div className="flex flex-wrap gap-1.5">
                {CAREER_ICONS.map((ic) => (
                  <button
                    key={ic}
                    type="button"
                    onClick={() => setIcon(ic)}
                    className={`flex h-8 w-8 items-center justify-center rounded-xl border text-sm transition ${
                      icon === ic
                        ? 'border-indigo-500 bg-indigo-600/20'
                        : 'border-zinc-800 bg-[#0F1115] hover:border-zinc-700'
                    }`}
                  >
                    {ic}
                  </button>
                ))}
              </div>
            </div>

            {/* Cor */}
            <div className="space-y-1.5">
              <span className="block text-[11px] font-medium text-zinc-400">Cor de destaque</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {CAREER_COLORS.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setColor(hex)}
                    className={`h-5 w-5 rounded-full border-2 transition hover:scale-110 ${
                      color === hex ? 'scale-110 border-white' : 'border-transparent'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <label
                  className="ml-1 flex h-6 cursor-pointer items-center gap-1 rounded-lg border border-zinc-800 bg-[#0F1115] px-2 text-[10.5px] text-zinc-300 hover:border-zinc-700"
                  title="Escolher cor RGB personalizada"
                >
                  <span>RGB</span>
                  <input
                    type="color"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    className="h-3.5 w-3.5 cursor-pointer border-0 bg-transparent p-0"
                  />
                </label>
              </div>
            </div>

            {/* Rodapé de ações */}
            <div className="mt-auto flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-3.5">
              {mode === 'edit' && workspace && workspaces.length > 1 ? (
                <button
                  type="button"
                  onClick={handleDelete}
                  className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-300 transition hover:bg-rose-500 hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Excluir
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-zinc-800 bg-[#0F1115] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:text-white"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={!name.trim() || saving}
                  className="flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-500 disabled:opacity-45"
                >
                  <Check className="h-3.5 w-3.5" />
                  {saving ? 'Salvando...' : mode === 'create' ? 'Criar Carreira' : 'Salvar'}
                </button>
              </div>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}