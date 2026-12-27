import '@/i18n/allDictionaries';
import { StaticShell } from './StaticShell';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import type { Entry } from '@/data/compendium/entry';
import type { MonsterEntry } from '@/data/compendium/types';
import { MonsterDetail } from '@/features/compendium/details';
import { markupToPlainText } from '@/features/compendium/plainText';
import { EntryRenderer } from '@/features/compendium/EntryRenderer';
import { FumbleDetail } from '@/features/homebrew/FumbleDetail';
import { isFumbleHomebrew } from '@/features/homebrew/fumbleIndex';
import { StaticReading } from '@/features/ui/staticReading';
import type { ReactNode } from 'react';
import {
  LegalOverviewPage,
  PrivacyPage,
  ConnectionsPage,
  TermsPage,
  LicensesPage,
  AccessibilityPage,
  ContactPage,
} from '@/features/legal/LegalPages';
import { SiteMapPage } from '@/features/legal/SiteMapPage';
import { ChangelogPage } from '@/features/legal/ChangelogPage';
import { isGuideSlug } from '@/features/guides/articles';
import { FirstCharacterGuidePage } from '@/features/guides/FirstCharacterGuidePage';
import { GuideArticlePage } from '@/features/guides/GuideArticlePage';
import { GuidesPage } from '@/features/guides/GuidesPage';
import { PremadePage } from '@/features/guides/PremadePage';
import { PremadesPage } from '@/features/guides/PremadesPage';
import { findPremade } from '@/features/guides/premades';
import { stripLocale } from '@/i18n/pathUtils';
import { ToolGuideContent } from '@/features/toolGuides/ToolGuide';
import { toolGuideFor } from '@/features/toolGuides/guides';

const PUBLIC_DOCUMENTS = {
  '/legal': LegalOverviewPage,
  '/legal/privacy': PrivacyPage,
  '/legal/connections': ConnectionsPage,
  '/legal/terms': TermsPage,
  '/legal/licenses': LicensesPage,
  '/legal/accessibility': AccessibilityPage,
  '/legal/contact': ContactPage,
  '/site-map': SiteMapPage,
  '/changelog': ChangelogPage,
  '/guides': GuidesPage,
  '/guides/first-character': FirstCharacterGuidePage,
  '/premade-characters': PremadesPage,
};

function publicElement(rest: string): ReactNode {
  const premade = /^\/premade-characters\/([^/]+)$/.exec(rest)?.[1];
  if (premade && findPremade(premade)) return <PremadePage id={premade} />;
  const guide = /^\/guides\/([^/]+)$/.exec(rest)?.[1];
  if (isGuideSlug(guide)) return <GuideArticlePage slug={guide} />;
  const Page = PUBLIC_DOCUMENTS[rest as keyof typeof PUBLIC_DOCUMENTS];
  return Page ? <Page /> : null;
}

export { markupToPlainText };

export function renderPublicPage(path: string): string | null {
  const page = publicElement(stripLocale(path).rest.replace(/\/+$/, ''));
  return page ? renderReading(<StaticShell>{page}</StaticShell>, path) : null;
}

export function renderToolGuide(path: string): string {
  const id = toolGuideFor(stripLocale(path).rest);
  return id ? renderReading(<ToolGuideContent id={id} />, path) : '';
}

export function renderStaticShell(content: string, path: string): string {
  return renderReading(<StaticShell content={content} />, path);
}

function renderReading(content: ReactNode, path: string): string {
  return renderToStaticMarkup(
    <MemoryRouter initialEntries={[path]}>
      <StaticReading value>{content}</StaticReading>
    </MemoryRouter>,
  );
}

export function renderBookChapter(entry: Entry, path: string): string {
  return renderReading(
    <article className="prerendered-chapter">
      <EntryRenderer entries={[entry]} />
    </article>,
    path,
  );
}

export function renderMonster(monster: MonsterEntry, path: string): string {
  return renderReading(
    isFumbleHomebrew(monster) ? (
      <FumbleDetail item={monster} />
    ) : (
      <MonsterDetail monster={monster} />
    ),
    path,
  );
}
