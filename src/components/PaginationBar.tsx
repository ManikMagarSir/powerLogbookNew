import { ChevronLeft, ChevronRight } from 'lucide-react';
import { getPageNumbers } from '../utils/pagination';

interface PaginationBarProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  pageSize: number;
  pageSizeOptions?: number[];
  itemLabel?: string;
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
}

export function PaginationBar({
  currentPage,
  totalPages,
  totalItems,
  startIndex,
  endIndex,
  pageSize,
  pageSizeOptions = [10, 25, 50],
  itemLabel = 'items',
  onPageChange,
  onPageSizeChange,
}: PaginationBarProps) {
  if (totalItems === 0) return null;

  const pageTokens = getPageNumbers(currentPage, totalPages);

  return (
    <div className="px-4 sm:px-5 py-3.5 border-t border-neutral-200 bg-neutral-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex flex-wrap items-center justify-between sm:justify-start gap-3 text-xs text-neutral-600">
        <span className="tabular-nums">
          Showing <strong className="font-semibold text-neutral-900">{startIndex}</strong>–
          <strong className="font-semibold text-neutral-900">{endIndex}</strong> of{' '}
          <strong className="font-semibold text-neutral-900">{totalItems}</strong> {itemLabel}
        </span>

        {onPageSizeChange && (
          <label className="inline-flex items-center gap-1.5 text-neutral-600">
            <span className="whitespace-nowrap">Per page</span>
            <select
              value={pageSize}
              onChange={(e) => onPageSizeChange(Number(e.target.value))}
              aria-label="Rows per page"
              className="h-8 px-2 rounded-md border border-neutral-300 bg-white text-xs font-medium text-neutral-800 cursor-pointer"
            >
              {pageSizeOptions.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      {/* Pagination Controls */}
      <nav aria-label="Pagination" className="flex items-center justify-between sm:justify-end gap-1.5">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(currentPage - 1)}
          aria-label="Previous page"
          className="inline-flex items-center justify-center gap-1 h-9 sm:h-8 px-3 sm:px-2.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-neutral-700 cursor-pointer shrink-0"
        >
          <ChevronLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
          <span className="sm:hidden">Prev</span>
        </button>

        {/* Mobile concise page indicator */}
        <span className="sm:hidden text-xs font-medium text-neutral-700 tabular-nums px-2">
          Page {currentPage} of {totalPages}
        </span>

        {/* Desktop numeric page buttons */}
        <div className="hidden sm:flex items-center gap-1">
          {pageTokens.map((token, idx) =>
            token === 'ellipsis' ? (
              <span
                key={`ellipsis-${idx}`}
                className="px-1.5 text-xs text-neutral-400 select-none"
                aria-hidden="true"
              >
                …
              </span>
            ) : (
              <button
                key={token}
                type="button"
                onClick={() => onPageChange(token)}
                aria-current={token === currentPage ? 'page' : undefined}
                aria-label={`Page ${token}`}
                className={`min-w-8 h-8 px-2 rounded-lg text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                  token === currentPage
                    ? 'bg-brand text-white'
                    : 'border border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                {token}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          disabled={currentPage >= totalPages}
          onClick={() => onPageChange(currentPage + 1)}
          aria-label="Next page"
          className="inline-flex items-center justify-center gap-1 h-9 sm:h-8 px-3 sm:px-2.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-medium text-neutral-700 cursor-pointer shrink-0"
        >
          <span className="sm:hidden">Next</span>
          <ChevronRight className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
        </button>
      </nav>
    </div>
  );
}
