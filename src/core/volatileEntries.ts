import { ProjectEntry } from './projectModels';

/**
 * The AL extension and test tools write these while a preview is open. No plan depends on them, and the
 * writer only ever creates missing files, so they are left out of the "did the project change" comparison.
 */
const TOOL_OUTPUT = /(^|\/)(\.alpackages|\.alcache|\.snapshots|\.altestrunner|\.output|\.vscode\/launch\.json|\.vscode\/rad\.json)($|\/)|\.app$|\.g\.xlf$/i;
export const stableEntries = (entries: readonly ProjectEntry[]) => entries.filter(entry => !TOOL_OUTPUT.test(entry.relativePath));
