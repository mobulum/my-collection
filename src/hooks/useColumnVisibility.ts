import { useState, useCallback, useMemo } from 'react';
import {
  ALL_COLUMNS,
  DEFAULT_VISIBLE_COLUMNS,
  type ColumnKey,
} from '../db/types';

const STORAGE_KEY = 'my-collection-visible-columns';
const VALID_COLUMNS = new Set<string>(ALL_COLUMNS);

function filterValidColumns(columns: unknown): ColumnKey[] {
  if (!Array.isArray(columns)) return DEFAULT_VISIBLE_COLUMNS;
  const filtered = columns.filter(
    (col): col is ColumnKey => typeof col === 'string' && VALID_COLUMNS.has(col),
  );
  return filtered.length > 0 ? filtered : DEFAULT_VISIBLE_COLUMNS;
}

function loadSavedColumns(): ColumnKey[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      return filterValidColumns(JSON.parse(saved));
    }
  } catch {
    // ignore parse or storage errors
  }
  return DEFAULT_VISIBLE_COLUMNS;
}

function saveColumnsToStorage(columns: ColumnKey[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(columns));
  } catch {
    // localStorage may be unavailable
  }
}

export function useColumnVisibility() {
  const [visibleColumns, setVisibleColumns] = useState<ColumnKey[]>(
    loadSavedColumns,
  );

  const visibleColumnSet = useMemo(
    () => new Set(visibleColumns),
    [visibleColumns],
  );

  const toggleColumn = useCallback((column: ColumnKey) => {
    setVisibleColumns((prev) => {
      const next = prev.includes(column)
        ? prev.filter((c) => c !== column)
        : [...prev, column];
      saveColumnsToStorage(next);
      return next;
    });
  }, []);

  const setColumns = useCallback((columns: ColumnKey[]) => {
    const valid = filterValidColumns(columns);
    saveColumnsToStorage(valid);
    setVisibleColumns(valid);
  }, []);

  const isColumnVisible = useCallback(
    (column: ColumnKey) => visibleColumnSet.has(column),
    [visibleColumnSet],
  );

  return {
    visibleColumns,
    toggleColumn,
    setColumns,
    isColumnVisible,
  };
}
