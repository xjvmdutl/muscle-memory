import React, { useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { colors, radii, spacing } from '../theme/tokens';
import { useApp } from '../store/AppContext';
import { Badge, Button, Card, SectionHeader } from '../components/ui/Primitives';
import { Icon } from '../components/ui/Icons';
import { ExternalAIHandoffBar } from '../components/ExternalAIHandoffBar';
import { ExerciseVideoModal } from '../components/ExerciseVideoModal';
import { findExerciseVideo } from '../data/exerciseVideos';
import { COMMON_EXERCISES } from '../utils/splits';
import { analyzeWorkoutFormWithAI } from '../services/ai/client';
import { createId, formatDateKey } from '../utils/date';
import { FormCue } from '../types';

const EXP_LABEL: Record<string, string> = {
  beginner: '입문',
  intermediate: '중급',
  advanced: '고급',
};

export const FormLabScreen: React.FC = () => {
  const { state, aiConfig, activePersona, addFormAnalysis, deleteFormAnalysis } = useApp();
  const [exerciseName, setExerciseName] = useState(COMMON_EXERCISES[0]);
  const [customExercise, setCustomExercise] = useState('');
  const [userNotes, setUserNotes] = useState('');
  const [videoUri, setVideoUri] = useState<string | undefined>(undefined);
  const [videoDurationMs, setVideoDurationMs] = useState<number | undefined>(undefined);
  const [analyzing, setAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [guideModalOpen, setGuideModalOpen] = useState(false);

  const selectedExerciseName = customExercise.trim() || exerciseName;
  const matchedGuide = findExerciseVideo(selectedExerciseName);

  const handlePickVideo = async (useCamera: boolean) => {
    try {
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!perm.granted) {
        Alert.alert('권한 필요', '운동 영상 업로드를 위해 카메라/앨범 권한을 허용해주세요.');
        return;
      }

      const result = useCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['videos'],
            videoMaxDuration: 30,
            quality: 0.7,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['videos'],
            quality: 0.7,
          });

      if (!result.canceled && result.assets[0]?.uri) {
        setVideoUri(result.assets[0].uri);
        setVideoDurationMs(result.assets[0].duration ?? undefined);
        setErrorMsg(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '영상을 불러오지 못했습니다.');
    }
  };

  const handleAnalyze = async () => {
    const chosenExercise = customExercise.trim() || exerciseName;
    if (!chosenExercise) {
      setErrorMsg('운동 종목을 선택하거나 입력해주세요.');
      return;
    }

    setAnalyzing(true);
    setErrorMsg(null);
    try {
      const result = await analyzeWorkoutFormWithAI({
        config: aiConfig,
        state,
        persona: activePersona,
        exerciseName: chosenExercise,
        videoUri,
        durationMs: videoDurationMs,
        userNotes: userNotes.trim() || undefined,
      });

      addFormAnalysis({
        id: createId('form'),
        date: formatDateKey(),
        exerciseName: chosenExercise,
        videoUri,
        thumbnailUri: result.thumbnailUri,
        userNotes: userNotes.trim() || undefined,
        overallScore: result.overallScore,
        postureScore: result.postureScore,
        breathingScore: result.breathingScore,
        cues: result.cues,
        breathingGuide: result.breathingGuide,
        bodyTailoredTips: result.bodyTailoredTips,
        coachSummary: result.coachSummary,
        analyzedWith: result.analyzedWith,
        createdAt: new Date().toISOString(),
        isDemo: result.isDemo,
      });

      setUserNotes('');
      setVideoUri(undefined);
      setVideoDurationMs(undefined);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '영상 분석 중 오류가 발생했습니다.');
    } finally {
      setAnalyzing(false);
    }
  };

  const severityStyle = (sev: FormCue['severity']) => {
    if (sev === 'good') return { label: '좋음', color: colors.success, bg: colors.successSoft };
    if (sev === 'fix') return { label: '교정', color: colors.danger, bg: colors.dangerSoft };
    return { label: '주의', color: colors.warning, bg: colors.warningSoft };
  };

  const focusLabel = (focus: FormCue['focus']) => {
    if (focus === 'breathing') return '호흡';
    if (focus === 'tempo') return '템포';
    return '자세';
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Clean Top Bar */}
      <View style={styles.topBar}>
        <Text style={styles.screenTitle}>자세 분석</Text>
        <Text style={styles.bodyChip}>
          {state.profile.heightCm}cm · {state.profile.weightKg}kg ·{' '}
          {EXP_LABEL[state.profile.experience] ?? state.profile.experience}
        </Text>
      </View>

      {/* Video Upload & Analysis Studio */}
      <Card>
        <SectionHeader
          title="운동 종목"
          right={
            matchedGuide ? (
              <Pressable
                onPress={() => setGuideModalOpen(true)}
                style={styles.guideLink}
                hitSlop={6}
              >
                <Icon name="play" size={11} color={colors.primary} />
                <Text style={styles.guideLinkText}>모범 자세</Text>
              </Pressable>
            ) : null
          }
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
        >
          {COMMON_EXERCISES.map((ex) => {
            const active = !customExercise.trim() && exerciseName === ex;
            return (
              <Pressable
                key={ex}
                onPress={() => {
                  setExerciseName(ex);
                  setCustomExercise('');
                }}
                style={[styles.chip, active && styles.chipActive]}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                  {ex}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <TextInput
          value={customExercise}
          onChangeText={setCustomExercise}
          placeholder="직접 입력 (예: 스모 데드리프트)"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />

        <Text style={styles.fieldLabel}>영상 올리기 (측면 5~15초 권장)</Text>
        <View style={styles.videoActions}>
          <Pressable
            style={styles.mediaBtn}
            onPress={() => handlePickVideo(true)}
          >
            <Icon name="video" size={17} color={colors.text} />
            <Text style={styles.mediaBtnText}>바로 촬영</Text>
          </Pressable>
          <Pressable
            style={styles.mediaBtn}
            onPress={() => handlePickVideo(false)}
          >
            <Icon name="image" size={17} color={colors.text} />
            <Text style={styles.mediaBtnText}>갤러리</Text>
          </Pressable>
        </View>

        {videoUri ? (
          <View style={styles.videoSelected}>
            <Icon name="check" size={15} color={colors.success} />
            <Text style={styles.videoSelectedText} numberOfLines={1}>
              영상 준비됨 {videoDurationMs ? `(${Math.round(videoDurationMs / 1000)}초)` : ''}
            </Text>
            <Pressable onPress={() => setVideoUri(undefined)} hitSlop={8}>
              <Icon name="close" size={16} color={colors.textMuted} />
            </Pressable>
          </View>
        ) : null}

        <TextInput
          value={userNotes}
          onChangeText={setUserNotes}
          placeholder="불편한 느낌이나 궁금한 점 (선택 · 영상 없이 질문만 해도 OK)"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, styles.notesInput]}
          multiline
        />

        {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

        <Button
          title="자세·호흡 티칭 받기"
          loading={analyzing}
          onPress={handleAnalyze}
          style={{ marginTop: spacing.md }}
        />

        <ExternalAIHandoffBar
          taskTitle="운동 영상 자세·호흡 맞춤 티칭"
          taskInstruction={`운동 종목: ${
            customExercise.trim() || exerciseName
          }\n내 고민/불편감: ${
            userNotes.trim() || '전반적인 자세와 호흡 타이밍 체크 요청'
          }\n첨부할 운동 영상을 보고 내 체형과 부상 이력에 맞춰 1) 자세 교정 체크포인트 2) 들숨·복압·날숨 호흡 타이밍 3) 바로 적용할 드릴 2가지를 캐릭터 말투로 알려주세요.`}
        />
      </Card>

      {/* Form Analysis History */}
      <Card style={{ borderBottomWidth: 0 }}>
        <SectionHeader
          title="분석 기록"
          subtitle={state.formAnalyses.length > 0 ? `${state.formAnalyses.length}건` : undefined}
        />

        {state.formAnalyses.length === 0 ? (
          <Text style={styles.emptyText}>
            아직 분석 기록이 없어요. 위에서 영상을 올리거나 질문을 입력해보세요.
          </Text>
        ) : (
          <View style={styles.historyList}>
            {state.formAnalyses.map((record) => (
              <View key={record.id} style={styles.reportPost}>
                <View style={styles.reportTop}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.reportTitleRow}>
                      <Text style={styles.reportExercise}>{record.exerciseName}</Text>
                      {record.isDemo ? (
                        <Badge label="DEMO" color={colors.warning} bg={colors.warningSoft} />
                      ) : null}
                    </View>
                    <Text style={styles.reportMeta}>
                      {record.date} · {record.analyzedWith}
                    </Text>
                  </View>
                  <Pressable onPress={() => deleteFormAnalysis(record.id)} hitSlop={8}>
                    <Icon name="trash" size={16} color={colors.textMuted} />
                  </Pressable>
                </View>

                {record.thumbnailUri ? (
                  <Image
                    source={{ uri: record.thumbnailUri }}
                    style={styles.thumbImg}
                  />
                ) : null}

                {/* 3-Column Score Strip */}
                <View style={styles.scoreRow}>
                  <View style={styles.scoreBox}>
                    <Text style={styles.scoreVal}>{record.overallScore}</Text>
                    <Text style={styles.scoreLbl}>종합</Text>
                  </View>
                  <View style={styles.scoreBox}>
                    <Text style={styles.scoreVal}>{record.postureScore}</Text>
                    <Text style={styles.scoreLbl}>자세</Text>
                  </View>
                  <View style={styles.scoreBox}>
                    <Text style={styles.scoreVal}>{record.breathingScore}</Text>
                    <Text style={styles.scoreLbl}>호흡</Text>
                  </View>
                </View>

                <View style={styles.breathingBox}>
                  <Text style={styles.breathingHead}>호흡 리듬</Text>
                  <Text style={styles.breathingText}>{record.breathingGuide}</Text>
                </View>

                {record.cues.length > 0 ? (
                  <View style={styles.cueList}>
                    {record.cues.map((cue, idx) => {
                      const st = severityStyle(cue.severity);
                      return (
                        <View key={idx} style={styles.cueRow}>
                          <View style={styles.cueMeta}>
                            <Text style={styles.cueTime}>{cue.timestamp}</Text>
                            <Badge label={focusLabel(cue.focus)} />
                            <Badge label={st.label} color={st.color} bg={st.bg} />
                          </View>
                          <Text style={styles.cueObs}>{cue.observation}</Text>
                          <Text style={styles.cueFix}>{cue.correction}</Text>
                        </View>
                      );
                    })}
                  </View>
                ) : null}

                {record.bodyTailoredTips.length > 0 ? (
                  <View style={styles.tipsBox}>
                    <Text style={styles.subTitle}>체형 맞춤 팁</Text>
                    {record.bodyTailoredTips.map((tip, i) => (
                      <Text key={i} style={styles.tipItem}>
                        · {tip}
                      </Text>
                    ))}
                  </View>
                ) : null}

                <Text style={styles.commentLine}>
                  <Text style={styles.commentAuthor}>{activePersona.name} </Text>
                  {record.coachSummary}
                </Text>
              </View>
            ))}
          </View>
        )}
      </Card>

      <ExerciseVideoModal
        visible={guideModalOpen}
        exerciseName={selectedExerciseName}
        guide={matchedGuide}
        onClose={() => setGuideModalOpen(false)}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { paddingBottom: 32 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  screenTitle: { color: colors.white, fontSize: 18, fontWeight: '700', letterSpacing: -0.4 },
  bodyChip: { color: colors.textMuted, fontSize: 12 },
  guideLink: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  guideLinkText: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  chipRow: { gap: 6, paddingBottom: 10 },
  chip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
  },
  chipActive: {
    backgroundColor: colors.white,
  },
  chipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: colors.black, fontWeight: '700' },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  notesInput: {
    marginTop: spacing.md,
    minHeight: 64,
    textAlignVertical: 'top',
  },
  fieldLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
    marginTop: spacing.md,
    marginBottom: 8,
  },
  videoActions: { flexDirection: 'row', gap: spacing.sm },
  mediaBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.sm,
    paddingVertical: 11,
  },
  mediaBtnText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  videoSelected: {
    marginTop: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  videoSelectedText: { color: colors.success, fontSize: 13, fontWeight: '600', flex: 1 },
  errorText: { color: colors.danger, fontSize: 12, marginTop: spacing.sm },
  emptyText: { color: colors.textMuted, fontSize: 13, paddingVertical: 8 },
  historyList: { gap: spacing.xl },
  reportPost: {
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
    gap: 12,
  },
  reportTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  reportTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  reportExercise: { color: colors.white, fontSize: 16, fontWeight: '700' },
  reportMeta: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  thumbImg: { width: '100%', height: 200, borderRadius: radii.md },
  scoreRow: {
    flexDirection: 'row',
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  scoreBox: { flex: 1, alignItems: 'center' },
  scoreVal: { color: colors.white, fontSize: 20, fontWeight: '700' },
  scoreLbl: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  breathingBox: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 4,
  },
  breathingHead: { color: colors.primary, fontSize: 11, fontWeight: '700' },
  breathingText: { color: colors.text, fontSize: 13, lineHeight: 19 },
  cueList: { gap: 10 },
  cueRow: { gap: 4 },
  cueMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cueTime: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  cueObs: { color: colors.text, fontSize: 13, lineHeight: 19 },
  cueFix: { color: colors.primary, fontSize: 13, fontWeight: '500', lineHeight: 19 },
  tipsBox: { gap: 3 },
  subTitle: { color: colors.textMuted, fontSize: 11, fontWeight: '600', marginBottom: 2 },
  tipItem: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  commentLine: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  commentAuthor: { color: colors.white, fontWeight: '700' },
});
