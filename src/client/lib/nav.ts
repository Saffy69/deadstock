/** Client routes. The hall is the daily game; the rest are the club. */
export type View =
  | 'menu'
  | 'hall'
  | 'collection'
  | 'market'
  | 'rostrum'
  | 'leaders'
  | 'profile';

export const VIEW_TITLE: Record<View, string> = {
  menu: 'The club',
  hall: 'The hall',
  collection: 'Collection',
  market: 'Market',
  rostrum: 'Rostrum',
  leaders: 'Leaderboards',
  profile: 'Profile',
};
