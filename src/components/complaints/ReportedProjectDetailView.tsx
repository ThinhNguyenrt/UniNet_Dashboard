import React from 'react';
import {
  FolderKanban,
  FileText,
  ExternalLink,
  Users,
  Briefcase,
  ShieldCheck,
  Calendar,
  Link2,
  Image as ImageIcon,
  Award,
  Layers,
  Globe,
} from 'lucide-react';
import {
  ProjectStatus,
  projectStatusLabels,
  type HubProject,
  type HubProjectMedia,
  type HubProjectLink,
  type HubProjectResults,
} from '../../types/community-report';

interface ReportedProjectDetailViewProps {
  project?: HubProject | null;
  fallbackTitle?: string | null;
  fallbackStatus?: ProjectStatus | null;
  fallbackAuthor?: string | null;
  fallbackDescription?: string | null;
  onPreviewImage: (url: string) => void;
}

const formatDate = (iso?: string | null): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(d);
};

const formatDateOnly = (iso?: string | null): string => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('vi-VN', {
    dateStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  }).format(d);
};

const renderProjectStatusBadge = (status?: number | null) => {
  if (status === null || status === undefined) return <span className="text-slate-400">—</span>;
  const label = projectStatusLabels[status] ?? `Trạng thái ${status}`;
  const styles =
    status === ProjectStatus.Active
      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
      : status === ProjectStatus.Completed
      ? 'bg-blue-50 text-blue-700 border-blue-200'
      : status === ProjectStatus.Hidden
      ? 'bg-rose-50 text-rose-700 border-rose-200 font-bold'
      : 'bg-amber-50 text-amber-700 border-amber-200';
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium border ${styles}`}>
      {label}
    </span>
  );
};

const renderVerificationStatusBadge = (status?: string | null) => {
  if (!status) return <span className="text-slate-400 text-xs">Chưa có hồ sơ</span>;
  const normalized = status.toLowerCase();
  const labelMap: Record<string, string> = {
    verified: 'Đạt chuẩn',
    failed: 'Không đạt',
    pending: 'Đang chờ thẩm định',
    cancelled: 'Đã hủy',
    notverified: 'Chưa thẩm định',
  };
  const styleMap: Record<string, string> = {
    verified: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    failed: 'bg-rose-50 text-rose-700 border-rose-200',
    pending: 'bg-amber-50 text-amber-700 border-amber-200',
    cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
  };
  return (
    <span
      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
        styleMap[normalized] || 'bg-slate-100 text-slate-700 border-slate-200'
      }`}
    >
      <ShieldCheck className="w-3.5 h-3.5" />
      {labelMap[normalized] || status}
    </span>
  );
};

const getCreatorName = (project?: HubProject | null, fallback?: string | null): string => {
  if (project?.creatorName?.trim()) return project.creatorName.trim();
  if (typeof project?.creator === 'string' && project.creator.trim()) return project.creator.trim();
  if (project?.creator && typeof project.creator === 'object') {
    return project.creator.fullName?.trim() || project.creator.name?.trim() || fallback?.trim() || '—';
  }
  return fallback?.trim() || '—';
};

const getSpecializationName = (project?: HubProject | null): string => {
  if (project?.specializationName?.trim()) return project.specializationName.trim();
  if (typeof project?.specialization === 'string' && project.specialization.trim()) {
    return project.specialization.trim();
  }
  if (project?.specialization && typeof project.specialization === 'object') {
    return project.specialization.name?.trim() || '—';
  }
  return '—';
};

const getAssessorName = (project?: HubProject | null): string => {
  const v = project?.verification;
  if (!v) return '—';
  if (v.assessorName?.trim()) return v.assessorName.trim();
  if (typeof v.assessor === 'string' && v.assessor.trim()) return v.assessor.trim();
  if (v.assessor && typeof v.assessor === 'object') {
    return v.assessor.fullName?.trim() || v.assessor.name?.trim() || '—';
  }
  return '—';
};

const renderTextOrList = (value?: string | string[] | null) => {
  if (!value) return null;
  if (Array.isArray(value)) {
    const items = value.map((item) => String(item).trim()).filter(Boolean);
    if (items.length === 0) return null;
    return (
      <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
        {items.map((item, idx) => (
          <li key={idx}>{item}</li>
        ))}
      </ul>
    );
  }
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">{trimmed}</p>;
};

const renderResults = (results?: HubProjectResults | string | string[] | null) => {
  if (!results || typeof results === 'string' || Array.isArray(results)) {
    return renderTextOrList(results);
  }
  const fields: [string, string | string[] | null | undefined][] = [
    ['Vấn đề', results.problem],
    ['Giải pháp', results.solution],
    ['Mục tiêu', results.objectives],
    ['Thành tựu', results.achievements],
    ['Sản phẩm dự kiến', results.expectedProduct],
    ['Giá trị dự kiến', results.expectedValue],
    ['Tiềm năng phát triển', results.expectedGrowth],
  ];
  const sections = fields.flatMap(([label, value]) => {
    const content = renderTextOrList(value);
    return content ? [<div key={label} className="space-y-1"><p className="text-xs font-semibold text-slate-600">{label}</p>{content}</div>] : [];
  });
  return sections.length ? <div className="space-y-3 bg-slate-50 p-3 rounded-xl border border-slate-100">{sections}</div> : null;
};

const normalizeMediaUrl = (item: string | HubProjectMedia): { url: string; label: string } | null => {
  if (typeof item === 'string') return item.trim() ? { url: item.trim(), label: 'Hình ảnh dự án' } : null;
  if (item && item.url?.trim()) return { url: item.url.trim(), label: item.name?.trim() || item.type || 'Media' };
  return null;
};

const normalizeLink = (item: string | HubProjectLink): { url: string; label: string } | null => {
  if (typeof item === 'string') return item.trim() ? { url: item.trim(), label: item.trim() } : null;
  if (item && item.url?.trim()) {
    return { url: item.url.trim(), label: item.label?.trim() || item.name?.trim() || item.url.trim() };
  }
  return null;
};

const formatEnum = (value: number | string | null | undefined, labels: Record<string, string>): string => {
  if (value === null || value === undefined || value === '') return '—';
  return labels[String(value)] ?? String(value);
};

export const ReportedProjectDetailView: React.FC<ReportedProjectDetailViewProps> = ({
  project,
  fallbackTitle,
  fallbackStatus,
  fallbackAuthor,
  fallbackDescription,
  onPreviewImage,
}) => {
  const title = project?.title?.trim() || fallbackTitle?.trim() || 'Dự án chưa có tiêu đề';
  const status = project?.status ?? fallbackStatus;
  const creatorName = getCreatorName(project, fallbackAuthor);
  const specialization = getSpecializationName(project);
  const description = project?.description?.trim() || fallbackDescription?.trim() || null;

  const details = project?.details;
  const recruitment = project?.recruitment;
  const members = project?.members ?? [];
  const verification = project?.verification;

  const mediaList = (details?.media ?? []).map(normalizeMediaUrl).filter((x): x is { url: string; label: string } => x !== null);
  const linksList = (details?.links ?? []).map(normalizeLink).filter((x): x is { url: string; label: string } => x !== null);
  const documents = details?.documents ?? [];
  const technologies = project?.technologies ?? [];
  const resultsContent = renderResults(details?.results);
  const featuresContent = renderTextOrList(details?.features);

  return (
    <div className="space-y-5">
      {/* Main Overview Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-start gap-3.5 min-w-0">
            {project?.logoUrl ? (
              <img
                src={project.logoUrl}
                alt={title}
                onClick={() => onPreviewImage(project.logoUrl!)}
                className="w-14 h-14 rounded-xl object-cover border border-slate-200 flex-shrink-0 cursor-pointer bg-slate-50"
              />
            ) : (
              <div className="w-14 h-14 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0 border border-blue-100">
                <FolderKanban className="w-7 h-7" />
              </div>
            )}
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-0.5">
                Dự án bị báo cáo
              </span>
              <h2 className="text-lg font-bold text-slate-900 break-words">{title}</h2>
              {project?.version != null && <p className="text-xs text-slate-500 mt-1">Phiên bản {project.version}</p>}
              <p className="text-xs text-slate-500 mt-1">
                Tác giả / Người tạo: <strong className="text-slate-700">{creatorName}</strong>
              </p>
            </div>
          </div>

          <div className="flex flex-col items-start sm:items-end gap-1.5 flex-shrink-0">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Trạng thái dự án
            </span>
            {renderProjectStatusBadge(status)}
          </div>
        </div>

        {/* Metadata Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
              <Layers className="w-3 h-3" /> Chuyên ngành
            </span>
            <p className="font-semibold text-slate-800 mt-1">{specialization}</p>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
              <Globe className="w-3 h-3" /> Hiển thị
            </span>
            <p className="font-semibold text-slate-800 mt-1">{formatEnum(project?.visibility, { 0: 'Riêng tư', 1: 'Công khai' })}</p>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Ngày tạo
            </span>
            <p className="font-semibold text-slate-800 mt-1">{formatDate(project?.createdAt)}</p>
          </div>
          <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
            <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
              <Calendar className="w-3 h-3" /> Cập nhật
            </span>
            <p className="font-semibold text-slate-800 mt-1">{formatDate(project?.updatedAt)}</p>
          </div>
        </div>

        {/* Description */}
        <div className="space-y-1.5">
          <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-blue-600" />
            Mô tả dự án
          </span>
          <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
            {description || <span className="italic text-slate-400">(Không có mô tả)</span>}
          </div>
        </div>

        {/* Technologies */}
        {technologies.length > 0 && (
          <div className="space-y-1.5">
            <span className="text-xs font-bold text-slate-800">Công nghệ sử dụng</span>
            <div className="flex flex-wrap gap-1.5">
              {technologies.map((tech, idx) => (
                <span
                  key={idx}
                  className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200"
                >
                  {tech}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Verification Summary Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-blue-600" />
            Thông tin thẩm định
          </h3>
          {renderVerificationStatusBadge(verification?.status)}
        </div>

        {verification ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
              <span className="text-[10px] font-bold uppercase text-slate-400">Tổng điểm</span>
              <p className="text-sm font-bold text-slate-900 mt-1">
                {verification.totalScore !== null && verification.totalScore !== undefined
                  ? verification.totalScore
                  : '—'}
              </p>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
              <span className="text-[10px] font-bold uppercase text-slate-400">Thẩm định viên</span>
              <p className="font-semibold text-slate-800 mt-1">{getAssessorName(project)}</p>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
              <span className="text-[10px] font-bold uppercase text-slate-400">Ngày hoàn tất</span>
              <p className="font-semibold text-slate-800 mt-1">{formatDate(verification.finalizedAt)}</p>
            </div>
            <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
              <span className="text-[10px] font-bold uppercase text-slate-400">Ngày đạt</span>
              <p className="font-semibold text-emerald-700 mt-1">
                {verification.verifiedAt ? formatDate(verification.verifiedAt) : '—'}
              </p>
            </div>
          </div>
        ) : (
          <p className="text-xs text-slate-500">Dự án hiện chưa có dữ liệu thẩm định.</p>
        )}
      </div>

      {/* Project Details Card */}
      {details && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 border-b border-slate-100 pb-3">
            Chi tiết thực hiện dự án
          </h3>

          {(details.startDate || details.actualEndDate || details.completedAt) && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400">Ngày bắt đầu</span>
                <p className="font-semibold text-slate-800 mt-1">{formatDateOnly(details.startDate)}</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400">Kết thúc thực tế</span>
                <p className="font-semibold text-slate-800 mt-1">{formatDateOnly(details.actualEndDate)}</p>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-[10px] font-bold uppercase text-slate-400">Ngày hoàn thành</span>
                <p className="font-semibold text-slate-800 mt-1">{formatDateOnly(details.completedAt)}</p>
              </div>
            </div>
          )}

          {details.description?.trim() && (
            <div className="space-y-1">
              <span className="text-xs font-bold text-slate-700">Mô tả chi tiết</span>
              <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
                {details.description}
              </p>
            </div>
          )}

          {featuresContent && (
            <div className="space-y-1">
              <span className="text-xs font-bold text-slate-700">Tính năng</span>
              {featuresContent}
            </div>
          )}

          {resultsContent && (
            <div className="space-y-1">
              <span className="text-xs font-bold text-slate-700">Kết quả đạt được</span>
              {resultsContent}
            </div>
          )}

          {/* Documents */}
          {documents.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700">Tài liệu ({documents.length})</span>
              <div className="space-y-1.5">
                {documents.map((doc, idx) => (
                  <div
                    key={doc.id || idx}
                    className="flex items-center justify-between gap-3 p-2.5 bg-slate-50 border border-slate-200/70 rounded-xl text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-800 truncate">
                        {doc.name?.trim() || doc.title?.trim() || `Tài liệu ${idx + 1}`}
                      </p>
                      {doc.uploadedAt && <p className="text-[11px] text-slate-500">Ngày tải lên: {formatDate(doc.uploadedAt)}</p>}
                      {doc.uploadedBy?.fullName && <p className="text-[11px] text-slate-500">Người tải lên: {doc.uploadedBy.fullName}</p>}
                      <p className="text-[11px] text-slate-500">
                        {doc.type || 'Tài liệu'}
                        {doc.metadata
                          ? ` • ${typeof doc.metadata === 'string' ? doc.metadata : JSON.stringify(doc.metadata)}`
                          : ''}
                      </p>
                    </div>
                    {doc.url && (
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-blue-700 hover:bg-blue-50 font-semibold text-[11px] flex-shrink-0"
                      >
                        Mở
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Links */}
          {linksList.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-blue-600" />
                Liên kết ({linksList.length})
              </span>
              <div className="flex flex-wrap gap-2">
                {linksList.map((link, idx) => (
                  <a
                    key={idx}
                    href={link.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-blue-50 border border-slate-200 text-xs font-medium text-blue-700"
                  >
                    <span className="truncate max-w-[240px]">{link.label}</span>
                    <ExternalLink className="w-3 h-3 flex-shrink-0" />
                  </a>
                ))}
              </div>
            </div>
          )}

          {/* Media */}
          {mediaList.length > 0 && (
            <div className="space-y-2">
              <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
                Hình ảnh / Media ({mediaList.length})
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {mediaList.map((item, idx) => (
                  <div
                    key={idx}
                    onClick={() => onPreviewImage(item.url)}
                    className="relative aspect-video rounded-xl overflow-hidden border border-slate-200 bg-slate-100 cursor-pointer group"
                  >
                    <img
                      src={item.url}
                      alt={item.label}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recruitment Card */}
      {recruitment && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Briefcase className="w-4 h-4 text-blue-600" />
              Thông tin tuyển thành viên
            </h3>
            <div className="flex items-center gap-2 text-[11px] text-slate-600">
              {recruitment.status !== null && recruitment.status !== undefined && (
                <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-semibold">
                  Trạng thái: {formatEnum(recruitment.status, { 0: 'Bản nháp', 1: 'Đang tuyển', 2: 'Đã đóng tuyển' })}
                </span>
              )}
              {recruitment.deadline && (
                <span className="text-slate-500">Hạn: {formatDateOnly(recruitment.deadline)}</span>
              )}
            </div>
          </div>

          {recruitment.description?.trim() && (
            <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
              {recruitment.description}
            </p>
          )}

          {recruitment.positions && recruitment.positions.length > 0 && (
            <div className="space-y-2.5">
              {recruitment.positions.map((pos, idx) => (
                <div
                  key={pos.id || idx}
                  className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-xl space-y-2 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-slate-900">
                      {pos.name?.trim() || pos.title?.trim() || `Vị trí ${idx + 1}`}
                    </span>
                    {pos.quantity !== null && pos.quantity !== undefined && (
                      <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-semibold text-[11px]">
                        Số lượng: {pos.quantity}
                      </span>
                    )}
                  </div>
                  {(pos.technologies?.length || pos.skills?.length) ? (
                    <div className="flex flex-wrap gap-1">
                      {(pos.technologies ?? []).map((t, i) => (
                        <span key={`t-${i}`} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] text-slate-700">
                          {t}
                        </span>
                      ))}
                      {(pos.skills ?? []).map((s, i) => (
                        <span key={`s-${i}`} className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] text-emerald-700">
                          {s}
                        </span>
                      ))}
                    </div>
                  ) : null}
                  {pos.jobDescription && (
                    <p className="text-slate-700 whitespace-pre-wrap">
                      <strong>Mô tả:</strong> {pos.jobDescription}
                    </p>
                  )}
                  {renderTextOrList(pos.requirements) && (
                    <div className="space-y-1"><strong>Yêu cầu:</strong> {renderTextOrList(pos.requirements)}</div>
                  )}
                  {renderTextOrList(pos.benefits) && (
                    <div className="space-y-1"><strong>Quyền lợi:</strong> {renderTextOrList(pos.benefits)}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Members Card */}
      {members.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs p-5 space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5 border-b border-slate-100 pb-3">
            <Users className="w-4 h-4 text-blue-600" />
            Thành viên dự án ({members.length})
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500 font-semibold border-b border-slate-100">
                <tr>
                  <th className="p-2.5">Họ tên</th>
                  <th className="p-2.5">Vai trò</th>
                  <th className="p-2.5">Ngày tham gia</th>
                  <th className="p-2.5">Trạng thái</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {members.map((m, idx) => (
                  <tr key={m.id || m.userId || idx}>
                    <td className="p-2.5 font-medium text-slate-800">
                      {m.fullName?.trim() || m.name?.trim() || '—'}
                    </td>
                    <td className="p-2.5 text-slate-600">{m.role ?? '—'}</td>
                    <td className="p-2.5 text-slate-500">{formatDateOnly(m.joinedAt)}</td>
                    <td className="p-2.5 text-slate-600">{formatEnum(m.status, { 0: 'Đang tham gia', 1: 'Đã bị loại', 2: 'Đã rời nhóm' })}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Notice when full project object wasn't returned */}
      {!project && (
        <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-xs text-amber-800">
          Không có dữ liệu chi tiết dự án kèm theo báo cáo này.
        </div>
      )}
    </div>
  );
};

export default ReportedProjectDetailView;

