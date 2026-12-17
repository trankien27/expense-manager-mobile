import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import {
  AccessibilityInfo, Animated, Easing, Image, Platform, Pressable, StyleSheet, Text, View,
} from 'react-native';
import type { PressableProps, StyleProp, ViewStyle } from 'react-native';

export const motion = {
  duration: { fast: 140, normal: 260, slow: 380, launch: 420 },
  ease: Easing.out(Easing.cubic),
  spring: { tension: 240, friction: 20, useNativeDriver: true },
  liquidSpring: { tension: 210, friction: 22, useNativeDriver: true },
} as const;

let reducedMotionCached = false;

export function useReduceMotion() {
  const [reduced, setReduced] = useState(reducedMotionCached);
  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      reducedMotionCached = value;
      if (mounted) setReduced(value);
    }).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      reducedMotionCached = value;
      if (mounted) setReduced(value);
    });
    return () => { mounted = false; sub.remove(); };
  }, []);
  return reduced;
}

export function FadeSlide({ children, delay = 0, offset = 12, duration = motion.duration.normal, style }: {
  children: ReactNode; delay?: number; offset?: number; duration?: number; style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(reduced ? 1 : 0));
  const [translateY] = useState(() => new Animated.Value(reduced ? 0 : offset));
  const [scale] = useState(() => new Animated.Value(reduced ? 1 : 0.985));

  useEffect(() => {
    if (reduced) {
      opacity.setValue(1);
      translateY.setValue(0);
      scale.setValue(1);
      return;
    }
    opacity.setValue(0);
    translateY.setValue(offset);
    scale.setValue(0.985);
    const anim = Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration, delay, easing: motion.ease, useNativeDriver: true }),
      Animated.spring(translateY, { toValue: 0, delay, ...motion.liquidSpring }),
      Animated.timing(scale, { toValue: 1, duration, delay, easing: motion.ease, useNativeDriver: true }),
    ]);
    anim.start();
    return () => anim.stop();
  }, [delay, duration, offset, opacity, reduced, scale, translateY]);

  return <Animated.View style={[style, { opacity, transform: [{ translateY }, { scale }] }]}>{children}</Animated.View>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function MotionPressable({
  children, style, scaleTo = 0.96, opacityTo = 0.88, disabled, onPressIn, onPressOut, ...props
}: Omit<PressableProps, 'style'> & {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
  opacityTo?: number;
}) {
  const reduced = useReduceMotion();
  const [scale] = useState(() => new Animated.Value(1));
  const [opacity] = useState(() => new Animated.Value(1));

  function pressIn(event: Parameters<NonNullable<PressableProps['onPressIn']>>[0]) {
    onPressIn?.(event);
    if (disabled) return;
    if (reduced) {
      opacity.setValue(opacityTo);
      return;
    }
    Animated.parallel([
      Animated.timing(scale, { toValue: scaleTo, duration: motion.duration.fast, easing: motion.ease, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: opacityTo, duration: motion.duration.fast, easing: motion.ease, useNativeDriver: true }),
    ]).start();
  }

  function pressOut(event: Parameters<NonNullable<PressableProps['onPressOut']>>[0]) {
    onPressOut?.(event);
    if (reduced) {
      opacity.setValue(1);
      return;
    }
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, ...motion.spring }),
      Animated.timing(opacity, { toValue: 1, duration: motion.duration.fast, easing: motion.ease, useNativeDriver: true }),
    ]).start();
  }

  return <AnimatedPressable {...props} disabled={disabled} onPressIn={pressIn} onPressOut={pressOut}
    style={[style, { opacity, transform: [{ scale }] }]}>
    {children}
  </AnimatedPressable>;
}

export function AnimatedProgress({ percent, style }: { percent: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useReduceMotion();
  const clamped = Math.max(0, Math.min(100, percent));
  const [widthAnim] = useState(() => new Animated.Value(reduced ? clamped : 0));

  useEffect(() => {
    if (reduced) {
      widthAnim.setValue(clamped);
      return;
    }
    const anim = Animated.timing(widthAnim, {
      toValue: clamped,
      duration: motion.duration.slow,
      easing: motion.ease,
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [clamped, reduced, widthAnim]);

  const width = widthAnim.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] });
  return <Animated.View style={[style, { width }]} />;
}

export function AnimatedBar({ height, style }: { height: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useReduceMotion();
  const [heightAnim] = useState(() => new Animated.Value(reduced ? height : 0));

  useEffect(() => {
    if (reduced) {
      heightAnim.setValue(height);
      return;
    }
    const anim = Animated.timing(heightAnim, {
      toValue: height,
      duration: motion.duration.slow,
      easing: motion.ease,
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [height, heightAnim, reduced]);

  return <Animated.View style={[style, { height: heightAnim }]} />;
}

export function LiquidBackdrop() {
  return <View pointerEvents="none" style={backdropStyles.layer}>
    <View style={[backdropStyles.orb, backdropStyles.orbTopLeft]} />
    <View style={[backdropStyles.orb, backdropStyles.orbMidRight]} />
    <View style={[backdropStyles.orb, backdropStyles.orbBottomLeft]} />
    <View style={[backdropStyles.orb, backdropStyles.orbBottomRight]} />
  </View>;
}

export function LaunchScreen({ label }: { label: string }) {
  const reduced = useReduceMotion();
  const [opacity] = useState(() => new Animated.Value(reduced ? 1 : 0));
  const [scale] = useState(() => new Animated.Value(reduced ? 1 : 0.88));
  const [pulse] = useState(() => new Animated.Value(0.55));

  useEffect(() => {
    if (reduced) {
      opacity.setValue(1);
      scale.setValue(1);
      pulse.setValue(1);
      return;
    }
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: motion.duration.launch, easing: motion.ease, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, tension: 170, friction: 16, useNativeDriver: true }),
    ]).start();
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 750, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0.45, duration: 750, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [opacity, pulse, reduced, scale]);

  return <View style={launchStyles.backdrop}>
    <Animated.View style={[launchStyles.center, { opacity, transform: [{ scale }] }]}>
      <View style={launchStyles.logoFrame}>
        <Image source={require('../assets/icon.png')} style={launchStyles.logo} accessibilityLabel="Chi tiêu gia đình" />
      </View>
      <Text style={launchStyles.title}>Chi tiêu gia đình</Text>
      <Animated.Text style={[launchStyles.subtitle, { opacity: pulse }]}>{label}</Animated.Text>
    </Animated.View>
  </View>;
}

const backdropStyles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, overflow: 'hidden' },
  orb: { position: 'absolute', borderRadius: 999 },
  orbTopLeft: { width: 260, height: 260, top: -70, left: -70, backgroundColor: 'rgba(255, 255, 255, 0.92)' },
  orbMidRight: { width: 280, height: 280, top: 150, right: -110, backgroundColor: 'rgba(161, 161, 170, 0.24)' },
  orbBottomLeft: { width: 240, height: 240, bottom: 90, left: -90, backgroundColor: 'rgba(24, 24, 27, 0.08)' },
  orbBottomRight: { width: 250, height: 250, bottom: -60, right: -50, backgroundColor: 'rgba(255, 255, 255, 0.85)' },
});

const launchStyles = StyleSheet.create({
  backdrop: {
    flex: 1, backgroundColor: '#09090b', alignItems: 'center', justifyContent: 'center', padding: 24,
  },
  center: { alignItems: 'center', gap: 14 },
  logoFrame: {
    width: 88, height: 88, borderRadius: 26, backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.28)',
    alignItems: 'center', justifyContent: 'center', padding: 8,
    ...(Platform.select({
      ios: { shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
      android: { elevation: 8 },
      default: { boxShadow: '0 10px 28px rgba(0, 0, 0, 0.45), inset 0 1px 1px rgba(255, 255, 255, 0.3)' },
    }) ?? {}),
  },
  logo: { width: 70, height: 70, borderRadius: 18 },
  title: { fontSize: 24, fontWeight: '700', color: '#ffffff', letterSpacing: -0.6 },
  subtitle: { fontSize: 13, color: '#a1a1aa', fontWeight: '500' },
});
