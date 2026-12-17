import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';
import { useDownloads } from '../lib/downloadContext';

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const { downloadedRecords } = useDownloads();

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-16 left-1/2 -translate-x-1/2 z-[65] flex items-center gap-2 rounded-lg bg-[#1F171A] border border-amber-500/40 px-3 py-1.5 text-xs font-medium text-amber-200 shadow-lg whitespace-nowrap"
    >
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
      <span>
        {downloadedRecords.length > 0
          ? `Offline — ${downloadedRecords.length} saved tracks ready in Downloads`
          : 'Offline — Reconnect to stream music'}
      </span>
    </div>
  );
}
