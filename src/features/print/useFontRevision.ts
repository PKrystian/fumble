import { useEffect, useState } from 'react';

export function useFontRevision(): number {
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const { fonts } = document;
    if (!fonts) return;
    const refit = () => setRevision((current) => current + 1);
    fonts.addEventListener('loadingdone', refit);
    return () => fonts.removeEventListener('loadingdone', refit);
  }, []);
  return revision;
}
