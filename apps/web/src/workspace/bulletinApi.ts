import { apiFetch } from '../lib/api';

export const BULLETIN_CATEGORIES = ['Announcement', 'Holiday', 'Policy', 'Event', 'General'] as const;

export type BulletinCategory = (typeof BULLETIN_CATEGORIES)[number];

export type BulletinDto = {
  id: string;
  title: string;
  category: string;
  content: string;
  noticeDate: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
};

export type BulletinInput = {
  title: string;
  category: string;
  content: string;
  noticeDate: string;
};

export function fetchBulletins() {
  return apiFetch<BulletinDto[]>('/api/v1/bulletins');
}

export function createBulletin(input: BulletinInput) {
  return apiFetch<BulletinDto>('/api/v1/bulletins', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateBulletin(id: string, input: BulletinInput) {
  return apiFetch<BulletinDto>(`/api/v1/bulletins/${id}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deleteBulletin(id: string) {
  return apiFetch<{ ok: boolean }>(`/api/v1/bulletins/${id}`, { method: 'DELETE' });
}
