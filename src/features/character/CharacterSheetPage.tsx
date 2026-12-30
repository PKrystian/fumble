import { useCallback, useState, type ReactNode } from 'react';
import { useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  FileText,
  MonitorUp,
  Settings,
  Skull,
  TrendingUp,
} from 'lucide-react';
import {
  DndContext,
  type DragEndEvent,
  DragOverlay,
  type DragStartEvent,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { diceText } from '@/features/dice/diceText';
import { ActionMenu } from '@/features/ui/ActionMenu';
import { downloadBlob, downloadTextFile } from '@/features/storage/downloadFile';
import { Button } from '@/features/ui/primitives';
import { buttonClass } from '@/features/ui/styles';
import { Link } from '@/i18n/path';
import { useNavigate } from '@/i18n/pathUtils';
import { useT } from '@/i18n/useT';
import { characterStatblock } from '@/features/monsters/fromCharacter';
import { useMonsterBuilderStore } from '@/features/monsters/store';
import { confirmDialog } from '@/features/ui/confirmStore';
import { useSeo } from '@/seo/useSeo';
import { characterFileText, safeFilename } from './characterData';
import { CharacterDataNotice } from './CharacterDataNotice';
import { CharacterSettingsModal } from './CharacterSettingsModal';
import { HitPointsPanel } from './HitPointsPanel';
import { LevelUpDialog } from './LevelUpDialog';
import { CharacterVttDialog } from '@/features/vtt/VttExportDialog';
import { MAX_CHARACTER_LEVEL } from './levelUp';
import {
  LAYOUT_ZONES,
  findPanelZone,
  layoutSnapshot,
  useLayoutStore,
} from './layoutStore';
import { attackRows } from './attacks';
import { ownShape, ABILITY_KEYS, type AbilityKey, type Character } from './model';
import {
  AbilityScoresPanel,
  CombatPanel,
  IdentityHeader,
  PassivesPanel,
  ProficienciesPanel,
  SavingThrowsPanel,
  SessionLogQuickPanel,
  SkillsPanel,
  SpellcastingPanel,
  type UpdateCharacter,
} from './sections';
import { TrackingPanel } from './TrackingPanel';
import type { ClassResource } from './classResources';
import { ResourcesPanel } from './ResourcesPanel';
import { SheetStatusBar } from './SheetStatusBar';
import { SortablePanel, SortableZone } from './SortablePanel';
import { useWideLayout } from './layoutMeta';
import type { SpellIndex } from './compendiumSync';
import { SheetSyncContext, useSheetSync } from './sync';
import { useLinkedSpellbook } from './spellbookLink';
import { SheetTabs } from './tabs';
import { useCharacter, useCharacterStore } from './store';
import { ownNameFor } from './ownContent';
import { useCharacterLabels } from './useCharacterLabels';
import { useRelocalizedContent } from './relocalize';
import { ShareButton } from '@/features/share/ShareButton';
import { LiveSheetButton } from '@/features/live/LiveWidgets';

type SheetEdition = '2024' | '2014';

export function CharacterSheetPage() {
  const { t } = useT();
  const { id } = useParams();
  const character = useCharacter(id);
  const updateCharacter = useCharacterStore((state) => state.updateCharacter);
  const update = useCallback<UpdateCharacter>(
    (patch) => updateCharacter(id!, patch),
    [id, updateCharacter],
  );
  const sync = useSheetSync(character, update);
  useLinkedSpellbook(character, update, sync.spellIndex);
  useRelocalizedContent(character, update);
  useSeo(character?.name || t('character.unnamed'), undefined, false);

  if (!character) {
    return (
      <div className="page-shell page-shell-wide">
        <h1 className="page-title">{t('character.sheet.notFoundTitle')}</h1>
        <p className="page-description mb-6">{t('character.sheet.notFound')}</p>
        <CharacterDataNotice />
        <Link to="/character" className={buttonClass({ variant: 'primary' })}>
          {t('character.sheet.backToCharacters')}
        </Link>
      </div>
    );
  }

  return (
    <SheetSyncContext.Provider value={sync.computed}>
      <CharacterSheetBody
        character={character}
        update={update}
        computed={sync.computed}
        classResources={sync.resources}
        spellIndex={sync.spellIndex}
        missing={sync.missing}
      />
    </SheetSyncContext.Provider>
  );
}

function CharacterSheetBody({
  character,
  update,
  computed,
  classResources,
  spellIndex,
  missing,
}: {
  character: Character;
  update: UpdateCharacter;
  computed: Partial<Character> | null;
  classResources: readonly ClassResource[];
  spellIndex: SpellIndex;
  missing: readonly string[];
}) {
  const { t, locale } = useT();
  const labels = useCharacterLabels();
  const wide = useWideLayout();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [levelUp, setLevelUp] = useState<'level' | 'class' | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null);
  const [vttOpen, setVttOpen] = useState(false);
  const [layoutMessage, setLayoutMessage] = useState('');
  const [exporting, setExporting] = useState<SheetEdition | null>(null);
  const zones = useLayoutStore((s) => s.zones);
  const mobileOrder = useLayoutStore((s) => s.mobileOrder);
  const movePanel = useLayoutStore((s) => s.movePanel);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
  );
  const name = character.name.trim() || t('character.unnamed');
  const label = labels(character);
  const navigate = useNavigate();
  const summary = [
    t('character.list.level', { level: character.level }),
    label.className,
    label.species,
  ]
    .filter(Boolean)
    .join(' - ');

  const panelElements: Record<string, ReactNode> = {
    abilities: <AbilityScoresPanel character={character} update={update} />,
    savingThrows: <SavingThrowsPanel character={character} update={update} />,
    passives: <PassivesPanel character={character} />,
    combat: <CombatPanel character={character} update={update} />,
    hitPoints: <HitPointsPanel character={character} update={update} />,
    resources: (
      <ResourcesPanel character={character} update={update} computed={classResources} />
    ),
    tabs: <SheetTabs character={character} update={update} />,
    skills: <SkillsPanel character={character} update={update} />,
    proficiencies: <ProficienciesPanel character={character} update={update} />,
    tracking: <TrackingPanel character={character} update={update} />,
    spellcasting: <SpellcastingPanel character={character} />,
    sessionLog: <SessionLogQuickPanel />,
  };

  const currentSize = () => {
    const prefix = `${t('creator.species.size')}: `;
    const chosen = character.features.find((feature) => feature.name.startsWith(prefix));
    return chosen?.name.slice(prefix.length) ?? label.size;
  };

  const toStatblock = async () => {
    const current = useMonsterBuilderStore.getState().draft;
    if (
      current.name.trim() &&
      !(await confirmDialog(
        t('npcStatblock.confirm', { current: current.name.trim(), name }),
        { confirmLabel: t('monsterBuilder.start.replace') },
      ))
    )
      return;
    useMonsterBuilderStore
      .getState()
      .load(
        characterStatblock(
          ownShape(character),
          { species: label.species, size: currentSize() },
          t,
        ),
      );
    navigate('/dm/monster-builder');
  };

  const exportJson = () => {
    try {
      downloadTextFile(
        characterFileText([character], layoutSnapshot()),
        `${safeFilename(name, 'character')}.json`,
      );
      setMessage({ text: t('character.sheet.exported'), error: false });
    } catch {
      setMessage({ text: t('character.data.downloadFailed'), error: true });
    }
  };

  const exportPdf = async (edition: SheetEdition) => {
    setExporting(edition);
    setMessage({ text: t('character.sheet.filling'), error: false });
    try {
      const { fillCharacterSheetPdf } = await import('./pdfExport');
      const own = ownShape(character);
      const blob = await fillCharacterSheetPdf(
        own,
        edition,
        {
          className: label.className,
          subclass: label.subclass,
          species: label.species,
          background: label.background,
        },
        {
          attacks: attackRows(own, t),
          spells: spellIndex,
          size: currentSize(),
          labels: {
            feet: (value) => t('npcStatblock.speed.walk', { value }),
            dice: (value) => diceText(value, locale),
            armor: t('character.sheet.proficiencies.armor'),
            weapons: t('character.sheet.proficiencies.weapons'),
            tools: t('character.sheet.proficiencies.tools'),
            languages: t('character.sheet.proficiencies.languages'),
            abilities: Object.fromEntries(
              ABILITY_KEYS.map((key) => [key, t(`character.sheet.abilities.${key}`)]),
            ) as Record<AbilityKey, string>,
            species: t('character.sheet.fields.species'),
            background: t('character.sheet.fields.background'),
          },
        },
      );
      downloadBlob(blob, `${safeFilename(name, 'character')}-${edition}.pdf`);
      setMessage({ text: t('character.sheet.pdfReady', { edition }), error: false });
    } catch {
      setMessage({
        text: t('character.sheet.pdfFailedMessage', { edition }),
        error: true,
      });
    } finally {
      setExporting(null);
    }
  };

  const handleDragStart = (event: DragStartEvent) => setActiveId(String(event.active.id));
  const handleDragEnd = (event: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = event;
    if (!over) return;
    const zone = findPanelZone(zones, String(over.id));
    if (!zone) return;
    movePanel(String(active.id), zone, zones[zone].indexOf(String(over.id)));
  };

  return (
    <div className="page-shell page-shell-wide" data-accent={character.accent}>
      <Link to="/character" className="back-link">
        <ArrowLeft size={16} aria-hidden="true" /> {t('character.list.title')}
      </Link>
      <header className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-[1_1_18rem]">
          <h1 className="page-title">{name}</h1>
          {summary && <p className="page-description mt-1">{summary}</p>}
        </div>
        <div className="grid w-full grid-cols-[repeat(auto-fit,minmax(min(100%,9.5rem),1fr))] gap-2 sm:flex sm:w-auto sm:flex-wrap lg:justify-end">
          <Button
            variant="primary"
            disabled={character.level >= MAX_CHARACTER_LEVEL}
            onClick={() => setLevelUp('level')}
          >
            <TrendingUp size={16} aria-hidden="true" /> {t('character.levelUp.open')}
          </Button>
          <Button onClick={() => setSettingsOpen(true)}>
            <Settings size={16} aria-hidden="true" /> {t('character.sheet.settings')}
          </Button>
          <ActionMenu
            label={t('common.exportOptions')}
            buttonClassName="w-full"
            items={[
              {
                id: 'json',
                label: t('character.sheet.export'),
                icon: <Download size={16} aria-hidden="true" />,
                onSelect: exportJson,
              },
              ...(['2024', '2014'] as const).map((edition) => ({
                id: `pdf-${edition}`,
                label: t('character.sheet.sheetEdition', { edition }),
                icon: <FileText size={16} aria-hidden="true" />,
                disabled: exporting !== null,
                onSelect: () => void exportPdf(edition),
              })),
              {
                id: 'statblock',
                label: t('npcStatblock.action'),
                icon: <Skull size={16} aria-hidden="true" />,
                onSelect: () => void toStatblock(),
              },
              {
                id: 'vtt',
                label: t('vtt.action'),
                icon: <MonitorUp size={16} aria-hidden="true" />,
                onSelect: () => setVttOpen(true),
              },
            ]}
          />
          <ShareButton
            entry={{ kind: 'character', data: character }}
            className="w-full sm:w-auto"
          />
          <LiveSheetButton characterId={character.id} />
        </div>
      </header>

      <CharacterDataNotice />
      {missing.length > 0 && (
        <p role="status" className="notice mb-4">
          {t('character.sheet.missingOwn', {
            names: missing
              .map(
                (value) =>
                  ownNameFor(value, character.ownNames) ?? value.replace(/\|.*$/, ''),
              )
              .join(', '),
          })}
        </p>
      )}
      {message && (
        <p
          role={message.error ? 'alert' : 'status'}
          className={`mb-4 ${message.error ? 'notice notice-error' : 'notice'}`}
        >
          {message.text}
        </p>
      )}

      <SheetStatusBar
        character={character}
        update={update}
        onLevelUp={() => setLevelUp('level')}
      />

      {vttOpen && (
        <CharacterVttDialog character={character} onClose={() => setVttOpen(false)} />
      )}
      {levelUp && (
        <LevelUpDialog
          character={character}
          addClass={levelUp === 'class'}
          onClose={() => setLevelUp(null)}
          onDone={(patch) => {
            update(patch);
            setLevelUp(null);
            setMessage({
              text: t('character.levelUp.done', {
                name,
                level: patch.level ?? character.level,
              }),
              error: false,
            });
          }}
        />
      )}
      {settingsOpen && (
        <CharacterSettingsModal
          character={character}
          update={update}
          computed={computed}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      <p role="status" className="sr-only">
        {layoutMessage}
      </p>

      <div className="flex flex-col gap-4">
        <IdentityHeader
          character={character}
          update={update}
          onAddClass={() => setLevelUp('class')}
        />

        {wide ? (
          <DndContext
            sensors={sensors}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={() => setActiveId(null)}
          >
            <div className="grid grid-cols-12 gap-4">
              {LAYOUT_ZONES.map((zone) => (
                <div
                  key={zone}
                  className={zone === 'center' ? 'col-span-6' : 'col-span-3'}
                >
                  <SortableZone panelIds={zones[zone]}>
                    {zones[zone].map((panelId) => (
                      <SortablePanel
                        key={panelId}
                        id={panelId}
                        wide
                        onMoved={setLayoutMessage}
                      >
                        {panelElements[panelId]}
                      </SortablePanel>
                    ))}
                  </SortableZone>
                </div>
              ))}
            </div>
            <DragOverlay dropAnimation={{ duration: 200, easing: 'ease-out' }}>
              {activeId && (
                <div className="opacity-95 shadow-2xl shadow-black/50">
                  {panelElements[activeId]}
                </div>
              )}
            </DragOverlay>
          </DndContext>
        ) : (
          <DndContext>
            <SortableZone panelIds={mobileOrder}>
              {mobileOrder.map((panelId) => (
                <SortablePanel
                  key={panelId}
                  id={panelId}
                  wide={false}
                  onMoved={setLayoutMessage}
                >
                  {panelElements[panelId]}
                </SortablePanel>
              ))}
            </SortableZone>
          </DndContext>
        )}
      </div>
    </div>
  );
}
