export interface PaginationResult<T> {
  pageItems: T[];
  safePage: number;
  totalPages: number;
  startIndex: number; // 1-based inclusive display index (0 when empty)
  endIndex: number; // 1-based inclusive display index (0 when empty)
  total: number;
}

export function paginateItems<T>(
  items: readonly T[],
  requestedPage: number,
  pageSize: number
): PaginationResult<T> {
  const safePageSize = Math.max(1, Math.floor(pageSize) || 10);
  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / safePageSize));
  const safePage = Math.min(Math.max(1, Math.floor(requestedPage) || 1), totalPages);
  const startOffset = (safePage - 1) * safePageSize;
  const pageItems = items.slice(startOffset, startOffset + safePageSize);

  return {
    pageItems,
    safePage,
    totalPages,
    startIndex: total === 0 ? 0 : startOffset + 1,
    endIndex: total === 0 ? 0 : Math.min(startOffset + safePageSize, total),
    total,
  };
}

export function getPageNumbers(
  currentPage: number,
  totalPages: number,
  maxVisible = 5
): Array<number | 'ellipsis'> {
  if (totalPages <= 1) return [1];
  if (totalPages <= maxVisible + 2) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const pages: Array<number | 'ellipsis'> = [1];
  const half = Math.floor(maxVisible / 2);
  let start = Math.max(2, currentPage - half);
  let end = Math.min(totalPages - 1, currentPage + half);

  if (currentPage <= half + 2) {
    start = 2;
    end = Math.min(totalPages - 1, maxVisible);
  } else if (currentPage >= totalPages - half - 1) {
    start = Math.max(2, totalPages - maxVisible + 1);
    end = totalPages - 1;
  }

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p += 1) {
    pages.push(p);
  }
  if (end < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);

  return pages;
}

export interface DailyLogStepDef {
  id: string;
  stepNumber: number;
  shortLabel: string;
  title: string;
  kind: 'checklist' | 'readings' | 'signoff';
  sectionIds: string[];
}

export const DAILY_LOG_STEPS: DailyLogStepDef[] = [
  {
    id: 'utility',
    stepNumber: 1,
    shortLabel: 'Utility',
    title: 'Utility Supply & Main Distribution',
    kind: 'checklist',
    sectionIds: ['sec-1'],
  },
  {
    id: 'generators',
    stepNumber: 2,
    shortLabel: 'Generators',
    title: 'Standby Generators (DG-A & DG-B)',
    kind: 'checklist',
    sectionIds: ['sec-2'],
  },
  {
    id: 'fuel-rotation',
    stepNumber: 3,
    shortLabel: 'Fuel & Svc',
    title: 'Fuel, Selection, Rotation & Servicing',
    kind: 'checklist',
    sectionIds: ['sec-2a', 'sec-2b', 'sec-2c'],
  },
  {
    id: 'ups-incoming',
    stepNumber: 4,
    shortLabel: 'UPS In',
    title: 'UPS System & Incoming Supply',
    kind: 'checklist',
    sectionIds: ['sec-3'],
  },
  {
    id: 'ups-output',
    stepNumber: 5,
    shortLabel: 'Rack Power',
    title: 'UPS Output Distribution & Rack Power',
    kind: 'checklist',
    sectionIds: ['sec-4'],
  },
  {
    id: 'cooling-water',
    stepNumber: 6,
    shortLabel: 'Cooling',
    title: 'Cooling, Water Tanks & Earthing',
    kind: 'checklist',
    sectionIds: ['sec-5', 'sec-5a', 'sec-5b'],
  },
  {
    id: 'fire-security',
    stepNumber: 7,
    shortLabel: 'Fire & Sec',
    title: 'Fire Suppression & Physical Security',
    kind: 'checklist',
    sectionIds: ['sec-6', 'sec-7'],
  },
  {
    id: 'readings',
    stepNumber: 8,
    shortLabel: 'Readings',
    title: 'Daily Readings – Main Data Center',
    kind: 'readings',
    sectionIds: [],
  },
  {
    id: 'signoff',
    stepNumber: 9,
    shortLabel: 'Sign-Off',
    title: 'Corrective Actions, Escalations & Submit',
    kind: 'signoff',
    sectionIds: [],
  },
];

export function generateTempPassword(length = 12): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
  const buf = new Uint32Array(length);
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    globalThis.crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < length; i += 1) {
      buf[i] = Math.floor(Math.random() * chars.length);
    }
  }
  return Array.from(buf, (n) => chars[n % chars.length]).join('');
}
