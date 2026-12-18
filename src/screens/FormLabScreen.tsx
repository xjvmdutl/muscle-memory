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
import { ExternalAIHandoffBar } from '../components/ExternalAIHandoffBar';
import { ExerciseVideoModal } from '../components/ExerciseVideoModal';
import { findExerciseVideo } from '../data/exerciseVideos';
import { COMMON_EXERCISES } from '../utils/splits';
import { analyzeWorkoutFormWithAI } from '../services/ai/client';
import { createId, formatDateKey } from '../utils/date';
import { FormCue } from '../types';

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
    if (sev === 'good') return { label: 'GOOD', color: colors.success, bg: colors.successSoft };
    if (sev === 'fix') return { label: '교정 필요', color: colors.danger, bg: colors.dangerSoft };
    return { label: '주의', color: colors.warning, bg: colors.warningSoft };
  };

  const focusLabel = (focus: FormCue['focus']) => {
    if (focus === 'breathing') return '🫁 호흡';
    if (focus === 'tempo') return '⏱️ 템포';
    return '🦴 자세';
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Body-aware Context Strip */}
      <Card accentBorder={colors.accent}>
        <Text style={styles.contextHead}>🧠 내 몸 맞춤 티칭 컨텍스트</Text>
        <Text style={styles.contextLine}>
          신체: {state.profile.heightCm}cm / {state.profile.weightKg}kg ({state.profile.experience})
        </Text>
        <Text style={styles.contextLine}>
          체형·가동성: {state.profile.bodyNotes || '설정에서 체형/유연성 메모를 적으면 더 정확해져요'}
        </Text>
        <Text style={styles.contextLine}>
          부상·통증: {state.profile.injuries || '등록된 부상 이력 없음'}
        </Text>
      </Card>

      {/* Video Upload & Analysis Form */}
      <Card>
        <SectionHeader
          title="🎥 운동 영상 자세 & 호흡 분석"
          subtitle={
            aiConfig.provider === 'gemini'
              ? 'Gemini 네이티브 영상 분석 지원 (12MB 초과 시 키프레임 자동 전환)'
              : '온디바이스 6-키프레임 자동 추출 → AI 자세·호흡 분석 (서버 비용 0원)'
          }
        />

        <Text style={styles.fieldLabel}>1. 운동 종목 선택</Text>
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
          placeholder="직접 입력 (예: 스모 데드리프트, 덤벨 숄더프레스)"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />

        {matchedGuide ? (
          <Pressable
            onPress={() => setGuideModalOpen(true)}
            style={styles.refVideoBtn}
          >
            <Text style={styles.refVideoText}>
              ▶ {matchedGuide.name} 모범 자세 쇼츠 먼저 보기
            </Text>
          </Pressable>
        ) : null}

        <Text style={[styles.fieldLabel, { marginTop: spacing.md }]}>
          2. 운동 영상 업로드 (측면 45도 5~15초 권장)
        </Text>

        <View style={styles.videoActions}>
          <Button
            title="📹 바로 촬영"
            variant="secondary"
            size="sm"
            onPress={() => handlePickVideo(true)}
            style={{ flex: 1 }}
          />
          <Button
            title="🎞️ 갤러리에서 영상 선택"
            variant="secondary"
            size="sm"
            onPress={() => handlePickVideo(false)}
            style={{ flex: 1 }}
          />
        </View>

        {videoUri ? (
          <View style={styles.videoSelected}>
            <Text style={styles.videoSelectedText} numberOfLines={1}>
              ✅ 영상 준비 완료 {videoDurationMs ? `(${Math.round(videoDurationMs / 1000)}초)` : ''}
            </Text>
            <Pressable onPress={() => setVideoUri(undefined)}>
              <Text style={styles.removeText}>제거</Text>
            </Pressable>
          </View>
        ) : (
          <Text style={styles.hintText}>
            💡 영상 없이 종목 + 고민 메모만 적고 눌러도 맞춤 자세·호흡 큐잉을 받을 수 있어요.
          </Text>
        )}

        <Text style={[styles.fieldLabel, { marginTop: spacing.md }]}>
          3. 불편한 느낌이나 중점 질문 (선택)
        </Text>
        <TextInput
          value={userNotes}
          onChangeText={setUserNotes}
          placeholder="예: 내려갈 때 허리가 말리는 느낌이고 숨을 언제 내쉴지 모르겠어요"
          placeholderTextColor={colors.textMuted}
          style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
          multiline
        />

        {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

        <Button
          title={`${activePersona.emoji} 자세·호흡 맞춤 티칭 받기`}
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
          hint="토큰 없이 Gemini/ChatGPT 앱을 열면 프롬프트가 자동 준비됩니다. 운동 영상만 첨부해서 전송하면 끝!"
        />
      </Card>

      {/* Form Analysis History */}
      <SectionHeader
        title="최근 자세·호흡 분석 리포트"
        subtitle={`총 ${state.formAnalyses.length}건 저장됨`}
      />

      {state.formAnalyses.length === 0 ? (
        <Card>
          <Text style={styles.emptyText}>
            아직 분석 기록이 없습니다. 위에서 운동 영상을 선택하거나 바로 체험해보세요!
          </Text>
        </Card>
      ) : (
        state.formAnalyses.map((record) => (
          <Card key={record.id}>
            <View style={styles.reportTop}>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={styles.reportExercise}>{record.exerciseName}</Text>
                  {record.isDemo ? (
                    <Badge label="DEMO" color={colors.warning} bg={colors.warningSoft} />
                  ) : null}
                </View>
                <Text style={styles.reportMeta}>
                  {record.date} · {record.analyzedWith}
                </Text>
              </View>
              <Pressable onPress={() => deleteFormAnalysis(record.id)}>
                <Text style={styles.removeText}>삭제</Text>
              </Pressable>
            </View>

            {record.thumbnailUri ? (
              <Image
                source={{ uri: record.thumbnailUri }}
                style={styles.thumbImg}
              />
            ) : null}

            {/* Score Trio */}
            <View style={styles.scoreRow}>
              <View style={styles.scoreBox}>
                <Text style={styles.scoreVal}>{record.overallScore}</Text>
                <Text style={styles.scoreLbl}>종합 점수</Text>
              </View>
              <View style={styles.scoreBox}>
                <Text style={[styles.scoreVal, { color: colors.accent }]}>
                  {record.postureScore}
                </Text>
                <Text style={styles.scoreLbl}>자세 정렬</Text>
              </View>
              <View style={styles.scoreBox}>
                <Text style={[styles.scoreVal, { color: colors.purple }]}>
                  {record.breathingScore}
                </Text>
                <Text style={styles.scoreLbl}>호흡·복압</Text>
              </View>
            </View>

            {/* Breathing Guide Highlight */}
            <View style={styles.breathingBox}>
              <Text style={styles.breathingHead}>🫁 호흡 리듬 가이드</Text>
              <Text style={styles.breathingText}>{record.breathingGuide}</Text>
            </View>

            {/* Timestamped Cues */}
            {record.cues.length > 0 ? (
              <View style={styles.cueList}>
                <Text style={styles.subTitle}>체크포인트별 피드백</Text>
                {record.cues.map((cue, idx) => {
                  const st = severityStyle(cue.severity);
                  return (
                    <View key={idx} style={styles.cueCard}>
                      <View style={styles.cueHeader}>
                        <Badge label={cue.timestamp} color={colors.text} bg={colors.bg} />
                        <Badge label={focusLabel(cue.focus)} color={colors.accent} bg={colors.accentSoft} />
                        <Badge label={st.label} color={st.color} bg={st.bg} />
                      </View>
                      <Text style={styles.cueObs}>{cue.observation}</Text>
                      <Text style={styles.cueFix}>👉 {cue.correction}</Text>
                    </View>
                  );
                })}
              </View>
            ) : null}

            {/* Body-tailored Drills */}
            {record.bodyTailoredTips.length > 0 ? (
              <View style={styles.tipsBox}>
                <Text style={styles.subTitle}>내 체형 맞춤 교정 팁</Text>
                {record.bodyTailoredTips.map((tip, i) => (
                  <Text key={i} style={styles.tipItem}>
                    • {tip}
                  </Text>
                ))}
              </View>
            ) : null}

            {/* Coach Summary */}
            <View style={styles.summaryBox}>
              <Text style={styles.summaryText}>
                {activePersona.emoji} {record.coachSummary}
              </Text>
            </View>
          </Card>
        ))
      )}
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
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 32 },
  contextHead: { color: colors.accent, fontSize: 13, fontWeight: '800', marginBottom: 6 },
  contextLine: { color: colors.textSecondary, fontSize: 12, lineHeight: 19 },
  fieldLabel: { color: colors.text, fontSize: 13, fontWeight: '700', marginBottom: 8 },
  chipRow: { gap: 8, paddingBottom: 10 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  chipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  chipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  chipTextActive: { color: colors.primary, fontWeight: '800' },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  videoActions: { flexDirection: 'row', gap: spacing.sm },
  refVideoBtn: {
    marginTop: spacing.sm,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    alignItems: 'center',
  },
  refVideoText: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  videoSelected: {
    marginTop: spacing.sm,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.successSoft,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  videoSelectedText: { color: colors.success, fontSize: 12, fontWeight: '700', flex: 1 },
  removeText: { color: colors.danger, fontSize: 12, fontWeight: '700' },
  hintText: { color: colors.textMuted, fontSize: 11, marginTop: 8 },
  errorText: { color: colors.danger, fontSize: 12, marginTop: spacing.sm },
  emptyText: { color: colors.textMuted, fontSize: 13, textAlign: 'center', paddingVertical: 12 },
  reportTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  reportExercise: { color: colors.text, fontSize: 17, fontWeight: '800' },
  reportMeta: { color: colors.textMuted, fontSize: 11, marginTop: 3 },
  thumbImg: {
    width: '100%',
    height: 160,
    borderRadius: radii.md,
    marginTop: spacing.md,
  },
  scoreRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  scoreBox: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    paddingVertical: 10,
    alignItems: 'center',
  },
  scoreVal: { color: colors.primary, fontSize: 22, fontWeight: '800' },
  scoreLbl: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  breathingBox: {
    marginTop: spacing.md,
    backgroundColor: colors.accentSoft,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  breathingHead: { color: colors.accent, fontSize: 12, fontWeight: '800', marginBottom: 4 },
  breathingText: { color: colors.text, fontSize: 13, lineHeight: 20 },
  cueList: { marginTop: spacing.md, gap: 8 },
  subTitle: { color: colors.textSecondary, fontSize: 12, fontWeight: '800' },
  cueCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 6,
  },
  cueHeader: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  cueObs: { color: colors.text, fontSize: 13, lineHeight: 19 },
  cueFix: { color: colors.primary, fontSize: 13, fontWeight: '600', lineHeight: 19 },
  tipsBox: { marginTop: spacing.md, gap: 4 },
  tipItem: { color: colors.text, fontSize: 13, lineHeight: 19 },
  summaryBox: {
    marginTop: spacing.md,
    backgroundColor: colors.bg,
    borderRadius: radii.md,
    padding: spacing.md,
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
  },
  summaryText: { color: colors.text, fontSize: 13, lineHeight: 20 },
});
