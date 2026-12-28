import { getCurrentLocale, type AppLocale } from '@/i18n';
import type { ColumnStatusCategory } from '@/types/board';

/** Strings produced by `src/lib` helpers, which run outside React. */
export interface LibCopy {
  requestFailed: string;
  requestTimeout: string;
  serverUnreachable: (baseUrl: string) => string;
  cancel: string;
  defaultColumnNames: Record<ColumnStatusCategory, string>;
}

const vi: LibCopy = {
  requestFailed: 'Yêu cầu không thành công.',
  requestTimeout: 'Máy chủ phản hồi quá lâu. Vui lòng thử lại.',
  serverUnreachable: (baseUrl) =>
    `Không kết nối được máy chủ (${baseUrl}). Kiểm tra mạng hoặc EXPO_PUBLIC_API_URL.`,
  cancel: 'Huỷ',
  defaultColumnNames: {
    TODO: 'Cần làm',
    IN_PROGRESS: 'Đang làm',
    IN_REVIEW: 'Chờ duyệt',
    DONE: 'Hoàn thành',
  },
};

const en: LibCopy = {
  requestFailed: 'The request failed.',
  requestTimeout: 'The server took too long to respond. Try again.',
  serverUnreachable: (baseUrl) =>
    `Unable to reach the server (${baseUrl}). Check your network or EXPO_PUBLIC_API_URL.`,
  cancel: 'Cancel',
  defaultColumnNames: {
    TODO: 'To do',
    IN_PROGRESS: 'In progress',
    IN_REVIEW: 'In review',
    DONE: 'Done',
  },
};

export function getLibCopy(locale: AppLocale = getCurrentLocale()): LibCopy {
  return locale === 'en' ? en : vi;
}
