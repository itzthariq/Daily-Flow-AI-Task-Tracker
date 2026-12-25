import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, Platform, useColorScheme } from 'react-native';
import {
  Category,
  DailyAIPlan,
  DEFAULT_CATEGORIES,
  DEFAULT_PLANNER_PREFERENCES,
  DEFAULT_SETTINGS,
  NavRoute,
  PlannerPreferences,
  Priority,
  ProposedTaskAction,
  Subtask,
  Task,
  TaskActivity,
  TaskStatus,
  UserSettings,
} from './types';
import {
  AppDatabase,
  buildActivity,
  buildJSONBackup,
  initializeDatabase,
  loadAIPlans,
  loadPlannerPreferences,
  persistActivities,
  persistAIPlans,
  persistCategories,
  persistPlannerPreferences,
  persistSettings,
  persistTasks,
} from './storage';
import { generateId, getTodayISO } from './dateUtils';
import { DARK_COLORS, LIGHT_COLORS, ThemeColors } from './theme';
import {
  cancelAllTaskReminders,
  cancelRemindersForTask,
  configureNotifications,
  getNotificationPermissionInfo,
  NotificationPermissionInfo,
  reconcileTaskReminders,
  requestNotificationPermissions,
  rescheduleTaskReminder,
  scheduleTaskReminder,
  sendTestNotification,
} from './notifications';

export interface TaskFormInput {
  id?: string;
  title: string;
  description: string;
  category_id: string | null;
  due_date: string;
  due_time: string;
  priority: Priority;
  status: TaskStatus;
  notes: string;
  subtasks: Subtask[];
  estimated_minutes?: number | null;
  reminder_at: string | null;
  assigned_by?: string;
}

export interface TaskFormOptions {
  task?: Task | null;
  prefillDate?: string;
  prefillCategoryId?: string | null;
  prefillTitle?: string;
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  destructive?: boolean;
  onConfirm: () => void;
}

export interface ToastState {
  id: string;
  message: string;
  type: 'success' | 'info' | 'error';
}

interface AppContextValue {
  loading: boolean;
  tasks: Task[];
  categories: Category[];
  activities: TaskActivity[];
  settings: UserSettings;
  aiPlans: DailyAIPlan[];
  plannerPreferences: PlannerPreferences;
  calendarSelectedDate: string;
  setCalendarSelectedDate: (date: string) => void;
  plannerSelectedDate: string;
  setPlannerSelectedDate: (date: string) => void;
  permissionInfo: NotificationPermissionInfo;
  colors: ThemeColors;
  isDark: boolean;
  activeRoute: NavRoute;
  setActiveRoute: (route: NavRoute) => void;
  getCategoryById: (id: string | null | undefined) => Category | undefined;
  // Task CRUD
  createTask: (input: TaskFormInput) => Promise<Task>;
  updateTask: (id: string, updates: Partial<TaskFormInput>) => Promise<Task | undefined>;
  deleteTask: (id: string) => Promise<boolean>;
  changeTaskStatus: (id: string, status: TaskStatus) => Promise<Task | undefined>;
  toggleTaskComplete: (id: string) => Promise<void>;
  toggleSubtask: (taskId: string, subtaskId: string) => Promise<void>;
  carryForwardTasks: (taskIds: string[], targetDate: string) => Promise<void>;
  // Category CRUD
  createCategory: (input: {
    category_name: string;
    description: string;
    color: string;
    icon: string;
  }) => Promise<Category>;
  updateCategory: (
    id: string,
    updates: Partial<Omit<Category, 'id' | 'created_at'>>
  ) => Promise<void>;
  deleteCategory: (id: string) => Promise<void>;
  resetToDefaultCategories: () => Promise<void>;
  // AI Daily Planner
  updatePlannerPreferences: (
    updates: Partial<PlannerPreferences>
  ) => Promise<void>;
  saveAIPlan: (plan: DailyAIPlan) => Promise<void>;
  approveAIPlan: (plan: DailyAIPlan) => Promise<void>;
  deleteAIPlan: (date: string) => Promise<void>;
  getAIPlanForDate: (date: string) => DailyAIPlan | undefined;
  applyAssistantAction: (action: ProposedTaskAction) => Promise<boolean>;
  // Settings & Notifications
  updateSettings: (updates: Partial<UserSettings>) => Promise<boolean>;
  refreshPermissionInfo: () => Promise<NotificationPermissionInfo>;
  enableNotificationsWithPermission: () => Promise<boolean>;
  triggerTestNotification: () => Promise<{
    ok: boolean;
    reason?: 'web' | 'denied' | 'permanently_denied' | 'error';
    info: NotificationPermissionInfo;
  }>;
  clearCompletedTasks: () => Promise<number>;
  clearAllData: () => Promise<void>;
  exportBackupJSON: () => string;
  importBackupData: (
    backupDb: AppDatabase,
    mode: 'merge' | 'replace'
  ) => Promise<{ addedTasks: number; totalTasks: number }>;
  // Modals & UI feedback
  taskFormVisible: boolean;
  taskFormOptions: TaskFormOptions;
  openTaskForm: (options?: TaskFormOptions) => void;
  closeTaskForm: () => void;
  detailTaskId: string | null;
  openTaskDetail: (taskId: string) => void;
  closeTaskDetail: () => void;
  confirmState: ConfirmOptions | null;
  showConfirm: (options: ConfirmOptions) => void;
  closeConfirm: () => void;
  toast: ToastState | null;
  showToast: (message: string, type?: ToastState['type']) => void;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const systemScheme = useColorScheme();
  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [activities, setActivities] = useState<TaskActivity[]>([]);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);
  const [aiPlans, setAiPlans] = useState<DailyAIPlan[]>([]);
  const aiPlansRef = useRef<DailyAIPlan[]>([]);
  const aiPlanMutationQueueRef = useRef<Promise<void>>(Promise.resolve());
  const [plannerPreferences, setPlannerPreferences] =
    useState<PlannerPreferences>(DEFAULT_PLANNER_PREFERENCES);
  const [permissionInfo, setPermissionInfo] =
    useState<NotificationPermissionInfo>({
      status: Platform.OS === 'web' ? 'web' : 'undetermined',
      canAskAgain: Platform.OS !== 'web',
      permanentlyDenied: false,
    });
  const [activeRoute, setActiveRoute] = useState<NavRoute>('Home');
  const [calendarSelectedDate, setCalendarSelectedDate] = useState<string>(
    getTodayISO()
  );
  const [plannerSelectedDate, setPlannerSelectedDate] = useState<string>(
    getTodayISO()
  );

  const [taskFormVisible, setTaskFormVisible] = useState(false);
  const [taskFormOptions, setTaskFormOptions] = useState<TaskFormOptions>({});
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmOptions | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);

  // Refs to allow foreground reconciliation without stale closures
  const tasksRef = useRef<Task[]>(tasks);
  tasksRef.current = tasks;
  const settingsRef = useRef<UserSettings>(settings);
  settingsRef.current = settings;

  const isDark =
    settings.themeMode === 'dark' ||
    (settings.themeMode === 'system' && systemScheme === 'dark');

  const colors = isDark ? DARK_COLORS : LIGHT_COLORS;

  const showToast = useCallback(
    (message: string, type: ToastState['type'] = 'success') => {
      const id = generateId('toast');
      setToast({ id, message, type });
      setTimeout(() => {
        setToast((prev) => (prev?.id === id ? null : prev));
      }, 3200);
    },
    []
  );

  // Startup initialization + notification reconciliation (no permission prompt)
  useEffect(() => {
    let mounted = true;
    (async () => {
      await configureNotifications();
      const [db, loadedPlans, loadedPrefs] = await Promise.all([
        initializeDatabase(),
        loadAIPlans(),
        loadPlannerPreferences(),
      ]);
      if (!mounted) return;

      const initialPerm = await getNotificationPermissionInfo();
      let effectiveSettings = db.settings;

      // Never keep notificationsEnabled=true when native permission is explicitly denied
      if (
        Platform.OS !== 'web' &&
        initialPerm.status === 'denied' &&
        effectiveSettings.notificationsEnabled
      ) {
        effectiveSettings = {
          ...effectiveSettings,
          notificationsEnabled: false,
        };
        await persistSettings(effectiveSettings);
      }

      const reconciled = await reconcileTaskReminders(
        db.tasks,
        effectiveSettings.notificationsEnabled
      );
      if (!mounted) return;

      if (reconciled.changed) {
        try {
          await persistTasks(reconciled.tasks);
        } catch {
          // Non-fatal during startup reconciliation
        }
      }

      setTasks(reconciled.tasks);
      setCategories(db.categories);
      setActivities(db.activities);
      setSettings(effectiveSettings);
      aiPlansRef.current = loadedPlans;
      setAiPlans(loadedPlans);
      setPlannerPreferences(loadedPrefs);
      setPermissionInfo(reconciled.permissionInfo);
      if (effectiveSettings.defaultRoute) {
        setActiveRoute(effectiveSettings.defaultRoute);
      }
      setLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  // Refresh permission status and reconcile reminders when app returns to foreground
  const refreshPermissionInfo =
    useCallback(async (): Promise<NotificationPermissionInfo> => {
      const info = await getNotificationPermissionInfo();
      setPermissionInfo(info);

      let effectiveEnabled = settingsRef.current.notificationsEnabled;
      if (
        Platform.OS !== 'web' &&
        info.status === 'denied' &&
        effectiveEnabled
      ) {
        effectiveEnabled = false;
        const corrected = {
          ...settingsRef.current,
          notificationsEnabled: false,
        };
        setSettings(corrected);
        await persistSettings(corrected);
      }

      const reconciled = await reconcileTaskReminders(
        tasksRef.current,
        effectiveEnabled
      );
      if (reconciled.changed) {
        setTasks(reconciled.tasks);
        try {
          await persistTasks(reconciled.tasks);
        } catch {
          // Ignore storage error on background sync
        }
      }
      return info;
    }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active' && !loading) {
        refreshPermissionInfo();
      }
    });
    return () => sub.remove();
  }, [loading, refreshPermissionInfo]);

  const categoryMap = useMemo(() => {
    return new Map(categories.map((c) => [c.id, c]));
  }, [categories]);

  const getCategoryById = useCallback(
    (id: string | null | undefined) => {
      if (!id) return undefined;
      return categoryMap.get(id);
    },
    [categoryMap]
  );

  const appendActivities = useCallback(async (newLogs: TaskActivity[]) => {
    if (newLogs.length === 0) return;
    setActivities((prev) => {
      const next = [...newLogs, ...prev].slice(0, 300);
      persistActivities(next);
      return next;
    });
  }, []);

  const createTask = useCallback(
    async (input: TaskFormInput): Promise<Task> => {
      const now = new Date().toISOString();
      const stableId = input.id?.trim();
      if (stableId) {
        const existing = tasksRef.current.find((task) => task.id === stableId);
        if (existing) return existing;
      }
      const baseTask: Task = {
        id: stableId || generateId('task'),
        title: input.title.trim(),
        description: input.description.trim(),
        category_id: input.category_id || null,
        created_at: now,
        due_date: input.due_date || '',
        due_time: input.due_time.trim(),
        priority: input.priority || 'Medium',
        status: input.status || 'Pending',
        notes: input.notes.trim(),
        subtasks: input.subtasks || [],
        estimated_minutes:
          typeof input.estimated_minutes === 'number' &&
          input.estimated_minutes > 0
            ? Math.round(input.estimated_minutes)
            : null,
        reminder_at: input.reminder_at || null,
        notification_id: null,
        completed_at: input.status === 'Completed' ? now : null,
        updated_at: now,
        assigned_by: input.assigned_by?.trim() || undefined,
      };

      // Write task to storage BEFORE scheduling OS notification to avoid orphaned alarms
      const nextAfterCreate = [baseTask, ...tasksRef.current];
      try {
        await persistTasks(nextAfterCreate);
        // Keep the authoritative ref in sync immediately so a repeated approval
        // cannot race the next React render and create the same task twice.
        tasksRef.current = nextAfterCreate;
        setTasks(nextAfterCreate);
      } catch (err) {
        showToast('Could not save task to storage', 'error');
        throw err;
      }

      let finalTask = baseTask;
      if (
        settingsRef.current.notificationsEnabled &&
        baseTask.reminder_at &&
        baseTask.status !== 'Completed'
      ) {
        const nid = await scheduleTaskReminder(baseTask, {
          requestPermission: true,
        });
        const latestPerm = await getNotificationPermissionInfo();
        setPermissionInfo(latestPerm);

        if (nid) {
          finalTask = { ...baseTask, notification_id: nid };
          const withNotifId = nextAfterCreate.map((t) =>
            t.id === baseTask.id ? finalTask : t
          );
          try {
            await persistTasks(withNotifId);
            setTasks(withNotifId);
          } catch {
            // Rollback scheduled OS notification if persisting notification_id fails
            await cancelRemindersForTask(baseTask.id, nid);
          }
        }
      }

      const log = buildActivity(
        finalTask.id,
        finalTask.title,
        finalTask.status === 'Completed' ? 'completed' : 'created',
        '',
        finalTask.due_date ? `Due ${finalTask.due_date}` : 'No due date'
      );
      await appendActivities([log]);
      showToast('Task created');
      return finalTask;
    },
    [appendActivities, showToast]
  );

  const updateTask = useCallback(
    async (id: string, updates: Partial<TaskFormInput>) => {
      const existing = tasksRef.current.find((t) => t.id === id);
      if (!existing) return;

      const now = new Date().toISOString();
      const nextStatus = updates.status ?? existing.status;
      const nextTitle =
        updates.title !== undefined ? updates.title.trim() : existing.title;
      const nextDescription =
        updates.description !== undefined
          ? updates.description.trim()
          : existing.description;
      const nextDueDate = updates.due_date ?? existing.due_date;
      const nextReminder =
        updates.reminder_at !== undefined
          ? updates.reminder_at
          : existing.reminder_at;

      const logsToAdd: TaskActivity[] = [];
      if (updates.status && updates.status !== existing.status) {
        if (updates.status === 'Completed') {
          logsToAdd.push(
            buildActivity(id, nextTitle, 'completed', existing.status, 'Completed')
          );
        } else if (existing.status === 'Completed') {
          logsToAdd.push(
            buildActivity(id, nextTitle, 'reopened', 'Completed', updates.status)
          );
        } else {
          logsToAdd.push(
            buildActivity(
              id,
              nextTitle,
              'status_changed',
              existing.status,
              updates.status
            )
          );
        }
      }

      if (updates.due_date !== undefined && updates.due_date !== existing.due_date) {
        logsToAdd.push(
          buildActivity(
            id,
            nextTitle,
            'rescheduled',
            existing.due_date || 'None',
            updates.due_date || 'None'
          )
        );
      }

      if (logsToAdd.length === 0) {
        logsToAdd.push(
          buildActivity(id, nextTitle, 'updated', '', 'Details updated')
        );
      }

      const shouldReschedule =
        updates.reminder_at !== undefined ||
        updates.due_date !== undefined ||
        updates.due_time !== undefined ||
        updates.status !== undefined ||
        updates.title !== undefined;

      // Persist core task changes first so storage failure never leaves orphaned alarms
      const updatedBaseTask: Task = {
        ...existing,
        title: nextTitle,
        description: nextDescription,
        category_id:
          updates.category_id !== undefined
            ? updates.category_id
            : existing.category_id,
        due_date: nextDueDate,
        due_time:
          updates.due_time !== undefined
            ? updates.due_time.trim()
            : existing.due_time,
        priority: updates.priority ?? existing.priority,
        status: nextStatus,
        notes:
          updates.notes !== undefined ? updates.notes.trim() : existing.notes,
        subtasks: updates.subtasks ?? existing.subtasks,
        estimated_minutes:
          updates.estimated_minutes !== undefined
            ? updates.estimated_minutes
            : existing.estimated_minutes,
        reminder_at: nextReminder,
        notification_id: shouldReschedule ? null : existing.notification_id,
        assigned_by:
          updates.assigned_by !== undefined
            ? updates.assigned_by.trim() || undefined
            : existing.assigned_by,
        completed_at:
          nextStatus === 'Completed'
            ? existing.completed_at || now
            : null,
        updated_at: now,
      };

      const nextList = tasksRef.current.map((t) =>
        t.id === id ? updatedBaseTask : t
      );

      try {
        await persistTasks(nextList);
        tasksRef.current = nextList;
        setTasks(nextList);
      } catch (err) {
        showToast('Could not update task in storage', 'error');
        throw err;
      }

      if (shouldReschedule) {
        const nextNotifId = await rescheduleTaskReminder(
          {
            id,
            title: nextTitle,
            description: nextDescription,
            reminder_at: nextReminder,
            status: nextStatus,
            notification_id: existing.notification_id,
          },
          settingsRef.current.notificationsEnabled,
          { requestPermission: !!nextReminder && nextStatus !== 'Completed' }
        );
        const latestPerm = await getNotificationPermissionInfo();
        setPermissionInfo(latestPerm);

        if (nextNotifId) {
          const withNotif = nextList.map((t) =>
            t.id === id ? { ...t, notification_id: nextNotifId } : t
          );
          try {
            await persistTasks(withNotif);
            setTasks(withNotif);
          } catch {
            await cancelRemindersForTask(id, nextNotifId);
          }
        }
      }

      await appendActivities(logsToAdd);
      showToast('Task updated');
      return updatedBaseTask;
    },
    [appendActivities, showToast]
  );

  const deleteTask = useCallback(
    async (id: string): Promise<boolean> => {
      const target = tasksRef.current.find((t) => t.id === id);
      if (!target) return false;
      const next = tasksRef.current.filter((t) => t.id !== id);

      try {
        await persistTasks(next);
        tasksRef.current = next;
        setTasks(next);
      } catch (err) {
        showToast('Could not delete task from storage', 'error');
        throw err;
      }

      await cancelRemindersForTask(id, target?.notification_id);

      if (detailTaskId === id) {
        setDetailTaskId(null);
      }
      if (target) {
        await appendActivities([
          buildActivity(id, target.title, 'deleted', target.status, 'Deleted'),
        ]);
      }
      showToast('Task deleted', 'info');
      return true;
    },
    [appendActivities, detailTaskId, showToast]
  );

  const changeTaskStatus = useCallback(
    async (id: string, status: TaskStatus): Promise<Task | undefined> => {
      const target = tasksRef.current.find((t) => t.id === id);
      if (!target) return;
      if (target.status === status) return target;

      const now = new Date().toISOString();
      const log =
        status === 'Completed'
          ? buildActivity(id, target.title, 'completed', target.status, 'Completed')
          : target.status === 'Completed'
          ? buildActivity(id, target.title, 'reopened', 'Completed', status)
          : buildActivity(id, target.title, 'status_changed', target.status, status);

      const updatedBase: Task = {
        ...target,
        status,
        notification_id: null,
        completed_at: status === 'Completed' ? now : null,
        updated_at: now,
      };
      const nextList = tasksRef.current.map((t) =>
        t.id === id ? updatedBase : t
      );

      try {
        await persistTasks(nextList);
        tasksRef.current = nextList;
        setTasks(nextList);
      } catch (err) {
        showToast('Could not save status update', 'error');
        throw err;
      }

      const nextNotifId = await rescheduleTaskReminder(
        {
          id: target.id,
          title: target.title,
          description: target.description,
          reminder_at: target.reminder_at,
          status,
          notification_id: target.notification_id,
        },
        settingsRef.current.notificationsEnabled,
        { requestPermission: false }
      );

      if (nextNotifId) {
        const withNotif = nextList.map((t) =>
          t.id === id ? { ...t, notification_id: nextNotifId } : t
        );
        try {
          await persistTasks(withNotif);
          setTasks(withNotif);
        } catch {
          await cancelRemindersForTask(id, nextNotifId);
        }
      }

      await appendActivities([log]);
      showToast(
        status === 'Completed' ? 'Task completed' : `Status set to ${status}`
      );
      return nextNotifId
        ? { ...updatedBase, notification_id: nextNotifId }
        : updatedBase;
    },
    [appendActivities, showToast]
  );

  const toggleTaskComplete = useCallback(
    async (id: string) => {
      const target = tasksRef.current.find((t) => t.id === id);
      if (!target) return;
      const nextStatus: TaskStatus =
        target.status === 'Completed' ? 'Pending' : 'Completed';
      await changeTaskStatus(id, nextStatus);
    },
    [changeTaskStatus]
  );

  const toggleSubtask = useCallback(async (taskId: string, subtaskId: string) => {
    const now = new Date().toISOString();
    const next = tasksRef.current.map((t) => {
      if (t.id !== taskId) return t;
      return {
        ...t,
        subtasks: t.subtasks.map((st) =>
          st.id === subtaskId ? { ...st, completed: !st.completed } : st
        ),
        updated_at: now,
      };
    });
    setTasks(next);
    await persistTasks(next);
  }, []);

  const carryForwardTasks = useCallback(
    async (taskIds: string[], targetDate: string) => {
      if (taskIds.length === 0) return;
      const now = new Date().toISOString();
      const idSet = new Set(taskIds);
      const logs: TaskActivity[] = [];

      const movedTasks = tasksRef.current.map((t) => {
        if (!idSet.has(t.id) || t.due_date === targetDate) return t;
        logs.push(
          buildActivity(
            t.id,
            t.title,
            'rescheduled',
            t.due_date || 'None',
            targetDate
          )
        );
        let nextReminder = t.reminder_at;
        if (t.reminder_at) {
          const oldRem = new Date(t.reminder_at);
          if (!isNaN(oldRem.getTime())) {
            const [y, m, d] = targetDate.split('-').map(Number);
            oldRem.setFullYear(y, m - 1, d);
            nextReminder = oldRem.toISOString();
          }
        }
        return {
          ...t,
          due_date: targetDate,
          reminder_at: nextReminder,
          updated_at: now,
        };
      });

      try {
        await persistTasks(movedTasks);
        setTasks(movedTasks);
      } catch (err) {
        showToast('Could not reschedule tasks', 'error');
        throw err;
      }

      const reconciled = await reconcileTaskReminders(
        movedTasks,
        settingsRef.current.notificationsEnabled
      );
      if (reconciled.changed) {
        setTasks(reconciled.tasks);
        await persistTasks(reconciled.tasks).catch(() => {});
      }

      await appendActivities(logs);
      showToast(
        `Moved ${taskIds.length} ${taskIds.length === 1 ? 'task' : 'tasks'} forward`
      );
    },
    [appendActivities, showToast]
  );

  const createCategory = useCallback(
    async (input: {
      category_name: string;
      description: string;
      color: string;
      icon: string;
    }): Promise<Category> => {
      const newCategory: Category = {
        id: generateId('cat'),
        category_name: input.category_name.trim(),
        description: input.description.trim(),
        color: input.color,
        icon: input.icon,
        created_at: new Date().toISOString(),
      };
      setCategories((prev) => {
        const next = [...prev, newCategory];
        persistCategories(next);
        return next;
      });
      showToast('Category added');
      return newCategory;
    },
    [showToast]
  );

  const updateCategory = useCallback(
    async (id: string, updates: Partial<Omit<Category, 'id' | 'created_at'>>) => {
      setCategories((prev) => {
        const next = prev.map((c) => {
          if (c.id !== id) return c;
          return {
            ...c,
            ...updates,
            category_name:
              updates.category_name !== undefined
                ? updates.category_name.trim()
                : c.category_name,
            description:
              updates.description !== undefined
                ? updates.description.trim()
                : c.description,
          };
        });
        persistCategories(next);
        return next;
      });
      showToast('Category updated');
    },
    [showToast]
  );

  // Safe category deletion: keeps all tasks intact by unlinking category_id -> null
  const deleteCategory = useCallback(
    async (id: string) => {
      setCategories((prev) => {
        const next = prev.filter((c) => c.id !== id);
        persistCategories(next);
        return next;
      });
      setTasks((prev) => {
        const next = prev.map((t) =>
          t.category_id === id ? { ...t, category_id: null } : t
        );
        persistTasks(next);
        return next;
      });
      showToast('Category removed (tasks preserved)', 'info');
    },
    [showToast]
  );

  const resetToDefaultCategories = useCallback(async () => {
    const now = new Date().toISOString();
    setCategories((prev) => {
      const existingIds = new Set(prev.map((c) => c.id));
      const additions: Category[] = DEFAULT_CATEGORIES.filter(
        (dc) => !existingIds.has(dc.id)
      ).map((dc) => ({ ...dc, created_at: now }));
      const next = [...prev, ...additions];
      persistCategories(next);
      return next;
    });
    showToast('Default categories restored');
  }, [showToast]);

  const updateSettings = useCallback(
    async (updates: Partial<UserSettings>): Promise<boolean> => {
      const current = settingsRef.current;
      let nextNotificationsEnabled =
        updates.notificationsEnabled ?? current.notificationsEnabled;

      if (updates.notificationsEnabled === true && Platform.OS !== 'web') {
        const res = await requestNotificationPermissions();
        setPermissionInfo(res.info);
        if (!res.granted) {
          // Never save notificationsEnabled=true when Android/iOS permission is denied
          nextNotificationsEnabled = false;
          const forcedOff: UserSettings = {
            ...current,
            ...updates,
            notificationsEnabled: false,
          };
          setSettings(forcedOff);
          await persistSettings(forcedOff);
          showToast(
            res.info.permanentlyDenied
              ? 'Permission blocked. Open Android Settings to allow notifications.'
              : 'Notification permission denied',
            'error'
          );
          return false;
        }
      }

      const next: UserSettings = {
        ...current,
        ...updates,
        notificationsEnabled: nextNotificationsEnabled,
      };
      setSettings(next);
      await persistSettings(next);

      if (
        updates.notificationsEnabled !== undefined &&
        updates.notificationsEnabled !== current.notificationsEnabled
      ) {
        if (!next.notificationsEnabled) {
          // Cancel ONLY DailyFlow task reminders; do not disturb unrelated notifications
          await cancelAllTaskReminders();
          const clearedNotifs = tasksRef.current.map((t) =>
            t.notification_id ? { ...t, notification_id: null } : t
          );
          setTasks(clearedNotifs);
          await persistTasks(clearedNotifs).catch(() => {});
        } else {
          const reconciled = await reconcileTaskReminders(
            tasksRef.current,
            true
          );
          if (reconciled.changed) {
            setTasks(reconciled.tasks);
            await persistTasks(reconciled.tasks).catch(() => {});
          }
        }
      }

      showToast('Settings saved');
      return true;
    },
    [showToast]
  );

  const enableNotificationsWithPermission = useCallback(async (): Promise<boolean> => {
    return updateSettings({ notificationsEnabled: true });
  }, [updateSettings]);

  const triggerTestNotification = useCallback(async () => {
    const res = await sendTestNotification();
    setPermissionInfo(res.info);
    if (res.ok) {
      showToast('Test notification scheduled (arrives in ~2s)');
    } else if (res.reason === 'web') {
      showToast('Test notifications run on Android/iOS devices', 'info');
    } else if (res.reason === 'permanently_denied') {
      showToast(
        'Notifications blocked in Android Settings',
        'error'
      );
    } else if (res.reason === 'denied') {
      showToast('Notification permission denied', 'error');
    } else {
      showToast('Could not schedule test notification', 'error');
    }
    return res;
  }, [showToast]);

  const clearCompletedTasks = useCallback(async (): Promise<number> => {
    const completed = tasksRef.current.filter((t) => t.status === 'Completed');
    const completedIds = new Set(completed.map((t) => t.id));
    const remaining = tasksRef.current.filter((t) => t.status !== 'Completed');

    await persistTasks(remaining);
    setTasks(remaining);

    await Promise.all(
      completed.map((t) => cancelRemindersForTask(t.id, t.notification_id))
    );

    if (detailTaskId && completedIds.has(detailTaskId)) {
      setDetailTaskId(null);
    }

    showToast(`Cleared ${completed.length} completed task(s)`, 'info');
    return completed.length;
  }, [detailTaskId, showToast]);

  const clearAllData = useCallback(async () => {
    await cancelAllTaskReminders();
    await aiPlanMutationQueueRef.current;
    const now = new Date().toISOString();
    const freshCategories: Category[] = DEFAULT_CATEGORIES.map((c) => ({
      ...c,
      created_at: now,
    }));
    setTasks([]);
    setActivities([]);
    setCategories(freshCategories);
    aiPlansRef.current = [];
    setAiPlans([]);
    setDetailTaskId(null);
    await Promise.all([
      persistTasks([]),
      persistActivities([]),
      persistCategories(freshCategories),
      persistAIPlans([]),
    ]);
    showToast('All tasks and logs cleared', 'info');
  }, [showToast]);

  const exportBackupJSON = useCallback(() => {
    return buildJSONBackup({ tasks, categories, activities, settings });
  }, [tasks, categories, activities, settings]);

  const importBackupData = useCallback(
    async (
      backupDb: AppDatabase,
      mode: 'merge' | 'replace'
    ): Promise<{ addedTasks: number; totalTasks: number }> => {
      if (mode === 'replace') {
        await cancelAllTaskReminders();
        const validCatIds = new Set(backupDb.categories.map((c) => c.id));
        const cleanTasks = backupDb.tasks.map((t) => ({
          ...t,
          category_id:
            t.category_id && validCatIds.has(t.category_id)
              ? t.category_id
              : null,
          notification_id: null,
        }));

        const info = await getNotificationPermissionInfo();
        setPermissionInfo(info);
        const safeSettings: UserSettings = {
          ...backupDb.settings,
          notificationsEnabled:
            Platform.OS !== 'web' && info.status === 'denied'
              ? false
              : backupDb.settings.notificationsEnabled,
        };

        await Promise.all([
          persistCategories(backupDb.categories),
          persistTasks(cleanTasks),
          persistActivities(backupDb.activities),
          persistSettings(safeSettings),
        ]);

        const reconciled = await reconcileTaskReminders(
          cleanTasks,
          safeSettings.notificationsEnabled
        );
        if (reconciled.changed) {
          await persistTasks(reconciled.tasks).catch(() => {});
        }

        setCategories(backupDb.categories);
        setTasks(reconciled.tasks);
        setActivities(backupDb.activities);
        setSettings(safeSettings);

        showToast(`Restored ${reconciled.tasks.length} tasks`);
        return {
          addedTasks: reconciled.tasks.length,
          totalTasks: reconciled.tasks.length,
        };
      }

      // Merge mode: never overwrite existing IDs
      const existingCatIds = new Set(categories.map((c) => c.id));
      const newCats = backupDb.categories.filter(
        (c) => !existingCatIds.has(c.id)
      );
      const mergedCategories = [...categories, ...newCats];
      const validCatIds = new Set(mergedCategories.map((c) => c.id));

      const existingTaskIds = new Set(tasksRef.current.map((t) => t.id));
      const newTasksClean = backupDb.tasks
        .filter((t) => !existingTaskIds.has(t.id))
        .map((t) => ({
          ...t,
          category_id:
            t.category_id && validCatIds.has(t.category_id)
              ? t.category_id
              : null,
          notification_id: null,
        }));
      const mergedTasks = [...newTasksClean, ...tasksRef.current];

      const existingActIds = new Set(activities.map((a) => a.id));
      const newActs = backupDb.activities.filter(
        (a) => !existingActIds.has(a.id)
      );
      const mergedActs = [...activities, ...newActs].slice(0, 300);

      await Promise.all([
        persistCategories(mergedCategories),
        persistTasks(mergedTasks),
        persistActivities(mergedActs),
      ]);

      const reconciled = await reconcileTaskReminders(
        mergedTasks,
        settingsRef.current.notificationsEnabled
      );
      if (reconciled.changed) {
        await persistTasks(reconciled.tasks).catch(() => {});
      }

      setCategories(mergedCategories);
      setTasks(reconciled.tasks);
      setActivities(mergedActs);

      showToast(`Merged ${newTasksClean.length} new task(s)`);
      return {
        addedTasks: newTasksClean.length,
        totalTasks: reconciled.tasks.length,
      };
    },
    [activities, categories, showToast]
  );

  const updatePlannerPreferences = useCallback(
    async (updates: Partial<PlannerPreferences>) => {
      const next = { ...plannerPreferences, ...updates };
      setPlannerPreferences(next);
      await persistPlannerPreferences(next);
    },
    [plannerPreferences]
  );

  const saveAIPlan = useCallback(async (plan: DailyAIPlan) => {
    const operation = aiPlanMutationQueueRef.current.then(async () => {
      const stamped: DailyAIPlan = {
        ...plan,
        updated_at: new Date().toISOString(),
      };
      const filtered = aiPlansRef.current.filter((p) => p.date !== stamped.date);
      const next = [stamped, ...filtered].sort((a, b) =>
        b.date.localeCompare(a.date)
      );
      await persistAIPlans(next);
      aiPlansRef.current = next;
      setAiPlans(next);
    });
    aiPlanMutationQueueRef.current = operation.catch(() => undefined);
    await operation;
  }, []);

  const approveAIPlan = useCallback(
    async (plan: DailyAIPlan) => {
      const now = new Date().toISOString();
      const approved: DailyAIPlan = {
        ...plan,
        status: 'approved',
        approved_at: plan.approved_at || now,
        updated_at: now,
      };
      await saveAIPlan(approved);
      showToast('Daily schedule approved and saved');
    },
    [saveAIPlan, showToast]
  );

  const deleteAIPlan = useCallback(
    async (date: string) => {
      const operation = aiPlanMutationQueueRef.current.then(async () => {
        const next = aiPlansRef.current.filter((p) => p.date !== date);
        await persistAIPlans(next);
        aiPlansRef.current = next;
        setAiPlans(next);
      });
      aiPlanMutationQueueRef.current = operation.catch(() => undefined);
      await operation;
      showToast('Plan removed', 'info');
    },
    [showToast]
  );

  const getAIPlanForDate = useCallback(
    (date: string) => aiPlans.find((p) => p.date === date),
    [aiPlans]
  );

  const applyAssistantAction = useCallback(
    async (action: ProposedTaskAction): Promise<boolean> => {
      try {
        if (action.action_type === 'create_task') {
          if (!action.payload.title) return false;
          const created = await createTask({
            id: `assistant_${action.id}`,
            title: action.payload.title,
            description: action.payload.description || '',
            category_id: action.payload.category_id || null,
            due_date: action.payload.due_date || '',
            due_time: action.payload.due_time || '',
            priority: action.payload.priority || 'Medium',
            status: 'Pending',
            notes: '',
            subtasks: [],
            estimated_minutes: action.payload.estimated_minutes ?? null,
            reminder_at: null,
          });
          return created.id === `assistant_${action.id}` &&
            created.title === action.payload.title &&
            created.category_id === action.payload.category_id &&
            created.priority === action.payload.priority &&
            created.due_date === action.payload.due_date &&
            created.due_time === action.payload.due_time;
        }

        if (!action.task_id) return false;
        const target = tasksRef.current.find((t) => t.id === action.task_id);
        if (!target) {
          showToast('Task no longer exists', 'error');
          return false;
        }

        if (action.action_type === 'delete_task') {
          return await deleteTask(target.id);
        }
        if (action.action_type === 'update_task_title' && action.payload.new_title) {
          const expectedTitle = action.payload.new_title.trim();
          const updates = {
            title: expectedTitle,
            ...(action.payload.due_date ? { due_date: action.payload.due_date } : {}),
            ...(action.payload.due_time ? { due_time: action.payload.due_time } : {}),
            ...(action.payload.priority ? { priority: action.payload.priority } : {}),
          };
          const updated = await updateTask(target.id, updates);
          return !!updated &&
            updated.title === expectedTitle &&
            (!updates.due_date || updated.due_date === updates.due_date) &&
            (!updates.due_time || updated.due_time === updates.due_time) &&
            (!updates.priority || updated.priority === updates.priority);
        }
        if (
          action.action_type === 'update_priority' &&
          action.payload.priority
        ) {
          const updated = await updateTask(target.id, { priority: action.payload.priority });
          return !!updated && updated.priority === action.payload.priority;
        }
        if (
          action.action_type === 'reschedule_due_date' &&
          action.payload.due_date
        ) {
          const expectedDate = action.payload.due_date;
          const expectedTime = action.payload.due_time ?? target.due_time ?? '';
          const updated = await updateTask(target.id, {
            due_date: expectedDate,
            due_time: expectedTime,
          });
          return !!updated &&
            updated.due_date === expectedDate &&
            updated.due_time === expectedTime;
        }
        if (action.action_type === 'update_status' && action.payload.status) {
          const updated = await changeTaskStatus(target.id, action.payload.status);
          return !!updated && updated.status === action.payload.status;
        }
        if (
          action.action_type === 'update_duration' &&
          action.payload.estimated_minutes
        ) {
          const updated = await updateTask(target.id, {
            estimated_minutes: action.payload.estimated_minutes,
          });
          return !!updated && updated.estimated_minutes === action.payload.estimated_minutes;
        }
        if (
          action.action_type === 'add_subtasks' &&
          action.payload.subtasks &&
          action.payload.subtasks.length > 0
        ) {
          const additions: Subtask[] = action.payload.subtasks.map((title) => ({
            id: generateId('sub'),
            title,
            completed: false,
          }));
          const updated = await updateTask(target.id, {
            subtasks: [...(target.subtasks || []), ...additions],
          });
          return !!updated && additions.every((addition) => updated.subtasks.some((item) => item.id === addition.id));
        }
        return false;
      } catch {
        return false;
      }
    },
    [changeTaskStatus, createTask, deleteTask, showToast, updateTask]
  );

  const openTaskForm = useCallback((options: TaskFormOptions = {}) => {
    setTaskFormOptions(options);
    setTaskFormVisible(true);
  }, []);

  const closeTaskForm = useCallback(() => {
    setTaskFormVisible(false);
    setTaskFormOptions({});
  }, []);

  const openTaskDetail = useCallback((taskId: string) => {
    setDetailTaskId(taskId);
  }, []);

  const closeTaskDetail = useCallback(() => {
    setDetailTaskId(null);
  }, []);

  const showConfirm = useCallback((options: ConfirmOptions) => {
    setConfirmState(options);
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmState(null);
  }, []);

  const value: AppContextValue = {
    loading,
    tasks,
    categories,
    activities,
    settings,
    aiPlans,
    plannerPreferences,
    calendarSelectedDate,
    setCalendarSelectedDate,
    plannerSelectedDate,
    setPlannerSelectedDate,
    permissionInfo,
    colors,
    isDark,
    activeRoute,
    setActiveRoute,
    getCategoryById,
    createTask,
    updateTask,
    deleteTask,
    changeTaskStatus,
    toggleTaskComplete,
    toggleSubtask,
    carryForwardTasks,
    createCategory,
    updateCategory,
    deleteCategory,
    resetToDefaultCategories,
    updatePlannerPreferences,
    saveAIPlan,
    approveAIPlan,
    deleteAIPlan,
    getAIPlanForDate,
    applyAssistantAction,
    updateSettings,
    refreshPermissionInfo,
    enableNotificationsWithPermission,
    triggerTestNotification,
    clearCompletedTasks,
    clearAllData,
    exportBackupJSON,
    importBackupData,
    taskFormVisible,
    taskFormOptions,
    openTaskForm,
    closeTaskForm,
    detailTaskId,
    openTaskDetail,
    closeTaskDetail,
    confirmState,
    showConfirm,
    closeConfirm,
    toast,
    showToast,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
