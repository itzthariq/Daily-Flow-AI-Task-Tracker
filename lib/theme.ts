export interface ThemeColors {
  isDark: boolean;
  bg: string;
  gradientColors: [string, string, string];
  ambientOrbPrimary: string;
  ambientOrbSecondary: string;
  sidebarBg: string;
  surface: string;
  glassSurface: string;
  glassSurfaceStrong: string;
  glassNav: string;
  glassBorder: string;
  solidSurface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  borderLight: string;
  primary: string;
  primaryHover: string;
  primaryLight: string;
  primaryBorder: string;
  blue: string;
  blueLight: string;
  success: string;
  successLight: string;
  warning: string;
  warningLight: string;
  danger: string;
  dangerLight: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  white: string;
  overlay: string;
  completedBg: string;
  navBg: string;
}

export const LIGHT_COLORS: ThemeColors = {
  isDark: false,
  bg: '#F6F7FB',
  gradientColors: ['#F8FAFF', '#F2F4FC', '#F8F9FC'],
  ambientOrbPrimary: 'rgba(124, 111, 246, 0.055)',
  ambientOrbSecondary: 'rgba(96, 165, 250, 0.05)',
  sidebarBg: 'rgba(255, 255, 255, 0.72)',
  surface: 'rgba(255, 255, 255, 0.80)',
  glassSurface: 'rgba(255, 255, 255, 0.74)',
  glassSurfaceStrong: 'rgba(255, 255, 255, 0.92)',
  glassNav: 'rgba(255, 255, 255, 0.80)',
  glassBorder: 'rgba(255, 255, 255, 0.88)',
  solidSurface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: 'rgba(241, 243, 249, 0.85)',
  border: 'rgba(15, 23, 42, 0.075)',
  borderLight: 'rgba(15, 23, 42, 0.05)',
  primary: '#5B4FE9',
  primaryHover: '#4C3FE0',
  primaryLight: 'rgba(91, 79, 233, 0.11)',
  primaryBorder: 'rgba(91, 79, 233, 0.28)',
  blue: '#3B82F6',
  blueLight: 'rgba(59, 130, 246, 0.11)',
  success: '#10B981',
  successLight: 'rgba(16, 185, 129, 0.12)',
  warning: '#D97706',
  warningLight: 'rgba(217, 119, 6, 0.12)',
  danger: '#E11D48',
  dangerLight: 'rgba(225, 29, 72, 0.11)',
  text: '#111827',
  textSecondary: '#4B5563',
  textMuted: '#8B93A1',
  white: '#FFFFFF',
  overlay: 'rgba(17, 24, 39, 0.42)',
  completedBg: 'rgba(250, 250, 252, 0.65)',
  navBg: 'rgba(255, 255, 255, 0.76)',
};

export const DARK_COLORS: ThemeColors = {
  isDark: true,
  bg: '#0A0C12',
  gradientColors: ['#090B12', '#0F1224', '#0A0C14'],
  ambientOrbPrimary: 'rgba(124, 111, 246, 0.085)',
  ambientOrbSecondary: 'rgba(59, 130, 246, 0.065)',
  sidebarBg: 'rgba(18, 21, 30, 0.76)',
  surface: 'rgba(22, 25, 35, 0.80)',
  glassSurface: 'rgba(24, 27, 38, 0.72)',
  glassSurfaceStrong: 'rgba(26, 29, 41, 0.94)',
  glassNav: 'rgba(22, 25, 36, 0.80)',
  glassBorder: 'rgba(255, 255, 255, 0.09)',
  solidSurface: '#151822',
  surfaceElevated: '#1A1D28',
  surfaceMuted: 'rgba(34, 38, 52, 0.80)',
  border: 'rgba(255, 255, 255, 0.085)',
  borderLight: 'rgba(255, 255, 255, 0.055)',
  primary: '#7C6FF6',
  primaryHover: '#6B5DF2',
  primaryLight: 'rgba(124, 111, 246, 0.18)',
  primaryBorder: 'rgba(124, 111, 246, 0.36)',
  blue: '#60A5FA',
  blueLight: 'rgba(96, 165, 250, 0.16)',
  success: '#34D399',
  successLight: 'rgba(52, 211, 153, 0.15)',
  warning: '#FBBF24',
  warningLight: 'rgba(251, 191, 36, 0.15)',
  danger: '#FB7185',
  dangerLight: 'rgba(251, 113, 133, 0.15)',
  text: '#F3F4F6',
  textSecondary: '#A8B0C0',
  textMuted: '#737B8C',
  white: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.68)',
  completedBg: 'rgba(17, 19, 27, 0.58)',
  navBg: 'rgba(22, 25, 36, 0.76)',
};

export const COLORS = LIGHT_COLORS;

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 18,
  xl: 22,
  pill: 999,
};

export const SHADOWS = {
  sm: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.025,
    shadowRadius: 4,
    elevation: 1,
  },
  md: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 16,
    elevation: 3,
  },
  floating: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 18,
    elevation: 6,
  },
};
