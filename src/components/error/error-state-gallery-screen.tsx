import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TopAppBar } from '@/components/molecules';
import { type ProblemCardKind, useOfflineCopy } from '@/i18n/offline-copy';
import { SPACING, useDevFlowTheme } from '@/theme';

import { ProblemDetailCard } from './problem-detail-card';

interface GallerySample {
  kind: ProblemCardKind;
  retryAfterSeconds?: number;
  correlationId?: string;
}

/** SCR-35 sample set: the six RFC 7807 states DevFlow renders on mobile. */
export const ERROR_GALLERY_SAMPLES: readonly GallerySample[] = [
  { kind: 'unauthorized' },
  { kind: 'rateLimited', retryAfterSeconds: 14 },
  { kind: 'serviceUnavailable', correlationId: 'b3f1c9a2-7d4e-4f8a-9c21-5e6d7f8a9b0c' },
  { kind: 'payloadTooLarge' },
  { kind: 'uncertainMutation' },
  { kind: 'notFoundSafe' },
];

export interface ErrorStateGalleryScreenProps {
  onBack?: () => void;
}

export function ErrorStateGalleryScreen({ onBack }: ErrorStateGalleryScreenProps) {
  const { colors } = useDevFlowTheme();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const copy = useOfflineCopy();

  const handleBack =
    onBack ??
    (() => {
      if (router.canGoBack()) {
        router.back();
      } else {
        router.replace('/');
      }
    });

  return (
    <View testID="error-gallery-screen" style={[styles.screen, { backgroundColor: colors.bgCanvas }]}>
      <TopAppBar
        variant="subpage"
        title={copy.problems.galleryTitle}
        onBack={handleBack}
        testID="error-gallery-top-bar"
      />
      <ScrollView
        style={styles.screen}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) + SPACING.xl },
        ]}>
        {ERROR_GALLERY_SAMPLES.map((sample) => (
          <ProblemDetailCard
            key={sample.kind}
            kind={sample.kind}
            retryAfterSeconds={sample.retryAfterSeconds}
            correlationId={sample.correlationId}
            onPressCta={() => {}}
          />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: SPACING.md,
  },
});
