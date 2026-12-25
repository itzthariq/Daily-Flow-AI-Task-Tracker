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
  bg: '#F7F7F5',
  gradientColors: ['#F7F7F5', '#F4F5F7', '#F7F7F5'],
  ambientOrbPrimary: 'rgba(124, 111, 246, 0.025)',
  ambientOrbSecondary: 'rgba(96, 165, 250, 0.02)',
  sidebarBg: '#FFFFFF',
  surface: '#FFFFFF',
  glassSurface: '#FFFFFF',
  glassSurfaceStrong: '#FFFFFF',
  glassNav: '#FFFFFF',
  glassBorder: '#E8E9ED',
  solidSurface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#F1F2F4',
  border: '#E7E8EC',
  borderLight: '#EFF0F2',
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
  textMuted: '#737B88',
  white: '#FFFFFF',
  overlay: 'rgba(17, 24, 39, 0.42)',
  completedBg: 'rgba(250, 250, 252, 0.65)',
  navBg: '#FFFFFF',
};

export const DARK_COLORS: ThemeColors = {
  isDark: true,
  bg: '#111318',
  gradientColors: ['#111318', '#151820', '#111318'],
  ambientOrbPrimary: 'rgba(124, 111, 246, 0.045)',
  ambientOrbSecondary: 'rgba(59, 130, 246, 0.035)',
  sidebarBg: '#151820',
  surface: '#1A1E27',
  glassSurface: '#1A1E27',
  glassSurfaceStrong: '#202530',
  glassNav: '#1A1E27',
  glassBorder: '#303642',
  solidSurface: '#151822',
  surfaceElevated: '#1A1D28',
  surfaceMuted: '#242A35',
  border: '#303642',
  borderLight: '#272D37',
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
  textMuted: '#9AA3B2',
  white: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.68)',
  completedBg: 'rgba(17, 19, 27, 0.58)',
  navBg: '#1A1E27',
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
