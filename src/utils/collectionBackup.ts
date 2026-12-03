import {
  ALL_COLUMNS,
  MEDIA_CONDITION_VALUES,
  SLEEVE_CONDITION_VALUES,
  type CollectionItem,
  type ColumnKey,
  type MediaCondition,
  type PriceSuggestion,
  type SleeveCondition,
  type TracklistItem,
} from '../db/types';
import type { DiscogsCredentials } from '../services/discogsApi';

export const BACKUP_FORMAT = 'my-collection-backup' as const;
export const BACKUP_VERSION = 1 as const;

export type BackupErrorCode =
  | 'invalidJson'
  | 'invalidFormat'
  | 'unsupportedVersion'
  | 'noData';

export class BackupParseError extends Error {
  code: BackupErrorCode;

  constructor(code: BackupErrorCode, message: string) {
    super(message);
    this.name = 'BackupParseError';
    this.code = code;
  }
}

export interface CollectionBackupCredentials {
  consumerKey: string;
  consumerSecret: string;
}

export interface CollectionBackup {
  format: typeof BACKUP_FORMAT;
  version: typeof BACKUP_VERSION;
  exportedAt: string;
  items: Omit<CollectionItem, 'id'>[];
  visibleColumns?: ColumnKey[];
  credentials?: CollectionBackupCredentials;
}

export interface CreateBackupPayloadOptions {
  items: CollectionItem[];
  visibleColumns?: ColumnKey[];
  credentials?: DiscogsCredentials | null;
  includeCredentials: boolean;
  exportedAt?: string;
}

const VALID_COLUMNS = new Set<string>(ALL_COLUMNS);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function asOptionalNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value)
    ? value
    : undefined;
}

function asOptionalStringArray(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.filter((entry): entry is string => typeof entry === 'string');
}

function sanitizeTracklist(value: unknown): TracklistItem[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const tracks: TracklistItem[] = [];
  for (const entry of value) {
    if (!isRecord(entry)) continue;
    tracks.push({
      position: asString(entry.position),
      title: asString(entry.title),
      duration: asString(entry.duration),
    });
  }
  return tracks;
}

function sanitizePriceSuggestions(
  value: unknown,
): Record<string, PriceSuggestion> | undefined {
  if (!isRecord(value)) return undefined;
  const result: Record<string, PriceSuggestion> = {};
  let count = 0;

  for (const [condition, suggestion] of Object.entries(value)) {
    if (!isRecord(suggestion)) continue;
    if (
      typeof suggestion.currency === 'string' &&
      typeof suggestion.value === 'number' &&
      Number.isFinite(suggestion.value)
    ) {
      result[condition] = {
        currency: suggestion.currency,
        value: suggestion.value,
      };
      count++;
    }
  }

  return count > 0 ? result : undefined;
}

function sanitizeMediaCondition(value: unknown): MediaCondition | '' {
  if (typeof value === 'string' && MEDIA_CONDITION_VALUES.includes(value)) {
    return value as MediaCondition;
  }
  return '';
}

function sanitizeSleeveCondition(value: unknown): SleeveCondition | '' {
  if (typeof value === 'string' && SLEEVE_CONDITION_VALUES.includes(value)) {
    return value as SleeveCondition;
  }
  return '';
}

function sanitizeBackupItem(raw: unknown): Omit<CollectionItem, 'id'> {
  if (!isRecord(raw)) {
    throw new BackupParseError('invalidFormat', 'Backup item must be an object');
  }

  if (typeof raw.releaseId !== 'number' || !Number.isFinite(raw.releaseId)) {
    throw new BackupParseError(
      'invalidFormat',
      'Backup item is missing a valid releaseId',
    );
  }

  const purchasePrice =
    typeof raw.purchasePrice === 'number' &&
    Number.isFinite(raw.purchasePrice) &&
    raw.purchasePrice >= 0
      ? raw.purchasePrice
      : null;

  const item: Omit<CollectionItem, 'id'> = {
    catalogNumber: asString(raw.catalogNumber),
    artist: asString(raw.artist),
    title: asString(raw.title),
    label: asString(raw.label),
    format: asString(raw.format),
    rating: asString(raw.rating),
    released: asString(raw.released),
    releaseId: raw.releaseId,
    collectionFolder: asString(raw.collectionFolder),
    dateAdded: asString(raw.dateAdded),
    mediaCondition: sanitizeMediaCondition(raw.mediaCondition),
    sleeveCondition: sanitizeSleeveCondition(raw.sleeveCondition),
    collectionNotes: asString(raw.collectionNotes),
    purchasePrice,
  };

  const thumbUrl = asOptionalString(raw.thumbUrl);
  if (thumbUrl !== undefined) item.thumbUrl = thumbUrl;

  const coverUrl = asOptionalString(raw.coverUrl);
  if (coverUrl !== undefined) item.coverUrl = coverUrl;

  const genres = asOptionalStringArray(raw.genres);
  if (genres !== undefined) item.genres = genres;

  const styles = asOptionalStringArray(raw.styles);
  if (styles !== undefined) item.styles = styles;

  const year = asOptionalNumber(raw.year);
  if (year !== undefined) item.year = year;

  if (typeof raw.country === 'string') {
    item.country = raw.country;
  }

  const tracklist = sanitizeTracklist(raw.tracklist);
  if (tracklist !== undefined) item.tracklist = tracklist;

  const lowestPrice = asOptionalNumber(raw.lowestPrice);
  if (lowestPrice !== undefined) item.lowestPrice = lowestPrice;

  const numForSale = asOptionalNumber(raw.numForSale);
  if (numForSale !== undefined) item.numForSale = numForSale;

  const communityHave = asOptionalNumber(raw.communityHave);
  if (communityHave !== undefined) item.communityHave = communityHave;

  const communityWant = asOptionalNumber(raw.communityWant);
  if (communityWant !== undefined) item.communityWant = communityWant;

  const communityRating = asOptionalNumber(raw.communityRating);
  if (communityRating !== undefined) item.communityRating = communityRating;

  const priceSuggestions = sanitizePriceSuggestions(raw.priceSuggestions);
  if (priceSuggestions !== undefined) item.priceSuggestions = priceSuggestions;

  if (typeof raw.discogsUrl === 'string') {
    item.discogsUrl = raw.discogsUrl;
  }

  const lastFetched = asOptionalString(raw.lastFetched);
  if (lastFetched !== undefined) item.lastFetched = lastFetched;

  return item;
}

function sanitizeVisibleColumns(value: unknown): ColumnKey[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const filtered = value.filter(
    (col): col is ColumnKey => typeof col === 'string' && VALID_COLUMNS.has(col),
  );
  return filtered.length > 0 ? filtered : undefined;
}

function sanitizeCredentials(
  value: unknown,
): CollectionBackupCredentials | undefined {
  if (!isRecord(value)) return undefined;
  const consumerKey =
    typeof value.consumerKey === 'string' ? value.consumerKey.trim() : '';
  const consumerSecret =
    typeof value.consumerSecret === 'string' ? value.consumerSecret.trim() : '';
  if (!consumerKey || !consumerSecret) return undefined;
  return { consumerKey, consumerSecret };
}

export function createBackupPayload({
  items,
  visibleColumns,
  credentials,
  includeCredentials,
  exportedAt,
}: CreateBackupPayloadOptions): CollectionBackup {
  const sanitizedItems: Omit<CollectionItem, 'id'>[] = items.map((item) => {
    const { id: _ignored, ...rest } = item;
    void _ignored;
    return rest;
  });

  const payload: CollectionBackup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: exportedAt ?? new Date().toISOString(),
    items: sanitizedItems,
  };

  if (visibleColumns && visibleColumns.length > 0) {
    payload.visibleColumns = visibleColumns.filter((col) =>
      VALID_COLUMNS.has(col),
    );
  }

  if (includeCredentials && credentials) {
    const consumerKey = credentials.consumerKey.trim();
    const consumerSecret = credentials.consumerSecret.trim();
    if (consumerKey && consumerSecret) {
      payload.credentials = { consumerKey, consumerSecret };
    }
  }

  return payload;
}

export function serializeBackup(backup: CollectionBackup): string {
  return JSON.stringify(backup, null, 2);
}

export function parseBackupJson(jsonText: string): CollectionBackup {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new BackupParseError('invalidJson', 'Invalid JSON file');
  }

  if (!isRecord(parsed) || parsed.format !== BACKUP_FORMAT) {
    throw new BackupParseError(
      'invalidFormat',
      'File is not a valid My Collection backup',
    );
  }

  if (
    typeof parsed.version !== 'number' ||
    !Number.isInteger(parsed.version) ||
    parsed.version < 1 ||
    parsed.version > BACKUP_VERSION
  ) {
    throw new BackupParseError(
      'unsupportedVersion',
      `Unsupported backup version: ${String(parsed.version)}`,
    );
  }

  if (!Array.isArray(parsed.items)) {
    throw new BackupParseError('invalidFormat', 'Backup items must be an array');
  }

  const items = parsed.items.map(sanitizeBackupItem);
  const visibleColumns = sanitizeVisibleColumns(parsed.visibleColumns);
  const credentials = sanitizeCredentials(parsed.credentials);

  if (items.length === 0 && !credentials) {
    throw new BackupParseError(
      'noData',
      'Backup file contains no collection items or credentials',
    );
  }

  const exportedAt =
    typeof parsed.exportedAt === 'string' && parsed.exportedAt.length > 0
      ? parsed.exportedAt
      : new Date().toISOString();

  const backup: CollectionBackup = {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt,
    items,
  };

  if (visibleColumns) {
    backup.visibleColumns = visibleColumns;
  }

  if (credentials) {
    backup.credentials = credentials;
  }

  return backup;
}

export function buildBackupFilename(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `my-collection-backup-${year}-${month}-${day}.json`;
}

export function downloadBackupFile(backup: CollectionBackup): void {
  const content = serializeBackup(backup);
  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = buildBackupFilename();
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
