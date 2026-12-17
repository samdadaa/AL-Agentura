import { GenerationPlan } from '../templateModels';
import { fail, pathKey } from '../templateValidation';
import { L } from '../locale';

export type PreviewStatus = 'create' | 'present' | 'skip' | 'conflict' | 'implicit';
export interface PreviewNode {
  readonly id: string;
  readonly name: string;
  readonly path: string;
  readonly kind: 'file' | 'directory';
  /** present = existing directory; implicit = parent that is not itself an operation. */
  readonly status: PreviewStatus;
  readonly reason?: string;
  readonly content?: string;
  readonly truncated?: boolean;
  readonly children: readonly PreviewNode[];
}
export interface PreviewCounts {
  readonly directories: number;
  readonly files: number;
  readonly create: number;
  readonly present: number;
  readonly skip: number;
  readonly conflict: number;
}
export interface PreviewTree { readonly nodes: readonly PreviewNode[]; readonly counts: PreviewCounts; }

export const PREVIEW_CONTENT_LIMIT = 4000;
export const PREVIEW_TOTAL_CONTENT_LIMIT = 400000;

interface Draft {
  name: string; path: string; kind: 'file' | 'directory'; status: PreviewStatus;
  reason?: string; content?: string; truncated?: boolean; children: Map<string, Draft>;
}

/** Pure view of exactly the plan that will be confirmed; counts come from its operations. */
export function buildPreviewTree(plan: Pick<GenerationPlan, 'operations'>): PreviewTree {
  const root = new Map<string, Draft>();
  const counts = { directories: 0, files: 0, create: 0, present: 0, skip: 0, conflict: 0 };
  const seen = new Set<string>();
  let budget = PREVIEW_TOTAL_CONTENT_LIMIT;
  for (const operation of plan.operations) {
    const key = pathKey(operation.relativePath);
    if (seen.has(key)) fail('duplicate', L('Vorschau: doppeltes Planziel.', 'Preview: duplicate plan target.'));
    seen.add(key);
    const status: PreviewStatus = operation.action === 'skip' && operation.kind === 'directory' ? 'present' : operation.action;
    counts[operation.kind === 'directory' ? 'directories' : 'files']++;
    counts[status as 'create' | 'present' | 'skip' | 'conflict']++;
    const parts = operation.relativePath.split('/');
    let level = root;
    for (let index = 0; index < parts.length; index++) {
      const part = parts[index], leaf = index === parts.length - 1;
      let node = level.get(pathKey(part));
      if (!node) {
        node = { name: part, path: parts.slice(0, index + 1).join('/'), kind: leaf ? operation.kind : 'directory', status: 'implicit', children: new Map() };
        level.set(pathKey(part), node);
      }
      if (leaf) {
        node.kind = operation.kind; node.status = status; node.reason = operation.reason; node.name = part;
        if (operation.action === 'create' && operation.content !== undefined && budget > 0) {
          const limit = Math.min(PREVIEW_CONTENT_LIMIT, budget);
          node.content = operation.content.slice(0, limit);
          node.truncated = operation.content.length > limit;
          budget -= node.content.length;
        }
      }
      level = node.children;
    }
  }
  const finish = (level: Map<string, Draft>): PreviewNode[] => [...level.values()]
    .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'directory' ? -1 : 1) || (pathKey(a.name) < pathKey(b.name) ? -1 : 1))
    .map(node => ({ id: node.path, name: node.name, path: node.path, kind: node.kind, status: node.status,
      ...(node.reason !== undefined ? { reason: node.reason } : {}),
      ...(node.content !== undefined ? { content: node.content } : {}),
      ...(node.truncated ? { truncated: true } : {}), children: finish(node.children) }));
  return { nodes: finish(root), counts };
}
