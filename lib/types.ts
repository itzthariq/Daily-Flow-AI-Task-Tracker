export type Priority = 'Low' | 'Medium' | 'High' | 'Urgent';

export type TaskStatus = 'Pending' | 'In Progress' | 'Completed';

export type ThemeMode = 'light' | 'dark' | 'system';

export type NavRoute =
  | 'Home'
  | 'Tasks'
  | 'AIPlanner'
  | 'Calendar'
  | 'Progress'
  | 'Settings';

export type ActivityType =
  | 'created'
  | 'updated'
  | 'status_changed'
  | 'completed'
  | 'reopened'
  | 'deleted'
  | 'rescheduled';

export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  category_id: string | null;
  created_at: string; // ISO timestamp
  due_date: string; // YYYY-MM-DD or '' (optional)
  due_time: string; // HH:mm or '' (optional)
  priority: Priority;
  status: TaskStatus;
  notes: string;
  subtasks: Subtask[];
  estimated_minutes?: number | null;
  reminder_at: string | null;
  notification_id: string | null;
  completed_at: string | null;
  updated_at: string;
  assigned_by?: string;
  reference_url?: string;
}

export interface Category {
  id: string;
  category_name: string;
  description: string;
  color: string;
  icon: string;
  created_at: string;
}

export interface TaskActivity {
  id: string;
  task_id: string;
  task_title: string;
  activity_type: ActivityType;
  previous_value: string;
  new_value: string;
  activity_timestamp: string;
}

export interface UserSettings {
  userName: string;
  themeMode: ThemeMode;
  notificationsEnabled: boolean;
  defaultReminderMinutes: number;
  defaultRoute: NavRoute;
}

export const PRIORITY_OPTIONS: Priority[] = ['Low', 'Medium', 'High', 'Urgent'];

export const STATUS_OPTIONS: TaskStatus[] = [
  'Pending',
  'In Progress',
  'Completed',
];

export const PRIORITY_META: Record<
  Priority,
  { color: string; bg: string; darkBg: string; border: string; weight: number }
> = {
  Low: {
    color: '#6B7280',
    bg: '#F3F4F6',
    darkBg: '#1F242D',
    border: '#E5E7EB',
    weight: 1,
  },
  Medium: {
    color: '#5B4FE9',
    bg: '#F2F0FF',
    darkBg: '#1E1B3A',
    border: '#DAD5FC',
    weight: 2,
  },
  High: {
    color: '#D97706',
    bg: '#FFFBEB',
    darkBg: '#3B2305',
    border: '#FDE68A',
    weight: 3,
  },
  Urgent: {
    color: '#E11D48',
    bg: '#FFF1F2',
    darkBg: '#3E111D',
    border: '#FECDD3',
    weight: 4,
  },
};

export const STATUS_META: Record<
  TaskStatus,
  { color: string; bg: string; darkBg: string; border: string; icon: string }
> = {
  Pending: {
    color: '#6B7280',
    bg: '#F3F4F6',
    darkBg: '#1F242D',
    border: '#E5E7EB',
    icon: 'ellipse-outline',
  },
  'In Progress': {
    color: '#5B4FE9',
    bg: '#F2F0FF',
    darkBg: '#1E1B3A',
    border: '#DAD5FC',
    icon: 'time-outline',
  },
  Completed: {
    color: '#10B981',
    bg: '#ECFDF5',
    darkBg: '#063B2C',
    border: '#A7F3D0',
    icon: 'checkmark-circle',
  },
};

export const CATEGORY_COLORS = [
  '#5B4FE9', // Indigo
  '#3B82F6', // Blue
  '#10B981', // Emerald
  '#D97706', // Amber
  '#EC4899', // Rose
  '#8B5CF6', // Violet
  '#06B6D4', // Cyan
  '#64748B', // Slate
];

export const CATEGORY_ICONS = [
  'briefcase-outline',
  'person-outline',
  'heart-outline',
  'book-outline',
  'wallet-outline',
  'home-outline',
  'cart-outline',
  'layers-outline',
  'fitness-outline',
  'school-outline',
  'star-outline',
  'pricetag-outline',
];

export const DEFAULT_CATEGORIES: Omit<Category, 'created_at'>[] = [
  {
    id: 'cat_work',
    category_name: 'Work',
    description: 'Office tasks, projects, meetings, and deadlines.',
    color: '#5B4FE9',
    icon: 'briefcase-outline',
  },
  {
    id: 'cat_personal',
    category_name: 'Personal',
    description: 'Personal goals, errands, and everyday routines.',
    color: '#3B82F6',
    icon: 'person-outline',
  },
  {
    id: 'cat_health',
    category_name: 'Health',
    description: 'Workouts, appointments, wellness, and habits.',
    color: '#10B981',
    icon: 'heart-outline',
  },
  {
    id: 'cat_learning',
    category_name: 'Learning',
    description: 'Study sessions, courses, reading, and skill building.',
    color: '#8B5CF6',
    icon: 'book-outline',
  },
  {
    id: 'cat_finance',
    category_name: 'Finance',
    description: 'Bills, budgets, invoices, and savings reminders.',
    color: '#D97706',
    icon: 'wallet-outline',
  },
  {
    id: 'cat_family',
    category_name: 'Family',
    description: 'Family plans, chores, and important events.',
    color: '#EC4899',
    icon: 'home-outline',
  },
  {
    id: 'cat_shopping',
    category_name: 'Shopping',
    description: 'Groceries, essentials, and purchase lists.',
    color: '#06B6D4',
    icon: 'cart-outline',
  },
  {
    id: 'cat_other',
    category_name: 'Other',
    description: 'General tasks and miscellaneous reminders.',
    color: '#64748B',
    icon: 'layers-outline',
  },
];

export const DEFAULT_SETTINGS: UserSettings = {
  userName: '',
  themeMode: 'system',
  notificationsEnabled: true,
  defaultReminderMinutes: 15,
  defaultRoute: 'Home',
};

export const APP_INFO = {
  name: 'DailyFlow',
  version: '1.0.0',
  tagline: 'Your day. Your tasks. Your flow.',
};

// AI Daily Planner Types
export type PlannerRoutineType = 'office' | 'freelancer' | 'student' | 'flexible';
export type PlannerDayStyle = 'focused' | 'balanced' | 'relaxed' | 'productive';
export type PersonalTimePreference = 'before_work' | 'after_work' | 'flexible';
export type WeekendRoutineType = 'rest' | 'light_work' | 'custom_work';

export interface PlannerDayRoutine {
  wakeUpTime: string;
  bedTime: string;
  workStartTime: string;
  workEndTime: string;
  freeTimeStartTime: string;
  freeTimeEndTime: string;
  freeTimeWindowEnabled?: boolean;
  freeTimeMinutes: number;
  breakCount: number;
  breakMinutes: number;
  lunchBreakMinutes: number;
}

export interface PlannerPreferences {
  // Existing weekday/default fields retained for backward compatibility.
  wakeUpTime: string; // HH:mm
  bedTime: string; // HH:mm
  workStartTime: string; // HH:mm
  workEndTime: string; // HH:mm
  breakMinutes: number;
  focusBlockMinutes: number;

  version: number;
  onboardingCompleted: boolean;
  routineType: PlannerRoutineType;
  dayStyle: PlannerDayStyle;
  workDays: number[]; // 0 = Sunday ... 6 = Saturday
  freeTimeStartTime: string;
  freeTimeEndTime: string;
  freeTimeWindowEnabled: boolean;
  freeTimeMinutes: number;
  breakCount: number;
  lunchBreakMinutes: number;
  personalTimePreference: PersonalTimePreference;
  weekendRoutineType: WeekendRoutineType;
  weekendRoutineEnabled: boolean;
  weekendRoutine: PlannerDayRoutine;
}

export const DEFAULT_PLANNER_PREFERENCES: PlannerPreferences = {
  wakeUpTime: '07:00',
  bedTime: '23:00',
  workStartTime: '09:00',
  workEndTime: '18:00',
  breakMinutes: 15,
  focusBlockMinutes: 60,
  version: 1,
  onboardingCompleted: false,
  routineType: 'office',
  dayStyle: 'balanced',
  workDays: [1, 2, 3, 4, 5],
  freeTimeStartTime: '19:00',
  freeTimeEndTime: '21:00',
  freeTimeWindowEnabled: false,
  freeTimeMinutes: 120,
  breakCount: 3,
  lunchBreakMinutes: 45,
  personalTimePreference: 'flexible',
  weekendRoutineType: 'rest',
  weekendRoutineEnabled: true,
  weekendRoutine: {
    wakeUpTime: '08:00',
    bedTime: '23:30',
    workStartTime: '10:00',
    workEndTime: '13:00',
    freeTimeStartTime: '15:00',
    freeTimeEndTime: '21:00',
    freeTimeMinutes: 240,
    breakCount: 2,
    breakMinutes: 15,
    lunchBreakMinutes: 60,
  },
};

export type ScheduleItemType = 'task' | 'break' | 'meal' | 'free' | 'routine' | 'prayer';

export interface ScheduleBlock {
  id: string;
  task_id: string | null;
  title: string;
  start_time: string; // HH:mm
  end_time: string; // HH:mm
  duration_minutes: number;
  priority: Priority;
  type: ScheduleItemType;
  reason: string;
  is_estimated_duration?: boolean;
}

export interface UnscheduledTaskRef {
  task_id: string;
  title: string;
  reason: string;
}

export interface DailyAIPlan {
  id: string;
  date: string; // YYYY-MM-DD
  summary: string;
  total_productive_minutes: number;
  total_break_minutes: number;
  schedule: ScheduleBlock[];
  unscheduled_tasks: UnscheduledTaskRef[];
  recommendations: string[];
  instructions: string;
  status: 'draft' | 'approved';
  created_at: string;
  approved_at: string | null;
  updated_at: string;
}

// Phase 2: Floating AI Productivity Assistant Types
export type AssistantActionType =
  | 'update_priority'
  | 'update_task_title'
  | 'reschedule_due_date'
  | 'update_status'
  | 'update_duration'
  | 'add_subtasks'
  | 'create_task'
  | 'delete_task';

export interface ProposedTaskAction {
  id: string;
  action_type: AssistantActionType;
  task_id: string | null;
  task_title: string;
  summary: string;
  field_label: string;
  current_value: string;
  proposed_value: string;
  payload: {
    title?: string;
    new_title?: string;
    description?: string;
    category_id?: string;
    priority?: Priority;
    due_date?: string;
    due_time?: string;
    status?: TaskStatus;
    estimated_minutes?: number;
    subtasks?: string[];
  };
  decision: 'pending' | 'approved' | 'cancelled';
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  proposed_actions?: ProposedTaskAction[];
  isError?: boolean;
}
