/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GOOGLE_CLIENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module 'virtual:compendium-chunks' {
  const manifest: Record<string, Record<string, { index: string; chunks: string[] }>>;
  export default manifest;
}

declare module 'virtual:fumble-homebrew-index' {
  const items: Array<{
    id: string;
    category: import('@/data/compendium/types').CompendiumCategoryId;
    campaigns: string[];
    alwaysVisible?: boolean;
  }>;
  export default items;
}
