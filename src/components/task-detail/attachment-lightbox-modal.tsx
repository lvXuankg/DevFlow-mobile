import { Image } from 'expo-image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ModalDialogShell } from '@/components/molecules/modal-dialog-shell';
import { getAttachmentKindLabel, isImageAttachment } from '@/components/task-detail/s3-attachment-uploader';
import { AppText, Badge, Button, Icon } from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useStableCallback } from '@/hooks/use-stable-callback';
import { formatBytes, formatShortDate } from '@/i18n/formatters';
import { useTaskFilesCopy } from '@/i18n/task-files-copy';
import { useLocaleStore } from '@/stores/locale-store';
import { useDevFlowTheme } from '@/theme/theme-provider';
import { RADIUS, SPACING } from '@/theme/tokens';
import type { TaskAttachmentResponse } from '@/types/attachment';

export interface AttachmentLightboxModalProps {
  visible: boolean;
  attachment: TaskAttachmentResponse | null;
  downloadUrl?: string | null;
  loadingUrl?: boolean;
  uploaderName?: string | null;
  errorMessage?: string | null;
  onDismissError?: () => void;
  readOnly?: boolean;
  deleting?: boolean;
  downloading?: boolean;
  onDownloadShare?: (attachment: TaskAttachmentResponse) => void;
  onDelete?: (attachment: TaskAttachmentResponse) => void;
  onClose: () => void;
  testID?: string;
}

const MIN_ZOOM = 1;
const MAX_ZOOM = 4;
const DOUBLE_TAP_WINDOW_MS = 280;
const SWIPE_CLOSE_DISTANCE = 96;

function supportsPinchAndPan(): boolean {
  return (
    typeof Gesture?.Pinch === 'function' &&
    typeof Gesture?.Pan === 'function' &&
    typeof Gesture?.Simultaneous === 'function'
  );
}

type ZoomGesture = ReturnType<typeof Gesture.Simultaneous>;

function buildZoomGesture(
  scale: SharedValue<number>,
  savedScale: SharedValue<number>,
  translateX: SharedValue<number>,
  savedTranslateX: SharedValue<number>,
  translateY: SharedValue<number>,
  savedTranslateY: SharedValue<number>,
  frameWidth: number,
  frameHeight: number,
  onZoomSettled: (scale: number) => void,
  onSwipeClose: () => void,
): ZoomGesture | null {
  if (!supportsPinchAndPan()) {
    return null;
  }
  const pinch = Gesture.Pinch()
    .onUpdate((event) => {
      scale.value = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, savedScale.value * event.scale));
    })
    .onEnd(() => {
      const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, scale.value));
      savedScale.value = clamped;
      runOnJS(onZoomSettled)(clamped);
      if (clamped <= 1.01) {
        translateX.value = withTiming(0, { duration: 150 });
        translateY.value = withTiming(0, { duration: 150 });
        savedTranslateX.value = 0;
        savedTranslateY.value = 0;
      }
    });

  const pan = Gesture.Pan()
    .onUpdate((event) => {
      if (scale.value <= 1.01) {
        // At normal size a downward drag closes the viewer instead of panning the image.
        translateY.value = Math.max(0, event.translationY);
        return;
      }
      const maxX = (frameWidth * (scale.value - 1)) / 2;
      const maxY = (frameHeight * (scale.value - 1)) / 2;
      translateX.value = Math.min(
        maxX,
        Math.max(-maxX, savedTranslateX.value + event.translationX),
      );
      translateY.value = Math.min(
        maxY,
        Math.max(-maxY, savedTranslateY.value + event.translationY),
      );
    })
    .onEnd((event) => {
      if (scale.value <= 1.01) {
        if (event.translationY > SWIPE_CLOSE_DISTANCE) {
          runOnJS(onSwipeClose)();
        } else {
          translateY.value = withTiming(0, { duration: 150 });
        }
        return;
      }
      savedTranslateX.value = translateX.value;
      savedTranslateY.value = translateY.value;
    });

  return Gesture.Simultaneous(pinch, pan);
}

export function AttachmentLightboxModal(props: AttachmentLightboxModalProps) {
  if (!props.visible || !props.attachment) {
    return null;
  }
  return (
    <AttachmentLightboxBody
      key={props.attachment.id}
      {...props}
      attachment={props.attachment}
    />
  );
}

function AttachmentLightboxBody({
  visible,
  attachment,
  downloadUrl,
  loadingUrl = false,
  uploaderName,
  errorMessage,
  onDismissError,
  readOnly = false,
  deleting = false,
  downloading = false,
  onDownloadShare,
  onDelete,
  onClose,
  testID = 'mod-26-attachment-lightbox',
}: Omit<AttachmentLightboxModalProps, 'attachment'> & { attachment: TaskAttachmentResponse }) {
  const copy = useTaskFilesCopy();
  const { colors } = useDevFlowTheme();
  const locale = useLocaleStore((state) => state.locale);
  const insets = useSafeAreaInsets();
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();

  const [zoomScale, setZoomScale] = useState(1);
  const [imageFailed, setImageFailed] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const lastTapRef = useRef<number>(0);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const savedTranslateX = useSharedValue(0);
  const savedTranslateY = useSharedValue(0);

  useEffect(() => {
    scale.value = withTiming(zoomScale, { duration: 160 });
    savedScale.value = zoomScale;
    if (zoomScale <= 1.01) {
      translateX.value = withTiming(0, { duration: 160 });
      translateY.value = withTiming(0, { duration: 160 });
      savedTranslateX.value = 0;
      savedTranslateY.value = 0;
    }
  }, [savedScale, savedTranslateX, savedTranslateY, scale, translateX, translateY, zoomScale]);

  const applyZoom = useCallback((nextScale: number) => {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextScale));
    setZoomScale(clamped);
  }, []);

  const handleImagePress = useCallback(() => {
    const now = Date.now();
    if (now - lastTapRef.current <= DOUBLE_TAP_WINDOW_MS) {
      lastTapRef.current = 0;
      setZoomScale((current) => (current > 1.2 ? 1 : 2));
      return;
    }
    lastTapRef.current = now;
  }, []);

  const previewWidth = Math.max(240, screenWidth - SPACING.xl * 2);
  const previewHeight = Math.max(220, Math.round(screenHeight * 0.56));
  const closeFromSwipe = useStableCallback(onClose);

  const zoomGesture = useMemo<ZoomGesture | null>(
    () =>
      buildZoomGesture(
        scale,
        savedScale,
        translateX,
        savedTranslateX,
        translateY,
        savedTranslateY,
        previewWidth,
        previewHeight,
        setZoomScale,
        closeFromSwipe,
      ),
    [
      closeFromSwipe,
      previewHeight,
      previewWidth,
      savedScale,
      savedTranslateX,
      savedTranslateY,
      scale,
      translateX,
      translateY,
    ],
  );

  const animatedImageStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
      { scale: scale.value },
    ],
  }));

  const zoomPercent = Math.round(zoomScale * 100);

  const isImage = isImageAttachment(attachment);
  const kindLabel = getAttachmentKindLabel(attachment.contentType, attachment.filename);
  const formattedSize = formatBytes(attachment.byteSize, locale);
  const formattedDate = formatShortDate(attachment.createdAt, locale, { includeYear: true });
  const uploaderLabel =
    uploaderName && uploaderName.trim().length > 0
      ? uploaderName.trim()
      : `${attachment.uploaderId.slice(0, 8)}…`;

  const imageNode = (
    <Pressable
      accessibilityRole="imagebutton"
      accessibilityLabel={attachment.filename}
      accessibilityHint={copy.lightbox.zoomHint}
      onPress={handleImagePress}
      testID={`${testID}-image-surface`}
      // A function style opts out of the press dimming, which would flicker on double tap.
      style={() => [styles.imageSurface, { width: previewWidth, height: previewHeight }]}>
      <Animated.View style={[styles.imageAnimatedFrame, animatedImageStyle]}>
        <Image
          source={{ uri: downloadUrl ?? '' }}
          contentFit="contain"
          transition={180}
          accessibilityLabel={attachment.filename}
          onError={() => setImageFailed(true)}
          testID={`${testID}-image`}
          style={styles.fullImage}
        />
      </Animated.View>
    </Pressable>
  );

  return (
    <>
      <Modal
        visible={visible && !confirmDeleteOpen}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={onClose}>
        {/* A Modal is its own native window, so the app-level gesture root does not reach it. */}
        <GestureHandlerRootView
          accessibilityViewIsModal
          testID={testID}
          style={[
            styles.backdrop,
            {
              backgroundColor: colors.bgScrim,
              paddingTop: Math.max(insets.top, SPACING.md),
              paddingBottom: Math.max(insets.bottom, SPACING.lg),
            },
          ]}>
          <View
            style={[
              styles.headerBar,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <View style={styles.headerTitleGroup}>
              <Icon name="Paperclip" size={18} color={colors.brandPrimary} />
              <AppText
                variant="cardTitle"
                tone="primary"
                numberOfLines={1}
                selectable
                style={styles.flexOne}>
                {attachment.filename}
              </AppText>
            </View>

            {isImage && downloadUrl && !imageFailed ? (
              <Badge
                label={`${zoomPercent}%`}
                tone={zoomPercent > 100 ? 'brand' : 'neutral'}
                size="sm"
                style={styles.zoomBadge}
                testID={`${testID}-zoom-badge`}
              />
            ) : null}

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={copy.common.close}
              onPress={onClose}
              testID={`${testID}-header-close`}
              style={({ pressed }) => [
                styles.iconButton,
                pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
              ]}>
              <Icon name="X" size={20} color={colors.textMuted} />
            </Pressable>
          </View>

          {errorMessage ? (
            <View
              accessibilityRole="alert"
              accessibilityLiveRegion="polite"
              testID={`${testID}-error-banner`}
              style={[
                styles.errorBanner,
                {
                  backgroundColor: colors.dangerBg,
                  borderColor: colors.dangerFg,
                },
              ]}>
              <Icon name="AlertTriangle" size={16} color={colors.dangerFg} />
              <AppText
                variant="bodySmall"
                color={colors.dangerFg}
                selectable
                style={styles.flexOne}>
                {errorMessage}
              </AppText>
              {onDismissError ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={copy.lightbox.hideError}
                  onPress={onDismissError}
                  hitSlop={8}>
                  <Icon name="X" size={16} color={colors.dangerFg} />
                </Pressable>
              ) : null}
            </View>
          ) : null}

          <View style={styles.previewArea}>
            {isImage ? (
              loadingUrl ? (
                <View
                  testID={`${testID}-loading`}
                  style={[
                    styles.infoCard,
                    {
                      backgroundColor: colors.bgSurface,
                      borderColor: colors.borderSubtle,
                    },
                  ]}>
                  <ActivityIndicator size="large" color={colors.brandPrimary} />
                  <AppText variant="bodySmall" tone="muted">
                    {copy.lightbox.loading}
                  </AppText>
                </View>
              ) : downloadUrl && !imageFailed ? (
                <View style={styles.zoomContainer}>
                  {zoomGesture ? (
                    <GestureDetector gesture={zoomGesture}>{imageNode}</GestureDetector>
                  ) : (
                    imageNode
                  )}
                  <View
                    style={[
                      styles.zoomControls,
                      {
                        backgroundColor: colors.bgSurfaceElevated,
                        borderColor: colors.borderSubtle,
                      },
                    ]}>
                    <Button
                      variant="ghost"
                      size="sm"
                      label="−"
                      accessibilityLabel={copy.lightbox.zoomOut}
                      disabled={zoomPercent <= 100}
                      onPress={() => applyZoom(zoomScale - 0.5)}
                      testID={`${testID}-zoom-out`}
                    />
                    <AppText
                      variant="monoKey"
                      tone="primary"
                      style={styles.zoomValueText}>
                      {`${zoomPercent}%`}
                    </AppText>
                    <Button
                      variant="ghost"
                      size="sm"
                      label="+"
                      accessibilityLabel={copy.lightbox.zoomIn}
                      disabled={zoomPercent >= 400}
                      onPress={() => applyZoom(zoomScale + 0.5)}
                      testID={`${testID}-zoom-in`}
                    />
                  </View>
                </View>
              ) : (
                <View
                  testID={`${testID}-image-fallback`}
                  style={[
                    styles.infoCard,
                    {
                      backgroundColor: colors.bgSurface,
                      borderColor: colors.borderSubtle,
                    },
                  ]}>
                  <View style={[styles.kindPill, { backgroundColor: colors.bgSurfaceInteractive }]}>
                    <AppText variant="headingSmall" tone="brand">
                      {kindLabel}
                    </AppText>
                  </View>
                  <AppText variant="cardTitle" tone="primary" align="center" selectable>
                    {attachment.filename}
                  </AppText>
                  <AppText variant="bodySmall" tone="muted" align="center">
                    {copy.lightbox.previewFailed}
                  </AppText>
                </View>
              )
            ) : (
              <View
                testID={`${testID}-non-image-card`}
                style={[
                  styles.infoCard,
                  {
                    backgroundColor: colors.bgSurface,
                    borderColor: colors.borderSubtle,
                  },
                ]}>
                <View
                  style={[
                    styles.kindPill,
                    {
                      backgroundColor: colors.brandPrimarySubtle,
                      borderColor: colors.brandPrimary,
                    },
                  ]}>
                  <AppText variant="headingSmall" tone="brand">
                    {kindLabel}
                  </AppText>
                </View>
                <AppText variant="cardTitle" tone="primary" align="center" selectable>
                  {attachment.filename}
                </AppText>
                <AppText variant="monoCode" tone="muted" align="center" selectable>
                  {attachment.contentType}
                </AppText>
                <AppText variant="bodySmall" tone="secondary" align="center" style={styles.tabular}>
                  {`${formattedSize} · ${uploaderLabel}`}
                </AppText>
                {onDownloadShare ? (
                  <Button
                    variant="primary"
                    size="md"
                    label={copy.lightbox.downloadShare}
                    leftIcon="Download"
                    loading={downloading}
                    onPress={() => onDownloadShare(attachment)}
                    testID={`${testID}-card-download`}
                  />
                ) : null}
              </View>
            )}
          </View>

          <View
            style={[
              styles.footerPanel,
              {
                backgroundColor: colors.bgSurface,
                borderColor: colors.borderSubtle,
              },
            ]}>
            <View style={styles.metadataRow}>
              <AppText variant="bodySmall" tone="secondary" selectable style={styles.tabular}>
                {`${formattedSize} · ${uploaderLabel}`}
              </AppText>
              {formattedDate ? (
                <AppText variant="microCaption" tone="muted" style={styles.tabular}>
                  {formattedDate}
                </AppText>
              ) : null}
            </View>

            <View style={styles.actionsRow}>
              {onDownloadShare ? (
                <Button
                  variant="primary"
                  size="md"
                  label={copy.lightbox.downloadShare}
                  leftIcon="Download"
                  loading={downloading}
                  onPress={() => onDownloadShare(attachment)}
                  style={styles.actionPrimary}
                  testID={`${testID}-download`}
                />
              ) : null}

              {!readOnly && onDelete ? (
                <Button
                  variant="danger"
                  size="md"
                  label={copy.lightbox.deleteCta}
                  leftIcon="Trash"
                  loading={deleting}
                  onPress={() => setConfirmDeleteOpen(true)}
                  testID={`${testID}-delete`}
                />
              ) : null}

              <Button
                variant="secondary"
                size="md"
                label={copy.common.close}
                onPress={onClose}
                testID={`${testID}-close`}
              />
            </View>
          </View>
        </GestureHandlerRootView>
      </Modal>

      <ModalDialogShell
        visible={visible && confirmDeleteOpen}
        onCancel={() => setConfirmDeleteOpen(false)}
        onConfirm={() => {
          setConfirmDeleteOpen(false);
          onDelete?.(attachment);
        }}
        title={copy.lightbox.deleteTitle}
        body={copy.lightbox.deleteBody(attachment.filename)}
        tone="danger"
        cancelLabel={copy.lightbox.keep}
        confirmLabel={copy.lightbox.deleteCta}
        confirmLoading={deleting}
        testID={`${testID}-delete-confirm`}
      />
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    paddingHorizontal: SPACING.md,
    gap: SPACING.sm,
  },
  headerBar: {
    minHeight: 52,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingLeft: SPACING.md,
    paddingRight: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  headerTitleGroup: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  flexOne: {
    flex: 1,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBanner: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  previewArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  zoomBadge: {
    alignSelf: 'center',
  },
  zoomContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: SPACING.sm,
  },
  imageSurface: {
    overflow: 'hidden',
    borderRadius: RADIUS.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageAnimatedFrame: {
    width: '100%',
    height: '100%',
  },
  fullImage: {
    width: '100%',
    height: '100%',
  },
  zoomControls: {
    borderRadius: RADIUS.full,
    borderWidth: 1,
    paddingHorizontal: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  zoomValueText: {
    minWidth: 44,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  infoCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: SPACING.md,
  },
  kindPill: {
    minWidth: 68,
    minHeight: 48,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footerPanel: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  metadataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  tabular: {
    fontVariant: ['tabular-nums'],
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  actionPrimary: {
    flexGrow: 1,
  },
});
