import React, { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function OfflineBanner() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator === 'undefined' ? true : navigator.onLine
  );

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
      className="flex items-center justify-center gap-2 bg-amber-500 px-4 py-1.5 text-center text-[11px] font-semibold text-white"
      role="status"
    >
      <WifiOff className="h-3.5 w-3.5" />
      Anda sedang offline. Tampilan tetap tersedia, tetapi data terbaru memerlukan koneksi internet.
    </div>
  );
}

export default OfflineBanner;
