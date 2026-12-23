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
import { Icon, StoryRing } from '../components/ui/Icons';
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
    allPersonas,
    selectPersona,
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
          '오늘은 계획된 휴식일입니다. 충분한 단백질과 수면으로 회복을 챙겨주세요.'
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
      {/* Instagram-style Top App Bar */}
      <View style={styles.topBar}>
        <View>
          <Text style={styles.wordmark}>MuscleMemory</Text>
          <Text style={styles.dateText}>{formatKoreanDate(todayKey)}</Text>
        </View>
        <View style={styles.topActions}>
          <Pressable
            style={styles.statusBtn}
            onPress={() => onNavigate('settings')}
            hitSlop={6}
          >
            <View
              style={[
                styles.statusDot,
                { backgroundColor: aiConnected ? colors.success : colors.warning },
              ]}
            />
            <Text style={styles.statusLabel}>
              {aiConnected ? aiConfig.provider.toUpperCase() : '체험'}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => onNavigate('chat')}
            hitSlop={8}
            style={styles.iconAction}
          >
            <Icon name="send" size={21} color={colors.white} />
          </Pressable>
        </View>
      </View>

      {/* Instagram Story Tray — Tap any Trainer to Switch */}
      <View style={styles.storyTray}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.storyScroll}
        >
          {allPersonas.map((p) => {
            const active = p.id === activePersona.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => selectPersona(p.id)}
                style={styles.storyItem}
              >
                <StoryRing size={56} active={active}>
                  <TrainerCharacterArt
                    persona={p}
                    size={54}
                    mood={active ? trainerMood : 'hype'}
                  />
                </StoryRing>
                <Text
                  style={[styles.storyName, active && styles.storyNameActive]}
                  numberOfLines={1}
                >
                  {p.name}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {!aiConnected ? (
        <Pressable style={styles.banner} onPress={() => onNavigate('settings')}>
          <Text style={styles.bannerText}>무료 AI 키를 연결하면 실시간 코칭이 시작돼요</Text>
          <Text style={styles.bannerLink}>연결</Text>
        </Pressable>
      ) : null}

      {/* Feed Post 1: Active Trainer Note */}
      <Card>
        <View style={styles.postHeader}>
          <TrainerCharacterArt persona={activePersona} size={34} mood={trainerMood} />
          <View style={{ flex: 1 }}>
            <Text style={styles.postAuthor}>{activePersona.name}</Text>
            <Text style={styles.postSub} numberOfLines={1}>
              {activePersona.title}
            </Text>
          </View>
          <Pressable
            onPress={handleRefreshCheer}
            disabled={cheerLoading}
            hitSlop={8}
            style={styles.subtleIconBtn}
          >
            <Icon name="refresh" size={18} color={colors.textSecondary} />
          </Pressable>
        </View>

        <Text style={styles.postBody}>{cheerText}</Text>
        {cheerError ? <Text style={styles.errorText}>{cheerError}</Text> : null}

        <View style={styles.postActions}>
          <Button
            title="대화하기"
            size="sm"
            onPress={() => onNavigate('chat')}
            style={{ flex: 1 }}
          />
          <Button
            title="한 마디 더"
            variant="secondary"
            size="sm"
            loading={cheerLoading}
            onPress={handleRefreshCheer}
            style={{ flex: 1 }}
          />
        </View>
      </Card>

      {/* Feed Post 2: Today's Workout */}
      <Card>
        <SectionHeader
          title="오늘 운동"
          subtitle={`이번 주 ${weekCompletedCount} / ${state.schedule.weeklyTargetCount}회`}
          right={
            <Pressable onPress={() => onNavigate('schedule')} hitSlop={6}>
              <Text style={styles.linkText}>일정</Text>
            </Pressable>
          }
        />

        {todayPlan || todayLog ? (
          <>
            <View style={styles.workoutHero}>
              <Text style={styles.muscleTitle}>
                {todayLog?.completed ? '완료 · ' : ''}
                {todayLog?.muscleGroup ?? todayPlan?.muscleGroup}
              </Text>
              <View style={styles.exerciseChips}>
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
                      style={styles.exerciseChip}
                    >
                      <Icon name="play" size={10} color={colors.textSecondary} />
                      <Text style={styles.exerciseChipText}>
                        {ex.name.split('(')[0].trim()}
                      </Text>
                    </Pressable>
                  );
                })}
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

      {/* Feed Post 3: Today's Nutrition */}
      <Card>
        <SectionHeader
          title="오늘 식단"
          subtitle={`${todayMeals.length}끼 기록`}
          right={
            <Pressable onPress={() => onNavigate('meals')} hitSlop={6}>
              <Text style={styles.linkText}>기록</Text>
            </Pressable>
          }
        />

        <View style={styles.macroGrid}>
          <View style={styles.macroItem}>
            <View style={styles.macroTopRow}>
              <Text style={styles.macroLabel}>칼로리</Text>
              <Text style={styles.macroTarget}>{macroTargets.calories} kcal</Text>
            </View>
            <Text style={styles.macroValue}>{consumed.calories}</Text>
            <ProgressBar
              value={consumed.calories}
              max={macroTargets.calories}
              color={colors.white}
            />
          </View>
          <View style={styles.macroItem}>
            <View style={styles.macroTopRow}>
              <Text style={styles.macroLabel}>단백질</Text>
              <Text style={styles.macroTarget}>{macroTargets.protein}g</Text>
            </View>
            <Text style={styles.macroValue}>{consumed.protein}g</Text>
            <ProgressBar
              value={consumed.protein}
              max={macroTargets.protein}
              color={colors.primary}
            />
          </View>
        </View>

        <View style={styles.mealTipRow}>
          <Text style={styles.mealTipHead}>
            {proactiveMeal.scheduledTimeText} {proactiveMeal.slotLabel}
          </Text>
          <Text style={styles.mealTipText}>{proactiveMeal.concreteMenu}</Text>
        </View>
      </Card>

      {/* Feed Post 4: Latest Form Check */}
      <Card>
        <SectionHeader
          title="자세 분석"
          right={
            <Pressable onPress={() => onNavigate('form')} hitSlop={6}>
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
          <Pressable style={styles.emptyFormRow} onPress={() => onNavigate('form')}>
            <Icon name="video" size={18} color={colors.textSecondary} />
            <Text style={styles.emptyFormText}>운동 영상을 올려 자세와 호흡을 체크해보세요</Text>
            <Icon name="chevronRight" size={16} color={colors.textMuted} />
          </Pressable>
        )}
      </Card>

      {/* Feed Post 5: 12-Week Activity Grid */}
      <Card style={{ borderBottomWidth: 0 }}>
        <SectionHeader
          title="활동 기록"
          subtitle="최근 12주"
          right={
            <Pressable
              onPress={handleGenerateWeeklyReport}
              disabled={reportLoading}
              hitSlop={6}
            >
              <Text style={styles.linkText}>
                {reportLoading ? '생성 중...' : '주간 성적표'}
              </Text>
            </Pressable>
          }
        />
        <MuscleGrass
          workoutLogs={state.workoutLogs}
          meals={state.meals}
          formAnalyses={state.formAnalyses}
        />
      </Card>

      {/* Weekly Report Bottom Sheet */}
      <Modal
        visible={reportModalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setReportModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.sheetHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {activePersona.name}의 주간 성적표
              </Text>
              <Pressable onPress={() => setReportModalOpen(false)} hitSlop={8}>
                <Icon name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            {activeReport ? (
              <ScrollView showsVerticalScrollIndicator={false}>
                <Text style={styles.reportRange}>
                  {activeReport.weekStart} ~ {activeReport.weekEnd}
                  {activeReport.isDemo ? ' · DEMO' : ''}
                </Text>

                <View style={styles.reportStats}>
                  <View style={styles.statBox}>
                    <Text style={styles.statValue}>{activeReport.workoutRate}%</Text>
                    <Text style={styles.statLabel}>운동 달성</Text>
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
                    · {h}
                  </Text>
                ))}

                <View style={styles.nextActionBox}>
                  <Text style={styles.nextActionLabel}>다음 주 목표</Text>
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
  content: { paddingBottom: 32 },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  wordmark: {
    color: colors.white,
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.7,
  },
  dateText: {
    color: colors.textMuted,
    fontSize: 12,
    marginTop: 1,
  },
  topActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  statusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusLabel: { color: colors.textSecondary, fontSize: 11, fontWeight: '600' },
  iconAction: { padding: 2 },
  storyTray: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
    paddingVertical: spacing.md,
  },
  storyScroll: {
    paddingHorizontal: spacing.lg,
    gap: 14,
  },
  storyItem: {
    alignItems: 'center',
    width: 66,
    gap: 5,
  },
  storyName: {
    color: colors.textSecondary,
    fontSize: 11,
    fontWeight: '500',
  },
  storyNameActive: {
    color: colors.white,
    fontWeight: '600',
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingVertical: 11,
    backgroundColor: colors.surfaceSheet,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  bannerText: { flex: 1, color: colors.textSecondary, fontSize: 12 },
  bannerLink: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: spacing.md,
  },
  postAuthor: { color: colors.white, fontSize: 14, fontWeight: '700' },
  postSub: { color: colors.textMuted, fontSize: 12, marginTop: 1 },
  subtleIconBtn: { padding: 4 },
  postBody: { color: colors.text, fontSize: 15, lineHeight: 22 },
  errorText: { color: colors.warning, fontSize: 12, marginTop: 6, lineHeight: 17 },
  postActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  linkText: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  workoutHero: { marginBottom: spacing.md },
  muscleTitle: {
    color: colors.white,
    fontSize: 19,
    fontWeight: '700',
    letterSpacing: -0.4,
  },
  exerciseChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
  },
  exerciseChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.full,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  exerciseChipText: { color: colors.text, fontSize: 12, fontWeight: '500' },
  rowButtons: { flexDirection: 'row', gap: spacing.sm },
  restBox: { paddingVertical: 4 },
  restTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  restDesc: { color: colors.textMuted, fontSize: 13, marginTop: 4 },
  macroGrid: { flexDirection: 'row', gap: spacing.lg },
  macroItem: { flex: 1, gap: 6 },
  macroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  macroLabel: { color: colors.textSecondary, fontSize: 12 },
  macroValue: { color: colors.white, fontSize: 22, fontWeight: '700', letterSpacing: -0.5 },
  macroTarget: { color: colors.textMuted, fontSize: 11 },
  mealTipRow: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
  },
  mealTipHead: { color: colors.textMuted, fontSize: 11, fontWeight: '600' },
  mealTipText: { color: colors.text, fontSize: 13, marginTop: 3, lineHeight: 19 },
  formSnapshot: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  formExercise: { color: colors.white, fontSize: 15, fontWeight: '600' },
  formGuide: { color: colors.textSecondary, fontSize: 12, marginTop: 3, lineHeight: 18 },
  scoreBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreNum: { color: colors.white, fontSize: 17, fontWeight: '700' },
  scoreLabel: { color: colors.textMuted, fontSize: 9 },
  emptyFormRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 13,
  },
  emptyFormText: { flex: 1, color: colors.textSecondary, fontSize: 13 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    backgroundColor: colors.surfaceSheet,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xxl,
    maxHeight: '82%',
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.surfaceMuted,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  modalTitle: { color: colors.white, fontSize: 16, fontWeight: '700' },
  reportRange: { color: colors.textMuted, fontSize: 12, marginBottom: spacing.md },
  reportStats: {
    flexDirection: 'row',
    paddingVertical: spacing.md,
    marginBottom: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  statBox: { flex: 1, alignItems: 'center' },
  statValue: { color: colors.white, fontSize: 20, fontWeight: '700' },
  statLabel: { color: colors.textMuted, fontSize: 11, marginTop: 3 },
  reportSummary: {
    color: colors.text,
    fontSize: 14,
    lineHeight: 21,
    marginBottom: spacing.md,
  },
  reportSubHead: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '600',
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
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  nextActionLabel: { color: colors.primary, fontSize: 11, fontWeight: '700' },
  nextActionText: { color: colors.text, fontSize: 13, marginTop: 4, lineHeight: 20 },
});
