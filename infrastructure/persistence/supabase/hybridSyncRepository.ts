import type { Table } from 'dexie';
import { db } from '../dexie/db';
import { DexieKnowledgeRepository } from '../dexie/dexieKnowledgeRepository';
import { IKnowledgeRepository, SearchFilters } from '../interfaces';
import {
  KC_MEDIA_BUCKET,
  getSupabaseClient,
  isSupabaseConfigured,
} from './supabaseClient';
import {
  CanvasConnection,
  CanvasNodePosition,
  CanvasStroke,
  FullKnowledgeCard,
  HierarchyNode,
  KnowledgeCardContent,
  KnowledgeCardMeta,
  ReviewLog,
  StudyNotebook,
  StudySession,
  SyncableEntity,
  Workspace,
} from '@/domains/knowledge/types';
import {
  registerManualSyncRunner,
  useSyncStore,
} from '@/domains/sync/store/useSyncStore';

const SYNCABLE_IMAGE_MIMES = new Set([
  'image/webp',
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/svg+xml',
]);
const MAX_CLOUD_MEDIA_BYTES = 10 * 1024 * 1024; // 10 MB (mesmo limite do bucket kc-media)
const UPSERT_CHUNK_SIZE = 100;
const PUSH_DEBOUNCE_MS = 1500;

interface RemoteRow<T> {
  user_id: string;
  id: string;
  updated_at: number;
  deleted_at: number | null;
  version: number;
  data: T;
  workspace_id?: string;
  card_id?: string;
}

interface SyncedUserSettings {
  theme?: 'dark' | 'paper' | null;
  preferencesRaw?: string | null;
  recentColorsRaw?: string | null;
}

type RemoteAppliedListener = (options: { settingsChanged: boolean }) => void;

function isCloudEligibleBlob(blob: Blob): boolean {
  if (!blob || blob.size === 0 || blob.size > MAX_CLOUD_MEDIA_BYTES) return false;
  return SYNCABLE_IMAGE_MIMES.has(blob.type);
}

function lastSyncKey(userId: string) {
  return `kc_last_sync_at_${userId}`;
}

function lastContentPushKey(userId: string) {
  return `kc_last_sync_content_${userId}`;
}

function uploadedBlobsKey(userId: string) {
  return `kc_last_sync_blobs_${userId}`;
}

function lastSettingsSyncKey(userId: string) {
  return `kc_last_sync_settings_${userId}`;
}

function readUploadedBlobSet(userId: string): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = localStorage.getItem(uploadedBlobsKey(userId));
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeUploadedBlobSet(userId: string, ids: Set<string>) {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(uploadedBlobsKey(userId), JSON.stringify(Array.from(ids)));
  } catch {
    // ignora quota cheia
  }
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export class HybridSyncRepository implements IKnowledgeRepository {
  private readonly local: DexieKnowledgeRepository;
  private pushTimer: ReturnType<typeof setTimeout> | null = null;
  private syncInFlight: Promise<void> | null = null;
  private needsResync = false;
  private dirtyContentIds = new Set<string>();
  private inFlightBlobDownloads = new Map<string, Promise<Blob | null>>();
  private listeners = new Set<RemoteAppliedListener>();

  constructor(local = new DexieKnowledgeRepository()) {
    this.local = local;
    registerManualSyncRunner(() => this.syncNow());
  }

  public onRemoteDataApplied(listener: RemoteAppliedListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emitRemoteApplied(settingsChanged: boolean) {
    for (const listener of this.listeners) {
      try {
        listener({ settingsChanged });
      } catch {
        // protege o loop de sync contra erros de UI
      }
    }
  }

  private schedulePush() {
    if (typeof window === 'undefined' || !isSupabaseConfigured()) return;
    if (!useSyncStore.getState().user) return;

    if (this.pushTimer) clearTimeout(this.pushTimer);
    this.pushTimer = setTimeout(() => {
      this.pushTimer = null;
      void this.syncNow();
    }, PUSH_DEBOUNCE_MS);
  }

  // ==========================================================================
  // LEITURAS E ESCRITAS OFFLINE-FIRST (DEXIE = FONTE PRIMÁRIA 0ms)
  // ==========================================================================

  async listWorkspaces(): Promise<Workspace[]> {
    return this.local.listWorkspaces();
  }

  async saveWorkspace(workspace: Workspace): Promise<void> {
    await this.local.saveWorkspace({ ...workspace, syncStatus: 'pending_push' });
    this.schedulePush();
  }

  async deleteWorkspace(id: string): Promise<void> {
    await this.local.deleteWorkspace(id);
    this.schedulePush();
  }

  async listNotebooks(): Promise<StudyNotebook[]> {
    return this.local.listNotebooks();
  }

  async saveNotebook(notebook: StudyNotebook): Promise<void> {
    await this.local.saveNotebook({ ...notebook, syncStatus: 'pending_push' });
    this.schedulePush();
  }

  async deleteNotebook(id: string): Promise<void> {
    await this.local.deleteNotebook(id);
    this.schedulePush();
  }

  async listHierarchy(workspaceId: string): Promise<HierarchyNode[]> {
    return this.local.listHierarchy(workspaceId);
  }

  async saveHierarchyNode(node: HierarchyNode): Promise<void> {
    await this.local.saveHierarchyNode({ ...node, syncStatus: 'pending_push' });
    this.schedulePush();
  }

  async deleteHierarchyNode(id: string): Promise<void> {
    await this.local.deleteHierarchyNode(id);
    this.schedulePush();
  }

  async listCardMetasByWorkspace(workspaceId: string): Promise<KnowledgeCardMeta[]> {
    return this.local.listCardMetasByWorkspace(workspaceId);
  }

  async listCardMetasByHierarchy(filter: {
    disciplineId?: string;
    subjectId?: string;
    subsubjectId?: string;
    topicId?: string;
  }): Promise<KnowledgeCardMeta[]> {
    return this.local.listCardMetasByHierarchy(filter);
  }

  async getFullCard(cardId: string): Promise<FullKnowledgeCard | null> {
    return this.local.getFullCard(cardId);
  }

  async saveCard(meta: KnowledgeCardMeta, content?: KnowledgeCardContent): Promise<void> {
    const markedMeta: KnowledgeCardMeta = { ...meta, syncStatus: 'pending_push' };
    await this.local.saveCard(markedMeta, content);
    if (content) {
      this.dirtyContentIds.add(content.cardId);
    }
    this.schedulePush();
  }

  async softDeleteCard(cardId: string): Promise<void> {
    const now = Date.now();
    await this.local.softDeleteCard(cardId);
    const linkedNodes = await db.canvasNodes.where('cardId').equals(cardId).toArray();
    if (linkedNodes.length > 0) {
      await db.canvasNodes.bulkPut(
        linkedNodes.map((n) => ({
          ...n,
          deletedAt: n.deletedAt ?? now,
          updatedAt: now,
          syncStatus: 'pending_push' as const,
        }))
      );
    }
    this.schedulePush();
  }

  async listCanvasNodes(workspaceId: string): Promise<CanvasNodePosition[]> {
    return this.local.listCanvasNodes(workspaceId);
  }

  async upsertCanvasNodes(nodes: CanvasNodePosition[]): Promise<void> {
    const marked = nodes.map((n) => ({ ...n, syncStatus: 'pending_push' as const }));
    await this.local.upsertCanvasNodes(marked);
    this.schedulePush();
  }

  async deleteCanvasNode(nodeId: string): Promise<void> {
    await db.canvasNodes.update(nodeId, {
      deletedAt: Date.now(),
      updatedAt: Date.now(),
      syncStatus: 'pending_push',
    });
    this.schedulePush();
  }

  async listCanvasConnections(workspaceId: string): Promise<CanvasConnection[]> {
    return this.local.listCanvasConnections(workspaceId);
  }

  async saveCanvasConnection(edge: CanvasConnection): Promise<void> {
    await this.local.saveCanvasConnection({ ...edge, syncStatus: 'pending_push' });
    this.schedulePush();
  }

  async deleteCanvasConnection(edgeId: string): Promise<void> {
    await db.canvasConnections.update(edgeId, {
      deletedAt: Date.now(),
      updatedAt: Date.now(),
      syncStatus: 'pending_push',
    });
    this.schedulePush();
  }

  async saveBlob(id: string, blob: Blob): Promise<void> {
    await this.local.saveBlob(id, blob);
    if (isCloudEligibleBlob(blob)) {
      this.schedulePush();
    }
  }

  async getBlob(id: string): Promise<Blob | null> {
    const localBlob = await this.local.getBlob(id);
    if (localBlob) return localBlob;

    // Fallback sob demanda no bucket kc-media (baixa 1 única vez e guarda no Dexie)
    const client = getSupabaseClient();
    const userId = useSyncStore.getState().user?.id;
    if (!client || !userId || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      return null;
    }

    const existingReq = this.inFlightBlobDownloads.get(id);
    if (existingReq) return existingReq;

    const downloadPromise = client.storage
      .from(KC_MEDIA_BUCKET)
      .download(`${userId}/${id}`)
      .then(async ({ data, error }) => {
        if (error || !data) return null;
        await this.local.saveBlob(id, data);
        const uploaded = readUploadedBlobSet(userId);
        uploaded.add(id);
        writeUploadedBlobSet(userId, uploaded);
        return data;
      })
      .catch(() => null)
      .finally(() => {
        this.inFlightBlobDownloads.delete(id);
      });

    this.inFlightBlobDownloads.set(id, downloadPromise);
    return downloadPromise;
  }

  async searchCards(filters: SearchFilters): Promise<KnowledgeCardMeta[]> {
    return this.local.searchCards(filters);
  }

  async logReview(log: ReviewLog): Promise<void> {
    await this.local.logReview({ ...log, syncStatus: 'pending_push' });
    await db.cardsMeta.update(log.cardId, { syncStatus: 'pending_push' });
    this.schedulePush();
  }

  async listReviewLogs(cardId?: string, limit = 50): Promise<ReviewLog[]> {
    return this.local.listReviewLogs(cardId, limit);
  }

  async logStudySession(session: StudySession): Promise<void> {
    await this.local.logStudySession({ ...session, syncStatus: 'pending_push' });
    this.schedulePush();
  }

  async listStudySessions(limit = 500): Promise<StudySession[]> {
    return this.local.listStudySessions(limit);
  }

  async listCanvasStrokes(workspaceId: string): Promise<CanvasStroke[]> {
    return this.local.listCanvasStrokes(workspaceId);
  }

  async saveCanvasStroke(stroke: CanvasStroke): Promise<void> {
    await this.local.saveCanvasStroke({ ...stroke, syncStatus: 'pending_push' });
    this.schedulePush();
  }

  async deleteCanvasStroke(strokeId: string): Promise<void> {
    await this.local.deleteCanvasStroke(strokeId);
    this.schedulePush();
  }

  async clearWorkspaceStrokes(workspaceId: string): Promise<void> {
    await this.local.clearWorkspaceStrokes(workspaceId);
    this.schedulePush();
  }

  // ==========================================================================
  // MOTOR DE SINCRONIZAÇÃO BIDIRECIONAL (PULL INCREMENTAL -> PUSH EM LOTE)
  // ==========================================================================

  public async syncNow(): Promise<void> {
    if (typeof window === 'undefined' || !isSupabaseConfigured()) return;

    if (this.syncInFlight) {
      this.needsResync = true;
      return this.syncInFlight;
    }

    this.syncInFlight = this.executeSyncCycle().finally(() => {
      this.syncInFlight = null;
      if (this.needsResync) {
        this.needsResync = false;
        void this.syncNow();
      }
    });

    return this.syncInFlight;
  }

  private async executeSyncCycle(): Promise<void> {
    const store = useSyncStore.getState();
    const client = getSupabaseClient();
    if (!client) {
      store.setStatus('local');
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      store.setStatus('offline');
      await this.refreshPendingCounter();
      return;
    }

    const { data: sessionData } = await client.auth.getSession();
    const sessionUser = sessionData.session?.user;
    if (!sessionUser) {
      store.setUser(null);
      store.setStatus('local');
      return;
    }

    if (store.user?.id !== sessionUser.id) {
      store.setUser({ id: sessionUser.id, email: sessionUser.email ?? '' });
    }

    const userId = sessionUser.id;
    store.setStatus('syncing', null);

    try {
      // 1. PULL INCREMENTAL (antes do push para evitar subir placeholder de dispositivo novo)
      const { remoteChanged, pulledWorkspacesCount } = await this.pullAllTables(userId);

      // Se puxou áreas reais da nuvem, remove eventual "Meus Estudos" vazio recém-criado localmente
      if (pulledWorkspacesCount > 0) {
        await this.cleanupEmptyPlaceholderWorkspace();
      }

      // 2. PUSH EM LOTE (somente registros locais com syncStatus !== 'synced')
      await this.pushAllTables(userId);

      // 3. SINCRONIZAÇÃO DE MÍDIAS LEVES (apenas imagens/SVGs <= 10MB; PDFs/áudios ficam locais)
      await this.pushPendingMediaBlobs(userId);

      // 4. PREFERÊNCIAS VISUAIS E CORES RECENTES RGB
      const settingsChanged = await this.syncUserSettings(userId);

      await this.refreshPendingCounter();
      const now = Date.now();
      store.setLastSyncedAt(now);
      store.setStatus('synced', null);

      if (remoteChanged || settingsChanged) {
        this.emitRemoteApplied(settingsChanged);
      }
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Falha temporária ao sincronizar com o Supabase.';
      store.setStatus('error', message);
      await this.refreshPendingCounter();
    }
  }

  private async cleanupEmptyPlaceholderWorkspace(): Promise<void> {
    const allWs = await db.workspaces.filter((w) => w.deletedAt === null).toArray();
    if (allWs.length <= 1) return;

    const candidates = allWs.filter(
      (w) => w.name === 'Meus Estudos' && w.syncStatus !== 'synced' && w.version === 1
    );
    if (candidates.length === 0) return;

    for (const placeholder of candidates) {
      const [hCount, cCount, nCount] = await Promise.all([
        db.hierarchy.where('workspaceId').equals(placeholder.id).count(),
        db.cardsMeta.where('workspaceId').equals(placeholder.id).count(),
        db.canvasNodes.where('workspaceId').equals(placeholder.id).count(),
      ]);
      if (hCount === 0 && cCount === 0 && nCount === 0) {
        await db.workspaces.delete(placeholder.id);
      }
    }
  }

  private async pullEntityTable<T extends SyncableEntity>(
    tableName: string,
    dexieTable: Table<T, string>,
    userId: string,
    since: number
  ): Promise<{ changed: boolean; count: number; maxUpdatedAt: number }> {
    const client = getSupabaseClient()!;
    const { data, error } = await client
      .from(tableName)
      .select('id, updated_at, deleted_at, version, data')
      .eq('user_id', userId)
      .gt('updated_at', since)
      .order('updated_at', { ascending: true });

    if (error) throw new Error(`[Pull ${tableName}] ${error.message}`);
    const rows = (data ?? []) as Array<RemoteRow<T>>;
    if (rows.length === 0) return { changed: false, count: 0, maxUpdatedAt: since };

    let maxUpdatedAt = since;
    const toPut: T[] = [];

    for (const row of rows) {
      const remoteUpdated = Number(row.updated_at) || 0;
      if (remoteUpdated > maxUpdatedAt) maxUpdatedAt = remoteUpdated;

      const localItem = await dexieTable.get(row.id);
      const localHasPending = Boolean(localItem && localItem.syncStatus !== 'synced');

      if (!localItem || !localHasPending || remoteUpdated >= localItem.updatedAt) {
        const merged: T = {
          ...(row.data as T),
          id: row.id,
          updatedAt: remoteUpdated,
          deletedAt: row.deleted_at === null ? null : Number(row.deleted_at),
          version: Number(row.version) || 1,
          syncStatus: 'synced',
        };
        toPut.push(merged);
      }
    }

    if (toPut.length > 0) {
      await dexieTable.bulkPut(toPut);
    }

    return { changed: toPut.length > 0, count: toPut.length, maxUpdatedAt };
  }

  private async pullCardContents(
    userId: string,
    since: number
  ): Promise<{ changed: boolean; maxUpdatedAt: number }> {
    const client = getSupabaseClient()!;
    const { data, error } = await client
      .from('kc_card_contents')
      .select('id, updated_at, data')
      .eq('user_id', userId)
      .gt('updated_at', since)
      .order('updated_at', { ascending: true });

    if (error) throw new Error(`[Pull kc_card_contents] ${error.message}`);
    const rows = (data ?? []) as Array<{
      id: string;
      updated_at: number;
      data: KnowledgeCardContent;
    }>;
    if (rows.length === 0) return { changed: false, maxUpdatedAt: since };

    let maxUpdatedAt = since;
    const toPut: KnowledgeCardContent[] = [];

    for (const row of rows) {
      const remoteUpdated = Number(row.updated_at) || 0;
      if (remoteUpdated > maxUpdatedAt) maxUpdatedAt = remoteUpdated;

      const localContent = await db.cardContents.get(row.id);
      if (!localContent || remoteUpdated >= localContent.updatedAt) {
        toPut.push({
          ...row.data,
          cardId: row.id,
          updatedAt: remoteUpdated,
        });
      }
    }

    if (toPut.length > 0) {
      await db.cardContents.bulkPut(toPut);
    }

    return { changed: toPut.length > 0, maxUpdatedAt };
  }

  private async pullAllTables(
    userId: string
  ): Promise<{ remoteChanged: boolean; pulledWorkspacesCount: number }> {
    const rawSince = localStorage.getItem(lastSyncKey(userId));
    const since = rawSince && Number.isFinite(Number(rawSince)) ? Number(rawSince) : 0;

    const [ws, hier, cards, contents, nodes, conns, strokes, notebooks, reviews, sessions] =
      await Promise.all([
        this.pullEntityTable('kc_workspaces', db.workspaces, userId, since),
        this.pullEntityTable('kc_hierarchy', db.hierarchy, userId, since),
        this.pullEntityTable('kc_cards_meta', db.cardsMeta, userId, since),
        this.pullCardContents(userId, since),
        this.pullEntityTable('kc_canvas_nodes', db.canvasNodes, userId, since),
        this.pullEntityTable('kc_canvas_connections', db.canvasConnections, userId, since),
        this.pullEntityTable('kc_canvas_strokes', db.canvasStrokes, userId, since),
        this.pullEntityTable('kc_notebooks', db.notebooks, userId, since),
        this.pullEntityTable('kc_review_logs', db.reviewLogs, userId, since),
        this.pullEntityTable('kc_study_sessions', db.studySessions, userId, since),
      ]);

    const maxTs = Math.max(
      since,
      ws.maxUpdatedAt,
      hier.maxUpdatedAt,
      cards.maxUpdatedAt,
      contents.maxUpdatedAt,
      nodes.maxUpdatedAt,
      conns.maxUpdatedAt,
      strokes.maxUpdatedAt,
      notebooks.maxUpdatedAt,
      reviews.maxUpdatedAt,
      sessions.maxUpdatedAt
    );

    if (maxTs > since) {
      localStorage.setItem(lastSyncKey(userId), String(maxTs));
    }

    const remoteChanged =
      ws.changed ||
      hier.changed ||
      cards.changed ||
      contents.changed ||
      nodes.changed ||
      conns.changed ||
      strokes.changed ||
      notebooks.changed ||
      reviews.changed ||
      sessions.changed;

    return { remoteChanged, pulledWorkspacesCount: ws.count };
  }

  private async pushEntityTable<T extends SyncableEntity>(
    tableName: string,
    dexieTable: Table<T, string>,
    userId: string,
    extraColumns?: (item: T) => Record<string, unknown>
  ): Promise<void> {
    const pending = await dexieTable.filter((item) => item.syncStatus !== 'synced').toArray();
    if (pending.length === 0) return;

    const client = getSupabaseClient()!;
    const rows = pending.map((item) => {
      const cleanItem: T = { ...item, syncStatus: 'synced' };
      return {
        user_id: userId,
        id: item.id,
        updated_at: item.updatedAt,
        deleted_at: item.deletedAt,
        version: item.version ?? 1,
        ...(extraColumns ? extraColumns(item) : {}),
        data: cleanItem,
      };
    });

    for (const batch of chunkArray(rows, UPSERT_CHUNK_SIZE)) {
      const { error } = await client.from(tableName).upsert(batch, {
        onConflict: 'user_id,id',
      });
      if (error) throw new Error(`[Push ${tableName}] ${error.message}`);
    }

    // Marca como sincronizado somente se o registro não sofreu nova edição durante o upload
    const toMark: T[] = [];
    for (const pushed of pending) {
      const current = await dexieTable.get(pushed.id);
      if (current && current.updatedAt === pushed.updatedAt) {
        toMark.push({ ...current, syncStatus: 'synced' });
      }
    }
    if (toMark.length > 0) {
      await dexieTable.bulkPut(toMark);
    }
  }

  private async pushCardContents(userId: string, pendingCardIds: Set<string>): Promise<void> {
    const rawLast = localStorage.getItem(lastContentPushKey(userId));
    const lastPushAt = rawLast && Number.isFinite(Number(rawLast)) ? Number(rawLast) : 0;

    const recentContents = await db.cardContents
      .where('updatedAt')
      .above(lastPushAt)
      .toArray();

    const byId = new Map<string, KnowledgeCardContent>();
    for (const c of recentContents) byId.set(c.cardId, c);

    const extraIds = new Set<string>([...pendingCardIds, ...this.dirtyContentIds]);
    for (const cid of extraIds) {
      if (byId.has(cid)) continue;
      const loaded = await db.cardContents.get(cid);
      if (loaded) byId.set(loaded.cardId, loaded);
    }

    const toPush = Array.from(byId.values());
    if (toPush.length === 0) return;

    const client = getSupabaseClient()!;
    const rows = toPush.map((c) => ({
      user_id: userId,
      id: c.cardId,
      updated_at: c.updatedAt,
      deleted_at: null,
      version: 1,
      data: c,
    }));

    for (const batch of chunkArray(rows, UPSERT_CHUNK_SIZE)) {
      const { error } = await client.from('kc_card_contents').upsert(batch, {
        onConflict: 'user_id,id',
      });
      if (error) throw new Error(`[Push kc_card_contents] ${error.message}`);
    }

    let maxContentTs = lastPushAt;
    for (const c of toPush) {
      if (c.updatedAt > maxContentTs) maxContentTs = c.updatedAt;
      this.dirtyContentIds.delete(c.cardId);
    }
    localStorage.setItem(lastContentPushKey(userId), String(maxContentTs));
  }

  private async pushAllTables(userId: string): Promise<void> {
    const pendingCardMetas = await db.cardsMeta
      .filter((c) => c.syncStatus !== 'synced')
      .toArray();
    const pendingCardIds = new Set(pendingCardMetas.map((c) => c.id));

    await Promise.all([
      this.pushEntityTable('kc_workspaces', db.workspaces, userId),
      this.pushEntityTable('kc_notebooks', db.notebooks, userId),
      this.pushEntityTable('kc_hierarchy', db.hierarchy, userId, (h) => ({
        workspace_id: h.workspaceId,
      })),
      this.pushEntityTable('kc_cards_meta', db.cardsMeta, userId, (c) => ({
        workspace_id: c.workspaceId,
      })),
      this.pushCardContents(userId, pendingCardIds),
      this.pushEntityTable('kc_canvas_nodes', db.canvasNodes, userId, (n) => ({
        workspace_id: n.workspaceId,
      })),
      this.pushEntityTable('kc_canvas_connections', db.canvasConnections, userId, (e) => ({
        workspace_id: e.workspaceId,
      })),
      this.pushEntityTable('kc_canvas_strokes', db.canvasStrokes, userId, (s) => ({
        workspace_id: s.workspaceId,
      })),
      this.pushEntityTable('kc_review_logs', db.reviewLogs, userId, (r) => ({
        card_id: r.cardId,
      })),
      this.pushEntityTable('kc_study_sessions', db.studySessions, userId, (s) => ({
        workspace_id: s.workspaceId,
      })),
    ]);
  }

  private async pushPendingMediaBlobs(userId: string): Promise<void> {
    const client = getSupabaseClient()!;
    const uploaded = readUploadedBlobSet(userId);
    const allBlobs = await db.blobs.toArray();

    let changed = false;
    for (const item of allBlobs) {
      if (uploaded.has(item.id)) continue;
      // PDFs, áudios e arquivos grandes permanecem 100% locais
      if (!isCloudEligibleBlob(item.blob)) continue;

      const { error } = await client.storage
        .from(KC_MEDIA_BUCKET)
        .upload(`${userId}/${item.id}`, item.blob, {
          contentType: item.blob.type,
          upsert: true,
        });

      if (!error) {
        uploaded.add(item.id);
        changed = true;
      }
    }

    if (changed) {
      writeUploadedBlobSet(userId, uploaded);
    }
  }

  private async syncUserSettings(userId: string): Promise<boolean> {
    const client = getSupabaseClient()!;
    const localSnapshot: SyncedUserSettings = {
      theme: (localStorage.getItem('kc_theme') as 'dark' | 'paper' | null) ?? null,
      preferencesRaw: localStorage.getItem('kc_preferences_v1'),
      recentColorsRaw: localStorage.getItem('kc_recent_colors_v1'),
    };
    const localSignature = JSON.stringify(localSnapshot);
    const lastSigKey = `${lastSettingsSyncKey(userId)}_sig`;
    const lastSyncedSig = localStorage.getItem(lastSigKey);

    const { data, error } = await client
      .from('kc_user_settings')
      .select('updated_at, data')
      .eq('user_id', userId)
      .maybeSingle();

    if (error) return false;

    const remoteData = (data?.data as SyncedUserSettings | undefined) ?? null;
    const remoteSig = remoteData ? JSON.stringify(remoteData) : null;

    // Se o local não mudou desde o último sync e a nuvem tem novidades, aplica da nuvem
    if (remoteData && remoteSig !== localSignature && (lastSyncedSig === null || lastSyncedSig === localSignature)) {
      if (remoteData.theme === 'dark' || remoteData.theme === 'paper') {
        localStorage.setItem('kc_theme', remoteData.theme);
      }
      if (typeof remoteData.preferencesRaw === 'string') {
        localStorage.setItem('kc_preferences_v1', remoteData.preferencesRaw);
      }
      if (typeof remoteData.recentColorsRaw === 'string') {
        localStorage.setItem('kc_recent_colors_v1', remoteData.recentColorsRaw);
        window.dispatchEvent(new CustomEvent('kc-recent-colors-updated'));
      }
      localStorage.setItem(lastSigKey, remoteSig!);
      return true;
    }

    // Se o local mudou (ou ainda não existe na nuvem), envia para a nuvem
    if (localSignature !== remoteSig) {
      const { error: upErr } = await client.from('kc_user_settings').upsert(
        {
          user_id: userId,
          updated_at: Date.now(),
          data: localSnapshot,
        },
        { onConflict: 'user_id' }
      );
      if (!upErr) {
        localStorage.setItem(lastSigKey, localSignature);
      }
    }

    return false;
  }

  private async refreshPendingCounter(): Promise<void> {
    const counts = await Promise.all([
      db.workspaces.filter((x) => x.syncStatus !== 'synced').count(),
      db.hierarchy.filter((x) => x.syncStatus !== 'synced').count(),
      db.cardsMeta.filter((x) => x.syncStatus !== 'synced').count(),
      db.canvasNodes.filter((x) => x.syncStatus !== 'synced').count(),
      db.canvasConnections.filter((x) => x.syncStatus !== 'synced').count(),
      db.canvasStrokes.filter((x) => x.syncStatus !== 'synced').count(),
      db.notebooks.filter((x) => x.syncStatus !== 'synced').count(),
      db.reviewLogs.filter((x) => x.syncStatus !== 'synced').count(),
      db.studySessions.filter((x) => x.syncStatus !== 'synced').count(),
    ]);
    const total = counts.reduce((acc, n) => acc + n, 0) + this.dirtyContentIds.size;
    useSyncStore.getState().setPendingCount(total);
  }
}