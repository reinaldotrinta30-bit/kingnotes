import { IKnowledgeRepository } from './interfaces';
import { DexieKnowledgeRepository } from './dexie/dexieKnowledgeRepository';
import { HybridSyncRepository } from './supabase/hybridSyncRepository';
import { isSupabaseConfigured } from './supabase/supabaseClient';

let instance: IKnowledgeRepository | null = null;
let hybridInstance: HybridSyncRepository | null = null;

/**
 * Ponto único de injeção de dependência.
 * Usa automaticamente HybridSyncRepository (Offline-First + Supabase) quando configurado,
 * com fallback transparente para Dexie puro caso não haja variáveis de ambiente.
 */
export function getKnowledgeRepository(): IKnowledgeRepository {
  if (!instance) {
    const dexie = new DexieKnowledgeRepository();
    if (isSupabaseConfigured()) {
      hybridInstance = new HybridSyncRepository(dexie);
      instance = hybridInstance;
    } else {
      instance = dexie;
    }
  }
  return instance;
}

export function getHybridSyncRepository(): HybridSyncRepository | null {
  getKnowledgeRepository();
  return hybridInstance;
}