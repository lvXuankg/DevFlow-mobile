import { useLocaleStore } from '@/stores/locale-store';

export interface MfaCopy {
  cardTitle: string;
  statusOn: string;
  statusOff: string;
  offBody: string;
  codesLeft: (count: number) => string;
  codesLow: string;
  enableCta: string;
  replaceCta: string;
  githubOnlyNote: string;
  enrollTitle: string;
  signOutNotice: string;
  passwordLabel: string;
  passwordPlaceholder: string;
  wrongPassword: string;
  continueCta: string;
  setupBody: string;
  openAppCta: string;
  openAppFailed: string;
  manualKeyLabel: string;
  codeLabel: string;
  codePlaceholder: string;
  codeInvalid: string;
  expired: string;
  confirmCta: string;
  replaceTitle: string;
  replaceBody: string;
  replaceSubmitCta: string;
  codesTitle: string;
  codesWarning: string;
  codesSignOutNotice: string;
  copyAllCta: string;
  savedCheckbox: string;
  doneCta: string;
  doneSignInCta: string;
}

const VI_COPY: MfaCopy = {
  cardTitle: 'Xác thực hai lớp',
  statusOn: 'Đang bật',
  statusOff: 'Đang tắt',
  offBody: 'Khi đăng nhập, bạn sẽ cần thêm mã 6 số từ ứng dụng xác thực.',
  codesLeft: (count) => `Còn ${count} mã khôi phục chưa dùng.`,
  codesLow: 'Sắp hết mã khôi phục. Hãy tạo bộ mã mới.',
  enableCta: 'Bật xác thực hai lớp',
  replaceCta: 'Tạo bộ mã khôi phục mới',
  githubOnlyNote:
    'Tài khoản này chỉ đăng nhập bằng GitHub. Hãy bật xác thực hai lớp trên DevFlow web.',
  enrollTitle: 'Bật xác thực hai lớp',
  signOutNotice:
    'Khi bật xong, mọi thiết bị sẽ bị đăng xuất, kể cả thiết bị này. Bạn sẽ đăng nhập lại bằng mã xác thực.',
  passwordLabel: 'Mật khẩu hiện tại',
  passwordPlaceholder: 'Nhập mật khẩu của bạn',
  wrongPassword: 'Mật khẩu không đúng.',
  continueCta: 'Tiếp tục',
  setupBody:
    'Thêm DevFlow vào ứng dụng xác thực, rồi nhập mã 6 số mà ứng dụng đó hiển thị.',
  openAppCta: 'Mở ứng dụng xác thực',
  openAppFailed: 'Không mở được ứng dụng xác thực. Hãy sao chép khóa bên dưới và nhập thủ công.',
  manualKeyLabel: 'Khóa thiết lập',
  codeLabel: 'Mã 6 số',
  codePlaceholder: '000000',
  codeInvalid: 'Nhập đủ 6 chữ số.',
  expired: 'Phiên thiết lập đã hết hạn. Hãy nhập lại mật khẩu để bắt đầu lại.',
  confirmCta: 'Xác nhận và bật',
  replaceTitle: 'Tạo bộ mã khôi phục mới',
  replaceBody: 'Bộ mã cũ sẽ hết hiệu lực ngay. Nhập mã từ ứng dụng xác thực để tiếp tục.',
  replaceSubmitCta: 'Tạo bộ mã mới',
  codesTitle: 'Lưu mã khôi phục',
  codesWarning:
    'Các mã này chỉ hiển thị một lần. Mỗi mã dùng được một lần khi bạn mất ứng dụng xác thực.',
  codesSignOutNotice: 'Xác thực hai lớp đã bật. Đóng màn hình này để đăng nhập lại.',
  copyAllCta: 'Sao chép tất cả',
  savedCheckbox: 'Tôi đã lưu các mã này ở nơi an toàn.',
  doneCta: 'Xong',
  doneSignInCta: 'Đăng nhập lại',
};

const EN_COPY: MfaCopy = {
  cardTitle: 'Two-factor authentication',
  statusOn: 'On',
  statusOff: 'Off',
  offBody: 'Signing in will also ask for a 6-digit code from your authenticator app.',
  codesLeft: (count) => `${count} unused recovery ${count === 1 ? 'code' : 'codes'} left.`,
  codesLow: 'You are running out of recovery codes. Create a new set.',
  enableCta: 'Turn on two-factor',
  replaceCta: 'Create new recovery codes',
  githubOnlyNote:
    'This account signs in with GitHub only. Turn on two-factor authentication in DevFlow web.',
  enrollTitle: 'Turn on two-factor authentication',
  signOutNotice:
    'Turning this on signs out every device, including this one. You will sign in again with a code.',
  passwordLabel: 'Current password',
  passwordPlaceholder: 'Enter your password',
  wrongPassword: 'The password is incorrect.',
  continueCta: 'Continue',
  setupBody: 'Add DevFlow to your authenticator app, then enter the 6-digit code it shows.',
  openAppCta: 'Open authenticator app',
  openAppFailed: 'No authenticator app could be opened. Copy the key below and add it by hand.',
  manualKeyLabel: 'Setup key',
  codeLabel: '6-digit code',
  codePlaceholder: '000000',
  codeInvalid: 'Enter all 6 digits.',
  expired: 'This setup has expired. Enter your password to start again.',
  confirmCta: 'Confirm and turn on',
  replaceTitle: 'Create new recovery codes',
  replaceBody:
    'Your old codes stop working immediately. Enter a code from your authenticator app to continue.',
  replaceSubmitCta: 'Create new codes',
  codesTitle: 'Save your recovery codes',
  codesWarning:
    'These codes are shown only once. Each works one time if you lose your authenticator app.',
  codesSignOutNotice: 'Two-factor authentication is on. Close this screen to sign in again.',
  copyAllCta: 'Copy all',
  savedCheckbox: 'I have saved these codes somewhere safe.',
  doneCta: 'Done',
  doneSignInCta: 'Sign in again',
};

export function useMfaCopy(): MfaCopy {
  const locale = useLocaleStore((state) => state.locale);
  return locale === 'en' ? EN_COPY : VI_COPY;
}
