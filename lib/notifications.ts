import { Linking, Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { Task } from './types';

export const TASK_REMINDER_CHANNEL_ID = 'task-reminders';
export const TASK_REMINDER_KIND = 'task-reminder';
export const TEST_NOTIFICATION_KIND = 'test-notification';

let configured = false;

export interface NotificationPermissionInfo {
  status: 'granted' | 'denied' | 'undetermined' | 'web';
  canAskAgain: boolean;
  permanentlyDenied: boolean;
}

export async function configureNotifications(): Promise<void> {
  if (Platform.OS === 'web' || configured) return;
  configured = true;

  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(TASK_REMINDER_CHANNEL_ID, {
        name: 'Task Reminders',
        importance: Notifications.AndroidImportance.HIGH,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#5B4FE9',
        sound: 'default',
      });
    }
  } catch {
    // Graceful fallback in unsupported environments
  }
}

export async function getNotificationPermissionInfo(): Promise<NotificationPermissionInfo> {
  if (Platform.OS === 'web') {
    return { status: 'web', canAskAgain: false, permanentlyDenied: false };
  }
  try {
    const perms = await Notifications.getPermissionsAsync();
    const granted =
      perms.granted ||
      perms.status === Notifications.PermissionStatus.GRANTED;
    if (granted) {
      return { status: 'granted', canAskAgain: true, permanentlyDenied: false };
    }
    const status =
      perms.status === Notifications.PermissionStatus.DENIED
        ? 'denied'
        : 'undetermined';
    const canAskAgain = perms.canAskAgain !== false;
    return {
      status,
      canAskAgain,
      permanentlyDenied: status === 'denied' && !canAskAgain,
    };
  } catch {
    return {
      status: 'undetermined',
      canAskAgain: true,
      permanentlyDenied: false,
    };
  }
}

export async function requestNotificationPermissions(): Promise<{
  granted: boolean;
  info: NotificationPermissionInfo;
}> {
  if (Platform.OS === 'web') {
    return {
      granted: false,
      info: { status: 'web', canAskAgain: false, permanentlyDenied: false },
    };
  }

  try {
    await configureNotifications();
    const current = await getNotificationPermissionInfo();
    if (current.status === 'granted') {
      return { granted: true, info: current };
    }
    if (current.permanentlyDenied) {
      return { granted: false, info: current };
    }

    const requested = await Notifications.requestPermissionsAsync({
      android: {},
      ios: {
        allowAlert: true,
        allowBadge: false,
        allowSound: true,
      },
    });

    const updated = await getNotificationPermissionInfo();
    const granted =
      requested.granted ||
      requested.status === Notifications.PermissionStatus.GRANTED ||
      updated.status === 'granted';
    return { granted, info: updated };
  } catch {
    const fallback = await getNotificationPermissionInfo();
    return { granted: false, info: fallback };
  }
}

export async function openNotificationSettings(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  try {
    await Linking.openSettings();
    return true;
  } catch {
    return false;
  }
}

function isTaskReminderNotification(
  req: Notifications.NotificationRequest
): { isTask: boolean; taskId?: string; reminderAt?: string } {
  const data = req.content?.data as Record<string, unknown> | undefined;
  if (!data) return { isTask: false };
  const taskId = typeof data.taskId === 'string' ? data.taskId : undefined;
  const kind = typeof data.kind === 'string' ? data.kind : undefined;
  if (kind === TASK_REMINDER_KIND || (taskId && kind !== TEST_NOTIFICATION_KIND)) {
    return {
      isTask: true,
      taskId,
      reminderAt:
        typeof data.reminderAt === 'string' ? data.reminderAt : undefined,
    };
  }
  return { isTask: false };
}

export async function getScheduledTaskReminders(): Promise<
  Notifications.NotificationRequest[]
> {
  if (Platform.OS === 'web') return [];
  try {
    const all = await Notifications.getAllScheduledNotificationsAsync();
    return all.filter((req) => isTaskReminderNotification(req).isTask);
  } catch {
    return [];
  }
}

export async function cancelTaskReminder(
  notificationId: string | null | undefined
): Promise<void> {
  if (Platform.OS === 'web' || !notificationId) return;
  try {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
  } catch {
    // Already fired or removed
  }
}

export async function cancelRemindersForTask(
  taskId: string,
  knownNotificationId?: string | null
): Promise<void> {
  if (Platform.OS === 'web') return;
  if (knownNotificationId) {
    await cancelTaskReminder(knownNotificationId);
  }
  try {
    const scheduled = await getScheduledTaskReminders();
    for (const req of scheduled) {
      const meta = isTaskReminderNotification(req);
      if (meta.taskId === taskId && req.identifier !== knownNotificationId) {
        await cancelTaskReminder(req.identifier);
      }
    }
  } catch {
    // Ignore
  }
}

export async function cancelAllTaskReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await getScheduledTaskReminders();
    await Promise.all(
      scheduled.map((req) => cancelTaskReminder(req.identifier))
    );
  } catch {
    // Ignore
  }
}

export async function scheduleTaskReminder(
  task: Pick<
    Task,
    'id' | 'title' | 'description' | 'reminder_at' | 'status' | 'notification_id'
  >,
  options: { requestPermission?: boolean } = {}
): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  if (!task.reminder_at || task.status === 'Completed') return null;

  const triggerDate = new Date(task.reminder_at);
  if (isNaN(triggerDate.getTime()) || triggerDate.getTime() <= Date.now() + 2000) {
    return null;
  }

  try {
    await configureNotifications();
    let allowed = false;
    if (options.requestPermission) {
      const res = await requestNotificationPermissions();
      allowed = res.granted;
    } else {
      const info = await getNotificationPermissionInfo();
      allowed = info.status === 'granted';
    }
    if (!allowed) return null;

    // Prevent duplicates before scheduling
    await cancelRemindersForTask(task.id, task.notification_id);

    const identifier = await Notifications.scheduleNotificationAsync({
      content: {
        title: `Reminder: ${task.title}`,
        body: task.description
          ? task.description
          : 'Tap to open DailyFlow and review your task.',
        data: {
          taskId: task.id,
          kind: TASK_REMINDER_KIND,
          reminderAt: task.reminder_at,
        },
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: triggerDate,
        channelId:
          Platform.OS === 'android' ? TASK_REMINDER_CHANNEL_ID : undefined,
      },
    });
    return identifier;
  } catch {
    return null;
  }
}

export async function rescheduleTaskReminder(
  task: Pick<
    Task,
    'id' | 'title' | 'description' | 'reminder_at' | 'status' | 'notification_id'
  >,
  notificationsEnabled: boolean,
  options: { requestPermission?: boolean } = {}
): Promise<string | null> {
  await cancelRemindersForTask(task.id, task.notification_id);
  if (!notificationsEnabled || task.status === 'Completed' || !task.reminder_at) {
    return null;
  }
  return scheduleTaskReminder(task, options);
}

export async function reconcileTaskReminders(
  tasks: Task[],
  notificationsEnabled: boolean
): Promise<{
  tasks: Task[];
  changed: boolean;
  permissionInfo: NotificationPermissionInfo;
}> {
  const permissionInfo = await getNotificationPermissionInfo();
  if (Platform.OS === 'web') {
    return { tasks, changed: false, permissionInfo };
  }

  await configureNotifications();
  const canSchedule =
    notificationsEnabled && permissionInfo.status === 'granted';
  const nowMs = Date.now();

  const desiredByTaskId = new Map<string, Task>();
  for (const t of tasks) {
    if (!canSchedule || t.status === 'Completed' || !t.reminder_at) continue;
    const ms = new Date(t.reminder_at).getTime();
    if (!isNaN(ms) && ms > nowMs + 2000) {
      desiredByTaskId.set(t.id, t);
    }
  }

  const scheduled = await getScheduledTaskReminders();
  const keptIdByTask = new Map<string, string>();

  for (const req of scheduled) {
    const meta = isTaskReminderNotification(req);
    const taskId = meta.taskId;
    if (!taskId) {
      await cancelTaskReminder(req.identifier);
      continue;
    }
    const desiredTask = desiredByTaskId.get(taskId);
    if (!desiredTask) {
      // Obsolete (deleted, completed, expired, or reminders disabled)
      await cancelTaskReminder(req.identifier);
      continue;
    }

    const alreadyKept = keptIdByTask.has(taskId);
    const timeMatches = meta.reminderAt === desiredTask.reminder_at;
    if (alreadyKept || !timeMatches) {
      // Remove duplicate or stale trigger
      await cancelTaskReminder(req.identifier);
      continue;
    }

    keptIdByTask.set(taskId, req.identifier);
  }

  let changed = false;
  const updatedTasks: Task[] = [];

  for (const t of tasks) {
    const desiredTask = desiredByTaskId.get(t.id);
    if (!desiredTask) {
      if (t.notification_id !== null) {
        changed = true;
        updatedTasks.push({ ...t, notification_id: null });
      } else {
        updatedTasks.push(t);
      }
      continue;
    }

    const existingValidId = keptIdByTask.get(t.id);
    if (existingValidId) {
      if (t.notification_id !== existingValidId) {
        changed = true;
        updatedTasks.push({ ...t, notification_id: existingValidId });
      } else {
        updatedTasks.push(t);
      }
      continue;
    }

    // Missing future reminder -> restore without requesting permissions
    const newId = await scheduleTaskReminder(t, { requestPermission: false });
    if (newId !== t.notification_id) {
      changed = true;
      updatedTasks.push({ ...t, notification_id: newId });
    } else {
      updatedTasks.push(t);
    }
  }

  return { tasks: updatedTasks, changed, permissionInfo };
}

export async function sendTestNotification(): Promise<{
  ok: boolean;
  reason?: 'web' | 'denied' | 'permanently_denied' | 'error';
  info: NotificationPermissionInfo;
}> {
  if (Platform.OS === 'web') {
    return {
      ok: false,
      reason: 'web',
      info: { status: 'web', canAskAgain: false, permanentlyDenied: false },
    };
  }

  const { granted, info } = await requestNotificationPermissions();
  if (!granted) {
    return {
      ok: false,
      reason: info.permanentlyDenied ? 'permanently_denied' : 'denied',
      info,
    };
  }

  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: 'DailyFlow Reminder Test',
        body: 'Notifications are configured and working on this device.',
        data: { kind: TEST_NOTIFICATION_KIND },
        sound: true,
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 2,
        channelId:
          Platform.OS === 'android' ? TASK_REMINDER_CHANNEL_ID : undefined,
      },
    });
    return { ok: true, info };
  } catch {
    return { ok: false, reason: 'error', info };
  }
}
