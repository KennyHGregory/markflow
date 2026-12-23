import type { EmbedResource } from './embeds';
import { isAttachmentData, type AttachmentData } from './attachments';
export type Mode = 'livePreview' | 'source' | 'reading';
export const isMode = (value: unknown): value is Mode => value === 'livePreview' || value === 'source' || value === 'reading';
export interface Settings { defaultMode: Mode; lineNumbers: boolean }
export interface Snapshot { text: string; version: number }
export type HostMessage =
  | ({ type: 'snapshot'; ack?: number; accepted?: boolean } & Snapshot)
  | { type: 'settings'; settings: Settings }
  | { type: 'mode'; mode: Mode | 'cycle' }
  | { type: 'draftSaved' }
  | { type: 'documentInfo'; name: string; canRename: boolean; error?: string }
  | { type: 'noteIndex'; entries: NoteEntry[]; current: string }
  | { type: 'revealLine'; line: number }
  | { type: 'spelling'; version: number; issues: SpellingIssue[]; available: boolean }
  | { type: 'spellingActions'; request: number; actions: SpellingAction[]; error?: string }
  | { type: 'spellingApplied'; request: number; error?: string }
  | { type: 'embeds'; entries: EmbedResource[] }
  | { type: 'attachmentIndex'; names: string[]; paths?: string[] }
  | { type: 'attachments'; request: number; markdown: string; error?: string }
  | { type: 'error'; message: string };
export type ClientMessage =
  | { type: 'attachments'; request: number; files?: AttachmentData[] }
  | { type: 'ready' }
  | { type: 'edit'; text: string; version: number; id: number }
  | { type: 'openLink'; href: string }
  | { type: 'lineNumbers'; value: boolean }
  | { type: 'rename'; title: string }
  | { type: 'saveDraft'; text: string }
  | { type: 'spellingRefresh' | 'installSpelling' }
  | { type: 'spellingActions'; request: number; issue: string; version: number }
  | { type: 'spellingApply'; request: number; action: string; version: number }
  | { type: 'undo' | 'redo' };
export function isClientMessage(value: unknown): value is ClientMessage {
  if (!value || typeof value !== 'object' || !('type' in value)) return false;
  const v = value as Record<string, unknown>;
  switch (v.type) {
    case 'attachments': return Number.isSafeInteger(v.request) && (v.request as number) >= 0 && (v.files === undefined || isAttachmentData(v.files));
    case 'ready': case 'undo': case 'redo': return true;
    case 'spellingRefresh': case 'installSpelling': return true;
    case 'spellingActions': return Number.isSafeInteger(v.request) && Number.isSafeInteger(v.version) && typeof v.issue === 'string' && v.issue.length < 100;
    case 'spellingApply': return Number.isSafeInteger(v.request) && Number.isSafeInteger(v.version) && typeof v.action === 'string' && v.action.length < 100;
    case 'edit': return typeof v.text === 'string' && Number.isSafeInteger(v.version) && Number.isSafeInteger(v.id);
    case 'saveDraft': return typeof v.text === 'string';
    case 'openLink': return typeof v.href === 'string';
    case 'lineNumbers': return typeof v.value === 'boolean';
    case 'rename': return typeof v.title === 'string' && v.title.length <= 255;
    default: return false;
  }
}
import type { NoteEntry } from './noteLinks';
import type { SpellingIssue, SpellingAction } from './spelling';
