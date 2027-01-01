import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import {
  DawnEmailSent,
  DawnFirstBoard,
  DawnHeroArtwork,
  DawnOffline,
} from '@/components/illustrations';
import {
  AppStatusBar,
  BottomSheetShell,
  BottomTabBar,
  ModalDialogShell,
  NotificationCard,
  resolveAppStatusBarStyle,
  SyncBanner,
  TaskCard,
  TaskListRow,
  TopAppBar,
  UndoToast,
  type BottomTabKey,
} from '@/components/molecules';
import {
  AppText,
  Avatar,
  Badge,
  BrandMark,
  Button,
  ICON_NAMES,
  Icon,
  InputField,
  ToggleSwitch,
  type BadgeTone,
} from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import {
  COLOR_CSS_VAR_MAP,
  COMPONENT_RADIUS,
  DAWN_ARTWORK_PALETTE,
  DAWN_SPOTLIGHT_COLORS,
  DS01_CORE_COLOR_KEYS,
  LABEL_PALETTE_SAMPLES,
  LABEL_PICKER_SWATCH_KEYS,
  RADIUS,
  SPACING,
  TYPOGRAPHY,
  useDevFlowTheme,
  type ThemePreference,
  type TypographyVariant,
} from '@/theme';

export interface DevKitPreviewProps {
  onBack?: () => void;
}

const THEME_OPTIONS: readonly {
  value: ThemePreference;
  label: string;
  previewBg: string;
  previewSurface: string;
  previewAccent: string;
}[] = [
  {
    value: 'system',
    label: 'Hệ thống',
    previewBg: '#161A20',
    previewSurface: '#F6F7F8',
    previewAccent: '#FFD369',
  },
  {
    value: 'dark',
    label: 'Tối',
    previewBg: '#161A20',
    previewSurface: '#222831',
    previewAccent: '#FFD369',
  },
  {
    value: 'light',
    label: 'Sáng',
    previewBg: '#F6F7F8',
    previewSurface: '#FFFFFF',
    previewAccent: '#775200',
  },
];

const BADGE_TONES: readonly BadgeTone[] = [
  'neutral',
  'brand',
  'violet',
  'info',
  'success',
  'warning',
  'danger',
];

const TYPOGRAPHY_VARIANTS = Object.keys(TYPOGRAPHY) as TypographyVariant[];

function SectionCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const { colors } = useDevFlowTheme();

  return (
    <View
      style={[
        styles.section,
        {
          backgroundColor: colors.bgSurface,
          borderColor: colors.borderSubtle,
        },
      ]}>
      <View style={styles.sectionHeader}>
        <AppText variant="headingSmall" tone="primary">
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="microCaption" tone="muted">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

export function DevKitPreview({ onBack }: DevKitPreviewProps) {
  const { preference, setPreference, resolvedScheme, isDark, colors } =
    useDevFlowTheme();
  const insets = useSafeAreaInsets();

  const [activeTab, setActiveTab] = useState<BottomTabKey>('board');
  const [sampleText, setSampleText] = useState('devflow@nhom25.vn');
  const [samplePassword, setSamplePassword] = useState('Dawn@2026');
  const [notificationsEnabled, setNotificationsEnabled] = useState(true);
  const [rowSelected, setRowSelected] = useState(false);
  const [sheetVisible, setSheetVisible] = useState(false);
  const [dialogVisible, setDialogVisible] = useState(false);
  const [toastVisible, setToastVisible] = useState(false);

  const statusBarStyle = resolveAppStatusBarStyle(isDark, false);

  return (
    <View
      testID="dev-kit-preview"
      style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <AppStatusBar />
      <TopAppBar
        variant="subpage"
        title="DevFlow Dawn Kit"
        onBack={onBack}
        rightActions={[
          {
            key: 'theme-quick-toggle',
            icon: 'Moon',
            tone: 'brand',
            accessibilityLabel: 'Chuyển nhanh chế độ Sáng/Tối',
            onPress: () => {
              void setPreference(isDark ? 'light' : 'dark');
            },
            testID: 'dev-kit-quick-theme',
          },
        ]}
        testID="dev-kit-top-bar"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: Math.max(insets.bottom, SPACING['2xl']) + 72 },
        ]}>
        {/* 1. Interactive Theme Switcher */}
        <SectionCard
          title="Giao diện · DevFlow Dawn"
          subtitle={`Đang chọn: ${preference} · Hiển thị: ${resolvedScheme}`}>
          <View style={styles.themeRow}>
            {THEME_OPTIONS.map((option) => {
              const isSelected = preference === option.value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: isSelected }}
                  accessibilityLabel={`Chế độ ${option.label}`}
                  onPress={() => {
                    void setPreference(option.value);
                  }}
                  testID={`dev-kit-theme-${option.value}`}
                  style={[
                    styles.themeCard,
                    {
                      backgroundColor: colors.bgSurfaceElevated,
                      borderColor: isSelected
                        ? colors.brandPrimary
                        : colors.borderSubtle,
                      borderWidth: isSelected ? 1.5 : 1,
                    },
                  ]}>
                  <View
                    style={[
                      styles.themeSwatchPreview,
                      { backgroundColor: option.previewBg },
                    ]}>
                    <View
                      style={[
                        styles.themeSwatchBar,
                        { backgroundColor: option.previewSurface },
                      ]}
                    />
                    <View
                      style={[
                        styles.themeSwatchAccent,
                        { backgroundColor: option.previewAccent },
                      ]}
                    />
                  </View>
                  <AppText
                    variant="labelSmall"
                    tone={isSelected ? 'brand' : 'secondary'}
                    numberOfLines={1}>
                    {isSelected ? `• ${option.label}` : option.label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </SectionCard>

        {/* 2. All 20 DS-01 Semantic Color Swatches + Label Palette */}
        <SectionCard
          title="Bảng màu ngữ nghĩa (20 DS-01)"
          subtitle="Tự động đồng bộ Dark & Daylight Light">
          <View style={styles.swatchGrid}>
            {DS01_CORE_COLOR_KEYS.map((key) => (
              <View
                key={key}
                style={[
                  styles.swatchItem,
                  {
                    backgroundColor: colors.bgSurfaceElevated,
                    borderColor: colors.borderSubtle,
                  },
                ]}>
                <View
                  style={[
                    styles.swatchBox,
                    {
                      backgroundColor: colors[key],
                      borderColor: colors.borderStrong,
                    },
                  ]}
                />
                <AppText variant="microCaption" tone="primary" numberOfLines={1}>
                  {key}
                </AppText>
                <AppText variant="monoKey" tone="muted" numberOfLines={1}>
                  {colors[key]}
                </AppText>
                <AppText variant="eyebrow" tone="disabled" numberOfLines={1}>
                  {COLOR_CSS_VAR_MAP[key].replace('--df-', '')}
                </AppText>
              </View>
            ))}
          </View>

          <View style={styles.subBlock}>
            <AppText variant="labelSmall" tone="secondary">
              Nhãn mẫu & Bộ chọn 6 màu (MOD-17)
            </AppText>
            <View style={styles.wrapRow}>
              {LABEL_PALETTE_SAMPLES.map((sample) => (
                <Badge
                  key={sample.name}
                  label={sample.name}
                  tone={sample.tone}
                  dot
                />
              ))}
            </View>
            <View style={styles.wrapRow}>
              {LABEL_PICKER_SWATCH_KEYS.map((swatchKey) => (
                <View
                  key={swatchKey}
                  style={[
                    styles.pickerDot,
                    {
                      backgroundColor: colors[swatchKey],
                      borderColor: colors.borderStrong,
                    },
                  ]}
                />
              ))}
            </View>
          </View>

          <View
            style={[
              styles.spotlightCard,
              { backgroundColor: DAWN_SPOTLIGHT_COLORS.background },
            ]}>
            <AppText
              variant="cardTitle"
              color={DAWN_SPOTLIGHT_COLORS.foreground}>
              Rủi ro tiến độ · Spotlight Dawn Gold
            </AppText>
            <AppText
              variant="bodySmall"
              color={DAWN_SPOTLIGHT_COLORS.foreground}>
              Thẻ nhấn giữ sắc vàng bình minh tương phản cao ở cả 2 giao diện.
            </AppText>
          </View>
        </SectionCard>

        {/* 3. Typography Scale */}
        <SectionCard
          title="Hệ chữ (13 biến thể)"
          subtitle="Plus Jakarta Sans · Inter · JetBrains Mono">
          <View style={styles.stackMd}>
            {TYPOGRAPHY_VARIANTS.map((variant) => {
              const spec = TYPOGRAPHY[variant];
              return (
                <View
                  key={variant}
                  style={[
                    styles.typeRow,
                    { borderBottomColor: colors.borderSubtle },
                  ]}>
                  <AppText variant="monoKey" tone="brand">
                    {`${variant} · ${spec.fontSize}/${spec.lineHeight}`}
                  </AppText>
                  <AppText variant={variant} tone="primary">
                    DevFlow Dawn · Bảng việc 104
                  </AppText>
                </View>
              );
            })}
          </View>
        </SectionCard>

        {/* 4. All 52 Icons */}
        <SectionCard
          title={`Biểu tượng (${ICON_NAMES.length} icons)`}
          subtitle="Stroke 1.85 · lucide-react-native + GitHub SVG">
          <View style={styles.iconGrid}>
            {ICON_NAMES.map((iconName) => (
              <View
                key={iconName}
                style={[
                  styles.iconCell,
                  {
                    backgroundColor: colors.bgSurfaceElevated,
                    borderColor: colors.borderSubtle,
                  },
                ]}>
                <Icon name={iconName} size={20} color={colors.textPrimary} />
                <AppText
                  variant="microCaption"
                  tone="muted"
                  numberOfLines={1}
                  ellipsizeMode="tail">
                  {iconName}
                </AppText>
              </View>
            ))}
          </View>
        </SectionCard>

        {/* 5. All 6 Atom Sets */}
        <SectionCard
          title="6 nhóm Atom cơ bản"
          subtitle="BrandMark · Avatar · Badge · Button · InputField · ToggleSwitch">
          <View style={styles.stackLg}>
            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                1. BrandMark (sm · md · lg · hero transparent)
              </AppText>
              <View style={styles.wrapRowCenter}>
                <BrandMark size="sm" />
                <BrandMark size="md" />
                <BrandMark size="lg" />
                <View
                  style={[
                    styles.darkPill,
                    { backgroundColor: DAWN_ARTWORK_PALETTE.nightSky },
                  ]}>
                  <BrandMark size="md" transparentContainer />
                </View>
              </View>
            </View>

            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                2. Avatar (xs · sm · md · lg)
              </AppText>
              <View style={styles.wrapRowCenter}>
                <Avatar name="Nguyễn Minh Anh" size="xs" tone="indigo" />
                <Avatar name="Trần Bảo" size="sm" tone="sky" />
                <Avatar name="Phạm Linh" size="md" tone="violet" />
                <Avatar name="Lê Xuân" size="lg" tone="emerald" />
              </View>
            </View>

            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                3. Badge (7 tones · sm/md · dot/icon)
              </AppText>
              <View style={styles.wrapRow}>
                {BADGE_TONES.map((tone) => (
                  <Badge key={tone} label={tone} tone={tone} dot />
                ))}
                <Badge
                  label="Đã kiểm tra"
                  tone="success"
                  size="md"
                  icon="CheckCircle"
                />
              </View>
            </View>

            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                4. Button (4 variants · 3 sizes · loading/disabled)
              </AppText>
              <View style={styles.wrapRow}>
                <Button label="Primary" variant="primary" size="md" />
                <Button label="Secondary" variant="secondary" size="md" />
                <Button label="Ghost" variant="ghost" size="md" />
                <Button label="Danger" variant="danger" size="md" />
                <Button label="Small" variant="primary" size="sm" leftIcon="Plus" />
                <Button label="Đang lưu" variant="primary" size="md" loading />
                <Button label="Khóa" variant="secondary" size="md" disabled />
              </View>
            </View>

            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                5. InputField (Default · Password · Error · Disabled)
              </AppText>
              <View style={styles.stackMd}>
                <InputField
                  label="Email công việc"
                  value={sampleText}
                  onChangeText={setSampleText}
                  leftIcon="Users"
                  helperText="Dùng email đã đăng ký DevFlow"
                />
                <InputField
                  label="Mật khẩu"
                  value={samplePassword}
                  onChangeText={setSamplePassword}
                  leftIcon="Lock"
                  secureTextEntry
                  helperText="Nhấn biểu tượng mắt để hiện/ẩn"
                />
                <InputField
                  label="Mã xác thực"
                  value="123"
                  errorText="Mã OTP gồm 6 chữ số"
                />
                <InputField
                  label="Không gian làm việc"
                  value="Nhóm 25 · Mobile"
                  disabled
                />
              </View>
            </View>

            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                6. ToggleSwitch
              </AppText>
              <View style={styles.wrapRowCenter}>
                <ToggleSwitch
                  value={notificationsEnabled}
                  onValueChange={setNotificationsEnabled}
                  accessibilityLabel="Bật thông báo đẩy"
                />
                <AppText variant="bodySmall" tone="secondary">
                  {notificationsEnabled ? 'Đang bật' : 'Đang tắt'}
                </AppText>
                <ToggleSwitch
                  value={false}
                  disabled
                  onValueChange={() => {}}
                  accessibilityLabel="Tùy chọn bị khóa"
                />
              </View>
            </View>
          </View>
        </SectionCard>

        {/* 6. All 10 Molecules */}
        <SectionCard
          title="10 nhóm Molecule"
          subtitle="AppStatusBar · TopAppBar · BottomTabBar · Cards · Banners · Overlays">
          <View style={styles.stackLg}>
            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                1. AppStatusBar
              </AppText>
              <Badge
                label={`StatusBar style: "${statusBarStyle}" (${resolvedScheme})`}
                tone="info"
                size="md"
                icon="Moon"
              />
            </View>

            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                2. TopAppBar (board · subpage · triage)
              </AppText>
              <View
                style={[
                  styles.framedPreview,
                  { borderColor: colors.borderSubtle },
                ]}>
                <TopAppBar
                  variant="board"
                  title="Sprint 14 · Mobile"
                  includeTopInset={false}
                  onPressTitle={() => {}}
                />
                <TopAppBar
                  variant="subpage"
                  title="Chi tiết công việc"
                  includeTopInset={false}
                  onBack={() => {}}
                />
                <TopAppBar
                  variant="triage"
                  title="Cho bạn"
                  filterLabel="Tất cả ▾"
                  unreadCount={3}
                  includeTopInset={false}
                  onPressFilter={() => {}}
                />
              </View>
            </View>

            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                3. BottomTabBar (tương tác)
              </AppText>
              <View
                style={[
                  styles.framedPreview,
                  { borderColor: colors.borderSubtle },
                ]}>
                <BottomTabBar
                  activeTab={activeTab}
                  onSelectTab={setActiveTab}
                  unreadCount={3}
                  includeBottomInset={false}
                />
              </View>
            </View>

            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                4. TaskCard (Normal · High · Urgent)
              </AppText>
              <View style={styles.stackMd}>
                <TaskCard
                  taskKey="DF-101"
                  title="Thiết lập hệ thống màu DevFlow Dawn"
                  urgency="normal"
                  storyPoints={3}
                  labels={[{ label: 'Di động', tone: 'info' }]}
                  assignees={[{ name: 'Lê Xuân', tone: 'indigo' }]}
                  checklist={{ completed: 2, total: 3 }}
                  dueDateLabel="18/12"
                />
                <TaskCard
                  taskKey="DF-102"
                  title="Tích hợp STOMP realtime đồng bộ bảng việc"
                  urgency="high"
                  storyPoints={5}
                  labels={[
                    { label: 'Bảo mật', tone: 'brand' },
                    { label: 'Di động', tone: 'info' },
                  ]}
                  assignees={[{ name: 'Nguyễn Minh Anh', tone: 'sky' }]}
                  checklist={{ completed: 3, total: 4 }}
                  dueDateLabel="16/12"
                  pullRequest={{ label: 'PR #48 · Đã gộp', icon: 'GitMerge' }}
                  ciStatus={{ label: 'Đã kiểm tra', state: 'success' }}
                />
                <TaskCard
                  taskKey="DF-104"
                  title="Xử lý xung đột ETag 412 khi cập nhật song song"
                  urgency="urgent"
                  storyPoints={8}
                  isBlocked
                  labels={[{ label: 'Cần sửa', tone: 'danger' }]}
                  assignees={[{ name: 'Trần Bảo', tone: 'emerald' }]}
                  dueDateLabel="15/12 · Trễ"
                  isOverdue
                  ciStatus={{ label: '2 lỗi kiểm thử', state: 'danger' }}
                />
              </View>
            </View>

            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                5. TaskListRow
              </AppText>
              <View style={styles.stackSm}>
                <TaskListRow
                  taskKey="DF-108"
                  title="Hoàn thiện điều hướng 4 tab và deep links"
                  statusLabel="Đang làm"
                  statusTone="info"
                  priorityLabel="Cao"
                  priorityTone="warning"
                  subtitle="Hạn 16/12"
                  assignees={[{ name: 'Phạm Linh', tone: 'violet' }]}
                  onPress={() => {}}
                />
                <TaskListRow
                  taskKey="DF-109"
                  title="Kiểm thử màn hình ngoại tuyến"
                  statusLabel="Cần làm"
                  statusTone="neutral"
                  subtitle="Hạn 19/12"
                  selectable
                  selected={rowSelected}
                  onToggleSelect={setRowSelected}
                />
              </View>
            </View>

            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                6. NotificationCard
              </AppText>
              <View style={styles.stackSm}>
                <NotificationCard
                  type="ci_fail"
                  title="CI thất bại trên nhánh feature/M-001"
                  body="2 bài kiểm thử đơn vị thất bại trong bộ kiểm thử atoms."
                  meta="DF-104 · 4 phút trước"
                  unread
                />
                <NotificationCard
                  type="mention"
                  title="Minh Anh đã nhắc bạn trong DF-102"
                  body="Kiểm tra giúp mình phần đối chiếu token Daylight Light nhé."
                  meta="DF-102 · 12 phút trước"
                  unread
                />
                <NotificationCard
                  type="pr"
                  title="PR #48 đã được gộp vào main"
                  body="Đóng gói design tokens và 52 biểu tượng DevFlow Dawn."
                  meta="GitHub · 1 giờ trước"
                />
              </View>
            </View>

            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                7. SyncBanner (Online · Offline · Error)
              </AppText>
              <View
                style={[
                  styles.framedPreview,
                  { borderColor: colors.borderSubtle },
                ]}>
                <SyncBanner state="online" />
                <SyncBanner
                  state="offline"
                  pendingCount={3}
                  onRetry={() => {}}
                />
                <SyncBanner state="error" onRetry={() => {}} />
              </View>
            </View>

            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                8–10. BottomSheetShell · ModalDialogShell · UndoToast
              </AppText>
              <View style={styles.wrapRow}>
                <Button
                  label="Mở BottomSheet"
                  variant="secondary"
                  size="sm"
                  onPress={() => setSheetVisible(true)}
                  testID="dev-kit-open-sheet"
                />
                <Button
                  label="Mở ModalDialog"
                  variant="danger"
                  size="sm"
                  onPress={() => setDialogVisible(true)}
                  testID="dev-kit-open-dialog"
                />
                <Button
                  label="Hiện UndoToast"
                  variant="primary"
                  size="sm"
                  onPress={() => setToastVisible(true)}
                  testID="dev-kit-open-toast"
                />
              </View>
            </View>
          </View>
        </SectionCard>

        {/* 7. All 4 Dawn SVG Illustrations */}
        <SectionCard
          title="4 minh họa SVG DevFlow Dawn"
          subtitle="Giữ nền trời đêm #161A20 nhất quán ở cả Dark & Light">
          <View style={styles.stackMd}>
            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                1. DawnHeroArtwork (Dawn · River fork)
              </AppText>
              <DawnHeroArtwork
                borderRadius={COMPONENT_RADIUS.illustration}
                fade="left"
              />
            </View>
            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                2. DawnEmailSent (Thư đã gửi)
              </AppText>
              <DawnEmailSent />
            </View>
            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                3. DawnFirstBoard (Bảng đầu tiên)
              </AppText>
              <DawnFirstBoard />
            </View>
            <View style={styles.subBlock}>
              <AppText variant="labelSmall" tone="secondary">
                4. DawnOffline (Mất kết nối)
              </AppText>
              <DawnOffline />
            </View>
          </View>
        </SectionCard>
      </ScrollView>

      {/* Interactive Overlays */}
      <BottomSheetShell
        visible={sheetVisible}
        onClose={() => setSheetVisible(false)}
        title="Bộ lọc bảng việc"
        subtitle="Xem trước BottomSheetShell với chân cố định"
        framedContent
        footer={
          <Button
            label="Áp dụng & đóng"
            fullWidth
            onPress={() => setSheetVisible(false)}
          />
        }
        testID="dev-kit-sheet">
        <AppText variant="bodySmall" tone="secondary">
          Nội dung cuộn nằm trong khung bo góc chuẩn Figma 17:831, tự động tránh
          bàn phím và vùng an toàn đáy.
        </AppText>
      </BottomSheetShell>

      <ModalDialogShell
        visible={dialogVisible}
        onCancel={() => setDialogVisible(false)}
        onConfirm={() => setDialogVisible(false)}
        title="Xóa thẻ công việc?"
        body="Xác nhận xóa thẻ DF-104 khỏi Sprint 14. Thao tác này không thể hoàn tác."
        cancelLabel="Hủy"
        confirmLabel="Xóa thẻ"
        testID="dev-kit-dialog"
      />

      {toastVisible ? (
        <View
          pointerEvents="box-none"
          style={[
            styles.toastDock,
            { bottom: Math.max(insets.bottom, SPACING.lg) },
          ]}>
          <UndoToast
            visible={toastVisible}
            message="Đã lưu trữ thẻ DF-104"
            durationMs={5000}
            onUndo={() => setToastVisible(false)}
            onDismiss={() => setToastVisible(false)}
            testID="dev-kit-toast"
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.md,
    gap: SPACING.lg,
  },
  section: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.lg,
    gap: SPACING.md,
  },
  sectionHeader: {
    gap: 2,
  },
  themeRow: {
    flexDirection: 'row',
    gap: SPACING.sm,
  },
  themeCard: {
    flex: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.sm,
    gap: SPACING.sm,
    alignItems: 'center',
  },
  themeSwatchPreview: {
    width: '100%',
    height: 44,
    borderRadius: RADIUS.sm,
    padding: 6,
    justifyContent: 'space-between',
  },
  themeSwatchBar: {
    width: '70%',
    height: 10,
    borderRadius: 4,
  },
  themeSwatchAccent: {
    width: 24,
    height: 8,
    borderRadius: 4,
    alignSelf: 'flex-end',
  },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  swatchItem: {
    width: '48%',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.sm,
    gap: 4,
  },
  swatchBox: {
    width: '100%',
    height: 30,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
  },
  pickerDot: {
    width: 24,
    height: 24,
    borderRadius: RADIUS.full,
    borderWidth: 1,
  },
  spotlightCard: {
    borderRadius: RADIUS.md,
    padding: SPACING.md,
    gap: 4,
  },
  typeRow: {
    paddingBottom: SPACING.sm,
    borderBottomWidth: 1,
    gap: 2,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  iconCell: {
    width: '23%',
    minWidth: 70,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    paddingVertical: SPACING.sm,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 4,
  },
  subBlock: {
    gap: SPACING.sm,
  },
  stackSm: {
    gap: SPACING.sm,
  },
  stackMd: {
    gap: SPACING.md,
  },
  stackLg: {
    gap: SPACING.lg,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  wrapRowCenter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.md,
  },
  darkPill: {
    borderRadius: RADIUS.md,
    padding: SPACING.xs,
  },
  framedPreview: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    overflow: 'hidden',
  },
  toastDock: {
    position: 'absolute',
    left: SPACING.lg,
    right: SPACING.lg,
  },
});
