import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import { useApp } from '../store/AppContext';
import { Button, Card, ProgressBar, SectionHeader } from '../components/ui/Primitives';
import { MuscleGrass } from '../components/MuscleGrass';
import { ExerciseVideoModal } from '../components/ExerciseVideoModal';
import { TrainerCharacterArt, TrainerMood } from '../components/TrainerCharacterArt';
import { ExerciseVideoGuide, findExerciseVideo } from '../data/exerciseVideos';
import {
  formatDateKey,
  formatKoreanDate,
  getCurrentWeekRange,
  getDayOfWeek,
} from '../utils/date';
import { calculateMacroTargets, sumMacros } from '../utils/nutrition';
import { buildProactiveMealRecommendation } from '../utils/mealPattern';
import {
  generateDailyCheerWithAI,
  generateWeeklyReportWithAI,
  isAIConfigured,
} from '../services/ai/client';
import { WeeklyReport } from '../types';

export type AppTab = 'home' | 'meals' | 'form' | 'schedule' | 'chat' | 'settings';

interface HomeScreenProps {
  onNavigate: (tab: AppTab) => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({ onNavigate }) => {
  const {
    state,
    aiConfig,
    activePersona,
    toggleWorkoutCompleted,
    addWeeklyReport,
  } = useApp();

  const todayKey = formatDateKey();
  const todayDow = getDayOfWeek(todayKey);
  const todayPlan = state.schedule.plansByDay[todayDow];
  const todayLog = state.workoutLogs.find((l) => l.date === todayKey);

  const [cheerText, setCheerText] = useState<string>(activePersona.catchphrase);
  const [cheerError, setCheerError] = useState<string | null>(null);
  const [cheerLoading, setCheerLoading] = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [activeReport, setActiveReport] = useState<WeeklyReport | null>(
    state.weeklyReports[0] ?? null
  );
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [activeVideo, setActiveVideo] = useState<{
    exerciseName: string;
    breathingTip?: string;
    setsReps?: string;
    guide: ExerciseVideoGuide | null;
  } | null>(null);

  const aiConnected = isAIConfigured(aiConfig) && !aiConfig.demoMode;

  const macroTargets = useMemo(
    () => calculateMacroTargets(state.profile, state.schedule.weeklyTargetCount),
    [state.profile, state.schedule.weeklyTargetCount]
  );

  const todayMeals = useMemo(
    () => state.meals.filter((m) => m.date === todayKey),
    [state.meals, todayKey]
  );
  const consumed = useMemo(() => sumMacros(todayMeals), [todayMeals]);
  const proactiveMeal = useMemo(
    () =>
      buildProactiveMealRecommendation({
        allMeals: state.meals,
        todayMeals,
        targets: macroTargets,
        persona: activePersona,
      }),
    [state.meals, todayMeals, macroTargets, activePersona]
  );

  const weekRange = useMemo(() => getCurrentWeekRange(todayKey), [todayKey]);
  const weekCompletedCount = useMemo(
    () =>
      state.workoutLogs.filter(
        (l) => l.completed && weekRange.dates.includes(l.date)
      ).length,
    [state.workoutLogs, weekRange.dates]
  );

  useEffect(() => {
    if (!todayPlan) {
      setCheerText(
        activePersona.restDayCheerTemplate ??
          '오늘은 계획된 휴식일입니다! 충분한 단백질과 수면으로 근성장을 챙겨주세요.'
      );
      return;
    }
    const template =
      activePersona.morningCheerTemplates[0] ?? activePersona.catchphrase;
    setCheerText(template.replace(/\{muscle\}/g, todayPlan.muscleGroup));
  }, [activePersona, todayPlan]);

  const handleRefreshCheer = async () => {
    setCheerLoading(true);
    setCheerError(null);
    try {
      const res = await generateDailyCheerWithAI({
        config: aiConfig,
        state,
        persona: activePersona,
      });
      setCheerText(res.text);
    } catch (err) {
      setCheerError(
        err instanceof Error
          ? err.message
          : '네트워크 또는 AI 연결 상태를 확인해주세요.'
      );
    } finally {
      setCheerLoading(false);
    }
  };

  const handleGenerateWeeklyReport = async () => {
    setReportLoading(true);
    try {
      const report = await generateWeeklyReportWithAI({
        config: aiConfig,
        state,
        persona: activePersona,
      });
      addWeeklyReport(report);
      setActiveReport(report);
      setReportModalOpen(true);
    } finally {
      setReportLoading(false);
    }
  };

  const latestForm = state.formAnalyses[0];

  const trainerMood: TrainerMood = todayLog?.completed
    ? 'proud'
    : !todayPlan
      ? 'rest'
      : 'hype';

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Top Header */}
      <View style={styles.topRow}>
        <View>
          <Text style={styles.dateText}>{formatKoreanDate(todayKey)}</Text>
          <Text style={styles.brand}>오늘도 한 걸음</Text>
        </View>
        <Pressable style={styles.statusPill} onPress={() => onNavigate('settings')}>
          <View
            style={[
              styles.statusDot,
              { backgroundColor: aiConnected ? colors.success : colors.warning },
            ]}
          />
          <Text style={styles.statusText}>
            {aiConnected ? aiConfig.provider.toUpperCase() : '체험 모드'}
          </Text>
        </Pressable>
      </View>

      {!aiConnected ? (
        <Pressable style={styles.banner} onPress={() => onNavigate('settings')}>
          <Text style={styles.bannerText}>무료 AI 키를 연결하면 진짜 코칭이 시작돼요</Text>
          <Text style={styles.bannerLink}>연결하기</Text>
        </Pressable>
      ) : null}

      {/* Trainer */}
      <Card>
        <View style={styles.heroTop}>
          <TrainerCharacterArt persona={activePersona} size={56} mood={trainerMood} />
          <View style={{ flex: 1 }}>
            <Text style={styles.heroName}>{activePersona.name}</Text>
            <Text style={styles.heroTone} numberOfLines={1}>
              {activePersona.title}
            </Text>
          </View>
        </View>
        <Text style={styles.speechText}>{cheerText}</Text>
        {cheerError ? <Text style={styles.cheerErrorText}>{cheerError}</Text> : null}
        <View style={styles.personaActions}>
          <Button
            title="한 마디 더"
            variant="secondary"
            size="sm"
            loading={cheerLoading}
            onPress={handleRefreshCheer}
            style={{ flex: 1 }}
          />
          <Button
            title="대화하기"
            size="sm"
            onPress={() => onNavigate('chat')}
            style={{ flex: 1 }}
          />
        </View>
      </Card>

      {/* Today's Workout Card */}
      <Card>
        <SectionHeader
          title="오늘 운동"
          subtitle={`이번 주 ${weekCompletedCount} / ${state.schedule.weeklyTargetCount}회`}
          right={
            <Pressable onPress={() => onNavigate('schedule')}>
              <Text style={styles.linkText}>일정</Text>
            </Pressable>
          }
        />

        {todayPlan || todayLog ? (
          <>
            <View style={styles.workoutHero}>
              <View style={{ flex: 1 }}>
                <Text style={styles.muscleTitle}>
                  {todayLog?.completed ? '✓ ' : ''}
                  {todayLog?.muscleGroup ?? todayPlan?.muscleGroup}
                </Text>
                <View style={styles.exerciseVideoChips}>
                  {(todayLog?.exercises ?? todayPlan?.exercises ?? []).map((ex) => {
                    const guide = findExerciseVideo(ex.name);
                    return (
                      <Pressable
                        key={ex.id}
                        onPress={() =>
                          setActiveVideo({
                            exerciseName: ex.name,
                            breathingTip: ex.breathingTip,
                            setsReps: `${ex.sets}세트 × ${ex.reps}`,
                            guide,
                          })
                        }
                        style={styles.exerciseVideoChip}
                      >
                        <Text style={styles.exerciseVideoChipText}>
                          {ex.name.split('(')[0].trim()}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>

            <View style={styles.rowButtons}>
              <Button
                title={todayLog?.completed ? '완료 취소' : '운동 완료'}
                variant={todayLog?.completed ? 'secondary' : 'primary'}
                size="sm"
                onPress={() =>
                  toggleWorkoutCompleted(
                    todayKey,
                    todayLog?.muscleGroup ?? todayPlan?.muscleGroup ?? '오늘 운동',
                    todayLog?.exercises ?? todayPlan?.exercises ?? []
                  )
                }
                style={{ flex: 1 }}
              />
              <Button
                title="컨디션 조절"
                variant="secondary"
                size="sm"
                onPress={() => onNavigate('schedule')}
              />
            </View>
          </>
        ) : (
          <View style={styles.restBox}>
            <Text style={styles.restTitle}>오늘은 쉬는 날</Text>
            <Text style={styles.restDesc}>가벼운 스트레칭과 단백질만 챙겨주세요.</Text>
          </View>
        )}
      </Card>

      {/* Today's Nutrition Card */}
      <Card>
        <SectionHeader
          title="오늘 식단"
          subtitle={`${todayMeals.length}끼 기록`}
          right={
            <Pressable onPress={() => onNavigate('meals')}>
              <Text style={styles.linkText}>기록</Text>
            </Pressable>
          }
        />

        <View style={styles.macroGrid}>
          <View style={styles.macroItem}>
            <Text style={styles.macroLabel}>칼로리</Text>
            <Text style={styles.macroValue}>
              {consumed.calories}
              <Text style={styles.macroTarget}> / {macroTargets.calories}</Text>
            </Text>
            <ProgressBar
              value={consumed.calories}
              max={macroTargets.calories}
              color={colors.primary}
            />
          </View>
          <View style={styles.macroItem}>
            <Text style={styles.macroLabel}>단백질</Text>
            <Text style={styles.macroValue}>
              {consumed.protein}g
              <Text style={styles.macroTarget}> / {macroTargets.protein}g</Text>
            </Text>
            <ProgressBar
              value={consumed.protein}
              max={macroTargets.protein}
              color={colors.accent}
            />
          </View>
        </View>

        <View style={styles.mealTipBox}>
          <Text style={styles.mealTipHead}>
            {proactiveMeal.scheduledTimeText} {proactiveMeal.slotLabel} 추천
          </Text>
          <Text style={styles.mealTipText}>{proactiveMeal.concreteMenu}</Text>
        </View>
      </Card>

      {/* Latest Form Video Analysis Quick Card */}
      <Card>
        <SectionHeader
          title="자세 분석"
          right={
            <Pressable onPress={() => onNavigate('form')}>
              <Text style={styles.linkText}>영상 올리기</Text>
            </Pressable>
          }
        />
        {latestForm ? (
          <View style={styles.formSnapshot}>
            <View style={{ flex: 1 }}>
              <Text style={styles.formExercise}>{latestForm.exerciseName}</Text>
              <Text style={styles.formGuide} numberOfLines={2}>
                {latestForm.breathingGuide}
              </Text>
            </View>
            <View style={styles.scoreBadge}>
              <Text style={styles.scoreNum}>{latestForm.overallScore}</Text>
              <Text style={styles.scoreLabel}>점</Text>
            </View>
          </View>
        ) : (
          <Button
            title="첫 영상 올려보기"
            variant="secondary"
            onPress={() => onNavigate('form')}
          />
        )}
      </Card>

      {/* 12-Week Muscle Grass Heatmap */}
      <Card>
        <SectionHeader
          title="운동 기록"
          subtitle="최근 12주"
          right={
            <Button
              title="주간 성적표"
              size="sm"
              variant="secondary"
              loading={reportLoading}
              onPress={handleGenerateWeeklyReport}
            />
          }
        />
        <MuscleGrass
          workoutLogs={state.workoutLogs}
          meals={state.meals}
          formAnalyses={state.formAnalyses}
        />
      </Card>

      {/* Weekly Report Modal */}
      <Modal
        visible={reportModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setReportModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {activePersona.emoji} {activePersona.name}의 주간 성적표
              </Text>
              <Pressable onPress={() => setReportModalOpen(false)}>
                <Text style={styles.modalClose}>닫기</Text>
              </Pressable>
            </View>

            {activeReport ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.reportRange}>
                  기간: {activeReport.weekStart} ~ {activeReport.weekEnd}
                  {activeReport.isDemo ? ' (DEMO)' : ''}
                </Text>

                <View style={styles.reportStats}>
                  <View style={styles.statBox}>
                    <Text style={styles.statValue}>{activeReport.workoutRate}%</Text>
                    <Text style={styles.statLabel}>운동 달성률</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statValue}>{activeReport.avgProtein}g</Text>
                    <Text style={styles.statLabel}>평균 단백질</Text>
                  </View>
                  <View style={styles.statBox}>
                    <Text style={styles.statValue}>
                      {activeReport.avgFormScore ?? '-'}
                    </Text>
                    <Text style={styles.statLabel}>자세 점수</Text>
                  </View>
                </View>

                <Text style={styles.reportSummary}>{activeReport.summary}</Text>

                <Text style={styles.reportSubHead}>핵심 포인트</Text>
                {activeReport.highlights.map((h, i) => (
                  <Text key={i} style={styles.reportBullet}>
                    • {h}
                  </Text>
                ))}

                <View style={styles.nextActionBox}>
                  <Text style={styles.nextActionLabel}>다음 주 최우선 미션</Text>
                  <Text style={styles.nextActionText}>
                    {activeReport.nextWeekAction}
                  </Text>
                </View>
              </ScrollView>
            ) : null}
          </View>
        </View>
      </Modal>
      <ExerciseVideoModal
        visible={Boolean(activeVideo)}
        exerciseName={activeVideo?.exerciseName ?? ''}
        breathingTip={activeVideo?.breathingTip}
        setsReps={activeVideo?.setsReps}
        guide={activeVideo?.guide ?? null}
        onClose={() => setActiveVideo(null)}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.md, paddingBottom: 40 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  brand: { color: colors.text, fontSize: 26, fontWeight: '700', letterSpacing: -0.6, marginTop: 2 },
  dateText: { color: colors.textMuted, fontSize: 13 },
  statusPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  banner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm, backgroundColor: colors.warningSoft, borderRadius: radii.lg, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  bannerText: { flex: 1, color: colors.text, fontSize: 13 },
  bannerLink: { color: colors.warning, fontSize: 13, fontWeight: '700' },
  personaTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  personaName: { color: colors.text, fontSize: 17, fontWeight: '800' },
  personaSub: { color: colors.textSecondary, fontSize: 12, marginTop: 4 },
  heroStage: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    borderWidth: 1.6,
    padding: spacing.lg,
  },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
  portraitWrap: {
    alignItems: 'center',
  },
  moodTag: {
    marginTop: -12,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  moodTagText: {
    color: colors.bg,
    fontSize: 10,
    fontWeight: '900',
  },
  heroName: { color: colors.text, fontSize: 17, fontWeight: '700' },
  heroTagline: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 17,
  },
  heroTone: { color: colors.textMuted, fontSize: 13, marginTop: 2 },
  speechPointer: {
    width: 0,
    height: 0,
    marginLeft: 42,
    marginTop: spacing.sm,
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderBottomWidth: 8,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  speechBubble: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1.2,
  },
  speechText: { color: colors.text, fontSize: 15, lineHeight: 23 },
  cheerErrorText: { color: colors.warning, fontSize: 12, marginTop: 6, lineHeight: 17 },
  personaActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  heroChatBtn: {
    flex: 1.2,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  heroChatBtnText: {
    color: colors.bg,
    fontSize: 13,
    fontWeight: '800',
  },
  switcherWrap: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
    gap: 8,
  },
  switcherLabel: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  switcherRow: {
    gap: 8,
  },
  switcherItem: {
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radii.md,
    borderWidth: 1.2,
    borderColor: colors.surfaceBorder,
    backgroundColor: colors.surfaceElevated,
    width: 74,
    gap: 4,
  },
  switcherName: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
  },
  linkText: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  workoutHero: { marginBottom: spacing.lg },
  muscleTitle: { color: colors.text, fontSize: 22, fontWeight: '700', letterSpacing: -0.4 },
  exercisePreview: {
    color: colors.textSecondary,
    fontSize: 13,
    marginTop: 4,
  },
  exerciseVideoChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  exerciseVideoChip: { backgroundColor: colors.surfaceElevated, borderRadius: radii.full, paddingHorizontal: 12, paddingVertical: 6 },
  exerciseVideoChipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  rowButtons: { flexDirection: 'row', gap: spacing.sm },
  restBox: { paddingVertical: spacing.sm },
  restTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  restDesc: { color: colors.textSecondary, fontSize: 13, marginTop: 4 },
  macroGrid: { flexDirection: 'row', gap: spacing.md },
  macroItem: { flex: 1, gap: 6 },
  macroLabel: { color: colors.textMuted, fontSize: 12 },
  macroValue: { color: colors.text, fontSize: 20, fontWeight: '700' },
  macroTarget: { color: colors.textMuted, fontSize: 12, fontWeight: '500' },
  macroSubValue: { color: colors.text, fontSize: 13, fontWeight: '700' },
  mealTipBox: { marginTop: spacing.lg, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.surfaceBorder },
  mealTipHead: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  mealTipText: { color: colors.text, fontSize: 14, marginTop: 4, lineHeight: 20 },
  formSnapshot: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  formExercise: { color: colors.text, fontSize: 15, fontWeight: '700' },
  formGuide: { color: colors.textSecondary, fontSize: 12, marginTop: 4, lineHeight: 18 },
  scoreBadge: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.surfaceElevated, alignItems: 'center', justifyContent: 'center' },
  scoreNum: { color: colors.text, fontSize: 18, fontWeight: '700' },
  scoreLabel: { color: colors.textMuted, fontSize: 10 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.xl,
    maxHeight: '82%',
    borderTopWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  modalTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  modalClose: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  reportRange: { color: colors.textMuted, fontSize: 12, marginBottom: spacing.md },
  reportStats: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg },
  statBox: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    alignItems: 'center',
  },
  statValue: { color: colors.primary, fontSize: 20, fontWeight: '800' },
  statLabel: { color: colors.textSecondary, fontSize: 11, marginTop: 4 },
  reportSummary: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 22,
    marginBottom: spacing.md,
  },
  reportSubHead: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  reportBullet: {
    color: colors.text,
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 4,
  },
  nextActionBox: {
    marginTop: spacing.md,
    backgroundColor: colors.primarySoft,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  nextActionLabel: { color: colors.primary, fontSize: 11, fontWeight: '800' },
  nextActionText: { color: colors.text, fontSize: 14, marginTop: 4, lineHeight: 20 },
});
