export const FUMBLE_SOURCE = 'Fumble';

export const FUMBLE_CAMPAIGNS = [
  {
    id: 'grobowiec-zaglady',
    labelKey: 'homebrew.fumbleCampaigns.tombOfAnnihilation',
  },
  {
    id: 'krysztalowa-sfera',
    labelKey: 'homebrew.fumbleCampaigns.crystalSphere',
  },
  {
    id: 'glod-smoka',
    labelKey: 'homebrew.fumbleCampaigns.dragonHunger',
  },
  {
    id: 'siedmiu-zbiegow',
    labelKey: 'homebrew.fumbleCampaigns.sevenFugitives',
  },
  {
    id: 'wedrowcy-granic',
    labelKey: 'homebrew.fumbleCampaigns.borderWanderers',
  },
] as const;

export type FumbleCampaignId = (typeof FUMBLE_CAMPAIGNS)[number]['id'];
