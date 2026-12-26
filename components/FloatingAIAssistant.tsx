import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp } from '../lib/AppContext';
import { AssistantMessage, NavRoute, ProposedTaskAction } from '../lib/types';
import { RADIUS, SHADOWS } from '../lib/theme';
import { generateId } from '../lib/dateUtils';
import {
  ASSISTANT_SUGGESTED_PROMPTS,
  buildAssistantContext,
  sendAssistantMessage,
} from '../lib/aiAssistant';

const ALLOWED_SCREENS: NavRoute[] = ['Home', 'Tasks', 'Calendar', 'AIPlanner'];

export const FloatingAIAssistant: React.FC = () => {
  const { width } = useWindowDimensions();
  const isDesktop = width >= 900;

  const {
    activeRoute,
    tasks,
    categories,
    calendarSelectedDate,
    plannerSelectedDate,
    getAIPlanForDate,
    applyAssistantAction,
    taskFormVisible,
    detailTaskId,
    confirmState,
    colors,
    settings,
    showToast,
  } = useApp();

  const [chatOpen, setChatOpen] = useState(false);
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [inputHeight, setInputHeight] = useState(40);
  const [sending, setSending] = useState(false);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);

  const inFlightRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timedOutRef = useRef(false);
  const scrollRef = useRef<ScrollView | null>(null);
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const isVisible =
    ALLOWED_SCREENS.includes(activeRoute) &&
    !taskFormVisible &&
    !detailTaskId &&
    !confirmState;

  useEffect(() => {
    if (!chatOpen || Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setChatOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [chatOpen]);

  useEffect(() => {
    if (chatOpen) {
      setTimeout(() => {
        scrollRef.current?.scrollToEnd({ animated: true });
      }, 80);
    }
  }, [chatOpen, messages.length, sending]);

  // Refresh the greeting at minute boundaries so it follows the user's local time.
  const [currentHour, setCurrentHour] = useState(() => new Date().getHours());

  useEffect(() => {
    const refreshGreeting = () => setCurrentHour(new Date().getHours());
    const interval = setInterval(refreshGreeting, 60_000);
    return () => clearInterval(interval);
  }, []);

  const greeting = useMemo(() => {
    const firstName = settings.userName.trim().split(/\s+/)[0];
    const name = firstName ? `, ${firstName}` : '';

    if (currentHour >= 5 && currentHour < 12) {
      return `Good morning${name}! Ready to make today amazing?`;
    }
    if (currentHour >= 12 && currentHour < 17) {
      return `Good afternoon${name}! Let's keep the momentum going.`;
    }
    if (currentHour >= 17 && currentHour < 21) {
      return `Good evening${name}! Let's finish strong.`;
    }
    return `Working late${name}? Let's plan smart.`;
  }, [currentHour, settings.userName]);

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.93,
      useNativeDriver: true,
      speed: 35,
      bounciness: 6,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 35,
      bounciness: 6,
    }).start();
  };

  const handleSend = async (promptOverride?: string) => {
    const trimmed = (promptOverride ?? inputText).trim();
    if (!trimmed || inFlightRef.current) return;

    inFlightRef.current = true;
    const controller = new AbortController();
    abortControllerRef.current = controller;
    timedOutRef.current = false;
    setSending(true);
    setLastFailedPrompt(null);
    if (!promptOverride) {
      setInputText('');
    }

    const userMsg: AssistantMessage = {
      id: generateId('msg'),
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    const historyBeforeSend = messages;
    setMessages((prev) => [...prev, userMsg]);

    const currentPlan =
      activeRoute === 'AIPlanner'
        ? getAIPlanForDate(plannerSelectedDate)
        : undefined;

    const contextPayload = buildAssistantContext({
      screen: activeRoute,
      tasks,
      categories,
      calendarSelectedDate,
      plannerSelectedDate,
      currentPlan,
    });

    requestTimeoutRef.current = setTimeout(() => {
      timedOutRef.current = true;
      abortControllerRef.current?.abort();
    }, 15_000);

    try {
      const res = await sendAssistantMessage({
        message: trimmed,
        history: historyBeforeSend,
        context: contextPayload,
        allTasks: tasks,
        signal: controller.signal,
      });

      if (!res.ok) {
        setLastFailedPrompt(trimmed);
        const responseError = controller.signal.aborted
          ? timedOutRef.current
            ? 'This is taking longer than 15 seconds. You can retry your message.'
            : 'Response stopped. You can retry your message.'
          : res.error;
        const errMsg: AssistantMessage = {
          id: generateId('msg'),
          role: 'assistant',
          text: responseError,
          timestamp: new Date().toISOString(),
          isError: true,
        };
        setMessages((prev) => [...prev, errMsg]);
        return;
      }

      const aiMsg: AssistantMessage = {
        id: generateId('msg'),
        role: 'assistant',
        text: res.reply,
        timestamp: new Date().toISOString(),
        proposed_actions: res.actions,
      };
      setMessages((prev) => [...prev, aiMsg]);
    } finally {
      if (requestTimeoutRef.current) clearTimeout(requestTimeoutRef.current);
      requestTimeoutRef.current = null;
      abortControllerRef.current = null;
      inFlightRef.current = false;
      setSending(false);
    }
  };

  const updateActionDecision = (
    messageId: string,
    actionId: string,
    decision: ProposedTaskAction['decision']
  ) => {
    setMessages((prev) =>
      prev.map((m) => {
        if (m.id !== messageId || !m.proposed_actions) return m;
        return {
          ...m,
          proposed_actions: m.proposed_actions.map((a) =>
            a.id === actionId ? { ...a, decision } : a
          ),
        };
      })
    );
  };

  const handleApproveAction = async (
    messageId: string,
    action: ProposedTaskAction
  ) => {
    if (action.decision !== 'pending') return;
    try {
      const ok = await applyAssistantAction(action);
      if (!ok) {
        showToast('Could not apply this change. The task was not updated.', 'error');
        return;
      }

      updateActionDecision(messageId, action.id, 'approved');
      const confirmation = action.action_type === 'update_task_title'
        ? `Updated successfully: ${action.payload.new_title}.${action.payload.due_time ? ` Due time: ${action.payload.due_time}.` : ''}${action.payload.priority ? ` Priority: ${action.payload.priority}.` : ''}`
        : action.action_type === 'reschedule_due_date'
          ? `Updated successfully: ${action.task_title} is now scheduled for ${action.payload.due_date}${action.payload.due_time ? ` at ${action.payload.due_time}` : ''}.`
          : `Updated successfully: ${action.task_title} — ${action.field_label}.`;
      setMessages((prev) => [
        ...prev,
        {
          id: generateId('assistant'),
          role: 'assistant',
          text: confirmation,
          timestamp: new Date().toISOString(),
        },
      ]);
      showToast('Task updated successfully');
    } catch (error) {
      showToast('Could not apply this change. Please try again.', 'error');
    }
  };

  const handleCancelAction = (messageId: string, actionId: string) => {
    updateActionDecision(messageId, actionId, 'cancelled');
    showToast('Suggestion dismissed', 'info');
  };

  const handleNewChat = () => {
    if (inFlightRef.current) return;
    setMessages([]);
    setLastFailedPrompt(null);
    setInputText('');
  };

  if (!isVisible && !chatOpen) return null;

  return (
    <>
      {isVisible && !chatOpen ? (
        <Animated.View
          style={[
            styles.fabWrap,
            {
              right: isDesktop ? 24 : 16,
              bottom: isDesktop ? 24 : 92,
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          <Pressable
            onPress={() => setChatOpen(true)}
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            accessibilityLabel="Open AI Productivity Assistant"
            style={[
              styles.fab,
              SHADOWS.floating,
              {
                backgroundColor: colors.primary,
                borderColor: colors.glassBorder,
              },
            ]}
          >
            <Ionicons name="sparkles" size={19} color={colors.onPrimary} />
            <Text style={[styles.fabText, { color: colors.isDark ? '#20251D' : colors.white }]}>AI</Text>
          </Pressable>
        </Animated.View>
      ) : null}

      <Modal
        visible={chatOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setChatOpen(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={[styles.backdrop, { backgroundColor: colors.overlay }]}
        >
          <View
            style={[
              styles.chatSheet,
              SHADOWS.md,
              {
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              },
            ]}
          >
            {/* Header */}
            <View
              style={[styles.header, { borderBottomColor: colors.border }]}
            >
              <View style={styles.headerLeft}>
                <View
                  style={[
                    styles.headerIcon,
                    { backgroundColor: colors.primaryLight },
                  ]}
                >
                  <Ionicons
                    name="sparkles"
                    size={16}
                    color={colors.primary}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.headerTitle, { color: colors.text }]}>
                    DailyFlow AI Assistant
                  </Text>
                  <Text
                    style={[styles.headerSub, { color: colors.textMuted }]}
                    numberOfLines={2}
                  >
                    {greeting}
                  </Text>
                </View>
              </View>

              <View style={styles.headerActions}>
                {messages.length > 0 ? (
                  <TouchableOpacity
                    style={[
                      styles.newChatBtn,
                      { backgroundColor: colors.surfaceMuted },
                    ]}
                    onPress={handleNewChat}
                  >
                    <Ionicons
                      name="refresh-outline"
                      size={14}
                      color={colors.textSecondary}
                    />
                    <Text
                      style={[
                        styles.newChatText,
                        { color: colors.textSecondary },
                      ]}
                    >
                      New Chat
                    </Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  onPress={() => setChatOpen(false)}
                  style={[
                    styles.closeBtn,
                    { backgroundColor: colors.surfaceMuted },
                  ]}
                  accessibilityLabel="Close AI Assistant"
                >
                  <Ionicons
                    name="close"
                    size={18}
                    color={colors.textSecondary}
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Message History */}
            <ScrollView
              ref={scrollRef}
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              {messages.length === 0 ? (
                <View style={styles.welcomeBox}>
                  <View
                    style={[
                      styles.welcomeIcon,
                      { backgroundColor: colors.primaryLight },
                    ]}
                  >
                    <Ionicons
                      name="sparkles-outline"
                      size={24}
                      color={colors.primary}
                    />
                  </View>
                  <Text style={[styles.welcomeTitle, { color: colors.text }]}>
                    How can I help with your day?
                  </Text>
                  <Text
                    style={[styles.welcomeSub, { color: colors.textMuted }]}
                  >
                    Ask about your tasks, workload, priorities, or schedule.
                    Any suggested changes always require your approval.
                  </Text>

                  <View style={styles.promptsWrap}>
                    {ASSISTANT_SUGGESTED_PROMPTS.map((prompt) => (
                      <TouchableOpacity
                        key={prompt}
                        style={[
                          styles.promptChip,
                          {
                            backgroundColor: colors.surfaceMuted,
                            borderColor: colors.border,
                          },
                        ]}
                        onPress={() => handleSend(prompt)}
                        activeOpacity={0.75}
                      >
                        <Text
                          style={[
                            styles.promptText,
                            { color: colors.textSecondary },
                          ]}
                        >
                          {prompt}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              ) : (
                messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <View
                      key={msg.id}
                      style={[
                        styles.msgWrap,
                        isUser ? styles.msgWrapUser : styles.msgWrapAI,
                      ]}
                    >
                      <View
                        style={[
                          styles.bubble,
                          isUser
                            ? {
                                backgroundColor: colors.isDark
                                  ? '#46513A'
                                  : colors.primary,
                                borderWidth: colors.isDark ? 1 : 0,
                                borderColor: colors.isDark
                                  ? colors.primaryBorder
                                  : 'transparent',
                              }
                            : msg.isError
                            ? {
                                backgroundColor: colors.dangerLight,
                                borderWidth: 1,
                                borderColor: `${colors.danger}44`,
                              }
                            : {
                                backgroundColor: colors.isDark
                                  ? '#242A25'
                                  : colors.surfaceMuted,
                                borderWidth: 1,
                                borderColor: colors.border,
                              },
                        ]}
                      >
                        <Text
                          style={[
                            styles.bubbleText,
                            {
                              color: isUser
                                ? colors.white
                                : msg.isError
                                ? colors.danger
                                : colors.text,
                            },
                          ]}
                        >
                          {msg.text}
                        </Text>

                        {msg.isError && lastFailedPrompt ? (
                          <TouchableOpacity
                            style={[
                              styles.retryBtn,
                              { backgroundColor: colors.primary },
                            ]}
                            onPress={() => handleSend(lastFailedPrompt)}
                            disabled={sending}
                          >
                            <Text
                              style={[
                                styles.retryText,
                                { color: colors.onPrimary },
                              ]}
                            >
                              Retry
                            </Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>

                      {/* Proposed Task Actions (Require Explicit User Approval) */}
                      {msg.proposed_actions &&
                      msg.proposed_actions.length > 0 ? (
                        <View style={styles.actionsList}>
                          {msg.proposed_actions.map((act) => (
                            <View
                              key={act.id}
                              style={[
                                styles.actionCard,
                                {
                                  backgroundColor: colors.solidSurface,
                                  borderColor: colors.border,
                                },
                              ]}
                            >
                              <View style={styles.actionHeader}>
                                <Text
                                  style={[
                                    styles.actionLabel,
                                    { color: colors.primary },
                                  ]}
                                >
                                  {act.field_label.toUpperCase()}
                                </Text>
                                {act.decision !== 'pending' ? (
                                  <View
                                    style={[
                                      styles.decisionPill,
                                      {
                                        backgroundColor:
                                          act.decision === 'approved'
                                            ? colors.successLight
                                            : colors.surfaceMuted,
                                      },
                                    ]}
                                  >
                                    <Text
                                      style={[
                                        styles.decisionText,
                                        {
                                          color:
                                            act.decision === 'approved'
                                              ? colors.success
                                              : colors.textMuted,
                                        },
                                      ]}
                                    >
                                      {act.decision === 'approved'
                                        ? 'Approved'
                                        : 'Cancelled'}
                                    </Text>
                                  </View>
                                ) : null}
                              </View>

                              <Text
                                style={[
                                  styles.actionTaskTitle,
                                  { color: colors.text },
                                ]}
                              >
                                {act.task_title}
                              </Text>

                              {act.summary ? (
                                <Text
                                  style={[
                                    styles.actionSummary,
                                    { color: colors.textSecondary },
                                  ]}
                                >
                                  {act.summary}
                                </Text>
                              ) : null}

                              <View
                                style={[
                                  styles.diffRow,
                                  { borderTopColor: colors.borderLight },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.diffText,
                                    { color: colors.textMuted },
                                  ]}
                                >
                                  {act.current_value}
                                </Text>
                                <Ionicons
                                  name="arrow-forward"
                                  size={13}
                                  color={colors.textMuted}
                                />
                                <Text
                                  style={[
                                    styles.diffText,
                                    {
                                      color:
                                        act.action_type === 'delete_task'
                                          ? colors.danger
                                          : colors.primary,
                                      fontWeight: '700',
                                    },
                                  ]}
                                >
                                  {act.proposed_value}
                                </Text>
                              </View>

                              {act.decision === 'pending' ? (
                                <View style={styles.actionBtns}>
                                  <TouchableOpacity
                                    style={[
                                      styles.cancelActionBtn,
                                      { borderColor: colors.border },
                                    ]}
                                    onPress={() =>
                                      handleCancelAction(msg.id, act.id)
                                    }
                                  >
                                    <Text
                                      style={[
                                        styles.cancelActionText,
                                        { color: colors.textSecondary },
                                      ]}
                                    >
                                      Cancel
                                    </Text>
                                  </TouchableOpacity>
                                  <TouchableOpacity
                                    style={[
                                      styles.approveActionBtn,
                                      {
                                        backgroundColor:
                                          act.action_type === 'delete_task'
                                            ? colors.danger
                                            : colors.primary,
                                      },
                                    ]}
                                    onPress={() =>
                                      handleApproveAction(msg.id, act)
                                    }
                                  >
                                    <Ionicons
                                      name="checkmark"
                                      size={14}
                                      color={act.action_type === 'delete_task' ? colors.white : colors.onPrimary}
                                    />
                                    <Text
                                      style={[
                                        styles.approveActionText,
                                        { color: act.action_type === 'delete_task' ? colors.white : colors.onPrimary },
                                      ]}
                                    >
                                      Approve
                                    </Text>
                                  </TouchableOpacity>
                                </View>
                              ) : null}
                            </View>
                          ))}
                        </View>
                      ) : null}
                    </View>
                  );
                })
              )}

              {sending ? (
                <View style={styles.msgWrapAI}>
                  <View
                    style={[
                      styles.bubble,
                      styles.loadingBubble,
                      {
                        backgroundColor: colors.surfaceMuted,
                        borderColor: colors.border,
                        borderWidth: 1,
                      },
                    ]}
                  >
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text
                      style={[
                        styles.loadingText,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Thinking...
                    </Text>
                  </View>
                </View>
              ) : null}
            </ScrollView>

            {/* Input Composer */}
            <View
              style={[
                styles.composer,
                {
                  borderTopColor: colors.border,
                  backgroundColor: colors.surfaceElevated,
                },
              ]}
            >
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.surfaceMuted,
                    borderColor: colors.border,
                    color: colors.text,
                    height: inputHeight,
                    minHeight: 42,
                    maxHeight: 112,
                    ...(Platform.OS === 'web' ? ({ whiteSpace: 'pre-wrap', overflowY: 'auto', scrollbarWidth: 'none', msOverflowStyle: 'none', resize: 'none' } as any) : {}),
                  },
                ]}
                value={inputText}
                onChangeText={(text) => {
                  setInputText(text);
                  const charsPerLine = Math.max(18, Math.floor((width - 150) / 7));
                  const visualLines = text.split('\n').reduce(
                    (total, line) => total + Math.max(1, Math.ceil(line.length / charsPerLine)),
                    0
                  );
                  setInputHeight(Math.min(112, Math.max(42, visualLines * 20 + 18)));
                }}
                multiline={true}
                numberOfLines={3}
                blurOnSubmit={false}
                textAlignVertical="top"
                scrollEnabled={true}
                onContentSizeChange={(event) =>
                  setInputHeight(Math.max(40, Math.min(120, event.nativeEvent.contentSize.height)))
                }
                placeholder="Ask DailyFlow AI..."
                placeholderTextColor={colors.textMuted}
                returnKeyType="default"
                editable={!sending}
              />
              <TouchableOpacity
                style={[
                  styles.sendBtn,
                  { backgroundColor: colors.primary },
                  (!sending && !inputText.trim()) && { opacity: 0.45 },
                ]}
                disabled={!sending && !inputText.trim()}
                onPress={() => {
                  if (sending) {
                    abortControllerRef.current?.abort();
                    return;
                  }
                  handleSend();
                }}
                accessibilityLabel={sending ? 'Stop response' : 'Send message'}
              >
                <Ionicons name={sending ? 'stop' : 'arrow-up'} size={18} color={colors.onPrimary} />
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
};

const styles = StyleSheet.create({
  fabWrap: {
    position: 'absolute',
    zIndex: 50,
  },
  fab: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 14,
    height: 46,
    borderRadius: 23,
    borderWidth: StyleSheet.hairlineWidth,
  },
  fabText: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    padding: 10,
  },
  chatSheet: {
    width: '100%',
    maxWidth: 540,
    height: '86%',
    maxHeight: 680,
    borderRadius: 22,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    gap: 8,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  headerIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  headerSub: {
    fontSize: 11.5,
    fontWeight: '500',
    marginTop: 1,
    flexShrink: 1,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  newChatBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  newChatText: {
    fontSize: 12,
    fontWeight: '600',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  welcomeBox: {
    alignItems: 'center',
    paddingVertical: 16,
    gap: 8,
  },
  welcomeIcon: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  welcomeTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  welcomeSub: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 340,
  },
  promptsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 7,
    marginTop: 10,
  },
  promptChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  promptText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  msgWrap: {
    gap: 8,
    maxWidth: '90%',
  },
  msgWrapUser: {
    alignSelf: 'flex-end',
  },
  msgWrapAI: {
    alignSelf: 'flex-start',
  },
  bubble: {
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    gap: 8,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
  },
  loadingBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loadingText: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  retryBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  retryText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  actionsList: {
    gap: 8,
  },
  actionCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  actionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  actionLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  decisionPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  decisionText: {
    fontSize: 11,
    fontWeight: '700',
  },
  actionTaskTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  actionSummary: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  diffRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 6,
    borderTopWidth: 1,
  },
  diffText: {
    fontSize: 12,
    fontWeight: '500',
  },
  actionBtns: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 4,
  },
  cancelActionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: 9,
    borderWidth: 1,
  },
  cancelActionText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  approveActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: 9,
  },
  approveActionText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  composer: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  input: {
    flex: 1,
    minWidth: 0,
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 9,
    fontSize: 14,
  },
  sendBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
