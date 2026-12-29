import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ProblemDetailCard } from '@/components/error/problem-detail-card';
import { useOfflineCopy } from '@/i18n/offline-copy';
import { SPACING, useDevFlowTheme } from '@/theme';

/** Shown for links that match no route, instead of Expo Router's untranslated default page. */
export function NotFoundScreen() {
  const { colors } = useDevFlowTheme();
  const { problems } = useOfflineCopy();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  return (
    <ScrollView
      testID="not-found-screen"
      style={{ backgroundColor: colors.bgCanvas }}
      contentContainerStyle={[
        styles.content,
        {
          paddingTop: insets.top + SPACING.lg,
          paddingBottom: Math.max(insets.bottom, SPACING.lg),
        },
      ]}>
      <ProblemDetailCard
        kind="notFoundSafe"
        title={problems.loadNotFound.title}
        body={problems.loadNotFound.body}
        ctaLabel={problems.crash.home}
        // The index route sends signed-out users on to the sign-in screen.
        onPressCta={() => router.replace('/')}
        ctaTestID="not-found-home"
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: SPACING.lg,
  },
});
