import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { downloadsDb, type DownloadedTrackRecord } from './downloadsDb';
import type { TrackItem } from '../types/music';

const CHUNK_SIZE_BYTES = 1572864; // Matches server MAX_VERCEL_CHUNK_BYTES (1.5MB)
const MAX_INDEXEDDB_FILE_BYTES = 45 * 1024 * 1024; // 45MB cap for smooth browser memory assembly

interface DownloadContextValue {
  downloadedRecords: DownloadedTrackRecord[];
  downloadedTracks: TrackItem[];
  downloadedIds: Set<string>;
  progressById: Record<string, number>;
  errorById: Record<string, string>;
  totalBytes: number;
  downloadTrack: (track: TrackItem, options?: { saveToDevice?: boolean }) => Promise<boolean>;
  downloadTracksBatch: (tracks: TrackItem[]) => Promise<void>;
  exportToDevice: (trackId: string) => Promise<void>;
  removeDownload: (trackId: string) => Promise<void>;
  clearDownloads: () => Promise<void>;
  dismissError: (trackId: string) => void;
}

const DownloadContext = createContext<DownloadContextValue | null>(null);

export function buildDownloadEndpoint(track: TrackItem): string {
  const params = new URLSearchParams();
  const title = track.title?.trim();
  const artist = track.artists
    ?.map((a) => a.name)
    .filter(Boolean)
    .join(', ')
    .trim();
  if (title) params.set('title', title.slice(0, 160));
  if (artist) params.set('artist', artist.slice(0, 100));
  if (track.audioUrl && /^https:\/\//i.test(track.audioUrl)) {
    params.set('url', track.audioUrl);
  }
  const qs = params.toString();
  return `/api/ytmusic/download/${encodeURIComponent(track.id)}${qs ? `?${qs}` : ''}`;
}

function buildSafeFilename(track: TrackItem, mimeType: string): string {
  const ext = mimeType.includes('mp4')
    ? 'm4a'
    : mimeType.includes('webm')
      ? 'webm'
      : mimeType.includes('ogg')
        ? 'ogg'
        : 'mp3';
  const artist = track.artists
    ?.map((a) => a.name)
    .filter(Boolean)
    .join(', ')
    .trim();
  const raw = [track.title?.trim(), artist].filter(Boolean).join(' - ') || 'Meloori Track';
  const clean = raw
    .replace(/[\\/:*?"<>|\u0000-\u001F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 96);
  return `${clean || 'Meloori Track'}.${ext}`;
}

function triggerBrowserSave(blobUrlOrHref: string, fileName: string, revokeAfterMs?: number) {
  if (typeof document === 'undefined') return;
  const link = document.createElement('a');
  link.href = blobUrlOrHref;
  link.download = fileName;
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  if (revokeAfterMs) {
    window.setTimeout(() => {
      try {
        URL.revokeObjectURL(blobUrlOrHref);
      } catch {
        // Ignore
      }
    }, revokeAfterMs);
  }
}

export function DownloadProvider({ children }: { children: ReactNode }) {
  const [downloadedRecords, setDownloadedRecords] = useState<DownloadedTrackRecord[]>([]);
  const [progressById, setProgressById] = useState<Record<string, number>>({});
  const [errorById, setErrorById] = useState<Record<string, string>>({});
  const activeJobsRef = useRef<Set<string>>(new Set());

  const refreshList = useCallback(async () => {
    const list = await downloadsDb.listRecords();
    setDownloadedRecords(list);
  }, []);

  useEffect(() => {
    void downloadsDb.preloadCachedUrls().then(() => refreshList());
  }, [refreshList]);

  const dismissError = useCallback((trackId: string) => {
    setErrorById((prev) => {
      if (!(trackId in prev)) return prev;
      const next = { ...prev };
      delete next[trackId];
      return next;
    });
  }, []);

  const exportToDevice = useCallback(async (trackId: string) => {
    const entry = await downloadsDb.getEntry(trackId);
    if (!entry) return;
    const blobUrl = URL.createObjectURL(entry.blob);
    triggerBrowserSave(blobUrl, entry.fileName, 10_000);
  }, []);

  const downloadTrack = useCallback(
    async (track: TrackItem, options?: { saveToDevice?: boolean }): Promise<boolean> => {
      const saveToDevice = options?.saveToDevice !== false;
      if (!track?.id) return false;
      if (activeJobsRef.current.has(track.id)) return false;

      // If already in IndexedDB Downloads Library, instantly save file to device if requested
      const existing = await downloadsDb.getEntry(track.id);
      if (existing) {
        if (saveToDevice) {
          const url = URL.createObjectURL(existing.blob);
          triggerBrowserSave(url, existing.fileName, 10_000);
        }
        return true;
      }

      activeJobsRef.current.add(track.id);
      dismissError(track.id);
      setProgressById((prev) => ({ ...prev, [track.id]: 1 }));

      try {
        const endpoint = buildDownloadEndpoint(track);
        const firstRes = await fetch(endpoint, {
          headers: { Range: `bytes=0-${CHUNK_SIZE_BYTES - 1}` },
        });

        if (!firstRes.ok && firstRes.status !== 206) {
          const errBody = await firstRes.json().catch(() => ({}));
          throw new Error(
            typeof errBody?.error === 'string' && errBody.error
              ? errBody.error
              : 'Download unavailable for this track.'
          );
        }

        const mimeType =
          firstRes.headers.get('content-type')?.split(';')[0]?.trim() || 'audio/mpeg';
        const fileName = buildSafeFilename(track, mimeType);
        const contentRange = firstRes.headers.get('content-range') || '';
        const totalMatch = /\/(\d+)$/.exec(contentRange);
        const totalBytes = totalMatch ? Number.parseInt(totalMatch[1], 10) : null;

        // If very large file (>45MB), hand off to native browser streaming download directly
        if (totalBytes && totalBytes > MAX_INDEXEDDB_FILE_BYTES) {
          if (saveToDevice) {
            triggerBrowserSave(endpoint, fileName);
          }
          setProgressById((prev) => {
            const next = { ...prev };
            delete next[track.id];
            return next;
          });
          return true;
        }

        const chunks: BlobPart[] = [];
        const firstChunk = await firstRes.arrayBuffer();
        chunks.push(firstChunk);
        let receivedBytes = firstChunk.byteLength;

        if (firstRes.status === 206 && totalBytes && totalBytes > receivedBytes) {
          setProgressById((prev) => ({
            ...prev,
            [track.id]: Math.max(5, Math.min(99, Math.round((receivedBytes / totalBytes) * 100))),
          }));

          while (receivedBytes < totalBytes) {
            const end = Math.min(totalBytes - 1, receivedBytes + CHUNK_SIZE_BYTES - 1);
            const nextRes = await fetch(endpoint, {
              headers: { Range: `bytes=${receivedBytes}-${end}` },
            });
            if (!nextRes.ok && nextRes.status !== 206) {
              throw new Error('Download interrupted. Please retry.');
            }
            const buf = await nextRes.arrayBuffer();
            if (buf.byteLength === 0) break;
            chunks.push(buf);
            receivedBytes += buf.byteLength;
            setProgressById((prev) => ({
              ...prev,
              [track.id]: Math.max(
                5,
                Math.min(99, Math.round((receivedBytes / totalBytes) * 100))
              ),
            }));
          }
        }

        const fullBlob = new Blob(chunks, { type: mimeType });
        if (fullBlob.size < 2048) {
          throw new Error('Downloaded file was empty or incomplete.');
        }

        await downloadsDb.saveTrack({
          id: track.id,
          track,
          fileName,
          mimeType,
          sizeBytes: fullBlob.size,
          downloadedAt: Date.now(),
          blob: fullBlob,
        });

        await refreshList();

        if (saveToDevice) {
          const blobUrl = URL.createObjectURL(fullBlob);
          triggerBrowserSave(blobUrl, fileName, 12_000);
        }

        return true;
      } catch (err) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Unable to download this track right now.';
        setErrorById((prev) => ({ ...prev, [track.id]: message }));
        return false;
      } finally {
        activeJobsRef.current.delete(track.id);
        setProgressById((prev) => {
          const next = { ...prev };
          delete next[track.id];
          return next;
        });
      }
    },
    [dismissError, refreshList]
  );

  const downloadTracksBatch = useCallback(
    async (tracks: TrackItem[]) => {
      for (const track of tracks) {
        // Sequential download keeps mobile bandwidth and browser memory clean
        // Save to offline Downloads Library without spamming 25 browser save dialogs at once
        await downloadTrack(track, { saveToDevice: tracks.length <= 1 });
      }
    },
    [downloadTrack]
  );

  const removeDownload = useCallback(
    async (trackId: string) => {
      await downloadsDb.removeTrack(trackId);
      await refreshList();
    },
    [refreshList]
  );

  const clearDownloads = useCallback(async () => {
    await downloadsDb.clearAll();
    await refreshList();
  }, [refreshList]);

  const downloadedTracks = useMemo(
    () => downloadedRecords.map((r) => r.track),
    [downloadedRecords]
  );
  const downloadedIds = useMemo(
    () => new Set(downloadedRecords.map((r) => r.id)),
    [downloadedRecords]
  );
  const totalBytes = useMemo(
    () => downloadedRecords.reduce((sum, r) => sum + (r.sizeBytes || 0), 0),
    [downloadedRecords]
  );

  const value = useMemo<DownloadContextValue>(
    () => ({
      downloadedRecords,
      downloadedTracks,
      downloadedIds,
      progressById,
      errorById,
      totalBytes,
      downloadTrack,
      downloadTracksBatch,
      exportToDevice,
      removeDownload,
      clearDownloads,
      dismissError,
    }),
    [
      downloadedRecords,
      downloadedTracks,
      downloadedIds,
      progressById,
      errorById,
      totalBytes,
      downloadTrack,
      downloadTracksBatch,
      exportToDevice,
      removeDownload,
      clearDownloads,
      dismissError,
    ]
  );

  return <DownloadContext.Provider value={value}>{children}</DownloadContext.Provider>;
}

export function useDownloads(): DownloadContextValue {
  const ctx = useContext(DownloadContext);
  if (!ctx) {
    throw new Error('useDownloads must be used inside DownloadProvider');
  }
  return ctx;
}
