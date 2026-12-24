import React from 'react';
import { Platform, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp } from '../lib/AppContext';
import { RADIUS, SHADOWS } from '../lib/theme';

interface GlassSurfaceProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: number;
  strong?: boolean;
  bordered?: boolean;
}

/**
 * Apple-inspired frosted glass surface.
 * Uses native BlurView on iOS/Android (without stacking an opaque backing or elevation
 * shadow artifact) and CSS backdrop-filter on Web for clean frosted glass refraction.
 */
export const GlassSurface: React.FC<GlassSurfaceProps> = ({
  children,
  style,
  intensity = 36,
  strong = false,
  bordered = true,
}) => {
  const { colors, isDark } = useApp();

  const surfaceColor =
    Platform.OS === 'web'
      ? strong
        ? colors.glassSurfaceStrong
        : colors.glassSurface
      : strong
      ? colors.glassSurfaceStrong
      : isDark
      ? 'rgba(24, 27, 38, 0.56)'
      : 'rgba(255, 255, 255, 0.56)';

  const webGlassStyle: ViewStyle =
    Platform.OS === 'web'
      ? ({
          backdropFilter: `blur(${strong ? 22 : 16}px) saturate(165%)`,
          WebkitBackdropFilter: `blur(${strong ? 22 : 16}px) saturate(165%)`,
        } as unknown as ViewStyle)
      : {};

  return (
    <View
      style={[
        styles.container,
        Platform.OS === 'web' ? SHADOWS.sm : null,
        {
          backgroundColor: surfaceColor,
          borderColor: bordered ? colors.border : 'transparent',
          borderWidth: bordered ? 1 : 0,
        },
        webGlassStyle,
        style,
      ]}
    >
      {Platform.OS !== 'web' ? (
        <BlurView
          intensity={intensity}
          tint={isDark ? 'dark' : 'light'}
          experimentalBlurMethod="dimezisBlurView"
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {bordered ? (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: RADIUS.lg,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.glassBorder,
              opacity: isDark ? 0.5 : 0.85,
            },
          ]}
        />
      ) : null}
      {children}
    </View>
  );
};

export const AmbientBackground: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { colors } = useApp();

  return (
    <View style={[styles.root, { backgroundColor: colors.bg }]}>
      <LinearGradient
        colors={colors.gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View
        pointerEvents="none"
        style={[
          styles.orbTopRight,
          { backgroundColor: colors.ambientOrbPrimary },
        ]}
      />
      <View
        pointerEvents="none"
        style={[
          styles.orbBottomLeft,
          { backgroundColor: colors.ambientOrbSecondary },
        ]}
      />
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  container: {
    borderRadius: RADIUS.lg,
    overflow: 'hidden',
  },
  orbTopRight: {
    position: 'absolute',
    top: -90,
    right: -80,
    width: 300,
    height: 300,
    borderRadius: 150,
  },
  orbBottomLeft: {
    position: 'absolute',
    bottom: -100,
    left: -90,
    width: 320,
    height: 320,
    borderRadius: 160,
  },
});
