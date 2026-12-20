import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';

import '@/i18n';
import { ModalDialogShell } from '@/components/molecules';
import { AppText, Button, Icon } from '@/components/ui';
import * as env from '@/lib/env';
import { RADIUS, useDevFlowTheme } from '@/theme';

export interface BotChallengeModalProps {
  visible: boolean;
  onVerified: (token: string) => void;
  onClose: () => void;
}

type ChallengeStatus = 'loading' | 'ready' | 'verified' | 'expired' | 'error';

const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';
const DEFAULT_BASE_URL = 'https://localhost';
const SITE_KEY_SAFE_REGEX = /^[A-Za-z0-9_-]{1,128}$/;
const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/;
const MAX_TOKEN_LENGTH = 2_048;

interface ParsedTurnstileMessage {
  type: 'ready' | 'verified' | 'expired' | 'error';
  token?: string;
}

function resolveAllowedBaseOrigin(rawBaseUrl: string | null): string {
  if (!rawBaseUrl) {
    return DEFAULT_BASE_URL;
  }
  try {
    const parsed = new URL(rawBaseUrl);
    if (parsed.protocol === 'https:') {
      return parsed.origin;
    }
    return DEFAULT_BASE_URL;
  } catch {
    return DEFAULT_BASE_URL;
  }
}

function isAllowedTurnstileRequest(url: string, allowedBaseOrigin: string): boolean {
  if (typeof url !== 'string' || url.length === 0) {
    return false;
  }
  if (url === 'about:blank') {
    return true;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:') {
      return false;
    }
    if (parsed.username !== '' || parsed.password !== '') {
      return false;
    }
    return parsed.origin === TURNSTILE_ORIGIN || parsed.origin === allowedBaseOrigin;
  } catch {
    return false;
  }
}

function parseTurnstileMessage(rawData: string): ParsedTurnstileMessage | null {
  if (typeof rawData !== 'string' || rawData.length === 0 || rawData.length > 4_096) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawData);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null;
  }
  const record = parsed as Record<string, unknown>;
  const type = record.type;

  if (type === 'ready' || type === 'expired' || type === 'error') {
    return { type };
  }

  if (type === 'verified') {
    const token = record.token;
    if (
      typeof token === 'string' &&
      token.length >= 1 &&
      token.length <= MAX_TOKEN_LENGTH &&
      !CONTROL_CHAR_REGEX.test(token)
    ) {
      return { type: 'verified', token };
    }
  }

  return null;
}

function buildTurnstileHtml(siteKey: string, isDark: boolean): string {
  const safeTheme = isDark ? 'dark' : 'light';
  const serializedSiteKey = JSON.stringify(siteKey);
  const bg = isDark ? '#222831' : '#FFFFFF';

  return `<!DOCTYPE html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src https://challenges.cloudflare.com 'unsafe-inline'; frame-src https://challenges.cloudflare.com; style-src 'unsafe-inline'; connect-src https://challenges.cloudflare.com;" />
<style>
  html, body {
    margin: 0;
    padding: 0;
    background: ${bg};
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 96px;
    overflow: hidden;
  }
</style>
<script>
  function post(payload) {
    try {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify(payload));
      }
    } catch (e) {}
  }
  window.onTurnstileLoad = function () {
    try {
      if (!window.turnstile) {
        post({ type: 'error' });
        return;
      }
      window.turnstile.render('#turnstile-widget', {
        sitekey: ${serializedSiteKey},
        theme: '${safeTheme}',
        callback: function (token) {
          post({ type: 'verified', token: token });
        },
        'expired-callback': function () {
          post({ type: 'expired' });
        },
        'error-callback': function () {
          post({ type: 'error' });
        }
      });
      post({ type: 'ready' });
    } catch (e) {
      post({ type: 'error' });
    }
  };
</script>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?onload=onTurnstileLoad&render=explicit" async defer onerror="post({ type: 'error' })"></script>
</head>
<body>
  <div id="turnstile-widget"></div>
</body>
</html>`;
}

interface TurnstileChallengeBodyProps {
  siteKey: string;
  baseUrl: string;
  allowedBaseOrigin: string;
  onVerified: (token: string) => void;
  onClose: () => void;
  onStatusChange: (status: ChallengeStatus) => void;
}

function TurnstileChallengeBody({
  siteKey,
  baseUrl,
  allowedBaseOrigin,
  onVerified,
  onClose,
  onStatusChange,
}: TurnstileChallengeBodyProps) {
  const { colors, isDark } = useDevFlowTheme();
  const { t } = useTranslation();

  const [status, setStatus] = useState<ChallengeStatus>('loading');
  const [verifiedToken, setVerifiedToken] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const updateStatus = (next: ChallengeStatus) => {
    setStatus(next);
    onStatusChange(next);
  };

  const html = useMemo(() => buildTurnstileHtml(siteKey, isDark), [isDark, siteKey]);

  const originWhitelist = useMemo(() => {
    const origins = [TURNSTILE_ORIGIN, DEFAULT_BASE_URL];
    if (allowedBaseOrigin !== DEFAULT_BASE_URL) {
      origins.push(allowedBaseOrigin);
    }
    return origins;
  }, [allowedBaseOrigin]);

  const handleMessage = (event: WebViewMessageEvent) => {
    const message = parseTurnstileMessage(event.nativeEvent.data);
    if (!message) {
      return;
    }

    if (message.type === 'ready') {
      setStatus((prev) => {
        const next = prev === 'verified' ? prev : 'ready';
        onStatusChange(next);
        return next;
      });
      return;
    }
    if (message.type === 'verified' && message.token) {
      setVerifiedToken(message.token);
      updateStatus('verified');
      return;
    }
    if (message.type === 'expired') {
      setVerifiedToken(null);
      updateStatus('expired');
      return;
    }
    if (message.type === 'error') {
      setVerifiedToken(null);
      updateStatus('error');
    }
  };

  const handleReload = () => {
    setVerifiedToken(null);
    updateStatus('loading');
    setReloadKey((prev) => prev + 1);
  };

  if (status === 'verified' && verifiedToken) {
    return (
      <View style={styles.contentBlock}>
        <View
          accessibilityRole="status"
          accessibilityLiveRegion="polite"
          testID="bot-challenge-verified"
          style={[
            styles.noticeBox,
            {
              backgroundColor: colors.successBg,
              borderColor: colors.successFg,
            },
          ]}>
          <Icon name="CheckCircle" size={20} color={colors.successFg} />
          <AppText variant="labelSmall" color={colors.successFg} style={styles.flexOne}>
            {t('auth.botChallenge.verifiedStatus')}
          </AppText>
        </View>
        <Button
          label={t('auth.botChallenge.continueAction')}
          variant="primary"
          size="lg"
          fullWidth
          leftIcon="ArrowRight"
          onPress={() => onVerified(verifiedToken)}
          style={styles.ctaButton}
          testID="bot-challenge-continue"
        />
      </View>
    );
  }

  return (
    <View style={styles.contentBlock}>
      {status === 'expired' || status === 'error' ? (
        <View
          accessibilityRole="alert"
          testID={`bot-challenge-${status}`}
          style={[
            styles.noticeBox,
            {
              backgroundColor: colors.dangerBg,
              borderColor: colors.dangerFg,
            },
          ]}>
          <Icon name="AlertTriangle" size={18} color={colors.dangerFg} />
          <AppText variant="bodySmall" color={colors.dangerFg} style={styles.flexOne}>
            {status === 'expired'
              ? t('auth.botChallenge.expired')
              : t('auth.botChallenge.error')}
          </AppText>
        </View>
      ) : (
        <View style={[styles.webViewFrame, { borderColor: colors.borderSubtle }]}>
          <WebView
            key={reloadKey}
            testID="bot-challenge-webview"
            source={{ html, baseUrl }}
            javaScriptEnabled
            domStorageEnabled={false}
            mixedContentMode="never"
            setSupportMultipleWindows={false}
            allowsInlineMediaPlayback={false}
            originWhitelist={originWhitelist}
            onShouldStartLoadWithRequest={(request) =>
              isAllowedTurnstileRequest(request.url, allowedBaseOrigin)
            }
            onMessage={handleMessage}
            onError={() => updateStatus('error')}
            onHttpError={() => updateStatus('error')}
            style={[styles.webView, { backgroundColor: colors.bgSurface }]}
          />
          {status === 'loading' ? (
            <View
              testID="bot-challenge-loading"
              style={[
                StyleSheet.absoluteFill,
                styles.loadingOverlay,
                { backgroundColor: colors.bgSurface },
              ]}>
              <ActivityIndicator size="small" color={colors.brandPrimary} />
              <AppText variant="microCaption" tone="muted">
                {t('auth.botChallenge.loading')}
              </AppText>
            </View>
          ) : null}
        </View>
      )}

      <View style={styles.actionsRow}>
        <Button
          label={t('common.close')}
          variant="secondary"
          size="md"
          onPress={onClose}
          style={styles.flexOne}
          testID="bot-challenge-close"
        />
        {status === 'expired' || status === 'error' ? (
          <Button
            label={t('auth.botChallenge.reloadAction')}
            variant="primary"
            size="md"
            leftIcon="Refresh"
            onPress={handleReload}
            style={styles.flexOne}
            testID="bot-challenge-reload"
          />
        ) : null}
      </View>
    </View>
  );
}

/**
 * MOD-02: Cloudflare Turnstile Bot Challenge modal.
 * Uses strict origin allowlisting and JSON message validation without `eval`.
 * Never fabricates tokens when `TURNSTILE_SITE_KEY` is unconfigured.
 */
export function BotChallengeModal({
  visible,
  onVerified,
  onClose,
}: BotChallengeModalProps) {
  const { colors } = useDevFlowTheme();
  const { t } = useTranslation();

  const rawSiteKey = env.TURNSTILE_SITE_KEY;
  const siteKey =
    rawSiteKey && SITE_KEY_SAFE_REGEX.test(rawSiteKey) ? rawSiteKey : null;
  const allowedBaseOrigin = resolveAllowedBaseOrigin(env.TURNSTILE_BASE_URL);
  const baseUrl = env.TURNSTILE_BASE_URL ? allowedBaseOrigin : DEFAULT_BASE_URL;

  const [isVerified, setIsVerified] = useState(false);

  const handleClose = () => {
    setIsVerified(false);
    onClose();
  };

  const handleVerified = (token: string) => {
    setIsVerified(false);
    onVerified(token);
  };

  const iconBoxBg = isVerified ? colors.successBg : colors.brandPrimarySubtle;
  const iconColor = isVerified ? colors.successFg : colors.brandPrimary;

  return (
    <ModalDialogShell
      visible={visible}
      onCancel={handleClose}
      title={t('auth.botChallenge.title')}
      icon={null}
      tone={isVerified ? 'success' : 'brand'}
      hideCancel
      dismissOnBackdropPress
      testID="bot-challenge-modal"
      style={[
        styles.card,
        {
          backgroundColor: colors.bgSurface,
          borderColor: colors.borderSubtle,
        },
      ]}>
      <View style={styles.headerBlock}>
        <View style={[styles.iconBox, { backgroundColor: iconBoxBg }]}>
          <Icon name="ShieldCheck" size={26} color={iconColor} />
        </View>
        <AppText variant="bodySmall" tone="secondary">
          {t('auth.botChallenge.subtitle')}
        </AppText>
      </View>

      {!visible ? null : !siteKey ? (
        <View style={styles.contentBlock}>
          <View
            testID="bot-challenge-unconfigured"
            style={[
              styles.noticeBox,
              {
                backgroundColor: colors.warningBg,
                borderColor: colors.warningFg,
              },
            ]}>
            <Icon name="AlertCircle" size={18} color={colors.warningFg} />
            <AppText variant="bodySmall" color={colors.warningFg} style={styles.flexOne}>
              {t('auth.botChallenge.notConfigured')}
            </AppText>
          </View>
          <Button
            label={t('common.close')}
            variant="secondary"
            size="lg"
            fullWidth
            onPress={handleClose}
            testID="bot-challenge-close"
          />
        </View>
      ) : (
        <TurnstileChallengeBody
          siteKey={siteKey}
          baseUrl={baseUrl}
          allowedBaseOrigin={allowedBaseOrigin}
          onVerified={handleVerified}
          onClose={handleClose}
          onStatusChange={(next) => setIsVerified(next === 'verified')}
        />
      )}
    </ModalDialogShell>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.xl,
    paddingHorizontal: 22,
    paddingVertical: 24,
    gap: 16,
  },
  headerBlock: {
    gap: 10,
  },
  iconBox: {
    width: 54,
    height: 54,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentBlock: {
    gap: 14,
  },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  webViewFrame: {
    width: '100%',
    height: 112,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  webView: {
    flex: 1,
  },
  loadingOverlay: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ctaButton: {
    minHeight: 49,
  },
  flexOne: {
    flex: 1,
  },
});
