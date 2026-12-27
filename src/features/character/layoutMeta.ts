import { useMinWidth } from '@/features/ui/viewport';

export const PANEL_TITLE_KEYS: Record<string, string> = {
  abilities: 'character.sheet.panels.abilityScores',
  savingThrows: 'character.sheet.panels.savingThrows',
  passives: 'character.sheet.panels.passiveSenses',
  combat: 'character.sheet.panels.combat',
  hitPoints: 'character.sheet.panels.hitPoints',
  resources: 'character.sheet.panels.resources',
  tabs: 'character.sheet.panels.details',
  skills: 'character.sheet.panels.skills',
  proficiencies: 'character.sheet.panels.proficienciesLanguages',
  tracking: 'character.sheet.panels.defensesTracking',
  spellcasting: 'character.sheet.panels.spellcasting',
  sessionLog: 'character.sheet.panels.sessionLog',
};

export function useWideLayout(): boolean {
  return useMinWidth(1280);
}
