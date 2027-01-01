import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AiTaskBreakdownSheet } from '@/components/ai-chat/ai-task-breakdown-sheet';
import { TaskProposalCard } from '@/components/ai-chat/task-proposal-card';
import { KeyboardAvoidingContent } from '@/components/molecules/keyboard-avoiding-content';
import { SafeMarkdownPreview } from '@/components/task-detail/safe-markdown-preview';
import {
  AppText,
  Badge,
  BrandMark,
  Button,
  Icon,
} from '@/components/ui';
import { Pressable } from '@/components/ui/pressable';
import { useDockedBottomPadding } from '@/hooks/use-keyboard-bottom-inset';
import { useDiscoveryAiCopy } from '@/i18n/discovery-ai-copy';
import {
  createConfirmedProposalTask,
  invalidateCachesAfterProposalCreate,
  isAiRateLimitCode,
  requestProjectQuery,
  resolveRetryAfterSeconds,
  saveProposalChecklist,
} from '@/lib/ai-chat-api';
import {
  cancelAiChatStream,
  getAiChatStompStatus,
  isAiChatStompConnected,
  sendAiChatMessage,
  subscribeAiChatConnectionStatus,
  subscribeAiChatStream,
} from '@/lib/ai-chat-realtime';
import { authApi } from '@/lib/api-client';
import { boardApi } from '@/lib/board-api';
import { getErrorMessage } from '@/lib/error-messages';
import { ApiError } from '@/lib/problem-detail';
import { queryKeys } from '@/lib/query-keys';
import { useAiChatStore } from '@/stores/ai-chat-store';
import { useBoardStore } from '@/stores/board-store';
import { useLocaleStore } from '@/stores/locale-store';
import { selectIsGlobalSyncBannerVisible, useSyncStore } from '@/stores/sync-store';
import { useWorkspaceStore } from '@/stores/workspace-store';
import { FONT_FAMILIES, RADIUS, SPACING, TYPOGRAPHY, useDevFlowTheme } from '@/theme';
import {
  AI_CHAT_LIMITS,
  type ChatMessage,
  type ProposalTaskState,
} from '@/types/ai-chat';
import type { RealtimeConnectionStatus } from '@/types/realtime';

export interface AiChatScreenProps {
  initialWorkspaceId?: string | null;
  initialBoardId?: string | null;
  onClose?: () => void;
  onOpenTask?: (taskId: string) => void;
}

const NEAR_BOTTOM_THRESHOLD_PX = 96;

function readNowMs(): number {
  return Date.now();
}

export function AiChatScreen({
  initialWorkspaceId,
  initialBoardId,
  onClose,
  onOpenTask,
}: AiChatScreenProps) {
  const { colors } = useDevFlowTheme();
  const copy = useDiscoveryAiCopy();
  const locale = useLocaleStore((state) => state.locale);
  const insets = useSafeAreaInsets();
  const composerPaddingBottom = useDockedBottomPadding(SPACING.md);
  const queryClient = useQueryClient();
  const isGlobalBannerVisible = useSyncStore(selectIsGlobalSyncBannerVisible);

  const storeWorkspaceId = useWorkspaceStore((state) => state.activeWorkspaceId);
  const storeBoardId = useBoardStore((state) => state.activeBoardId);

  const workspacesQuery = useQuery({
    queryKey: queryKeys.workspaces.list(),
    queryFn: ({ signal }) => authApi.getWorkspaces(signal),
  });
  const workspaces = useMemo(
    () => workspacesQuery.data ?? [],
    [workspacesQuery.data],
  );

  const [workspaceOverrideId, setWorkspaceOverrideId] = useState<string | null>(
    initialWorkspaceId ?? storeWorkspaceId ?? null,
  );
  const selectedWorkspaceId = workspaceOverrideId ?? workspaces[0]?.id ?? null;

  const workspaceKey = selectedWorkspaceId ?? '__no_workspace__';
  const session = useAiChatStore((state) => state.sessionsByWorkspace[workspaceKey]);
  const getOrCreateSession = useAiChatStore((state) => state.getOrCreateSession);
  const setTargetContext = useAiChatStore((state) => state.setTargetContext);
  const setDraftMessage = useAiChatStore((state) => state.setDraftMessage);
  const startNewConversation = useAiChatStore((state) => state.startNewConversation);
  const beginTurn = useAiChatStore((state) => state.beginTurn);
  const applyStreamChunk = useAiChatStore((state) => state.applyStreamChunk);
  const applyStreamProposal = useAiChatStore((state) => state.applyStreamProposal);
  const completeStream = useAiChatStore((state) => state.completeStream);
  const applyRestFallbackAnswer = useAiChatStore(
    (state) => state.applyRestFallbackAnswer,
  );
  const failStream = useAiChatStore((state) => state.failStream);
  const markStreamDisconnected = useAiChatStore(
    (state) => state.markStreamDisconnected,
  );
  const markStreamCancelledLocal = useAiChatStore(
    (state) => state.markStreamCancelledLocal,
  );
  const clearError = useAiChatStore((state) => state.clearError);
  const setRateLimitCountdown = useAiChatStore(
    (state) => state.setRateLimitCountdown,
  );
  const clearRateLimitIfExpired = useAiChatStore(
    (state) => state.clearRateLimitIfExpired,
  );
  const setProposalStatus = useAiChatStore((state) => state.setProposalStatus);

  useEffect(() => {
    if (selectedWorkspaceId) {
      getOrCreateSession(selectedWorkspaceId);
    }
  }, [getOrCreateSession, selectedWorkspaceId]);

  const boardsQuery = useQuery({
    queryKey: selectedWorkspaceId
      ? queryKeys.boards.byWorkspace(selectedWorkspaceId)
      : ['boards', 'none'],
    enabled: Boolean(selectedWorkspaceId),
    queryFn: ({ signal }) =>
      boardApi.listWorkspaceBoards(
        selectedWorkspaceId ?? '',
        { page: 0, size: 50, includeArchived: false },
        signal,
      ),
  });
  const boards = boardsQuery.data?.items ?? [];

  const targetBoardId =
    session?.targetBoardId ??
    initialBoardId ??
    (storeWorkspaceId === selectedWorkspaceId ? storeBoardId : null) ??
    boards[0]?.id ??
    null;

  const columnsQuery = useQuery({
    queryKey: targetBoardId
      ? queryKeys.boards.columns(targetBoardId)
      : ['boards', 'none', 'columns'],
    enabled: Boolean(targetBoardId),
    queryFn: ({ signal }) => boardApi.listColumns(targetBoardId ?? '', signal),
  });
  const columns = useMemo(
    () => columnsQuery.data ?? [],
    [columnsQuery.data],
  );

  const sessionTargetColumnId = session?.targetColumnId ?? null;
  const targetColumnId = useMemo(() => {
    if (sessionTargetColumnId && columns.some((c) => c.id === sessionTargetColumnId)) {
      return sessionTargetColumnId;
    }
    return columns[0]?.id ?? null;
  }, [columns, sessionTargetColumnId]);

  const [stompStatus, setStompStatus] = useState<RealtimeConnectionStatus>(() =>
    getAiChatStompStatus(),
  );
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [breakdownSeed, setBreakdownSeed] = useState('');
  const [workspacePickerOpen, setWorkspacePickerOpen] = useState(false);
  const [boardPickerOpen, setBoardPickerOpen] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const flatListRef = useRef<FlatList<ChatMessage> | null>(null);
  const isNearBottomRef = useRef(true);
  const conversationIdRef = useRef<string | null>(session?.conversationId ?? null);
  const selectedWorkspaceRef = useRef<string | null>(selectedWorkspaceId);

  useEffect(() => {
    conversationIdRef.current = session?.conversationId ?? null;
    selectedWorkspaceRef.current = selectedWorkspaceId;
  }, [selectedWorkspaceId, session?.conversationId]);

  const resolveLocalizedError = useCallback(
    (code: string, retryAfterSeconds?: number): string => {
      if (isAiRateLimitCode(code)) {
        return copy.aiChat.errorMessages.RATE_LIMITED(retryAfterSeconds);
      }
      switch (code) {
        case 'AI_CHAT_BUSY':
          return copy.aiChat.errorMessages.AI_CHAT_BUSY;
        case 'AI_CHAT_STREAMS_LIMIT':
          return copy.aiChat.errorMessages.AI_CHAT_STREAMS_LIMIT;
        case 'WORKSPACE_REQUIRED':
          return copy.aiChat.errorMessages.WORKSPACE_REQUIRED;
        case 'WORKSPACE_ACCESS_DENIED':
          return copy.aiChat.errorMessages.WORKSPACE_ACCESS_DENIED;
        case 'AI_MESSAGE_REQUIRED':
          return copy.aiChat.errorMessages.AI_MESSAGE_REQUIRED;
        case 'AI_MESSAGE_TOO_LONG':
          return copy.aiChat.errorMessages.AI_MESSAGE_TOO_LONG;
        case 'AI_PROVIDER_UNAVAILABLE':
          return copy.aiChat.errorMessages.AI_PROVIDER_UNAVAILABLE;
        case 'AI_PROMPT_EMPTY':
          return copy.aiChat.errorMessages.AI_PROMPT_EMPTY;
        case 'AI_PROMPT_TOO_LARGE':
          return copy.aiChat.errorMessages.AI_PROMPT_TOO_LARGE;
        case 'AI_PROMPT_REJECTED':
          return copy.aiChat.errorMessages.AI_PROMPT_REJECTED;
        case 'STOMP_DISCONNECTED':
          return copy.aiChat.errorMessages.STOMP_DISCONNECTED;
        default:
          return copy.aiChat.errorMessages.AI_CHAT_FAILED;
      }
    },
    [copy],
  );

  // Subscribe strictly to private `/user/queue/chat` and connection status.
  useEffect(() => {
    const unsubscribeChat = subscribeAiChatStream(
      () => conversationIdRef.current,
      {
        onChunk: (frame) => {
          const wsId = selectedWorkspaceRef.current;
          if (!wsId) return;
          applyStreamChunk(wsId, frame.conversationId, frame.seq, frame.content);
        },
        onProposal: (frame) => {
          const wsId = selectedWorkspaceRef.current;
          if (!wsId) return;
          applyStreamProposal(
            wsId,
            frame.conversationId,
            frame.seq,
            frame.intro,
            frame.proposals,
          );
        },
        onEnd: (frame) => {
          const wsId = selectedWorkspaceRef.current;
          if (!wsId) return;
          completeStream(wsId, frame.conversationId, frame.seq);
        },
        onError: (frame) => {
          const wsId = selectedWorkspaceRef.current;
          if (!wsId) return;
          if (isAiRateLimitCode(frame.code)) {
            setNowMs(readNowMs());
            setRateLimitCountdown(
              wsId,
              frame.retryAfterSeconds ?? AI_CHAT_LIMITS.RATE_LIMIT_FALLBACK_SECONDS,
            );
          }
          failStream(
            wsId,
            frame.conversationId,
            frame.code,
            resolveLocalizedError(frame.code, frame.retryAfterSeconds),
          );
        },
      },
    );

    const unsubscribeStatus = subscribeAiChatConnectionStatus((nextStatus) => {
      setStompStatus(nextStatus);
      const wsId = selectedWorkspaceRef.current;
      if (
        wsId &&
        (nextStatus === 'reconnecting' ||
          nextStatus === 'error' ||
          nextStatus === 'idle')
      ) {
        const currentSession = useAiChatStore.getState().sessionsByWorkspace[wsId];
        if (currentSession?.isStreaming) {
          markStreamDisconnected(
            wsId,
            copy.aiChat.errorMessages.STOMP_DISCONNECTED,
          );
        }
      }
    });

    return () => {
      unsubscribeChat();
      unsubscribeStatus();
    };
  }, [
    applyStreamChunk,
    applyStreamProposal,
    completeStream,
    copy.aiChat.errorMessages.STOMP_DISCONNECTED,
    failStream,
    markStreamDisconnected,
    resolveLocalizedError,
    setRateLimitCountdown,
  ]);

  // 90s (or server Retry-After) rate-limit countdown ticker disabling Send.
  const rateLimitUntilMs = session?.rateLimitUntilMs ?? null;
  const rateLimitSecondsLeft =
    rateLimitUntilMs && rateLimitUntilMs > nowMs
      ? Math.max(0, Math.ceil((rateLimitUntilMs - nowMs) / 1_000))
      : 0;

  useEffect(() => {
    if (!selectedWorkspaceId || !rateLimitUntilMs) {
      return;
    }

    const timer = setInterval(() => {
      const currentNow = Date.now();
      setNowMs(currentNow);
      if (rateLimitUntilMs <= currentNow) {
        clearRateLimitIfExpired(selectedWorkspaceId, currentNow);
        clearInterval(timer);
      }
    }, 1_000);

    return () => {
      clearInterval(timer);
    };
  }, [clearRateLimitIfExpired, rateLimitUntilMs, selectedWorkspaceId]);

  const messages = session?.messages ?? [];
  const draft = session?.draftMessage ?? '';
  const isStreaming = Boolean(session?.isStreaming);

  // Smart auto-scroll: only scroll when user is near the bottom.
  const lastMessageContentLen =
    messages.length > 0 ? messages[messages.length - 1].content.length : 0;

  useEffect(() => {
    if (isNearBottomRef.current && messages.length > 0) {
      flatListRef.current?.scrollToEnd({ animated: true });
    }
  }, [messages.length, lastMessageContentLen]);

  const handleScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = event.nativeEvent;
    const distanceFromBottom =
      contentSize.height - (layoutMeasurement.height + contentOffset.y);
    isNearBottomRef.current = distanceFromBottom <= NEAR_BOTTOM_THRESHOLD_PX;
  };

  const sendViaRestFallback = async (wsId: string, text: string) => {
    const turn = beginTurn(wsId, text, 'rest_fallback');
    try {
      const answer = await requestProjectQuery({
        projectId: wsId,
        question: text,
      });
      applyRestFallbackAnswer(wsId, turn.conversationId, answer.answer);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 429 || isAiRateLimitCode(error.code)) {
          const seconds =
            resolveRetryAfterSeconds(error) ??
            AI_CHAT_LIMITS.RATE_LIMIT_FALLBACK_SECONDS;
          setNowMs(readNowMs());
          setRateLimitCountdown(wsId, seconds);
          failStream(
            wsId,
            turn.conversationId,
            'RATE_LIMITED',
            copy.aiChat.errorMessages.RATE_LIMITED(seconds),
            text,
          );
          return;
        }
        const code = error.code ?? 'AI_CHAT_FAILED';
        failStream(
          wsId,
          turn.conversationId,
          code,
          resolveLocalizedError(code),
          text,
        );
        return;
      }
      failStream(
        wsId,
        turn.conversationId,
        'AI_CHAT_FAILED',
        copy.aiChat.errorMessages.AI_CHAT_FAILED,
        text,
      );
    }
  };

  const handleSend = async (rawOverride?: string, forceRestFallback = false) => {
    const text = (rawOverride ?? draft).trim();
    if (!selectedWorkspaceId) {
      if (rawOverride === undefined) {
        return;
      }
      return;
    }
    if (text.length === 0) {
      const convId = conversationIdRef.current ?? getOrCreateSession(selectedWorkspaceId).conversationId;
      failStream(
        selectedWorkspaceId,
        convId,
        'AI_MESSAGE_REQUIRED',
        copy.aiChat.errorMessages.AI_MESSAGE_REQUIRED,
        rawOverride ?? draft,
      );
      return;
    }
    if (text.length > AI_CHAT_LIMITS.MAX_MESSAGE_LENGTH) {
      const convId = conversationIdRef.current ?? getOrCreateSession(selectedWorkspaceId).conversationId;
      failStream(
        selectedWorkspaceId,
        convId,
        'AI_MESSAGE_TOO_LONG',
        copy.aiChat.errorMessages.AI_MESSAGE_TOO_LONG,
        text,
      );
      return;
    }
    if (rateLimitSecondsLeft > 0 || isStreaming) {
      return;
    }

    isNearBottomRef.current = true;
    clearError(selectedWorkspaceId);

    if (forceRestFallback || !isAiChatStompConnected()) {
      await sendViaRestFallback(selectedWorkspaceId, text);
      return;
    }

    const turn = beginTurn(selectedWorkspaceId, text, 'stomp');
    const published = sendAiChatMessage({
      conversationId: turn.conversationId,
      workspaceId: selectedWorkspaceId,
      message: text,
    });

    if (!published) {
      markStreamDisconnected(
        selectedWorkspaceId,
        copy.aiChat.errorMessages.STOMP_DISCONNECTED,
      );
    }
  };

  const handleStopStreaming = () => {
    if (!selectedWorkspaceId || !session) {
      return;
    }
    cancelAiChatStream(session.conversationId);
    markStreamCancelledLocal(selectedWorkspaceId);
  };

  const handleNewConversation = () => {
    if (!selectedWorkspaceId) {
      return;
    }
    if (session?.isStreaming) {
      cancelAiChatStream(session.conversationId);
    }
    startNewConversation(selectedWorkspaceId);
  };

  const handleCreateProposalTask = async (
    messageId: string,
    proposal: ProposalTaskState,
    columnId: string,
  ) => {
    if (!selectedWorkspaceId) {
      return;
    }
    setProposalStatus(selectedWorkspaceId, messageId, proposal.id, {
      status: 'creating',
      errorMessage: null,
    });
    try {
      const { task: created, failedChecklist } = await createConfirmedProposalTask({
        columnId,
        title: proposal.title,
        description: proposal.description,
        priority: proposal.priority,
        storyPoints: proposal.storyPoints,
        checklist: proposal.checklist,
      });
      setProposalStatus(selectedWorkspaceId, messageId, proposal.id, {
        status: 'created',
        createdTaskId: created.id,
        createdTaskKey: created.taskKey,
        errorMessage: null,
        failedChecklist,
      });
      await invalidateCachesAfterProposalCreate(queryClient, targetBoardId);
    } catch (error) {
      setProposalStatus(selectedWorkspaceId, messageId, proposal.id, {
        status: 'error',
        errorMessage:
          getErrorMessage(error, locale) ?? copy.aiChat.proposal.createFailed,
      });
    }
  };

  const handleRetryProposalChecklist = async (
    messageId: string,
    proposal: ProposalTaskState,
  ) => {
    if (!selectedWorkspaceId || !proposal.createdTaskId) {
      return;
    }
    setProposalStatus(selectedWorkspaceId, messageId, proposal.id, {
      checklistRetrying: true,
    });
    const failedChecklist = await saveProposalChecklist(
      proposal.createdTaskId,
      proposal.failedChecklist,
    );
    setProposalStatus(selectedWorkspaceId, messageId, proposal.id, {
      checklistRetrying: false,
      failedChecklist,
    });
    await invalidateCachesAfterProposalCreate(queryClient, targetBoardId);
  };

  const activeWorkspace =
    workspaces.find((ws) => ws.id === selectedWorkspaceId) ?? null;
  const activeBoard = boards.find((board) => board.id === targetBoardId) ?? null;

  const connectionBadge = (() => {
    if (stompStatus === 'connected') {
      return { label: copy.aiChat.wsConnected, tone: 'success' as const };
    }
    if (stompStatus === 'reconnecting' || stompStatus === 'connecting') {
      return { label: copy.aiChat.wsReconnecting, tone: 'warning' as const };
    }
    return { label: copy.aiChat.wsRestFallback, tone: 'neutral' as const };
  })();

  const canSend =
    Boolean(selectedWorkspaceId) &&
    draft.trim().length > 0 &&
    draft.length <= AI_CHAT_LIMITS.MAX_MESSAGE_LENGTH &&
    !isStreaming &&
    rateLimitSecondsLeft === 0;

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isUser = item.role === 'user';

    if (isUser) {
      return (
        <View style={styles.userRow} testID={`ai-msg-user-${item.id}`}>
          <View
            style={[
              styles.userBubble,
              {
                backgroundColor: colors.brandPrimarySubtle,
                borderColor: colors.brandPrimary,
              },
            ]}>
            <AppText variant="bodyMedium" tone="primary" selectable>
              {item.content}
            </AppText>
          </View>
        </View>
      );
    }

    return (
      <View style={styles.assistantRow} testID={`ai-msg-assistant-${item.id}`}>
        <View
          style={[
            styles.assistantBubble,
            {
              backgroundColor: colors.bgSurface,
              borderColor:
                item.status === 'error' || item.status === 'disconnected'
                  ? colors.dangerFg
                  : colors.borderSubtle,
            },
          ]}>
          <View style={styles.bubbleHeader}>
            <View style={styles.bubbleAuthor}>
              <BrandMark size="sm" />
              <AppText variant="labelSmall" tone="primary">
                {copy.aiChat.title}
              </AppText>
            </View>
            {item.status === 'streaming' ? (
              <Badge
                label={copy.aiChat.streamingLabel}
                tone="info"
                size="sm"
                dot
                testID="ai-streaming-badge"
              />
            ) : item.status === 'cancelled' ? (
              <Badge label={copy.aiChat.cancelledLabel} tone="warning" size="sm" />
            ) : item.status === 'disconnected' ? (
              <Badge label={copy.aiChat.disconnectedLabel} tone="danger" size="sm" />
            ) : item.source === 'rest_fallback' ? (
              <Badge label={copy.aiChat.fallbackLabel} tone="neutral" size="sm" />
            ) : null}
          </View>

          {item.status === 'streaming' && item.content.length === 0 ? (
            <View style={styles.typingRow}>
              <ActivityIndicator size="small" color={colors.brandPrimary} />
              <AppText variant="bodySmall" tone="muted">
                {copy.aiChat.streamingLabel}
              </AppText>
            </View>
          ) : item.content.length > 0 ? (
            <SafeMarkdownPreview
              content={item.content}
              testID={`ai-markdown-${item.id}`}
            />
          ) : null}

          {item.status === 'streaming' ? (
            <Button
              label={copy.aiChat.stopStreaming}
              variant="secondary"
              size="sm"
              leftIcon="Ban"
              onPress={handleStopStreaming}
              testID="ai-stop-streaming-button"
            />
          ) : null}

          {item.proposals.length > 0 ? (
            <TaskProposalCard
              messageId={item.id}
              proposals={item.proposals}
              columns={columns}
              targetColumnId={targetColumnId}
              onSelectTargetColumn={(colId) => {
                if (selectedWorkspaceId) {
                  setTargetContext(selectedWorkspaceId, targetBoardId, colId);
                }
              }}
              onCreateTask={handleCreateProposalTask}
              onRetryChecklist={(messageId, proposal) => {
                void handleRetryProposalChecklist(messageId, proposal);
              }}
              onOpenTask={onOpenTask}
              onOpenBreakdown={(seed) => {
                setBreakdownSeed(seed ?? item.sourcePrompt ?? '');
                setBreakdownOpen(true);
              }}
            />
          ) : null}

          {(item.status === 'error' || item.status === 'disconnected') &&
          item.errorMessage ? (
            <View style={styles.bubbleErrorBlock}>
              <AppText variant="microCaption" tone="danger" selectable>
                {item.errorMessage}
              </AppText>
              {item.sourcePrompt ? (
                <View style={styles.retryRow}>
                  <Button
                    label={copy.aiChat.retrySend}
                    variant="secondary"
                    size="sm"
                    leftIcon="Refresh"
                    disabled={rateLimitSecondsLeft > 0 || isStreaming}
                    onPress={() => {
                      void handleSend(item.sourcePrompt ?? undefined, false);
                    }}
                    testID="ai-retry-send-button"
                  />
                  {item.status === 'disconnected' ? (
                    <Button
                      label={copy.aiChat.useRestFallback}
                      variant="ghost"
                      size="sm"
                      disabled={rateLimitSecondsLeft > 0 || isStreaming}
                      onPress={() => {
                        void handleSend(item.sourcePrompt ?? undefined, true);
                      }}
                      testID="ai-rest-fallback-button"
                    />
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
    );
  };

  return (
    <View
      testID="ai-chat-screen"
      style={[
        styles.screen,
        {
          backgroundColor: colors.bgCanvas,
          paddingTop: isGlobalBannerVisible ? 0 : insets.top,
        },
      ]}>
      {/* Header */}
      <View
        style={[
          styles.header,
          { borderBottomColor: colors.borderSubtle },
        ]}>
        <View style={styles.headerLeft}>
          <BrandMark size="sm" />
          <View style={styles.headerTitleGroup}>
            <AppText variant="headingSmall" tone="primary" numberOfLines={1}>
              {copy.aiChat.title}
            </AppText>
            <Badge
              label={connectionBadge.label}
              tone={connectionBadge.tone}
              size="sm"
              dot
              testID="ai-connection-badge"
            />
          </View>
        </View>

        <View style={styles.headerActions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.aiChat.newChatA11y}
            onPress={handleNewConversation}
            testID="ai-new-conversation-button"
            style={({ pressed }) => [
              styles.headerIconBtn,
              pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
            ]}>
            <Icon name="RotateCcw" size={18} color={colors.textSecondary} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copy.aiChat.closeA11y}
            onPress={onClose}
            testID="ai-close-button"
            style={({ pressed }) => [
              styles.headerIconBtn,
              pressed ? { backgroundColor: colors.bgSurfaceInteractive } : null,
            ]}>
            <Icon name="X" size={20} color={colors.textPrimary} />
          </Pressable>
        </View>
      </View>

      {/* Context chips: Workspace + Target Board + Breakdown shortcut */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.contextScroll}
        style={styles.contextBar}>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setWorkspacePickerOpen((open) => !open);
            setBoardPickerOpen(false);
          }}
          testID="ai-context-workspace-chip"
          style={[
            styles.contextChip,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <Icon name="LayoutGrid" size={13} color={colors.brandPrimary} />
          <AppText variant="microCaption" tone="primary" numberOfLines={1}>
            {activeWorkspace?.name ?? copy.aiChat.contextWorkspace}
          </AppText>
          <Icon name="ChevronDown" size={13} color={colors.textMuted} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setBoardPickerOpen((open) => !open);
            setWorkspacePickerOpen(false);
          }}
          testID="ai-context-board-chip"
          style={[
            styles.contextChip,
            {
              backgroundColor: colors.bgSurface,
              borderColor: colors.borderSubtle,
            },
          ]}>
          <Icon name="Kanban" size={13} color={colors.infoFg} />
          <AppText variant="microCaption" tone="primary" numberOfLines={1}>
            {activeBoard?.name ?? copy.aiChat.noBoardSelected}
          </AppText>
          <Icon name="ChevronDown" size={13} color={colors.textMuted} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setBreakdownSeed(draft);
            setBreakdownOpen(true);
          }}
          testID="ai-open-breakdown-chip"
          style={[
            styles.contextChip,
            {
              backgroundColor: colors.brandPrimarySubtle,
              borderColor: colors.brandPrimary,
            },
          ]}>
          <Icon name="Sparkles" size={13} color={colors.brandPrimary} />
          <AppText variant="microCaption" tone="brand">
            {copy.aiChat.openBreakdown}
          </AppText>
        </Pressable>
      </ScrollView>

      {workspacePickerOpen && workspaces.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pickerRow}
          testID="ai-workspace-picker">
          {workspaces.map((ws) => {
            const active = ws.id === selectedWorkspaceId;
            return (
              <Pressable
                key={ws.id}
                onPress={() => {
                  setWorkspaceOverrideId(ws.id);
                  setWorkspacePickerOpen(false);
                }}
                testID={`ai-ws-option-${ws.id}`}
                style={[
                  styles.pickerChip,
                  {
                    backgroundColor: active
                      ? colors.brandPrimarySubtle
                      : colors.bgSurfaceElevated,
                    borderColor: active ? colors.brandPrimary : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="microCaption"
                  color={active ? colors.brandPrimary : colors.textSecondary}>
                  {ws.name}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {boardPickerOpen && boards.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.pickerRow}
          testID="ai-board-picker">
          {boards.map((board) => {
            const active = board.id === targetBoardId;
            return (
              <Pressable
                key={board.id}
                onPress={() => {
                  if (selectedWorkspaceId) {
                    setTargetContext(selectedWorkspaceId, board.id, null);
                  }
                  setBoardPickerOpen(false);
                }}
                testID={`ai-board-option-${board.id}`}
                style={[
                  styles.pickerChip,
                  {
                    backgroundColor: active
                      ? colors.infoBg
                      : colors.bgSurfaceElevated,
                    borderColor: active ? colors.infoFg : colors.borderSubtle,
                  },
                ]}>
                <AppText
                  variant="microCaption"
                  color={active ? colors.infoFg : colors.textSecondary}>
                  {board.name}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {/* Ephemeral session notice */}
      <View style={styles.ephemeralRow}>
        <Icon name="Clock" size={12} color={colors.textMuted} />
        <AppText
          variant="microCaption"
          tone="muted"
          style={styles.flexOne}
          testID="ai-ephemeral-notice">
          {copy.aiChat.ephemeralNotice}
        </AppText>
      </View>

      {/* Rate limit / global error banner */}
      {rateLimitSecondsLeft > 0 ? (
        <View
          testID="ai-rate-limit-banner"
          style={[
            styles.statusBanner,
            { backgroundColor: colors.warningBg, borderColor: colors.warningFg },
          ]}>
          <Icon name="Clock" size={16} color={colors.warningFg} />
          <AppText variant="bodySmall" tone="warning" style={styles.flexOne}>
            {copy.aiChat.rateLimitBanner(rateLimitSecondsLeft)}
          </AppText>
        </View>
      ) : session?.activeErrorMessage ? (
        <View
          testID="ai-error-banner"
          style={[
            styles.statusBanner,
            { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg },
          ]}>
          <Icon name="AlertTriangle" size={16} color={colors.dangerFg} />
          <AppText variant="bodySmall" tone="danger" style={styles.flexOne} selectable>
            {session.activeErrorMessage}
          </AppText>
          {session.lastFailedPrompt ? (
            <Button
              label={copy.aiChat.retrySend}
              variant="ghost"
              size="sm"
              onPress={() => {
                void handleSend(
                  session.lastFailedPrompt ?? undefined,
                  session.activeErrorCode === 'STOMP_DISCONNECTED',
                );
              }}
              testID="ai-banner-retry"
            />
          ) : null}
        </View>
      ) : null}

      {/* Message list + composer that stays above the keyboard */}
      <KeyboardAvoidingContent style={styles.flexOne}>
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          onScroll={handleScroll}
          scrollEventThrottle={100}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            styles.messageList,
            messages.length === 0 ? styles.emptyContainer : null,
          ]}
          ListEmptyComponent={
            <View style={styles.welcomeBlock} testID="ai-welcome-state">
              <BrandMark size="lg" />
              <AppText variant="displayMedium" tone="primary" align="center">
                {copy.aiChat.welcomeTitle}
              </AppText>
              <AppText variant="bodySmall" tone="muted" align="center">
                {selectedWorkspaceId
                  ? copy.aiChat.welcomeBody
                  : copy.aiChat.selectWorkspacePrompt}
              </AppText>

              <View style={styles.quickPromptsBlock}>
                <AppText variant="eyebrow" tone="muted" align="center">
                  {copy.aiChat.quickPromptsTitle}
                </AppText>
                {copy.aiChat.quickPrompts.map((prompt, idx) => (
                  <Pressable
                    key={prompt}
                    accessibilityRole="button"
                    onPress={() => {
                      if (selectedWorkspaceId) {
                        setDraftMessage(selectedWorkspaceId, prompt);
                      }
                    }}
                    testID={`ai-quick-prompt-${idx}`}
                    style={({ pressed }) => [
                      styles.quickPromptChip,
                      {
                        backgroundColor: pressed
                          ? colors.bgSurfaceInteractive
                          : colors.bgSurface,
                        borderColor: colors.borderSubtle,
                      },
                    ]}>
                    <Icon name="Sparkles" size={14} color={colors.brandPrimary} />
                    <AppText variant="bodySmall" tone="primary" style={styles.flexOne}>
                      {prompt}
                    </AppText>
                    <Icon name="ArrowRight" size={14} color={colors.textMuted} />
                  </Pressable>
                ))}
              </View>
            </View>
          }
        />

        {/* Composer */}
        <View
          style={[
            styles.composerContainer,
            {
              backgroundColor: colors.bgSurface,
              borderTopColor: colors.borderSubtle,
              paddingBottom: composerPaddingBottom,
            },
          ]}>
          <View style={styles.composerInputRow}>
            <TextInput
              multiline
              value={draft}
              onChangeText={(text) => {
                if (selectedWorkspaceId) {
                  setDraftMessage(selectedWorkspaceId, text);
                }
              }}
              placeholder={copy.aiChat.composerPlaceholder}
              placeholderTextColor={colors.textMuted}
              maxLength={AI_CHAT_LIMITS.MAX_MESSAGE_LENGTH + 50}
              accessibilityLabel={copy.aiChat.composerPlaceholder}
              testID="ai-composer-input"
              style={[
                TYPOGRAPHY.bodyMedium,
                styles.composerInput,
                {
                  backgroundColor: colors.bgSurfaceElevated,
                  borderColor:
                    draft.length > AI_CHAT_LIMITS.MAX_MESSAGE_LENGTH
                      ? colors.dangerFg
                      : colors.borderStrong,
                  color: colors.textPrimary,
                },
              ]}
            />
            {isStreaming ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.aiChat.stopStreaming}
                onPress={handleStopStreaming}
                testID="ai-composer-stop-button"
                style={[
                  styles.sendButton,
                  { backgroundColor: colors.dangerBg, borderColor: colors.dangerFg, borderWidth: 1 },
                ]}>
                <Icon name="Ban" size={18} color={colors.dangerFg} />
              </Pressable>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={copy.aiChat.sendA11y}
                accessibilityState={{ disabled: !canSend }}
                disabled={!canSend}
                onPress={() => {
                  void handleSend();
                }}
                testID="ai-send-button"
                style={[
                  styles.sendButton,
                  {
                    backgroundColor: canSend
                      ? colors.brandPrimary
                      : colors.bgSurfaceInteractive,
                  },
                ]}>
                <Icon
                  name="Send"
                  size={18}
                  color={canSend ? colors.textOnBrand : colors.textDisabled}
                />
              </Pressable>
            )}
          </View>
          <View style={styles.composerMeta}>
            <AppText
              variant="microCaption"
              color={
                draft.length > AI_CHAT_LIMITS.MAX_MESSAGE_LENGTH
                  ? colors.dangerFg
                  : colors.textMuted
              }
              style={styles.tabular}
              testID="ai-char-counter">
              {`${draft.length}/${AI_CHAT_LIMITS.MAX_MESSAGE_LENGTH}`}
            </AppText>
            {rateLimitSecondsLeft > 0 ? (
              <AppText variant="microCaption" tone="warning" style={styles.tabular}>
                {`${rateLimitSecondsLeft}s`}
              </AppText>
            ) : null}
          </View>
        </View>
      </KeyboardAvoidingContent>

      <AiTaskBreakdownSheet
        visible={breakdownOpen}
        onClose={() => setBreakdownOpen(false)}
        workspaceId={selectedWorkspaceId}
        boards={boards}
        selectedBoardId={targetBoardId}
        onSelectBoard={(boardId) => {
          if (selectedWorkspaceId) {
            setTargetContext(selectedWorkspaceId, boardId, null);
          }
        }}
        columns={columns}
        selectedColumnId={targetColumnId}
        onSelectColumn={(columnId) => {
          if (selectedWorkspaceId) {
            setTargetContext(selectedWorkspaceId, targetBoardId, columnId);
          }
        }}
        initialDescription={breakdownSeed}
        onRateLimited={(seconds) => {
          if (selectedWorkspaceId) {
            setNowMs(readNowMs());
            setRateLimitCountdown(selectedWorkspaceId, seconds);
          }
        }}
      />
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
  header: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.sm,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  headerTitleGroup: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contextBar: {
    flexGrow: 0,
  },
  contextScroll: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.xs + 2,
    gap: SPACING.xs,
  },
  contextChip: {
    minHeight: 30,
    borderRadius: RADIUS.full,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  pickerRow: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xs,
    gap: SPACING.xs,
  },
  pickerChip: {
    minHeight: 28,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    paddingHorizontal: SPACING.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ephemeralRow: {
    paddingHorizontal: SPACING.lg,
    paddingBottom: SPACING.xs,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  statusBanner: {
    marginHorizontal: SPACING.lg,
    marginBottom: SPACING.xs,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.sm + 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  messageList: {
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    gap: SPACING.md,
  },
  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  welcomeBlock: {
    alignItems: 'center',
    gap: SPACING.md,
    paddingVertical: SPACING.xl,
  },
  quickPromptsBlock: {
    width: '100%',
    gap: SPACING.sm,
    paddingTop: SPACING.sm,
  },
  quickPromptChip: {
    width: '100%',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: SPACING.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  userRow: {
    alignItems: 'flex-end',
  },
  userBubble: {
    maxWidth: '85%',
    borderRadius: RADIUS.lg,
    borderBottomRightRadius: RADIUS.sm,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 2,
  },
  assistantRow: {
    alignItems: 'flex-start',
  },
  assistantBubble: {
    width: '100%',
    borderRadius: RADIUS.lg,
    borderBottomLeftRadius: RADIUS.sm,
    borderWidth: 1,
    padding: SPACING.md,
    gap: SPACING.sm,
  },
  bubbleHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.sm,
  },
  bubbleAuthor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  typingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.sm,
  },
  bubbleErrorBlock: {
    gap: SPACING.xs,
    paddingTop: SPACING.xs,
  },
  retryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.xs,
  },
  composerContainer: {
    borderTopWidth: 1,
    paddingHorizontal: SPACING.lg,
    paddingTop: SPACING.sm,
    gap: 4,
  },
  composerInputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: SPACING.sm,
  },
  composerInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 120,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: 10,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  composerMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tabular: {
    fontFamily: FONT_FAMILIES.sansMedium,
    fontVariant: ['tabular-nums'],
  },
});
