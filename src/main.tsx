import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router-dom';
import { router } from '@/app/router';
import './index.css';
import { registerServiceWorker, watchConnection } from '@/features/offline/register';
import { watchInstall } from '@/features/install/installStore';

const root = document.getElementById('root')!;
const appRoot = document.getElementById('app-root') ?? root;

createRoot(appRoot).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);

watchInstall();
watchConnection();
void registerServiceWorker();
