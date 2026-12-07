export const BULLETIN_CATEGORIES = ['Announcement', 'Holiday', 'Policy', 'Event', 'General'] as const;

export type BulletinCategory = (typeof BULLETIN_CATEGORIES)[number];
