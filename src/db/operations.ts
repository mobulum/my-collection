import { db } from './database';
import type { CollectionItem } from './types';

export interface ReleaseMetadata {
  thumbUrl?: string;
  coverUrl?: string;
  genres?: string[];
  styles?: string[];
  year?: number;
  country?: string;
  tracklist?: CollectionItem['tracklist'];
  lowestPrice?: number;
  numForSale?: number;
  communityHave?: number;
  communityWant?: number;
  communityRating?: number;
  priceSuggestions?: CollectionItem['priceSuggestions'];
  discogsUrl?: string;
  lastFetched: string;
}

export type BackupImportMode = 'merge' | 'overwrite';

export interface BackupImportStats {
  added: number;
  updated: number;
  skipped: number;
}

const ARRAY_METADATA_KEYS = ['genres', 'styles', 'tracklist'] as const;
const SCALAR_METADATA_KEYS = [
  'thumbUrl',
  'coverUrl',
  'year',
  'country',
  'lowestPrice',
  'numForSale',
  'communityHave',
  'communityWant',
  'communityRating',
  'priceSuggestions',
  'discogsUrl',
  'lastFetched',
] as const;

function getItemKey(releaseId: number, dateAdded: string): string {
  return `${releaseId}\0${dateAdded}`;
}

function stripItemId(
  item: Omit<CollectionItem, 'id'> | CollectionItem,
): Omit<CollectionItem, 'id'> {
  if (!('id' in item)) {
    return item;
  }
  const { id: _ignored, ...rest } = item;
  void _ignored;
  return rest;
}

function areValuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (a === undefined || b === undefined || a === null || b === null) {
    return false;
  }
  if (typeof a === 'object' && typeof b === 'object') {
    return JSON.stringify(a) === JSON.stringify(b);
  }
  return false;
}

function mergeCollectionItem(
  existing: CollectionItem,
  incoming: Omit<CollectionItem, 'id'>,
): CollectionItem | null {
  const merged: CollectionItem = { ...existing };
  let changed = false;

  if (existing.purchasePrice === null && incoming.purchasePrice !== null) {
    merged.purchasePrice = incoming.purchasePrice;
    changed = true;
  }

  const fillableStringFields = [
    'collectionNotes',
    'mediaCondition',
    'sleeveCondition',
    'rating',
    'collectionFolder',
  ] as const;

  for (const field of fillableStringFields) {
    if (!existing[field] && incoming[field]) {
      merged[field] = incoming[field] as never;
      changed = true;
    }
  }

  const incomingIsNewer = Boolean(
    incoming.lastFetched &&
      (!existing.lastFetched || incoming.lastFetched > existing.lastFetched),
  );

  for (const key of ARRAY_METADATA_KEYS) {
    const incomingVal = incoming[key];
    if (incomingVal === undefined) continue;
    const existingVal = existing[key];
    const existingEmpty = !existingVal || existingVal.length === 0;
    const incomingNonEmpty = incomingVal.length > 0;

    if (
      (existingEmpty && incomingNonEmpty) ||
      (incomingIsNewer && !areValuesEqual(existingVal, incomingVal))
    ) {
      merged[key] = incomingVal as never;
      changed = true;
    }
  }

  for (const key of SCALAR_METADATA_KEYS) {
    const incomingVal = incoming[key];
    if (incomingVal === undefined) continue;
    const existingVal = existing[key];

    if (
      existingVal === undefined ||
      (incomingIsNewer && !areValuesEqual(existingVal, incomingVal))
    ) {
      merged[key] = incomingVal as never;
      changed = true;
    }
  }

  return changed ? merged : null;
}

export async function addItems(
  items: Omit<CollectionItem, 'id'>[],
): Promise<{ added: number; skipped: number }> {
  return db.transaction('rw', db.collection, async () => {
    const existingItems = await db.collection.toArray();
    const existingKeys = new Set(
      existingItems.map((item) => getItemKey(item.releaseId, item.dateAdded)),
    );

    const toAdd: Omit<CollectionItem, 'id'>[] = [];
    let skipped = 0;

    for (const item of items) {
      const cleanItem = stripItemId(item);
      const key = getItemKey(cleanItem.releaseId, cleanItem.dateAdded);
      if (existingKeys.has(key)) {
        skipped++;
      } else {
        existingKeys.add(key);
        toAdd.push(cleanItem);
      }
    }

    if (toAdd.length > 0) {
      await db.collection.bulkAdd(toAdd);
    }

    return { added: toAdd.length, skipped };
  });
}

export async function importBackupItems(
  items: Omit<CollectionItem, 'id'>[],
  mode: BackupImportMode,
): Promise<BackupImportStats> {
  return db.transaction('rw', db.collection, async () => {
    if (mode === 'overwrite') {
      await db.collection.clear();
      const seenKeys = new Set<string>();
      const deduped: Omit<CollectionItem, 'id'>[] = [];

      for (const item of items) {
        const cleanItem = stripItemId(item);
        const key = getItemKey(cleanItem.releaseId, cleanItem.dateAdded);
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          deduped.push(cleanItem);
        }
      }

      if (deduped.length > 0) {
        await db.collection.bulkAdd(deduped);
      }

      return {
        added: deduped.length,
        updated: 0,
        skipped: items.length - deduped.length,
      };
    }

    const existingItems = await db.collection.toArray();
    const existingMap = new Map<string, CollectionItem>();
    for (const item of existingItems) {
      existingMap.set(getItemKey(item.releaseId, item.dateAdded), item);
    }

    const seenNewKeys = new Set<string>();
    const toAdd: Omit<CollectionItem, 'id'>[] = [];
    const updatedMap = new Map<number, CollectionItem>();
    let skipped = 0;

    for (const item of items) {
      const cleanItem = stripItemId(item);
      const key = getItemKey(cleanItem.releaseId, cleanItem.dateAdded);
      const existing = existingMap.get(key);

      if (existing) {
        const base =
          existing.id !== undefined
            ? (updatedMap.get(existing.id) ?? existing)
            : existing;
        const merged = mergeCollectionItem(base, cleanItem);
        if (merged && existing.id !== undefined) {
          updatedMap.set(existing.id, merged);
          existingMap.set(key, merged);
        } else {
          skipped++;
        }
      } else if (seenNewKeys.has(key)) {
        skipped++;
      } else {
        seenNewKeys.add(key);
        toAdd.push(cleanItem);
      }
    }

    if (toAdd.length > 0) {
      await db.collection.bulkAdd(toAdd);
    }

    if (updatedMap.size > 0) {
      await db.collection.bulkPut([...updatedMap.values()]);
    }

    return {
      added: toAdd.length,
      updated: updatedMap.size,
      skipped,
    };
  });
}

export async function getAllItems(): Promise<CollectionItem[]> {
  return db.collection.toArray();
}

export async function updatePurchasePrice(
  id: number,
  price: number | null,
): Promise<void> {
  await db.collection.update(id, { purchasePrice: price });
}

export async function updateReleaseMetadata(
  releaseId: number,
  metadata: ReleaseMetadata,
): Promise<number> {
  // Strip undefined values so Dexie merges only defined fields,
  // preserving previously-fetched data that the current response lacks.
  const changes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (value !== undefined) {
      changes[key] = value;
    }
  }

  return db.collection
    .where('releaseId')
    .equals(releaseId)
    .modify(changes as Partial<CollectionItem>);
}

export async function getUniqueReleaseIds(): Promise<number[]> {
  const items = await db.collection.toArray();
  return [...new Set(items.map((item) => item.releaseId))];
}

export async function getUnfetchedReleaseIds(): Promise<number[]> {
  const items = await db.collection
    .filter((item) => !item.lastFetched)
    .toArray();
  return [...new Set(items.map((item) => item.releaseId))];
}

export async function getItemCount(): Promise<number> {
  return db.collection.count();
}

export async function clearAll(): Promise<void> {
  await db.collection.clear();
}
