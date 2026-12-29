import { useRef, useState } from 'react';
import { Camera, Trash2, X, CloudOff, Loader2 } from 'lucide-react';
import type { PhotoAttachment } from '../types';
import { compressImageToDataUrl } from '../utils/imageCompress';

interface PhotoAttachmentStripProps {
  label?: string;
  attachments: PhotoAttachment[];
  disabled?: boolean;
  onAddPhoto: (dataUrl: string) => Promise<void>;
  onRemovePhoto: (attachment: PhotoAttachment) => Promise<void>;
}

export function PhotoAttachmentStrip({
  label = 'Attach photo',
  attachments,
  disabled = false,
  onAddPhoto,
  onRemovePhoto,
}: PhotoAttachmentStripProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  async function handleFileChange(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const dataUrl = await compressImageToDataUrl(file, 1024, 0.76);
      await onAddPhoto(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not attach photo.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {!disabled && (
          <>
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              className="sr-only"
              onChange={(e) => void handleFileChange(e.target.files)}
            />
            <button
              type="button"
              disabled={busy}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-xs font-medium text-neutral-700 cursor-pointer disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Camera className="w-3.5 h-3.5 text-brand" aria-hidden="true" />
              )}
              <span>{busy ? 'Compressing...' : label}</span>
            </button>
          </>
        )}

        {attachments.length > 0 && (
          <span className="text-[11px] text-neutral-500 tabular-nums">
            {attachments.length} {attachments.length === 1 ? 'photo' : 'photos'}
          </span>
        )}
      </div>

      {error && (
        <div role="alert" className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
          {error}
        </div>
      )}

      {attachments.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {attachments.map((att) => {
            const isQueued = att.id.startsWith('local_');
            return (
              <div
                key={att.id}
                className="relative group w-16 h-16 rounded-lg overflow-hidden border border-neutral-300 bg-neutral-100 shrink-0"
              >
                <button
                  type="button"
                  onClick={() => setPreviewUrl(att.dataUrl)}
                  aria-label="Preview attached photo"
                  className="w-full h-full block cursor-pointer"
                >
                  <img
                    src={att.dataUrl}
                    alt="Inspection photo evidence"
                    className="w-full h-full object-cover"
                  />
                </button>
                {isQueued && (
                  <span
                    title="Saved offline — will upload when online"
                    className="absolute bottom-0.5 left-0.5 inline-flex items-center justify-center w-4 h-4 rounded-full bg-amber-600 text-white"
                  >
                    <CloudOff className="w-2.5 h-2.5" aria-hidden="true" />
                  </span>
                )}
                {!disabled && (
                  <button
                    type="button"
                    aria-label="Remove photo"
                    onClick={() => void onRemovePhoto(att)}
                    className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-black/70 text-white inline-flex items-center justify-center hover:bg-red-700 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewUrl(null)}
        >
          <div className="relative max-w-3xl w-full" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => setPreviewUrl(null)}
              aria-label="Close photo preview"
              className="absolute -top-10 right-0 inline-flex items-center gap-1 h-8 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
            <img
              src={previewUrl}
              alt="Full-size inspection evidence"
              className="w-full max-h-[80vh] object-contain rounded-lg bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}
