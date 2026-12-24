export type AccountStatus = 0 | 1 | 2 | 3;

export const accountStatusLabels: Record<AccountStatus, string> = {
  0: 'Chờ kích hoạt',
  1: 'Đang hoạt động',
  2: 'Đã khóa',
  3: 'Đã xóa',
};

export const accountStatusStyles: Record<
  AccountStatus,
  { bg: string; text: string; border: string }
> = {
  0: {
    bg: 'bg-amber-50',
    text: 'text-amber-700',
    border: 'border-amber-200',
  },
  1: {
    bg: 'bg-emerald-50',
    text: 'text-emerald-700',
    border: 'border-emerald-200',
  },
  2: {
    bg: 'bg-red-50',
    text: 'text-red-700',
    border: 'border-red-200',
  },
  3: {
    bg: 'bg-slate-100',
    text: 'text-slate-600',
    border: 'border-slate-200',
  },
};

export interface AdminAssessorQuery {
  page?: number;
  pageSize?: number;
  keyword?: string;
  status?: 0 | 1 | 2;
  specializationId?: string;
}

export interface AssessorSpecialization {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
}

export interface AdminAssessorListItem {
  accountId: string;
  profileId: string;
  onboardingId: string | null;
  fullName: string;
  email: string;
  avatarUrl: string | null;
  jobTitle: string | null;
  yearsOfExperience: number | null;
  specializations: AssessorSpecialization[];
  status: AccountStatus;
  isVerified: boolean;
  createdAt: string;
  activatedAt: string | null;
}

export interface AdminAssessorsResponse {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  items: AdminAssessorListItem[];
}

export interface AssessorProfileDetails {
  jobTitle: string | null;
  companyName: string | null;
  yearsOfExperience: number;
  expertise: string[] | null;
  education: string | null;
  university: string | null;
  linkedInUrl: string | null;
  gitHubUrl: string | null;
  portfolioUrl: string | null;
}

export interface AdminAssessorDetail {
  accountId: string;
  profileId: string;
  onboardingId: string | null;
  role: 2;
  status: AccountStatus;
  email: string;
  emailVerified: boolean;
  isVerified: boolean;
  fullName: string;
  nickname: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  bio: string | null;
  contactEmail: string | null;
  phone: string | null;
  address: string | null;
  assessorJson: AssessorProfileDetails | null;
  specializations: AssessorSpecialization[];
  createdAt: string;
  updatedAt: string;
  activatedAt: string | null;
}

export const formatAssessorDateTime = (dateStr?: string | null): string => {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
};

export const formatAssessorDate = (dateStr?: string | null): string => {
  if (!dateStr) return '—';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(date);
};

export const isSafeHttpUrl = (url?: string | null): url is string => {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

