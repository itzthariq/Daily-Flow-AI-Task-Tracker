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
  onPrimary: string;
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
  bg: '#F4F6EF',
  gradientColors: ['#F4F6EF', '#EEF2E7', '#F4F6EF'],
  ambientOrbPrimary: 'rgba(124, 111, 246, 0.025)',
  ambientOrbSecondary: 'rgba(96, 165, 250, 0.02)',
  sidebarBg: '#FFFFFF',
  surface: '#FFFFFF',
  glassSurface: '#FFFFFF',
  glassSurfaceStrong: '#FFFFFF',
  glassNav: 'rgba(255, 255, 255, 0.88)',
  glassBorder: '#E8E9ED',
  solidSurface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#F1F2F4',
  border: '#E7E8EC',
  borderLight: '#EFF0F2',
  primary: '#526B36',
  primaryHover: '#42572C',
  primaryLight: 'rgba(165, 217, 74, 0.18)',
  primaryBorder: 'rgba(82, 107, 54, 0.28)',
  onPrimary: '#FFFFFF',
  blue: '#3B82F6',
  blueLight: 'rgba(59, 130, 246, 0.11)',
  success: '#10B981',
  successLight: 'rgba(16, 185, 129, 0.12)',
  warning: '#D97706',
  warningLight: 'rgba(217, 119, 6, 0.12)',
  danger: '#E11D48',
  dangerLight: 'rgba(225, 29, 72, 0.11)',
  text: '#20251D',
  textSecondary: '#4B5545',
  textMuted: '#707B68',
  white: '#FFFFFF',
  overlay: 'rgba(17, 24, 39, 0.42)',
  completedBg: 'rgba(250, 250, 252, 0.65)',
  navBg: '#FFFFFF',
};

export const DARK_COLORS: ThemeColors = {
  isDark: true,
  bg: '#20251D',
  gradientColors: ['#20251D', '#252D20', '#20251D'],
  ambientOrbPrimary: 'rgba(124, 111, 246, 0.045)',
  ambientOrbSecondary: 'rgba(59, 130, 246, 0.035)',
  sidebarBg: '#151820',
  surface: '#30372D',
  glassSurface: '#30372D',
  glassSurfaceStrong: '#394333',
  glassNav: 'rgba(48, 55, 45, 0.94)',
  glassBorder: 'rgba(199, 243, 107, 0.18)',
  solidSurface: '#30372D',
  surfaceElevated: '#30372D',
  surfaceMuted: '#394333',
  border: '#46503F',
  borderLight: '#3A4335',
  primary: '#C7F36B',
  primaryHover: '#B5E65C',
  primaryLight: 'rgba(199, 243, 107, 0.16)',
  primaryBorder: 'rgba(199, 243, 107, 0.34)',
  onPrimary: '#20251D',
  blue: '#60A5FA',
  blueLight: 'rgba(96, 165, 250, 0.16)',
  success: '#34D399',
  successLight: 'rgba(52, 211, 153, 0.15)',
  warning: '#FBBF24',
  warningLight: 'rgba(251, 191, 36, 0.15)',
  danger: '#FB7185',
  dangerLight: 'rgba(251, 113, 133, 0.15)',
  text: '#F4F6EF',
  textSecondary: '#D0D8C7',
  textMuted: '#AAB59F',
  white: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.68)',
  completedBg: 'rgba(17, 19, 27, 0.58)',
  navBg: 'rgba(48, 55, 45, 0.94)',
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
