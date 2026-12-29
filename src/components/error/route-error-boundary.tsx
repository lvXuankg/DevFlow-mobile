import { useRouter, type ErrorBoundaryProps } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ApiErrorCard } from '@/components/error/api-error-card';
import { ProblemDetailCard } from '@/components/error/problem-detail-card';
import { Button } from '@/components/ui';
import { useOfflineCopy } from '@/i18n/offline-copy';
import { ApiError } from '@/lib/problem-detail';
import { SPACING, useDevFlowTheme } from '@/theme';
import { DevFlowThemeProvider } from '@/theme/theme-provider';

/**
 * Exported as `ErrorBoundary` by route files. The error text is never shown: it can hold internal
 * details and is not localized. React already logs it in development.
 */
export function RouteErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return <ErrorBoundaryScreen error={error} retry={retry} showHome />;
}

function ErrorBoundaryScreen({
  error,
  retry,
  showHome,
}: ErrorBoundaryProps & { showHome: boolean }) {
  const { colors } = useDevFlowTheme();
  const { problems } = useOfflineCopy();
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const handleRetry = () => {
    void retry();
  };

  const handleGoHome = () => {
    // The auth guard sends signed-out users on to the sign-in screen.
    router.replace('/(tabs)/inbox');
    void retry();
  };

  return (
    <View
      testID="route-error-boundary"
      style={[styles.screen, { backgroundColor: colors.bgCanvas, paddingTop: insets.top }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, SPACING.lg) },
        ]}>
        {error instanceof ApiError ? (
          <ApiErrorCard error={error} onRetry={handleRetry} retryTestID="route-error-retry" />
        ) : (
          <ProblemDetailCard
            kind="serviceUnavailable"
            title={problems.crash.title}
            body={problems.crash.body}
            ctaLabel={problems.crash.cta}
            onPressCta={handleRetry}
            ctaTestID="route-error-retry"
          />
        )}
        {showHome ? (
          <Button
            label={problems.crash.home}
            variant="ghost"
            size="sm"
            onPress={handleGoHome}
            style={styles.homeButton}
            testID="route-error-home"
          />
        ) : null}
      </ScrollView>
    </View>
  );
}

/**
 * Replaces the whole root layout, so it brings its own theme and releases the splash screen. No
 * navigator is mounted at that point, so it only offers a retry.
 */
export function RootErrorBoundary(props: ErrorBoundaryProps) {
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <DevFlowThemeProvider>
      <ErrorBoundaryScreen {...props} showHome={false} />
    </DevFlowThemeProvider>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    gap: SPACING.md,
    padding: SPACING.lg,
  },
  homeButton: {
    alignSelf: 'center',
  },
});
