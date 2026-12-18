import React from 'react';
import {
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import {
  ExerciseVideoGuide,
  getYouTubeEmbedUrl,
  getYouTubeSearchUrl,
  getYouTubeThumbnailUrl,
} from '../data/exerciseVideos';
import { Badge, Button } from './ui/Primitives';

interface ExerciseVideoModalProps {
  visible: boolean;
  exerciseName: string;
  breathingTip?: string;
  setsReps?: string;
  guide: ExerciseVideoGuide | null;
  onClose: () => void;
}

/**
 * Vertical Shorts-friendly in-app video guide modal.
 * - On Web/PWA: embeds YouTube Shorts player directly inside the modal via iframe.
 * - On Native (iOS/Android Expo Go): displays thumbnail preview & launches YouTube app.
 */
export const ExerciseVideoModal: React.FC<ExerciseVideoModalProps> = ({
  visible,
  exerciseName,
  breathingTip,
  setsReps,
  guide,
  onClose,
}) => {
  const targetUrl = guide ? guide.url : getYouTubeSearchUrl(exerciseName);

  const handleOpenExternal = () => {
    Linking.openURL(targetUrl).catch(() => {});
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <Text style={styles.title}>{exerciseName}</Text>
                {guide ? (
                  <Badge
                    label={`#${String(guide.number).padStart(2, '0')} ${guide.categoryLabel}`}
                    color={colors.primary}
                    bg={colors.primarySoft}
                  />
                ) : null}
              </View>
              {setsReps ? <Text style={styles.sub}>{setsReps}</Text> : null}
            </View>
            <Pressable onPress={onClose} style={styles.closeBtn}>
              <Text style={styles.closeText}>닫기</Text>
            </Pressable>
          </View>

          {guide ? (
            <View style={styles.playerWrap}>
              {Platform.OS === 'web' ? (
                React.createElement('iframe', {
                  src: getYouTubeEmbedUrl(guide.videoId),
                  title: guide.name,
                  allow:
                    'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share',
                  allowFullScreen: true,
                  style: {
                    width: '100%',
                    height: '100%',
                    border: 'none',
                    borderRadius: 14,
                    backgroundColor: '#000',
                  },
                })
              ) : (
                <Pressable style={styles.nativePreview} onPress={handleOpenExternal}>
                  <Image
                    source={{ uri: getYouTubeThumbnailUrl(guide.videoId) }}
                    style={styles.nativeThumb}
                    resizeMode="cover"
                  />
                  <View style={styles.playOverlay}>
                    <Text style={styles.playIcon}>▶</Text>
                    <Text style={styles.playLabel}>YouTube 쇼츠 바로 재생</Text>
                  </View>
                </Pressable>
              )}
            </View>
          ) : (
            <View style={styles.fallbackBox}>
              <Text style={styles.fallbackText}>
                이 종목은 커스텀 루틴 종목입니다. 아래 버튼으로 유튜브 자세 가이드를 바로 검색할 수 있어요!
              </Text>
            </View>
          )}

          {breathingTip ? (
            <View style={styles.breathBox}>
              <Text style={styles.breathHead}>🫁 핵심 호흡 포인트</Text>
              <Text style={styles.breathText}>{breathingTip}</Text>
            </View>
          ) : null}

          <View style={styles.actions}>
            <Button
              title={guide ? 'YouTube 앱에서 크게 보기 ↗' : '🔍 YouTube 자세 검색 ↗'}
              variant="secondary"
              size="sm"
              onPress={handleOpenExternal}
              style={{ flex: 1 }}
            />
            <Button
              title="확인"
              size="sm"
              onPress={onClose}
            />
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  sheet: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    padding: spacing.lg,
    gap: spacing.md,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
  },
  sub: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  closeBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  closeText: {
    color: colors.textSecondary,
    fontSize: 14,
    fontWeight: '700',
  },
  playerWrap: {
    width: '100%',
    maxWidth: 270,
    aspectRatio: 9 / 16,
    maxHeight: 430,
    alignSelf: 'center',
    borderRadius: radii.lg,
    overflow: 'hidden',
    backgroundColor: '#000',
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  nativePreview: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  nativeThumb: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    opacity: 0.72,
  },
  playOverlay: {
    backgroundColor: 'rgba(11, 14, 20, 0.8)',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: radii.full,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.primary,
  },
  playIcon: { color: colors.primary, fontSize: 22, fontWeight: '900' },
  playLabel: { color: colors.text, fontSize: 12, fontWeight: '700', marginTop: 2 },
  fallbackBox: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  fallbackText: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  breathBox: {
    backgroundColor: colors.accentSoft,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 4,
  },
  breathHead: { color: colors.accent, fontSize: 11, fontWeight: '800' },
  breathText: { color: colors.text, fontSize: 13, lineHeight: 19 },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
});
