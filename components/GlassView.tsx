import React from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useApp } from '../lib/AppContext';
import { RADIUS, SHADOWS } from '../lib/theme';

interface GlassSurfaceProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Retained for call-site compatibility; standard surfaces no longer blur. */
  intensity?: number;
  strong?: boolean;
  bordered?: boolean;
}

/**
 * Shared surface component.
 *
 * The historical name is retained to avoid changing every screen import, but
 * regular content surfaces are now solid and predictable. Blur is reserved for
 * dedicated floating controls rather than being applied to every card.
 */
export const GlassSurface: React.FC<GlassSurfaceProps> = ({
  children,
  style,
  strong = false,
  bordered = true,
}) => {
  const { colors } = useApp();

  return (
    <View
      style={[
        styles.container,
        SHADOWS.sm,
        {
          backgroundColor: strong ? colors.surfaceElevated : colors.surface,
          borderColor: bordered ? colors.border : 'transparent',
          borderWidth: bordered ? 1 : 0,
        },
        style,
      ]}
    >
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
