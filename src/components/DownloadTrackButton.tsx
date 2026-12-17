import { AlertCircle, CheckCircle2, Download, Loader2 } from 'lucide-react';
import { useDownloads } from '../lib/downloadContext';
import type { TrackItem } from '../types/music';

interface DownloadTrackButtonProps {
  track: TrackItem;
  variant?: 'icon' | 'pill' | 'mobile-icon';
  className?: string;
}

export function DownloadTrackButton({
  track,
  variant = 'icon',
  className = '',
}: DownloadTrackButtonProps) {
  const { downloadedIds, progressById, errorById, downloadTrack } = useDownloads();

  const isDownloaded = downloadedIds.has(track.id);
  const progress = progressById[track.id];
  const isDownloading = typeof progress === 'number';
  const errorMsg = errorById[track.id];

  const label = isDownloading
    ? `Downloading ${track.title} (${progress}%)`
    : isDownloaded
      ? `Downloaded — Save ${track.title} file again`
      : errorMsg
        ? `${errorMsg} (Click to retry)`
        : `Download ${track.title}`;

  if (variant === 'pill') {
    return (
      <button
        type="button"
        onClick={() => void downloadTrack(track)}
        disabled={isDownloading}
        title={label}
        aria-label={label}
        className={`h-10 px-4 rounded-lg border text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer disabled:opacity-75 ${
          isDownloaded
            ? 'bg-[#1ED760]/15 border-[#1ED760]/40 text-[#1ED760]'
            : errorMsg
              ? 'bg-red-500/15 border-red-500/40 text-red-300'
              : 'bg-[#141418] border-white/[0.08] text-zinc-200 hover:text-white hover:bg-white/[0.06]'
        } ${className}`}
      >
        {isDownloading ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-[#1ED760]" aria-hidden="true" />
            <span>{progress}%</span>
          </>
        ) : isDownloaded ? (
          <>
            <CheckCircle2 className="w-4 h-4 text-[#1ED760]" aria-hidden="true" />
            <span>Downloaded</span>
          </>
        ) : errorMsg ? (
          <>
            <AlertCircle className="w-4 h-4 text-red-400" aria-hidden="true" />
            <span>Retry Download</span>
          </>
        ) : (
          <>
            <Download className="w-4 h-4" aria-hidden="true" />
            <span>Download</span>
          </>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        void downloadTrack(track);
      }}
      disabled={isDownloading}
      title={label}
      aria-label={label}
      className={`inline-flex items-center justify-center rounded-md transition-colors cursor-pointer disabled:opacity-80 ${
        variant === 'mobile-icon' ? 'min-w-[36px] min-h-[36px] rounded-full' : 'p-2'
      } ${
        isDownloaded
          ? 'text-[#1ED760]'
          : errorMsg
            ? 'text-red-400 hover:text-red-300'
            : 'text-zinc-400 hover:text-white'
      } ${className}`}
    >
      {isDownloading ? (
        <span className="inline-flex items-center gap-1">
          <Loader2 className="w-4 h-4 animate-spin text-[#1ED760]" aria-hidden="true" />
          <span className="text-[10px] font-mono tabular-nums text-[#1ED760]">{progress}%</span>
        </span>
      ) : isDownloaded ? (
        <CheckCircle2 className="w-4 h-4 text-[#1ED760]" aria-hidden="true" />
      ) : errorMsg ? (
        <AlertCircle className="w-4 h-4 text-red-400" aria-hidden="true" />
      ) : (
        <Download className="w-4 h-4" aria-hidden="true" />
      )}
    </button>
  );
}
