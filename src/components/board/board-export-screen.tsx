import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TopAppBar } from '@/components/molecules/top-app-bar';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Pressable } from '@/components/ui/pressable';
import { AppText } from '@/components/ui/text';
import { ToggleSwitch } from '@/components/ui/toggle-switch';
import { useBoardAdminCopy } from '@/i18n/board-admin-copy';
import { getIntlLocale } from '@/i18n/formatters';
import { boardExportPath } from '@/lib/board-api';
import { subscribeToBoardRealtime } from '@/lib/board-realtime';
import {
  downloadAndShareExport,
  EXPORT_TIMEOUT_MS,
  MAX_EXPORT_TASKS,
  type ExportFileFormat,
} from '@/lib/csv-export';
import { resolveErrorDescriptor } from '@/lib/error-messages';
import { ApiError, isAbortError } from '@/lib/problem-detail';
import { useLocaleStore } from '@/stores/locale-store';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { COMPONENT_RADIUS, RADIUS, SPACING } from '@/theme/tokens';

export interface BoardExportScreenProps {
  boardId: string;
  onBack?: () => void;
  testID?: string;
}

/**
 * Canonical range options matching Figma `MOD-20` (`45:1842`) and backend `7..90` window.
 */
export const EXPORT_RANGE_OPTIONS: readonly number[] = [7, 30, 60, 90] as const;

export function BoardExportScreen({
  boardId,
  onBack,
  testID = 'board-export-screen',
}: BoardExportScreenProps) {
  const copy = useBoardAdminCopy();
  const locale = useLocaleStore((state) => state.locale);
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();

  const [days, setDays] = useState<number>(30);
  const [includeArchived, setIncludeArchived] = useState<boolean>(false);
  const [activeFormat, setActiveFormat] = useState<ExportFileFormat | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [noticeMessage, setNoticeMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const userCancelledRef = useRef<boolean>(false);

  useEffect(() => {
    if (!boardId) {
      return;
    }
    return subscribeToBoardRealtime(queryClient, boardId, {
      onBoardDeleted: () => {
        onBack?.();
      },
    });
  }, [boardId, onBack, queryClient]);

  useEffect(() => {
    return () => {
      userCancelledRef.current = true;
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
    };
  }, []);

  const handleCancelExport = () => {
    userCancelledRef.current = true;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setActiveFormat(null);
    setErrorMessage(null);
    setNoticeMessage(copy.export.cancelledNotice);
  };

  const handleExport = async (format: ExportFileFormat) => {
    if (!boardId || activeFormat !== null) {
      return;
    }

    userCancelledRef.current = false;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setActiveFormat(format);
    setErrorMessage(null);
    setNoticeMessage(null);
    setSuccessMessage(null);

    const fallbackFilename = `board-${boardId.slice(0, 8)}.${format}`;

    try {
      const result = await downloadAndShareExport({
        path: boardExportPath(boardId, format, { days, includeArchived }),
        format,
        fallbackFilename,
        dialogTitle: format === 'csv' ? copy.export.dialogTitleCsv : copy.export.dialogTitlePdf,
        signal: controller.signal,
        timeoutMs: EXPORT_TIMEOUT_MS,
      });

      if (!result.shared && result.platform === 'native') {
        setNoticeMessage(
          copy.export.shareUnavailable(result.filename),
        );
      } else {
        setSuccessMessage(copy.export.exportedNotice(result.filename));
      }
    } catch (error) {
      if (isAbortError(error)) {
        if (!userCancelledRef.current) {
          setErrorMessage(copy.export.timeoutError);
        }
        return;
      }

      if (
        error instanceof Error &&
        error.name === 'TimeoutError'
      ) {
        setErrorMessage(copy.export.timeoutError);
        return;
      }

      if (error instanceof ApiError && error.isRateLimited) {
        const retrySec = error.retryAfterSeconds;
        setErrorMessage(
          retrySec !== undefined
            ? copy.export.rateLimitedSeconds(retrySec)
            : copy.export.rateLimited,
        );
        return;
      }

      if (error instanceof ApiError && (error.status === 408 || error.status === 504)) {
        setErrorMessage(copy.export.timeoutError);
        return;
      }

      const descriptor = resolveErrorDescriptor(error);
      setErrorMessage(descriptor?.message ?? copy.export.failed);
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setActiveFormat(null);
    }
  };

  const isExporting = activeFormat !== null;

  if (!boardId) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]} testID={testID}>
        <TopAppBar variant="subpage" title={copy.export.title} onBack={onBack} />
        <View style={styles.centeredState}>
          <AppText variant="bodyMedium" tone="muted">
            {copy.common.invalidBoardId}
          </AppText>
        </View>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.bgCanvas }]} testID={testID}>
      <TopAppBar variant="subpage" title={copy.export.title} onBack={onBack} />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, SPACING['2xl']) },
        ]}>
        {/* Time range selection */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
          ]}>
          <AppText variant="headingSmall" tone="primary">
            {copy.export.rangeLabel}
          </AppText>
          <View style={styles.rangeRow}>
            {EXPORT_RANGE_OPTIONS.map((option) => {
              const selected = days === option;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected, disabled: isExporting }}
                  disabled={isExporting}
                  onPress={() => setDays(option)}
                  testID={`${testID}-range-${option}`}
                  style={[
                    styles.rangeChip,
                    {
                      backgroundColor: selected
                        ? colors.brandPrimarySubtle
                        : colors.bgSurfaceElevated,
                      borderColor: selected
                        ? colors.brandPrimary
                        : colors.borderSubtle,
                      opacity: isExporting ? 0.6 : 1,
                    },
                  ]}>
                  <AppText
                    variant="labelSmall"
                    color={selected ? colors.brandPrimary : colors.textSecondary}
                    style={styles.tabular}>
                    {option} {copy.common.daysUnit}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Include archived toggle */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.bgSurface, borderColor: colors.borderSubtle },
          ]}>
          <View style={styles.toggleRow}>
            <View style={styles.flexOne}>
              <AppText variant="cardTitle" tone="primary">
                {copy.export.includeArchived}
              </AppText>
              <AppText variant="microCaption" tone="muted">
                {copy.export.includeArchivedHint}
              </AppText>
            </View>
            <ToggleSwitch
              value={includeArchived}
              onValueChange={setIncludeArchived}
              disabled={isExporting}
              accessibilityLabel={copy.export.includeArchived}
              testID={`${testID}-include-archived-toggle`}
            />
          </View>
        </View>

        {/* Safety & limit notes */}
        <View
          testID={`${testID}-limits-card`}
          style={[
            styles.infoCard,
            { backgroundColor: colors.infoBg, borderColor: colors.infoFg },
          ]}>
          <Icon name="ShieldCheck" size={18} color={colors.infoFg} />
          <View style={styles.flexOne}>
            <AppText variant="labelSmall" color={colors.infoFg}>
              {copy.export.limitsTitle}
            </AppText>
            <AppText variant="microCaption" color={colors.textSecondary} style={styles.tabular}>
              {copy.export.limitsPrefix} {MAX_EXPORT_TASKS.toLocaleString(getIntlLocale(locale))} {copy.export.limitsCards} {Math.round(EXPORT_TIMEOUT_MS / 1000)} {copy.export.limitsSeconds}
            </AppText>
          </View>
        </View>

        {/* Active exporting progress + cancel */}
        {isExporting ? (
          <View
            testID={`${testID}-progress-banner`}
            style={[
              styles.progressBanner,
              { backgroundColor: colors.brandPrimarySubtle, borderColor: colors.brandPrimary },
            ]}>
            <ActivityIndicator size="small" color={colors.brandPrimary} />
            <AppText variant="bodySmall" color={colors.brandPrimary} style={styles.flexOne}>
              {copy.export.generating} {activeFormat.toUpperCase()}…
            </AppText>
            <Button
              variant="secondary"
              size="sm"
              label={copy.export.cancel}
              onPress={handleCancelExport}
              testID={`${testID}-cancel-button`}
            />
          </View>
        ) : null}

        {errorMessage ? (
          <View
            accessibilityRole="alert"
            testID={`${testID}-error-banner`}
            style={[
              styles.banner,
              { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
            ]}>
            <Icon name="AlertCircle" size={16} color={colors.dangerFg} />
            <AppText
              variant="bodySmall"
              color={colors.dangerFg}
              selectable
              style={styles.flexOne}>
              {errorMessage}
            </AppText>
          </View>
        ) : null}

        {noticeMessage ? (
          <View
            testID={`${testID}-notice-banner`}
            style={[
              styles.banner,
              { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
            ]}>
            <Icon name="AlertTriangle" size={16} color={colors.warningFg} />
            <AppText variant="bodySmall" color={colors.warningFg} style={styles.flexOne}>
              {noticeMessage}
            </AppText>
          </View>
        ) : null}

        {successMessage ? (
          <View
            testID={`${testID}-success-banner`}
            style={[
              styles.banner,
              { backgroundColor: colors.successBg, borderColor: colors.successFg },
            ]}>
            <Icon name="CheckCircle" size={16} color={colors.successFg} />
            <AppText variant="bodySmall" color={colors.successFg} style={styles.flexOne}>
              {successMessage}
            </AppText>
          </View>
        ) : null}

        {/* Export CTAs */}
        <View style={styles.ctaGroup}>
          <Button
            variant="secondary"
            size="lg"
            fullWidth
            leftIcon="Download"
            label={copy.export.exportCsv}
            loading={activeFormat === 'csv'}
            disabled={isExporting}
            onPress={() => void handleExport('csv')}
            testID={`${testID}-csv-button`}
          />
          <Button
            variant="primary"
            size="lg"
            fullWidth
            leftIcon="Download"
            label={copy.export.exportPdf}
            loading={activeFormat === 'pdf'}
            disabled={isExporting}
            onPress={() => void handleExport('pdf')}
            testID={`${testID}-pdf-button`}
          />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  flexOne: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
  card: {
    padding: SPACING.lg,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    gap: SPACING.md,
  },
  rangeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.sm,
  },
  rangeChip: {
    minHeight: 36,
    paddingHorizontal: SPACING.md,
    borderRadius: COMPONENT_RADIUS.chip,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.md,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  progressBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.md,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    gap: SPACING.sm,
  },
  ctaGroup: {
    gap: SPACING.sm,
    marginTop: SPACING.xs,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  centeredState: {
    paddingVertical: SPACING['3xl'],
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
});
