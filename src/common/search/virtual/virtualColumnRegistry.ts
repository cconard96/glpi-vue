/**
 * Virtual columns of each schema. See virtualColumns.ts.
 * The definitions are created lazily to avoid import cycles with the renderer components.
 */
import type { VirtualColumnDefinition } from '@/common/search/virtual/virtualColumns';
import { getSlaVirtualColumns } from '@/common/search/virtual/slaColumns';

export const VIRTUAL_COLUMNS: Record<string, () => VirtualColumnDefinition[]> = {
    // Columns using properties which don't exist for a schema (Ex: OLA properties for Change) are not available for it
    Ticket: getSlaVirtualColumns,
    Change: getSlaVirtualColumns,
    Problem: getSlaVirtualColumns,
};
