/**
 * Dua Request & Islamic Consultation Types
 */

export type DuaCategory = 'dua' | 'advice' | 'personal' | 'other';

export type RequestStatus = 'pending' | 'answered' | 'closed';

export type UserGender = 'male' | 'female' | 'unspecified';
import type { ResponderId } from '@/constants/responders';

export type DuaThreadRole = 'user' | 'assistant';

export interface DuaThreadTurn {
  role: DuaThreadRole;
  text: string;
  at: string;
}

export interface DuaRequest {
  id: string;
  userId: string;
  category: DuaCategory;
  message: string;
  gender?: UserGender;
  isAnonymous: boolean;
  /** Required for new submissions; optional only for legacy cached rows. */
  responderId?: ResponderId;
  responderName?: string;
  status: RequestStatus;
  createdAt: Date;
  answeredAt?: Date;
  response?: string;
  reviewerId?: string;
  reviewerName?: string;
  /** Client idempotency key — retries must reuse the same value. */
  clientRequestId?: string;
  /** When this row continues an earlier answered request. */
  parentRequestId?: string;
  /** Ordered conversation turns for follow-ups. */
  thread?: DuaThreadTurn[];
}

/** Local offline / unresolved submissions not yet acknowledged by the server. */
export function isQueuedDuaRequest(request: Pick<DuaRequest, 'id'> | string): boolean {
  const id = typeof request === 'string' ? request : request.id;
  return id.startsWith('offline_') || id.startsWith('accepted_');
}

export interface UserMetadata {
  id: string;
  deviceToken?: string;
  notificationEnabled: boolean;
  createdAt: Date;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string;
  role: 'reviewer' | 'admin';
  isActive: boolean;
}

export interface CategoryInfo {
  id: DuaCategory;
  nameDari: string;
  namePashto: string;
  nameEnglish: string;
  nameTurkish: string;
  nameArabic: string;
  icon: string;
  description: string;
}

export const DUA_CATEGORIES: CategoryInfo[] = [
  {
    id: 'dua',
    nameDari: 'دعای خیر',
    namePashto: 'دعا',
    nameEnglish: 'Dua request',
    nameTurkish: 'Dua isteği',
    nameArabic: 'دعاء الخير',
    icon: 'favorite',
    description: 'درخواست دعای خیر و طلب رحمت',
  },
  {
    id: 'advice',
    nameDari: 'مشورت شرعی',
    namePashto: 'شرعي مشوره',
    nameEnglish: 'Religious guidance',
    nameTurkish: 'Dinî rehberlik',
    nameArabic: 'مشورة شرعية',
    icon: 'school',
    description: 'راهنمایی و مشورت طبق فقه حنفی',
  },
  {
    id: 'personal',
    nameDari: 'مسائل شخصی',
    namePashto: 'شخصي مسایل',
    nameEnglish: 'Personal matters',
    nameTurkish: 'Kişisel konular',
    nameArabic: 'مسائل شخصية',
    icon: 'person',
    description: 'مسائل و مشکلات شخصی',
  },
  {
    id: 'other',
    nameDari: 'سایر',
    namePashto: 'نور',
    nameEnglish: 'Other',
    nameTurkish: 'Diğer',
    nameArabic: 'أخرى',
    icon: 'help',
    description: 'سایر درخواست‌ها',
  },
];

export const STATUS_INFO: Record<RequestStatus, { nameDari: string; namePashto: string; color: string }> = {
  pending: {
    nameDari: 'در انتظار',
    namePashto: 'پاتې',
    color: '#F59E0B',
  },
  answered: {
    nameDari: 'پاسخ داده شده',
    namePashto: 'ځواب شوی',
    color: '#10B981',
  },
  closed: {
    nameDari: 'بسته شده',
    namePashto: 'تړل شوی',
    color: '#6B7280',
  },
};

export const GENDER_INFO: Record<UserGender, { nameDari: string; namePashto: string }> = {
  male: {
    nameDari: 'برادر',
    namePashto: 'ورور',
  },
  female: {
    nameDari: 'خواهر',
    namePashto: 'خور',
  },
  unspecified: {
    nameDari: 'نامشخص',
    namePashto: 'نامعلوم',
  },
};
