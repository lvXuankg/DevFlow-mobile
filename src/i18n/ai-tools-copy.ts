import { useLocaleStore } from '@/stores/locale-store';

export interface AiToolsCopy {
  close: string;
  retry: string;
  regenerate: string;
  genericError: string;
  summary: {
    open: string;
    title: string;
    subtitle: string;
    loading: string;
    overview: string;
    decisions: string;
    openQuestions: string;
    nextActions: string;
    comments: (included: number, total: number) => string;
    newestOnly: string;
    truncated: string;
    git: string;
    commits: (count: number) => string;
    pullRequests: (count: number, open: number) => string;
    staleCi: string;
  };
  checklist: {
    open: string;
    title: string;
    subtitle: string;
    loading: string;
    itemLabel: (position: number) => string;
    select: (position: number) => string;
    save: (count: number) => string;
    slotsLeft: (count: number) => string;
    partial: (saved: number, failed: number) => string;
  };
  board: {
    open: string;
    title: string;
    subtitle: string;
    briefLabel: string;
    briefPlaceholder: string;
    briefRequired: string;
    generate: string;
    back: string;
    nameLabel: string;
    columnsHeading: string;
    columnLabel: (position: number) => string;
    tasksHeading: (count: number) => string;
    taskLabel: (column: string) => string;
    removeTask: (title: string) => string;
    create: string;
    retryCreate: string;
    unknownOutcome: string;
    required: string;
    duplicateColumn: string;
    needTask: string;
  };
}

const VI_COPY: AiToolsCopy = {
  close: 'Đóng',
  retry: 'Thử lại',
  regenerate: 'Tạo lại',
  genericError: 'AI chưa xử lý được yêu cầu này. Vui lòng thử lại.',
  summary: {
    open: 'Tóm tắt bằng AI',
    title: 'Tóm tắt công việc',
    subtitle: 'AI viết từ mô tả và bình luận. Nội dung này không được lưu.',
    loading: 'AI đang đọc công việc…',
    overview: 'Tổng quan',
    decisions: 'Đã quyết định',
    openQuestions: 'Còn bỏ ngỏ',
    nextActions: 'Việc tiếp theo',
    comments: (included, total) => `Đã đọc ${included}/${total} bình luận.`,
    newestOnly: 'Chỉ dùng các bình luận mới nhất.',
    truncated: 'Nội dung dài nên đã được rút gọn trước khi tóm tắt.',
    git: 'Hoạt động Git',
    commits: (count) => `${count} commit`,
    pullRequests: (count, open) => `${count} pull request, ${open} đang mở`,
    staleCi: 'Kết quả CI chưa tính commit mới nhất.',
  },
  checklist: {
    open: 'Gợi ý bằng AI',
    title: 'Checklist AI gợi ý',
    subtitle: 'Sửa hoặc bỏ chọn trước khi thêm vào công việc.',
    loading: 'AI đang soạn checklist…',
    itemLabel: (position) => `Mục ${position}`,
    select: (position) => `Chọn mục ${position}`,
    save: (count) => `Thêm ${count} mục`,
    slotsLeft: (count) => `Công việc chỉ còn chỗ cho ${count} mục.`,
    partial: (saved, failed) => `Đã thêm ${saved} mục, còn ${failed} mục chưa thêm được.`,
  },
  board: {
    open: 'Tạo bảng bằng AI',
    title: 'Tạo bảng bằng AI',
    subtitle: 'Bảng chỉ được tạo sau khi bạn xem lại và xác nhận.',
    briefLabel: 'Mô tả dự án',
    briefPlaceholder: 'Mục tiêu, các phần việc chính, thời hạn…',
    briefRequired: 'Hãy mô tả dự án trước khi tạo bản nháp.',
    generate: 'Tạo bản nháp',
    back: 'Sửa mô tả',
    nameLabel: 'Tên bảng',
    columnsHeading: 'Các cột',
    columnLabel: (position) => `Cột ${position}`,
    tasksHeading: (count) => `Công việc ban đầu (${count})`,
    taskLabel: (column) => `Trong cột ${column}`,
    removeTask: (title) => `Bỏ công việc ${title}`,
    create: 'Tạo bảng',
    retryCreate: 'Kiểm tra và thử lại',
    unknownOutcome:
      'Chưa rõ bảng đã được tạo hay chưa. Bấm thử lại để kiểm tra; bảng sẽ không bị tạo hai lần.',
    required: 'Không được để trống.',
    duplicateColumn: 'Tên cột bị trùng.',
    needTask: 'Cần giữ lại ít nhất một công việc.',
  },
};

const EN_COPY: AiToolsCopy = {
  close: 'Close',
  retry: 'Try again',
  regenerate: 'Generate again',
  genericError: 'AI could not handle this request. Please try again.',
  summary: {
    open: 'Summarize with AI',
    title: 'Task summary',
    subtitle: 'Written by AI from the description and comments. It is not saved.',
    loading: 'AI is reading the task…',
    overview: 'Overview',
    decisions: 'Decided',
    openQuestions: 'Still open',
    nextActions: 'Next steps',
    comments: (included, total) => `Read ${included} of ${total} comments.`,
    newestOnly: 'Only the newest comments were used.',
    truncated: 'Long content was shortened before summarizing.',
    git: 'Git activity',
    commits: (count) => `${count} ${count === 1 ? 'commit' : 'commits'}`,
    pullRequests: (count, open) =>
      `${count} ${count === 1 ? 'pull request' : 'pull requests'}, ${open} open`,
    staleCi: 'The CI result does not cover the latest commit.',
  },
  checklist: {
    open: 'Suggest with AI',
    title: 'AI checklist suggestions',
    subtitle: 'Edit or unselect items before adding them to the task.',
    loading: 'AI is writing a checklist…',
    itemLabel: (position) => `Item ${position}`,
    select: (position) => `Select item ${position}`,
    save: (count) => `Add ${count} ${count === 1 ? 'item' : 'items'}`,
    slotsLeft: (count) => `The task only has room for ${count} more.`,
    partial: (saved, failed) => `Added ${saved}. ${failed} could not be added.`,
  },
  board: {
    open: 'Create with AI',
    title: 'Create a board with AI',
    subtitle: 'The board is only created after you review and confirm it.',
    briefLabel: 'Project description',
    briefPlaceholder: 'Goal, main pieces of work, deadline…',
    briefRequired: 'Describe your project before creating a draft.',
    generate: 'Create draft',
    back: 'Edit description',
    nameLabel: 'Board name',
    columnsHeading: 'Columns',
    columnLabel: (position) => `Column ${position}`,
    tasksHeading: (count) => `Starter tasks (${count})`,
    taskLabel: (column) => `In ${column}`,
    removeTask: (title) => `Remove task ${title}`,
    create: 'Create board',
    retryCreate: 'Check and try again',
    unknownOutcome:
      'We could not tell whether the board was created. Try again to check; it will not be created twice.',
    required: 'This cannot be empty.',
    duplicateColumn: 'Another column has this name.',
    needTask: 'Keep at least one task.',
  },
};

export function useAiToolsCopy(): AiToolsCopy {
  const locale = useLocaleStore((state) => state.locale);
  return locale === 'en' ? EN_COPY : VI_COPY;
}
