import { startServiceWorker } from './sw';

startServiceWorker(self as unknown as Parameters<typeof startServiceWorker>[0]);
