import React from 'react';
import { StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

interface DraggableScheduleHandleProps {
  blockId: string;
  color: string;
  disabled?: boolean;
  onDragStart: (blockId: string) => void;
  onDragMove: (blockId: string, absoluteY: number) => void;
  onDragEnd: (blockId: string, absoluteY: number) => void;
}

export const DraggableScheduleHandle: React.FC<DraggableScheduleHandleProps> = ({
  blockId,
  color,
  disabled = false,
  onDragStart,
  onDragMove,
  onDragEnd,
}) => {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: scale.value > 1 ? 0.72 : 1,
  }));

  const pan = usePanGesture({
    enabled: !disabled,
    activateAfterLongPress: 250,
    runOnJS: true,
    onActivate: () => {
      scale.value = withSpring(1.12);
      onDragStart(blockId);
    },
    onUpdate: (event) => onDragMove(blockId, event.absoluteY),
    onDeactivate: (event) => {
      scale.value = withSpring(1);
      if (!event.canceled) onDragEnd(blockId, event.absoluteY);
    },
    onFinalize: () => {
      scale.value = withSpring(1);
    },
  });

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        accessible
        accessibilityRole="button"
        accessibilityLabel="Reorder schedule item"
        accessibilityHint="Press and hold, then drag vertically to change its position"
        style={[styles.handle, animatedStyle, disabled && styles.disabled]}
      >
        <Ionicons name="reorder-three-outline" size={18} color={color} />
      </Animated.View>
    </GestureDetector>
  );
};

const styles = StyleSheet.create({
  handle: {
    width: 30,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
    marginBottom: 2,
  },
  disabled: { opacity: 0.35 },
});
