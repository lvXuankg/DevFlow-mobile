import { useLocaleStore } from '@/stores/locale-store';
import type { GitHubRepositoryCheckResult } from '@/types/workspace-ops';

export interface WorkspaceAccountCopy {
  common: {
    back: string;
    close: string;
    cancel: string;
    save: string;
    confirm: string;
    copy: string;
    copied: string;
    retry: string;
    reload: string;
    loading: string;
    loadMore: string;
    empty: string;
    delete: string;
    revoke: string;
    edit: string;
    create: string;
    switch: string;
    owner: string;
    admin: string;
    member: string;
    notAvailableYet: string;
    biometricPromptSecret: string;
    biometricFailed: string;
    biometricUnavailable: string;
  };
  hub: {
    title: string;
    noWorkspace: string;
    noWorkspaceHint: string;
    membersCount: (n: number) => string;
    boardsCount: (n: number) => string;
    actionSwitch: string;
    actionEdit: string;
    actionCreate: string;
    switcherTitle: string;
    switcherSubtitle: string;
    sectionWorkspace: string;
    sectionAccount: string;
    navMembers: string;
    navMembersSub: string;
    navGithub: string;
    navGithubSub: string;
    navOutbox: string;
    navOutboxSub: string;
    navProfile: string;
    navProfileSub: string;
    navPat: string;
    navPatSub: string;
    navSecurity: string;
    navSecuritySub: string;
    navNotifications: string;
    navNotificationsSub: string;
    signOut: string;
  };
  workspaceCrud: {
    createTitle: string;
    editTitle: string;
    createSubtitle: string;
    editSubtitle: string;
    limitLabel: (owned: number, max: number) => string;
    nameLabel: string;
    namePlaceholder: string;
    nameRequired: string;
    limitReachedError: string;
    createCta: string;
    saveNameCta: string;
    renameSuccess: string;
    createSuccess: string;
    ownerOnlyNote: string;
    dangerZoneTitle: string;
    dangerZoneDesc: string;
    deleteConfirmLabel: (name: string) => string;
    deleteConfirmPlaceholder: string;
    deleteMismatchError: string;
    deleteCta: string;
    deleteSuccess: string;
  };
  members: {
    title: string;
    inviteCta: string;
    searchPlaceholder: string;
    membersHeader: (count: number) => string;
    invitationsHeader: (count: number) => string;
    emptyMembers: string;
    emptyInvitations: string;
    youBadge: string;
    expiresInDays: (d: number) => string;
    expiresInHours: (h: number) => string;
    expiresSoon: string;
    expired: string;
    manageMemberTitle: string;
    inviteTitle: string;
    inviteSubtitle: string;
    inviteEmailLabel: string;
    inviteEmailPlaceholder: string;
    inviteRoleLabel: string;
    inviteAdminOwnerOnly: string;
    inviteSendCta: string;
    inviteSent: string;
    changeRoleTitle: string;
    changeRoleDesc: (name: string) => string;
    changeRoleCta: string;
    changeRoleSuccess: string;
    transferTitle: string;
    transferWarning: (name: string) => string;
    transferCta: string;
    transferSuccess: string;
    removeTitle: string;
    removeWarning: (name: string) => string;
    removeCta: string;
    removeSuccess: string;
    revokeInviteTitle: string;
    revokeInviteWarning: (email: string) => string;
    revokeInviteSuccess: string;
    cannotRemoveSelf: string;
    ownerRoleImmutable: string;
    readOnlyHint: string;
    forbiddenHint: string;
  };
  github: {
    title: string;
    connectCta: string;
    callbackMissingTitle: string;
    callbackMissingBody: string;
    failedBanner: (count: number) => string;
    failedBannerAction: string;
    emptyTitle: string;
    emptyBody: string;
    failures24h: (count: number) => string;
    lastSyncLabel: string;
    neverSynced: string;
    webhookUrlLabel: string;
    graceActive: (until: string) => string;
    rotateSecret: string;
    checkCta: string;
    checkResults: Record<GitHubRepositoryCheckResult, string>;
    disconnectCta: string;
    disconnectTitle: string;
    disconnectBody: (repo: string) => string;
    disconnected: (repo: string) => string;
    statusVerified: string;
    statusDegraded: string;
    statusPending: string;
    statusLegacy: string;
    ownerAdminOnly: string;
    connectModalTitle: string;
    rotateModalTitle: string;
    repoLabel: string;
    repoPlaceholder: string;
    repoInvalid: string;
    defaultBoardLabel: string;
    noBoardsHint: string;
    generateCta: string;
    rotateConfirmBody: (repo: string) => string;
    rotateNowCta: string;
    secretRevealTitle: string;
    secretOnceWarning: string;
    gracePeriodNotice: string;
    secretLabel: string;
    setupGuideTitle: string;
    setupGuideSteps: readonly string[];
    savedSecretCta: string;
  };
  outbox: {
    title: string;
    retryAllCta: string;
    failedCountBadge: (count: number) => string;
    filterRepoAll: string;
    filterTypeAll: string;
    typeCommit: string;
    typePrOpened: string;
    typePrMerged: string;
    attemptsLabel: (n: number) => string;
    humanErrorGeneric: string;
    humanErrorCommit: string;
    humanErrorPrOpened: string;
    humanErrorPrMerged: string;
    retryOne: string;
    requeuedOne: string;
    requeuedMany: (count: number) => string;
    emptyTitle: string;
    emptyBody: string;
    forbiddenTitle: string;
    forbiddenBody: string;
  };
  profile: {
    title: string;
    verifiedBadge: string;
    editProfileCta: string;
    signInMethodsTitle: string;
    passwordLabel: string;
    passwordSet: string;
    passwordUnset: string;
    changePasswordCta: string;
    githubLabel: string;
    githubNotLinked: string;
    linkGithubCta: string;
    unlinkGithubCta: string;
    lockoutGuardWarning: string;
    unlinkConfirmTitle: string;
    unlinkConfirmBody: string;
    unlinkSuccess: string;
    githubFlowCancelled: string;
    linkSuccess: string;
    themeTitle: string;
    themeSystem: string;
    themeLight: string;
    themeDark: string;
    dangerZoneEyebrow: string;
    dangerZoneDesc: string;
    deleteAccountCta: string;
    editModalTitle: string;
    tabProfile: string;
    tabPassword: string;
    displayNameLabel: string;
    avatarUrlLabel: string;
    avatarUrlPlaceholder: string;
    currentPasswordLabel: string;
    newPasswordLabel: string;
    pwdRuleLength: string;
    pwdRuleCase: string;
    pwdRuleDigit: string;
    saveChangesCta: string;
    displayNameInvalid: string;
    avatarUrlInvalid: string;
    changePasswordWarning: string;
    passwordNotSetNotice: string;
    openForgotPasswordCta: string;
    profileUpdated: string;
    passwordUpdated: string;
  };
  pat: {
    title: string;
    createCta: string;
    oneTimeCalloutTitle: string;
    oneTimeCalloutBody: string;
    emptyTitle: string;
    emptyBody: string;
    lastUsed: (when: string) => string;
    neverUsed: string;
    expiresAt: (when: string) => string;
    neverExpires: string;
    expiredBadge: string;
    revokeTitle: string;
    revokeBody: (name: string) => string;
    revokedToast: string;
    mcpTitle: string;
    mcpSubtitle: string;
    sseEndpointLabel: string;
    copyMcpJsonCta: string;
    modalTitle: string;
    tokenNameLabel: string;
    tokenNamePlaceholder: string;
    tokenNameRequired: string;
    expiryLabel: string;
    expiry30d: string;
    expiry90d: string;
    expiry1y: string;
    expiryNever: string;
    createSubmitCta: string;
    revealTitle: string;
    revealWarning: string;
    plainTokenLabel: string;
    mcpSnippetLabel: string;
    selectableFallbackHint: string;
    savedCta: string;
  };
  security: {
    title: string;
    appLockTitle: string;
    biometricToggleTitle: string;
    biometricToggleSub: string;
    autoLockLabel: string;
    autoLockImmediately: string;
    autoLock1m: string;
    autoLock5m: string;
    autoLock15m: string;
    protectSecretsTitle: string;
    protectSecretsSub: string;
    sessionsTitle: string;
    thisDeviceBadge: string;
    unknownDeviceLabel: string;
    revokeSessionCta: string;
    signOutOthersCta: string;
    signOutOthersConfirmTitle: string;
    signOutOthersConfirmBody: string;
    localDeviceLabel: string;
    revokedSessionToast: string;
    revokedOthersToast: (count: number) => string;
    appVersionLabel: (version: string) => string;
    tlsStatusLabel: string;
  };
  gdpr: {
    title: string;
    warningTitle: string;
    warningBody: string;
    blockerTitle: string;
    blockerBody: (name: string, count: number) => string;
    transferNowCta: string;
    passwordReauthLabel: string;
    passwordReauthPlaceholder: string;
    githubReauthNote: string;
    githubReauthCta: string;
    githubReauthDone: string;
    confirmCheckbox: string;
    deleteForeverCta: string;
    reauthFailedError: string;
    ownershipConflictError: string;
  };
}

const VI_COPY: WorkspaceAccountCopy = {
  common: {
    back: 'Quay lại',
    close: 'Đóng',
    cancel: 'Hủy',
    save: 'Lưu',
    confirm: 'Xác nhận',
    copy: 'Sao chép',
    copied: 'Đã sao chép',
    retry: 'Thử lại',
    reload: 'Tải lại',
    loading: 'Đang tải…',
    loadMore: 'Tải thêm',
    empty: 'Chưa có dữ liệu',
    delete: 'Xóa',
    revoke: 'Thu hồi',
    edit: 'Chỉnh sửa',
    create: 'Tạo mới',
    switch: 'Chuyển đổi',
    owner: 'Chủ sở hữu',
    admin: 'Quản trị',
    member: 'Thành viên',
    notAvailableYet: 'Sắp hỗ trợ',
    biometricPromptSecret: 'Xác thực sinh trắc học để tạo hoặc xem khóa bí mật',
    biometricFailed: 'Xác thực sinh trắc học không thành công. Thao tác đã bị hủy.',
    biometricUnavailable: 'Thiết bị chưa bật sinh trắc học. Vui lòng kiểm tra cài đặt hệ thống.',
  },
  hub: {
    title: 'Không gian làm việc',
    noWorkspace: 'Chưa chọn không gian',
    noWorkspaceHint: 'Tạo không gian làm việc đầu tiên để bắt đầu quản lý nhóm.',
    membersCount: (n) => `${n} thành viên`,
    boardsCount: (n) => `${n} bảng`,
    actionSwitch: 'Chuyển đổi',
    actionEdit: 'Chỉnh sửa',
    actionCreate: 'Tạo mới',
    switcherTitle: 'Chuyển không gian làm việc',
    switcherSubtitle: 'Chọn không gian bạn muốn làm việc',
    sectionWorkspace: 'Không gian & GitHub',
    sectionAccount: 'Tài khoản & Bảo mật',
    navMembers: 'Thành viên và lời mời',
    navMembersSub: 'Vai trò, lời mời đang chờ, chuyển quyền sở hữu',
    navGithub: 'Kết nối GitHub',
    navGithubSub: 'Webhook repository và xoay khóa bí mật',
    navOutbox: 'Đồng bộ GitHub',
    navOutboxSub: 'Giám sát sự kiện Git Outbox lỗi và thử lại',
    navProfile: 'Hồ sơ và GitHub',
    navProfileSub: 'Đăng nhập, giao diện Sáng/Tối và GDPR',
    navPat: 'Khóa truy cập',
    navPatSub: 'Personal Access Token & tích hợp MCP',
    navSecurity: 'Bảo mật và thiết bị',
    navSecuritySub: 'Face ID / Vân tay và thiết bị đang đăng nhập',
    navNotifications: 'Thông báo',
    navNotificationsSub: 'Cài đặt kênh và lịch im lặng',
    signOut: 'Đăng xuất',
  },
  workspaceCrud: {
    createTitle: 'Tạo không gian làm việc',
    editTitle: 'Cài đặt không gian làm việc',
    createSubtitle: 'Bạn sẽ trở thành Chủ sở hữu của không gian mới.',
    editSubtitle: 'Đổi tên hoặc quản lý xóa không gian làm việc.',
    limitLabel: (owned, max) => `Đang sở hữu ${owned}/${max} không gian làm việc`,
    nameLabel: 'Tên không gian',
    namePlaceholder: 'VD: DevFlow Mobile Team',
    nameRequired: 'Vui lòng nhập tên không gian (1–100 ký tự).',
    limitReachedError: 'Bạn đã đạt giới hạn tối đa 10 không gian sở hữu trên một tài khoản.',
    createCta: 'Tạo không gian',
    saveNameCta: 'Lưu tên mới',
    renameSuccess: 'Đã cập nhật tên không gian làm việc.',
    createSuccess: 'Đã tạo không gian làm việc mới.',
    ownerOnlyNote: 'Chỉ Chủ sở hữu mới có thể đổi tên hoặc xóa không gian.',
    dangerZoneTitle: 'VÙNG NGUY HIỂM',
    dangerZoneDesc: 'Xóa vĩnh viễn không gian làm việc, toàn bộ bảng, task và lịch sử liên quan.',
    deleteConfirmLabel: (name) => `Nhập chính xác "${name}" để xác nhận xóa`,
    deleteConfirmPlaceholder: 'Tên không gian (phân biệt chữ hoa/thường)',
    deleteMismatchError: 'Tên xác nhận chưa khớp chính xác với tên không gian.',
    deleteCta: 'Xóa không gian vĩnh viễn',
    deleteSuccess: 'Đã xóa không gian làm việc.',
  },
  members: {
    title: 'Thành viên và lời mời',
    inviteCta: 'Mời',
    searchPlaceholder: 'Tìm theo tên thành viên…',
    membersHeader: (count) => `Thành viên (${count})`,
    invitationsHeader: (count) => `Lời mời đang chờ (${count})`,
    emptyMembers: 'Không tìm thấy thành viên phù hợp.',
    emptyInvitations: 'Không có lời mời nào đang chờ.',
    youBadge: 'Bạn',
    expiresInDays: (d) => `Hết hạn sau ${d} ngày`,
    expiresInHours: (h) => `Hết hạn sau ${h} giờ`,
    expiresSoon: 'Sắp hết hạn',
    expired: 'Đã hết hạn',
    manageMemberTitle: 'Quản lý thành viên',
    inviteTitle: 'Mời thành viên mới',
    inviteSubtitle: 'Gửi lời mời tham gia không gian qua email.',
    inviteEmailLabel: 'Email',
    inviteEmailPlaceholder: 'developer@company.com',
    inviteRoleLabel: 'Vai trò',
    inviteAdminOwnerOnly: 'Chỉ Chủ sở hữu mới được mời với vai trò Quản trị.',
    inviteSendCta: 'Gửi lời mời',
    inviteSent: 'Đã gửi lời mời thành công.',
    changeRoleTitle: 'Đổi vai trò',
    changeRoleDesc: (name) => `Cập nhật quyền truy cập của ${name}.`,
    changeRoleCta: 'Cập nhật vai trò',
    changeRoleSuccess: 'Đã cập nhật vai trò thành viên.',
    transferTitle: 'Chuyển quyền sở hữu',
    transferWarning: (name) =>
      `Sau khi chuyển cho ${name}, bạn sẽ trở thành Quản trị và mất quyền Chủ sở hữu đối với không gian này.`,
    transferCta: 'Chuyển quyền',
    transferSuccess: 'Đã chuyển quyền sở hữu không gian.',
    removeTitle: 'Xóa thành viên',
    removeWarning: (name) => `Xóa ${name} khỏi không gian làm việc này?`,
    removeCta: 'Xóa thành viên',
    removeSuccess: 'Đã xóa thành viên khỏi không gian.',
    revokeInviteTitle: 'Thu hồi lời mời',
    revokeInviteWarning: (email) => `Thu hồi lời mời đã gửi tới ${email}?`,
    revokeInviteSuccess: 'Đã thu hồi lời mời.',
    cannotRemoveSelf: 'Không thể tự xóa chính mình khỏi danh sách thành viên.',
    ownerRoleImmutable: 'Không thể hạ quyền Chủ sở hữu trực tiếp. Hãy dùng luồng Chuyển quyền sở hữu.',
    readOnlyHint: 'Vai trò Thành viên chỉ có quyền xem danh sách thành viên.',
    forbiddenHint: 'Bạn không có quyền quản lý lời mời trong không gian này.',
  },
  github: {
    title: 'Kết nối GitHub',
    connectCta: 'Kết nối Repo',
    callbackMissingTitle: 'Webhook callback chưa được cấu hình trên máy chủ',
    callbackMissingBody:
      'Máy chủ chưa có public base URL hợp lệ (callbackUrl = null). Tạm khóa kết nối repository mới cho tới khi quản trị viên cấu hình xong.',
    failedBanner: (count) => `${count} cập nhật chưa đồng bộ`,
    failedBannerAction: 'Xem Outbox',
    emptyTitle: 'Chưa có repository GitHub nào',
    emptyBody: 'Kết nối repository để tự động liên kết commit, PR và kết quả CI với thẻ công việc.',
    failures24h: (count) => `${count} lỗi / 24h`,
    lastSyncLabel: 'Đồng bộ cuối',
    neverSynced: 'Chưa có delivery nào',
    webhookUrlLabel: 'Webhook URL',
    graceActive: (until) => `Ân hạn khóa cũ tới ${until}`,
    rotateSecret: 'Xoay khóa bí mật',
    checkCta: 'Kiểm tra kết nối',
    checkResults: {
      RECEIVER_DISABLED: 'Máy chủ đang tắt nhận webhook GitHub. Hãy liên hệ quản trị viên hệ thống.',
      CALLBACK_URL_MISSING: 'Máy chủ chưa có địa chỉ công khai để GitHub gửi webhook tới.',
      SECRET_UNREADABLE: 'Không đọc được khóa webhook đã lưu. Hãy xoay khóa rồi cập nhật lại trên GitHub.',
      WAITING_FOR_PING: 'Cấu hình đã đúng nhưng GitHub chưa gửi gì tới. Hãy kiểm tra webhook trên GitHub.',
      LAST_DELIVERY_FAILED: 'Lần gửi gần nhất của GitHub bị lỗi. Hãy kiểm tra khóa và gửi lại trên GitHub.',
      READY: 'Kết nối hoạt động bình thường.',
    },
    disconnectCta: 'Ngắt kết nối',
    disconnectTitle: 'Ngắt kết nối repository?',
    disconnectBody: (repo) =>
      `DevFlow sẽ ngừng nhận sự kiện từ ${repo}. Các commit và PR đã liên kết vẫn được giữ lại.`,
    disconnected: (repo) =>
      `Đã ngắt kết nối ${repo}. Hãy xóa webhook trong Settings → Webhooks của repository trên GitHub.`,
    statusVerified: 'Đã xác minh',
    statusDegraded: 'Giảm chất lượng',
    statusPending: 'Chờ ping',
    statusLegacy: 'Legacy',
    ownerAdminOnly: 'Chỉ Chủ sở hữu và Quản trị được quản lý kết nối GitHub.',
    connectModalTitle: 'Kết nối Repository GitHub',
    rotateModalTitle: 'Xoay khóa bí mật Webhook',
    repoLabel: 'Repository (owner/name)',
    repoPlaceholder: 'VD: acme/devflow-mobile',
    repoInvalid: 'Nhập đúng định dạng GitHub owner/name.',
    defaultBoardLabel: 'Bảng mặc định',
    noBoardsHint: 'Workspace này chưa có bảng nào. Hãy tạo bảng trước khi kết nối.',
    generateCta: 'Kết nối & tạo khóa',
    rotateConfirmBody: (repo) =>
      `Tạo khóa bí mật mới cho ${repo}. Khóa cũ sẽ tiếp tục hợp lệ trong vòng 24 giờ (grace period) để bạn cập nhật trên GitHub.`,
    rotateNowCta: 'Xoay khóa ngay',
    secretRevealTitle: 'Khóa kết nối (chỉ hiển thị 1 lần)',
    secretOnceWarning:
      'Bạn không thể xem lại khóa bí mật này sau khi đóng hộp thoại. Hệ thống không lưu khóa ở bộ nhớ đệm hoặc log.',
    gracePeriodNotice:
      'Chu kỳ ân hạn 24 giờ: cả khóa cũ và khóa mới đều được chấp nhận trong 24h khi xoay khóa.',
    secretLabel: 'Webhook Secret (whsec_…)',
    setupGuideTitle: 'Hướng dẫn cài đặt trên GitHub',
    setupGuideSteps: [
      'Mở Repo → Settings → Webhooks → Add webhook.',
      'Dán Webhook URL và đặt Content type là application/json.',
      'Dán Webhook Secret vào ô Secret.',
      'Chọn các sự kiện JSON: push, pull_request và check_run.',
    ],
    savedSecretCta: 'Đã lưu khóa',
  },
  outbox: {
    title: 'Đồng bộ GitHub',
    retryAllCta: 'Thử lại tất cả',
    failedCountBadge: (count) => `${count} lỗi`,
    filterRepoAll: 'Tất cả repo',
    filterTypeAll: 'Tất cả sự kiện',
    typeCommit: 'Commit / Push',
    typePrOpened: 'PR đã mở',
    typePrMerged: 'PR đã merge',
    attemptsLabel: (n) => `${n} lần thử`,
    humanErrorGeneric: 'Không thể xử lý sự kiện Git sau nhiều lần thử. Kiểm tra lại cấu hình hoặc thử lại.',
    humanErrorCommit: 'Lỗi đồng bộ commit vào bảng công việc.',
    humanErrorPrOpened: 'Lỗi cập nhật trạng thái mở Pull Request.',
    humanErrorPrMerged: 'Lỗi xử lý sự kiện merge Pull Request.',
    retryOne: 'Thử lại',
    requeuedOne: 'Đã đưa sự kiện vào hàng đợi thử lại.',
    requeuedMany: (count) => `Đã đưa ${count} sự kiện vào hàng đợi thử lại.`,
    emptyTitle: 'Mọi sự kiện Git đã đồng bộ',
    emptyBody: 'Không có sự kiện Git Outbox nào đang ở trạng thái thất bại.',
    forbiddenTitle: 'Cần quyền Chủ sở hữu hoặc Quản trị',
    forbiddenBody: 'Chỉ quản trị viên workspace mới có thể giám sát và thử lại Git Outbox.',
  },
  profile: {
    title: 'Hồ sơ và Giao diện',
    verifiedBadge: 'Đã xác minh',
    editProfileCta: 'Chỉnh sửa',
    signInMethodsTitle: 'Đăng nhập',
    passwordLabel: 'Mật khẩu',
    passwordSet: 'Đã thiết lập mật khẩu',
    passwordUnset: 'Chưa thiết lập mật khẩu',
    changePasswordCta: 'Đổi mật khẩu',
    githubLabel: 'GitHub',
    githubNotLinked: 'Chưa liên kết tài khoản GitHub',
    linkGithubCta: 'Liên kết',
    unlinkGithubCta: 'Gỡ liên kết',
    lockoutGuardWarning: 'Giữ ít nhất một cách đăng nhập.',
    unlinkConfirmTitle: 'Gỡ liên kết GitHub',
    unlinkConfirmBody: 'Bạn sẽ không thể dùng GitHub để đăng nhập cho tới khi liên kết lại.',
    unlinkSuccess: 'Đã gỡ liên kết GitHub.',
    githubFlowCancelled: 'Bạn đã đóng trang GitHub trước khi hoàn tất.',
    linkSuccess: 'Đã liên kết GitHub.',
    themeTitle: 'Giao diện',
    themeSystem: 'Theo hệ thống',
    themeLight: 'Sáng · Daylight',
    themeDark: 'Tối · Dawn',
    dangerZoneEyebrow: 'VÙNG NGUY HIỂM · GDPR ERASURE',
    dangerZoneDesc:
      'Xóa vĩnh viễn tài khoản, ẩn danh hóa lịch sử hoạt động và thu hồi toàn bộ phiên, PAT và liên kết GitHub.',
    deleteAccountCta: 'Xóa tài khoản vĩnh viễn',
    editModalTitle: 'Chỉnh sửa hồ sơ & mật khẩu',
    tabProfile: 'Hồ sơ',
    tabPassword: 'Mật khẩu',
    displayNameLabel: 'Tên hiển thị',
    avatarUrlLabel: 'URL ảnh đại diện',
    avatarUrlPlaceholder: 'https://…',
    currentPasswordLabel: 'Mật khẩu hiện tại',
    newPasswordLabel: 'Mật khẩu mới',
    pwdRuleLength: '8–72 ký tự (UTF-8)',
    pwdRuleCase: 'Chữ hoa & chữ thường',
    pwdRuleDigit: 'Ít nhất 1 chữ số',
    saveChangesCta: 'Lưu thay đổi',
    displayNameInvalid: 'Tên hiển thị cần từ 1 đến 255 ký tự.',
    avatarUrlInvalid: 'Ảnh đại diện phải là địa chỉ https được hỗ trợ, tối đa 512 ký tự.',
    changePasswordWarning:
      'Đổi mật khẩu sẽ đăng xuất mọi thiết bị khác và thu hồi toàn bộ khóa truy cập (PAT). Thiết bị này vẫn đăng nhập.',
    passwordNotSetNotice:
      'Tài khoản này chưa có mật khẩu. Hãy dùng "Quên mật khẩu" để tạo mật khẩu đầu tiên qua email.',
    openForgotPasswordCta: 'Mở Quên mật khẩu',
    profileUpdated: 'Đã cập nhật hồ sơ.',
    passwordUpdated: 'Đã đổi mật khẩu thành công.',
  },
  pat: {
    title: 'Khóa truy cập (PAT & MCP)',
    createCta: 'Tạo khóa mới',
    oneTimeCalloutTitle: 'Quy tắc hiển thị 1 lần',
    oneTimeCalloutBody:
      'Khóa cá nhân (dfp_…) chỉ xuất hiện duy nhất lúc tạo. Hãy sao chép và cất giữ an toàn.',
    emptyTitle: 'Chưa có khóa truy cập nào',
    emptyBody: 'Tạo Personal Access Token để kết nối Cursor, Claude Code hoặc công cụ MCP.',
    lastUsed: (when) => `Dùng cuối: ${when}`,
    neverUsed: 'Chưa từng dùng',
    expiresAt: (when) => `Hết hạn: ${when}`,
    neverExpires: 'Không hết hạn',
    expiredBadge: 'Hết hạn',
    revokeTitle: 'Thu hồi khóa truy cập',
    revokeBody: (name) => `Thu hồi "${name}"? Mọi công cụ MCP dùng khóa này sẽ ngừng hoạt động ngay.`,
    revokedToast: 'Đã thu hồi khóa truy cập.',
    mcpTitle: 'Kết nối công cụ lập trình (MCP)',
    mcpSubtitle: 'Dùng endpoint SSE bên dưới cùng Personal Access Token của bạn.',
    sseEndpointLabel: 'MCP SSE Endpoint',
    copyMcpJsonCta: 'Sao chép cấu hình .mcp.json',
    modalTitle: 'Tạo khóa truy cập mới',
    tokenNameLabel: 'Tên khóa',
    tokenNamePlaceholder: 'VD: Cursor Agent Local',
    tokenNameRequired: 'Vui lòng nhập tên khóa (1–100 ký tự).',
    expiryLabel: 'Thời hạn',
    expiry30d: '30 ngày',
    expiry90d: '90 ngày',
    expiry1y: '1 năm',
    expiryNever: 'Không hết hạn',
    createSubmitCta: 'Tạo khóa',
    revealTitle: 'Sao chép khóa ngay bây giờ',
    revealWarning:
      'Chuỗi dfp_… này chỉ hiển thị 1 lần và sẽ bị xóa khỏi bộ nhớ ngay khi bạn đóng hộp thoại.',
    plainTokenLabel: 'Personal Access Token',
    mcpSnippetLabel: 'Cấu hình .mcp.json',
    selectableFallbackHint: 'Chạm giữ vào văn bản nếu thiết bị chặn clipboard.',
    savedCta: 'Tôi đã lưu khóa',
  },
  security: {
    title: 'Bảo mật và thiết bị',
    appLockTitle: 'Khóa ứng dụng',
    biometricToggleTitle: 'Khóa bằng sinh trắc học',
    biometricToggleSub: 'Face ID / Vân tay khi mở lại ứng dụng',
    autoLockLabel: 'Tự động khóa sau khi ẩn ứng dụng',
    autoLockImmediately: 'Ngay lập tức',
    autoLock1m: '1 phút',
    autoLock5m: '5 phút',
    autoLock15m: '15 phút',
    protectSecretsTitle: 'Yêu cầu sinh trắc học khi tạo hoặc xem khóa',
    protectSecretsSub: 'Áp dụng cho mã truy cập cá nhân và khóa webhook',
    sessionsTitle: 'Thiết bị đang đăng nhập',
    thisDeviceBadge: 'Thiết bị này',
    unknownDeviceLabel: 'Thiết bị không rõ tên',
    revokeSessionCta: 'Thu hồi',
    signOutOthersCta: 'Đăng xuất khỏi tất cả thiết bị khác',
    signOutOthersConfirmTitle: 'Đăng xuất thiết bị khác',
    signOutOthersConfirmBody: 'Thu hồi toàn bộ phiên đăng nhập trừ thiết bị hiện tại?',
    localDeviceLabel: 'Thiết bị hiện tại',
    revokedSessionToast: 'Đã thu hồi thiết bị.',
    revokedOthersToast: (count) => `Đã đăng xuất ${count} thiết bị khác.`,
    appVersionLabel: (version) => `DevFlow Mobile v${version}`,
    tlsStatusLabel: 'Kết nối mã hóa TLS 1.3',
  },
  gdpr: {
    title: 'Xóa tài khoản vĩnh viễn',
    warningTitle: 'Hành động không thể hoàn tác',
    warningBody:
      'Toàn bộ phiên đăng nhập, Personal Access Token và liên kết GitHub sẽ bị thu hồi ngay lập tức. Lịch sử hoạt động sẽ được ẩn danh hóa theo GDPR.',
    blockerTitle: 'Chặn bởi quyền sở hữu workspace',
    blockerBody: (name, count) =>
      `Bạn đang sở hữu ${name} (${count} thành viên khác) · Hãy chuyển quyền sở hữu trước khi xóa tài khoản.`,
    transferNowCta: 'Chuyển quyền',
    passwordReauthLabel: 'Xác nhận mật khẩu hiện tại',
    passwordReauthPlaceholder: 'Nhập mật khẩu của bạn',
    githubReauthNote:
      'Tài khoản này chỉ đăng nhập bằng GitHub. Hãy xác thực lại qua GitHub trước khi xóa.',
    githubReauthCta: 'Xác thực lại qua GitHub',
    githubReauthDone: 'Đã xác thực với GitHub. Xác nhận này chỉ dùng được một lần, trong vài phút.',
    confirmCheckbox: 'Tôi hiểu toàn bộ dữ liệu tài khoản sẽ bị xóa vĩnh viễn và không thể khôi phục.',
    deleteForeverCta: 'Xóa vĩnh viễn tài khoản',
    reauthFailedError: 'Xác thực lại thất bại. Kiểm tra mật khẩu hoặc xác thực lại qua GitHub.',
    ownershipConflictError: 'Cần chuyển quyền sở hữu các workspace còn thành viên trước khi xóa.',
  },
};

const EN_COPY: WorkspaceAccountCopy = {
  common: {
    back: 'Back',
    close: 'Close',
    cancel: 'Cancel',
    save: 'Save',
    confirm: 'Confirm',
    copy: 'Copy',
    copied: 'Copied',
    retry: 'Retry',
    reload: 'Reload',
    loading: 'Loading…',
    loadMore: 'Load more',
    empty: 'No data yet',
    delete: 'Delete',
    revoke: 'Revoke',
    edit: 'Edit',
    create: 'Create',
    switch: 'Switch',
    owner: 'Owner',
    admin: 'Admin',
    member: 'Member',
    notAvailableYet: 'Coming soon',
    biometricPromptSecret: 'Authenticate with biometrics to create or reveal a secret',
    biometricFailed: 'Biometric verification failed. Action cancelled.',
    biometricUnavailable: 'Biometrics are not enrolled on this device.',
  },
  hub: {
    title: 'Workspace',
    noWorkspace: 'No workspace selected',
    noWorkspaceHint: 'Create your first workspace to start collaborating.',
    membersCount: (n) => `${n} member${n === 1 ? '' : 's'}`,
    boardsCount: (n) => `${n} board${n === 1 ? '' : 's'}`,
    actionSwitch: 'Switch',
    actionEdit: 'Edit',
    actionCreate: 'Create',
    switcherTitle: 'Switch Workspace',
    switcherSubtitle: 'Choose your active workspace',
    sectionWorkspace: 'Workspace & GitHub',
    sectionAccount: 'Account & Security',
    navMembers: 'Members & Invitations',
    navMembersSub: 'Roles, pending invites, ownership transfer',
    navGithub: 'GitHub Connections',
    navGithubSub: 'Repository webhooks and secret rotation',
    navOutbox: 'GitHub Sync',
    navOutboxSub: 'Monitor failed Git Outbox events and retry',
    navProfile: 'Profile & GitHub',
    navProfileSub: 'Sign-in methods, theme, and GDPR',
    navPat: 'Access Tokens',
    navPatSub: 'Personal Access Tokens & MCP integration',
    navSecurity: 'Security & Devices',
    navSecuritySub: 'Face ID / Fingerprint and active sessions',
    navNotifications: 'Notifications',
    navNotificationsSub: 'Channel preferences and quiet hours',
    signOut: 'Sign out',
  },
  workspaceCrud: {
    createTitle: 'Create Workspace',
    editTitle: 'Workspace Settings',
    createSubtitle: 'You will become the Owner of this workspace.',
    editSubtitle: 'Rename or permanently delete this workspace.',
    limitLabel: (owned, max) => `Owning ${owned}/${max} workspaces`,
    nameLabel: 'Workspace name',
    namePlaceholder: 'e.g. DevFlow Mobile Team',
    nameRequired: 'Enter a workspace name (1–100 characters).',
    limitReachedError: 'You reached the limit of 10 owned workspaces per account.',
    createCta: 'Create workspace',
    saveNameCta: 'Save name',
    renameSuccess: 'Workspace name updated.',
    createSuccess: 'Workspace created.',
    ownerOnlyNote: 'Only the workspace Owner can rename or delete this workspace.',
    dangerZoneTitle: 'DANGER ZONE',
    dangerZoneDesc: 'Permanently delete this workspace along with its boards, tasks, and history.',
    deleteConfirmLabel: (name) => `Type "${name}" exactly to confirm deletion`,
    deleteConfirmPlaceholder: 'Workspace name (case-sensitive)',
    deleteMismatchError: 'Confirmation name does not match exactly.',
    deleteCta: 'Delete workspace forever',
    deleteSuccess: 'Workspace deleted.',
  },
  members: {
    title: 'Members & Invitations',
    inviteCta: 'Invite',
    searchPlaceholder: 'Search members by name…',
    membersHeader: (count) => `Members (${count})`,
    invitationsHeader: (count) => `Pending Invitations (${count})`,
    emptyMembers: 'No matching members found.',
    emptyInvitations: 'No pending invitations.',
    youBadge: 'You',
    expiresInDays: (d) => `Expires in ${d}d`,
    expiresInHours: (h) => `Expires in ${h}h`,
    expiresSoon: 'Expires soon',
    expired: 'Expired',
    manageMemberTitle: 'Manage Member',
    inviteTitle: 'Invite Member',
    inviteSubtitle: 'Send a workspace invitation via email.',
    inviteEmailLabel: 'Email',
    inviteEmailPlaceholder: 'developer@company.com',
    inviteRoleLabel: 'Role',
    inviteAdminOwnerOnly: 'Only Owners can invite users as Admin.',
    inviteSendCta: 'Send invitation',
    inviteSent: 'Invitation sent.',
    changeRoleTitle: 'Change Role',
    changeRoleDesc: (name) => `Update access level for ${name}.`,
    changeRoleCta: 'Update role',
    changeRoleSuccess: 'Member role updated.',
    transferTitle: 'Transfer Ownership',
    transferWarning: (name) =>
      `After transferring ownership to ${name}, your role will become ADMIN.`,
    transferCta: 'Transfer',
    transferSuccess: 'Workspace ownership transferred.',
    removeTitle: 'Remove Member',
    removeWarning: (name) => `Remove ${name} from this workspace?`,
    removeCta: 'Remove member',
    removeSuccess: 'Member removed.',
    revokeInviteTitle: 'Revoke Invitation',
    revokeInviteWarning: (email) => `Revoke the pending invitation for ${email}?`,
    revokeInviteSuccess: 'Invitation revoked.',
    cannotRemoveSelf: 'You cannot remove yourself from the member list.',
    ownerRoleImmutable: 'Cannot demote an Owner directly. Use Transfer Ownership instead.',
    readOnlyHint: 'Members have read-only access to this directory.',
    forbiddenHint: 'You do not have permission to manage invitations.',
  },
  github: {
    title: 'GitHub Connections',
    connectCta: 'Connect Repo',
    callbackMissingTitle: 'Webhook callback is not configured on the server',
    callbackMissingBody:
      'The server has no valid public base URL (callbackUrl = null). Connecting new repositories is disabled until configured.',
    failedBanner: (count) => `${count} unsynced update${count === 1 ? '' : 's'}`,
    failedBannerAction: 'Open Outbox',
    emptyTitle: 'No connected repositories',
    emptyBody: 'Connect a GitHub repo to link commits, PRs, and CI checks to tasks.',
    failures24h: (count) => `${count} failure${count === 1 ? '' : 's'} / 24h`,
    lastSyncLabel: 'Last sync',
    neverSynced: 'No deliveries yet',
    webhookUrlLabel: 'Webhook URL',
    graceActive: (until) => `Old secret valid until ${until}`,
    rotateSecret: 'Rotate Secret',
    checkCta: 'Check connection',
    checkResults: {
      RECEIVER_DISABLED: 'The server is not accepting GitHub webhooks. Contact your system administrator.',
      CALLBACK_URL_MISSING: 'The server has no public address for GitHub to deliver webhooks to.',
      SECRET_UNREADABLE: 'The saved webhook secret cannot be read. Rotate it, then update it on GitHub.',
      WAITING_FOR_PING: 'The setup is correct, but GitHub has not sent anything yet. Check the webhook on GitHub.',
      LAST_DELIVERY_FAILED: 'The latest GitHub delivery failed. Check the secret, then redeliver it on GitHub.',
      READY: 'The connection is working.',
    },
    disconnectCta: 'Disconnect',
    disconnectTitle: 'Disconnect repository?',
    disconnectBody: (repo) =>
      `DevFlow will stop receiving events from ${repo}. Commits and pull requests that are already linked stay.`,
    disconnected: (repo) =>
      `${repo} is disconnected. Delete its webhook on GitHub under Settings → Webhooks.`,
    statusVerified: 'Verified',
    statusDegraded: 'Degraded',
    statusPending: 'Pending ping',
    statusLegacy: 'Legacy',
    ownerAdminOnly: 'Only Owners and Admins can manage GitHub connections.',
    connectModalTitle: 'Connect GitHub Repository',
    rotateModalTitle: 'Rotate Webhook Secret',
    repoLabel: 'Repository (owner/name)',
    repoPlaceholder: 'e.g. acme/devflow-mobile',
    repoInvalid: 'Use the canonical GitHub owner/name format.',
    defaultBoardLabel: 'Default board',
    noBoardsHint: 'Create a board in this workspace first.',
    generateCta: 'Connect & generate secret',
    rotateConfirmBody: (repo) =>
      `Generate a new secret for ${repo}. The previous secret remains valid for 24 hours (grace period) while you update GitHub.`,
    rotateNowCta: 'Rotate now',
    secretRevealTitle: 'Webhook secret (shown once)',
    secretOnceWarning:
      'You cannot view this secret again after closing. It is never cached or logged.',
    gracePeriodNotice:
      '24h grace period: both old and new secrets stay valid for 24 hours during rotation.',
    secretLabel: 'Webhook Secret (whsec_…)',
    setupGuideTitle: 'GitHub webhook setup guide',
    setupGuideSteps: [
      'Open Repo → Settings → Webhooks → Add webhook.',
      'Paste the Webhook URL and set Content type to application/json.',
      'Paste the Webhook Secret into the Secret field.',
      'Enable JSON events: push, pull_request, and check_run.',
    ],
    savedSecretCta: 'I saved the secret',
  },
  outbox: {
    title: 'GitHub Sync',
    retryAllCta: 'Retry All',
    failedCountBadge: (count) => `${count} failed`,
    filterRepoAll: 'All repos',
    filterTypeAll: 'All events',
    typeCommit: 'Commit / Push',
    typePrOpened: 'PR Opened',
    typePrMerged: 'PR Merged',
    attemptsLabel: (n) => `${n} attempt${n === 1 ? '' : 's'}`,
    humanErrorGeneric: 'Failed to process Git event after retries. Review configuration or requeue.',
    humanErrorCommit: 'Failed to link commit activity to board task.',
    humanErrorPrOpened: 'Failed to process opened Pull Request event.',
    humanErrorPrMerged: 'Failed to process merged Pull Request event.',
    retryOne: 'Retry',
    requeuedOne: 'Event queued for retry.',
    requeuedMany: (count) => `Queued ${count} events for retry.`,
    emptyTitle: 'All Git events synced',
    emptyBody: 'No FAILED events in the Git outbox.',
    forbiddenTitle: 'Owner or Admin required',
    forbiddenBody: 'Only workspace managers can inspect and requeue Git outbox events.',
  },
  profile: {
    title: 'Profile & Appearance',
    verifiedBadge: 'Verified',
    editProfileCta: 'Edit',
    signInMethodsTitle: 'Sign-in Methods',
    passwordLabel: 'Password',
    passwordSet: 'Password configured',
    passwordUnset: 'No password set',
    changePasswordCta: 'Change',
    githubLabel: 'GitHub',
    githubNotLinked: 'No GitHub account linked',
    linkGithubCta: 'Link',
    unlinkGithubCta: 'Unlink',
    lockoutGuardWarning: 'Keep at least one sign-in method.',
    unlinkConfirmTitle: 'Unlink GitHub',
    unlinkConfirmBody: 'You will not be able to sign in with GitHub until linked again.',
    unlinkSuccess: 'GitHub unlinked.',
    githubFlowCancelled: 'You closed the GitHub page before finishing.',
    linkSuccess: 'GitHub linked.',
    themeTitle: 'Theme',
    themeSystem: 'System',
    themeLight: 'Daylight Light',
    themeDark: 'Dawn Dark',
    dangerZoneEyebrow: 'DANGER ZONE · GDPR ERASURE',
    dangerZoneDesc:
      'Permanently delete your account, anonymize activity history, and revoke all sessions, PATs, and GitHub links.',
    deleteAccountCta: 'Delete account forever',
    editModalTitle: 'Edit Profile & Password',
    tabProfile: 'Profile',
    tabPassword: 'Password',
    displayNameLabel: 'Display name',
    avatarUrlLabel: 'Avatar URL',
    avatarUrlPlaceholder: 'https://…',
    currentPasswordLabel: 'Current password',
    newPasswordLabel: 'New password',
    pwdRuleLength: '8–72 chars (UTF-8)',
    pwdRuleCase: 'Upper & lower case',
    pwdRuleDigit: 'At least 1 digit',
    saveChangesCta: 'Save changes',
    displayNameInvalid: 'Display name must be 1 to 255 characters.',
    avatarUrlInvalid: 'Avatar must be a supported https URL of up to 512 characters.',
    changePasswordWarning:
      'Changing your password signs out all other devices and revokes every access token (PAT). This device stays signed in.',
    passwordNotSetNotice:
      'This account has no password yet. Use "Forgot password" to create one by email.',
    openForgotPasswordCta: 'Open Forgot password',
    profileUpdated: 'Profile updated.',
    passwordUpdated: 'Password updated.',
  },
  pat: {
    title: 'Access Tokens (PAT & MCP)',
    createCta: 'Create Token',
    oneTimeCalloutTitle: 'Shown once only',
    oneTimeCalloutBody:
      'Personal access tokens (dfp_…) are only revealed upon creation. Copy and store safely.',
    emptyTitle: 'No access tokens yet',
    emptyBody: 'Create a Personal Access Token to connect Cursor, Claude Code, or MCP tools.',
    lastUsed: (when) => `Last used: ${when}`,
    neverUsed: 'Never used',
    expiresAt: (when) => `Expires: ${when}`,
    neverExpires: 'Never expires',
    expiredBadge: 'Expired',
    revokeTitle: 'Revoke token',
    revokeBody: (name) => `Revoke "${name}"? MCP clients using this token will lose access immediately.`,
    revokedToast: 'Token revoked.',
    mcpTitle: 'Developer Tools (MCP)',
    mcpSubtitle: 'Use the SSE endpoint below with your Personal Access Token.',
    sseEndpointLabel: 'MCP SSE Endpoint',
    copyMcpJsonCta: 'Copy .mcp.json config',
    modalTitle: 'Create Personal Access Token',
    tokenNameLabel: 'Token name',
    tokenNamePlaceholder: 'e.g. Cursor Agent Local',
    tokenNameRequired: 'Enter a token name (1–100 characters).',
    expiryLabel: 'Expiration',
    expiry30d: '30 days',
    expiry90d: '90 days',
    expiry1y: '1 year',
    expiryNever: 'Never',
    createSubmitCta: 'Create token',
    revealTitle: 'Copy your token now',
    revealWarning:
      'This dfp_… string is displayed once and wiped from memory immediately when you close.',
    plainTokenLabel: 'Personal Access Token',
    mcpSnippetLabel: '.mcp.json snippet',
    selectableFallbackHint: 'Long-press the text if clipboard access is blocked.',
    savedCta: 'I saved my token',
  },
  security: {
    title: 'Security & Devices',
    appLockTitle: 'App Lock',
    biometricToggleTitle: 'Biometric App Lock',
    biometricToggleSub: 'Require Face ID / Fingerprint when reopening',
    autoLockLabel: 'Auto-lock after backgrounding',
    autoLockImmediately: 'Immediately',
    autoLock1m: '1 min',
    autoLock5m: '5 min',
    autoLock15m: '15 min',
    protectSecretsTitle: 'Require biometrics to create or view secrets',
    protectSecretsSub: 'Applies to personal access tokens and webhook secrets',
    sessionsTitle: 'Active Devices',
    thisDeviceBadge: 'This device',
    unknownDeviceLabel: 'Unknown device',
    revokeSessionCta: 'Revoke',
    signOutOthersCta: 'Sign out all other devices',
    signOutOthersConfirmTitle: 'Sign out other devices',
    signOutOthersConfirmBody: 'Revoke every active session except this device?',
    localDeviceLabel: 'Current device',
    revokedSessionToast: 'Session revoked.',
    revokedOthersToast: (count) => `Signed out ${count} other devices.`,
    appVersionLabel: (version) => `DevFlow Mobile v${version}`,
    tlsStatusLabel: 'Encrypted with TLS 1.3',
  },
  gdpr: {
    title: 'Delete Account Forever',
    warningTitle: 'Irreversible action',
    warningBody:
      'All sessions, Personal Access Tokens, and GitHub links will be revoked immediately. Activity history is anonymized under GDPR.',
    blockerTitle: 'Blocked by workspace ownership',
    blockerBody: (name, count) =>
      `You own ${name} (${count} other members) · Transfer ownership before deleting your account.`,
    transferNowCta: 'Transfer',
    passwordReauthLabel: 'Current password',
    passwordReauthPlaceholder: 'Enter your password',
    githubReauthNote:
      'This is a GitHub-only account. Verify with GitHub again before deleting it.',
    githubReauthCta: 'Re-authenticate with GitHub',
    githubReauthDone: 'Verified with GitHub. This confirmation works once, for a few minutes.',
    confirmCheckbox: 'I understand my account data will be permanently erased.',
    deleteForeverCta: 'Delete account forever',
    reauthFailedError: 'Re-authentication failed. Check your password or verify with GitHub again.',
    ownershipConflictError: 'Transfer ownership of workspaces with other members first.',
  },
};

export function useWorkspaceAccountCopy(): WorkspaceAccountCopy {
  const locale = useLocaleStore((state) => state.locale);
  return locale === 'en' ? EN_COPY : VI_COPY;
}

export function getWorkspaceAccountCopy(): WorkspaceAccountCopy {
  return useLocaleStore.getState().locale === 'en' ? EN_COPY : VI_COPY;
}
