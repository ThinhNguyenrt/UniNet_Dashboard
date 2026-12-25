/**
 * Định nghĩa kiểu dữ liệu và hằng số cho chức năng Báo cáo vi phạm cộng đồng (Community Reports)
 * Hỗ trợ song song Bài đăng (Post) và Dự án (Project)
 * Tuân thủ hợp đồng API trong UniNet_BE (Controller: CommunityController, Service: CommunityService.Reports)
 */

export const ContentReportStatus = {
  Open: 0, // Chờ xử lý
  Resolved: 1, // Không vi phạm (giữ nguyên trạng thái bài / dự án)
  Dismissed: 2, // Xác nhận vi phạm (isViolation = true -> ẩn bài đăng / ẩn dự án & đóng tuyển)
} as const;
export type ContentReportStatus = (typeof ContentReportStatus)[keyof typeof ContentReportStatus];

export type ContentReportTargetType = 'Post' | 'Project';

export const PostStatus = {
  PendingReview: 0, // Chờ duyệt
  Published: 1, // Đang hiển thị / Công khai
  Hidden: 2, // Đã ẩn
  Blocked: 3, // Bị chặn
} as const;
export type PostStatus = (typeof PostStatus)[keyof typeof PostStatus];

export const ProjectStatus = {
  Pending: 0, // Chờ xử lý / Khởi tạo
  Active: 1, // Đang hoạt động
  Completed: 2, // Hoàn thành
  Hidden: 3, // Đã ẩn (thay Rejected cũ)
} as const;
export type ProjectStatus = (typeof ProjectStatus)[keyof typeof ProjectStatus];

export const contentReportStatusLabels: Record<number, string> = {
  [ContentReportStatus.Open]: 'Chờ xử lý',
  [ContentReportStatus.Resolved]: 'Không vi phạm',
  [ContentReportStatus.Dismissed]: 'Xác nhận vi phạm',
};

export const projectReportStatusLabels: Record<number, string> = {
  [ContentReportStatus.Open]: 'Chờ xử lý',
  [ContentReportStatus.Resolved]: 'Không vi phạm',
  [ContentReportStatus.Dismissed]: 'Vi phạm (đã xử lý ẩn)',
};

export function getContentReportStatusLabel(
  status: number,
  targetType?: ContentReportTargetType | null
): string {
  if (targetType === 'Project') {
    return projectReportStatusLabels[status] ?? 'Không xác định';
  }
  return contentReportStatusLabels[status] ?? 'Không xác định';
}

export const postStatusLabels: Record<number, string> = {
  [PostStatus.PendingReview]: 'Chờ duyệt',
  [PostStatus.Published]: 'Đang hiển thị',
  [PostStatus.Hidden]: 'Đã ẩn',
  [PostStatus.Blocked]: 'Bị chặn',
};

export const projectStatusLabels: Record<number, string> = {
  [ProjectStatus.Pending]: 'Chờ xử lý',
  [ProjectStatus.Active]: 'Đang hoạt động',
  [ProjectStatus.Completed]: 'Hoàn thành',
  [ProjectStatus.Hidden]: 'Đã ẩn',
};

export const COMMUNITY_REPORT_ERROR_MESSAGES: Record<string, string> = {
  INVALID_PAGE: 'Tham số phân trang không hợp lệ.',
  INVALID_REPORT_STATUS: 'Trạng thái báo cáo không hợp lệ.',
  INVALID_REPORT_TARGET: 'Loại đối tượng báo cáo không hợp lệ.',
  REVIEW_DECISION_REQUIRED: 'Vui lòng chọn kết quả xử lý báo cáo.',
  FORBIDDEN: 'Bạn không có quyền xử lý báo cáo.',
  REPORT_NOT_FOUND: 'Không tìm thấy báo cáo.',
  PROJECT_NOT_FOUND: 'Không tìm thấy dự án liên quan.',
  REPORT_ALREADY_REVIEWED: 'Báo cáo đã được xử lý. Vui lòng tải lại.',
  PROJECT_VERIFICATION_PROTECTED: 'Dự án đã đạt hoặc đang chờ thẩm định nên không thể ẩn.',
};

export const REVIEW_SUCCESS_MESSAGES = {
  violation: 'Đã xác nhận vi phạm và xử lý báo cáo.',
  noViolation: 'Đã xác nhận báo cáo không vi phạm.',
} as const;

export interface HubProjectDocument {
  id?: string | null;
  url?: string | null;
  name?: string | null;
  title?: string | null;
  type?: string | null;
  metadata?: string | Record<string, unknown> | null;
  sizeBytes?: number | null;
  uploadedAt?: string | null;
  uploadedBy?: HubProjectCreator | null;
}

export interface HubProjectMedia {
  id?: string | null;
  url?: string | null;
  name?: string | null;
  type?: string | null;
}

export interface HubProjectLink {
  label?: string | null;
  name?: string | null;
  url?: string | null;
  type?: string | null;
}

export interface HubProjectResults {
  problem?: string | null;
  solution?: string | null;
  objectives?: string[] | null;
  achievements?: string[] | null;
  expectedProduct?: string | null;
  expectedValue?: string | null;
  expectedGrowth?: string | null;
}

export interface HubProjectDetails {
  description?: string | null;
  features?: string | string[] | null;
  results?: HubProjectResults | string | string[] | null;
  documents?: HubProjectDocument[] | null;
  media?: (string | HubProjectMedia)[] | null;
  links?: (string | HubProjectLink)[] | null;
  startDate?: string | null;
  actualEndDate?: string | null;
  completedAt?: string | null;
  startDateIsCreationDate?: boolean;
}

export interface HubProjectPosition {
  id?: string | null;
  name?: string | null;
  title?: string | null;
  quantity?: number | null;
  technologies?: string[] | null;
  skills?: string[] | null;
  jobDescription?: string | null;
  requirements?: string | string[] | null;
  benefits?: string | string[] | null;
}

export interface HubProjectRecruitment {
  description?: string | null;
  deadline?: string | null;
  status?: number | string | null;
  positions?: HubProjectPosition[] | null;
}

export interface HubProjectMember {
  id?: string | null;
  userId?: string | null;
  fullName?: string | null;
  name?: string | null;
  avatarUrl?: string | null;
  role?: string | number | null;
  positionId?: string | null;
  positionName?: string | null;
  joinedAt?: string | null;
  status?: number | string | null;
}

export interface HubProjectVerification {
  status?: string | null; // Verified | Failed | Pending | Cancelled
  totalScore?: number | null;
  finalizedAt?: string | null;
  verifiedAt?: string | null;
  assessor?: string | { id?: string | null; fullName?: string | null; name?: string | null } | null;
  assessorName?: string | null;
  projectVersion?: number | null;
}

export interface HubProjectCreator {
  id?: string | null;
  userId?: string | null;
  fullName?: string | null;
  name?: string | null;
  avatarUrl?: string | null;
}

export interface HubProject {
  id: string;
  title?: string | null;
  logoUrl?: string | null;
  description?: string | null;
  creator?: HubProjectCreator | string | null;
  creatorName?: string | null;
  specialization?: string | { id?: string | null; name?: string | null } | null;
  specializationName?: string | null;
  technologies?: string[] | null;
  status?: number | null;
  visibility?: number | string | null;
  createdAt?: string | null;
  updatedAt?: string | null;
  details?: HubProjectDetails | null;
  recruitment?: HubProjectRecruitment | null;
  members?: HubProjectMember[] | null;
  verification?: HubProjectVerification | null;
  version?: number | null;
  currentVersionVerificationStatus?: string | null;
}

export interface ContentReportResponse {
  id: string; // Report ID (UUID)
  postId: string | null; // Post ID (UUID), null nếu targetType = Project
  reporterUserId: string; // Reporter user UUID
  reporterName: string; // Tên người gửi báo cáo
  reason: string; // Lý do báo cáo
  status: ContentReportStatus; // Trạng thái báo cáo: 0 = Open, 1 = Resolved, 2 = Dismissed
  createdAt: string; // ISO 8601 thời điểm gửi báo cáo
  postStatus: PostStatus | null; // Trạng thái bài đăng (null nếu là Project)
  isPostDeleted: boolean; // Bài đăng đã bị xóa mềm hay chưa
  authorUserId: string; // Author user UUID
  authorName: string; // Tên tác giả bài đăng / dự án
  description: string | null; // Nội dung bài đăng / mô tả ngắn
  mediaUrls: string[]; // Danh sách link ảnh đính kèm bài đăng
  projectId?: string | null; // Project ID (UUID), null nếu targetType = Post
  targetType?: ContentReportTargetType; // 'Post' | 'Project'
  projectTitle?: string | null; // Tên dự án (khi targetType = Project)
  projectStatus?: ProjectStatus | null; // Trạng thái dự án: 0=Pending, 1=Active, 2=Completed, 3=Hidden
  project?: HubProject | null; // Full HubProject chỉ có ở GET /community/reports/{reportId}
}

export interface ContentReportQuery {
  targetType?: ContentReportTargetType; // 'Post' | 'Project' (bỏ để lấy cả hai)
  status?: number; // 0 = Open, 1 = Resolved, 2 = Dismissed (không truyền để lấy Tất cả)
  page?: number; // 1–1000000
  pageSize?: number; // 1–50
}

export interface ReviewContentReportRequest {
  isViolation: boolean;
}
