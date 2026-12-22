import React from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { colors, radii, spacing } from '../../theme/tokens';
import { TrainerPersona } from '../../types';
import { TrainerCharacterArt, TrainerMood } from '../TrainerCharacterArt';
import { EMOJI_RE } from '../../utils/coachChat';

/** Section titles read cleaner without decorative emoji. */
export function stripEmoji(text: string): string {
  return text.replace(EMOJI_RE, '').replace(/\s{2,}/g, ' ').trim();
}

export const Card: React.FC<{
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Ignored: cards are rendered flat for a calmer look. Kept for call-site compatibility. */
  accentBorder?: string;
}> = ({ children, style }) => (
  <View
    style={[
      styles.card,
      style,
    ]}
  >
    {children}
  </View>
);

export const Button: React.FC<{
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}> = ({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  loading = false,
  disabled = false,
  style,
}) => {
  const isDisabled = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.button,
        size === 'sm' ? styles.buttonSm : styles.buttonMd,
        variant === 'primary' && styles.btnPrimary,
        variant === 'secondary' && styles.btnSecondary,
        variant === 'ghost' && styles.btnGhost,
        variant === 'danger' && styles.btnDanger,
        pressed && !isDisabled ? { opacity: 0.82 } : null,
        isDisabled ? { opacity: 0.5 } : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' ? colors.bg : colors.text}
        />
      ) : (
        <Text
          style={[
            styles.btnText,
            size === 'sm' ? { fontSize: 13 } : { fontSize: 15 },
            variant === 'primary' && { color: colors.bg, fontWeight: '700' },
            variant === 'secondary' && { color: colors.text, fontWeight: '600' },
            variant === 'ghost' && { color: colors.textSecondary, fontWeight: '600' },
            variant === 'danger' && { color: colors.danger, fontWeight: '700' },
          ]}
        >
          {title}
        </Text>
      )}
    </Pressable>
  );
};

export const Badge: React.FC<{
  label: string;
  color?: string;
  bg?: string;
}> = ({ label, color = colors.primary, bg = colors.primarySoft }) => (
  <View style={[styles.badge, { backgroundColor: bg }]}>
    <Text style={[styles.badgeText, { color }]}>{label}</Text>
  </View>
);

export const ProgressBar: React.FC<{
  value: number;
  max: number;
  color?: string;
  height?: number;
}> = ({ value, max, color = colors.primary, height = 8 }) => {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <View style={[styles.progressTrack, { height }]}>
      <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: color }]} />
    </View>
  );
};

export const SectionHeader: React.FC<{
  title: string;
  subtitle?: string;
  right?: React.ReactNode;
}> = ({ title, subtitle, right }) => (
  <View style={styles.sectionHeader}>
    <View style={{ flex: 1 }}>
      <Text style={styles.sectionTitle}>{stripEmoji(title)}</Text>
      {subtitle ? (
        <Text style={styles.sectionSubtitle} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </View>
    {right}
  </View>
);

export const PersonaAvatar: React.FC<{
  persona: TrainerPersona;
  size?: number;
  mood?: TrainerMood;
  rounded?: boolean;
}> = ({ persona, size = 44, mood = 'hype', rounded = true }) => (
  <TrainerCharacterArt
    persona={persona}
    size={size}
    mood={mood}
    rounded={rounded}
  />
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.xl,
  },
  button: {
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
  },
  buttonMd: {
    paddingVertical: 12,
    paddingHorizontal: 16,
  },
  buttonSm: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  btnPrimary: {
    backgroundColor: colors.primary,
  },
  btnSecondary: {
    backgroundColor: colors.surfaceElevated,
  },
  btnGhost: {
    backgroundColor: 'transparent',
  },
  btnDanger: {
    backgroundColor: colors.dangerSoft,
  },
  btnText: {
    letterSpacing: 0.2,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.full,
    alignSelf: 'flex-start',
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  progressTrack: {
    width: '100%',
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radii.full,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  sectionSubtitle: {
    color: colors.textMuted,
    fontSize: 13,
    marginTop: 4,
  },
  avatar: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1.8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
