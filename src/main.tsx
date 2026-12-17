import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import './index.css';
import { registerServiceWorker, watchConnection } from '@/features/offline/register';
import { watchInstall } from '@/features/install/installStore';
import { stripLocale } from '@/i18n/pathUtils';
import { useLocaleStore } from '@/i18n/store';
import { loadDictionary } from '@/i18n/translate';
import { prepareImages } from '@/features/storage/imageStore';
import { restoreSpaRoute } from '@/seo/spaFallback';

restoreSpaRoute(window.location, window.history);

const root = document.getElementById('root')!;
const appRoot = document.getElementById('app-root') ?? root;

await Promise.all([
  loadDictionary(stripLocale(window.location.pathname).locale),
  loadDictionary(useLocaleStore.getState().locale),
  prepareImages(window.localStorage),
]);
const { router } = await import('@/app/router');

createRoot(appRoot).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);

watchInstall();
watchConnection();
void registerServiceWorker();
