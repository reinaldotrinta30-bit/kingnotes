import { getKnowledgeRepository } from '../repositoryFactory';
import { Workspace } from '@/domains/knowledge/types';

/**
 * Garante ao menos 1 área de trabalho limpa quando o banco estiver totalmente vazio.
 * Não cria disciplinas, assuntos, tópicos nem cards fictícios.
 */
export async function ensureSeedData(): Promise<string> {
  const repo = getKnowledgeRepository();
  const existing = await repo.listWorkspaces();
  if (existing.length > 0) return existing[0].id;

  const now = Date.now();
  const workspaceId = `ws-${crypto.randomUUID()}`;

  const workspace: Workspace = {
    id: workspaceId,
    name: 'Meus Estudos',
    icon: '🎯',
    color: '#6366f1',
    description: 'Área principal de estudos.',
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
    syncStatus: 'local_only',
    version: 1,
  };

  await repo.saveWorkspace(workspace);
  return workspaceId;
}