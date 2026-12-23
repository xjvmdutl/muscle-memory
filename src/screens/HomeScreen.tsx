import React, { useEffect, useMemo, useState } from 'react';
import {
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
import { WeeklyReportModal } from '../components/WeeklyReportModal';
import { TrainerCharacterArt, TrainerMood } from '../components/TrainerCharacterArt';
import { ExerciseVideoGuide, findExerciseVideo } from '../data/exerciseVideos';
import {
  formatDateKey,
  formatKoreanDate,
  getDayOfWeek,
} from '../utils/date';
import { calculateGoalPlan, calculateMacroTargets, sumMacros } from '../utils/nutrition';
import { buildProactiveMealRecommendation } from '../utils/mealPattern';
import { computeWeeklySnapshot } from '../utils/weeklyReport';
import {
  generateDailyCheerWithAI,
  isAIConfigured,
} from '../services/ai/client';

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
  } = useApp();

  const todayKey = formatDateKey();
  const todayDow = getDayOfWeek(todayKey);
  const todayPlan = state.schedule.plansByDay[todayDow];
  const todayLog = state.workoutLogs.find((l) => l.date === todayKey);

  const [cheerText, setCheerText] = useState<string>(activePersona.catchphrase);
  const [cheerError, setCheerError] = useState<string | null>(null);
  const [cheerLoading, setCheerLoading] = useState(false);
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
  const goalPlan = useMemo(
    () => calculateGoalPlan(state.profile, todayKey),
    [state.profile, todayKey]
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

  const thisWeek = useMemo(
    () => computeWeeklySnapshot(state, 0, todayKey),
    [state, todayKey]
  );
  const thisWeekSavedReport = useMemo(
    () => state.weeklyReports.find((r) => r.weekStart === thisWeek.weekStart) ?? null,
    [state.weeklyReports, thisWeek.weekStart]
  );
  const weekCompletedCount = thisWeek.workoutCompleted;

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

      {/* Feed Post 4: Live Weekly Report Preview */}
      <Card>
        <SectionHeader
          title="주간 리포트"
          subtitle={
            goalPlan
              ? `${thisWeek.titleLabel} · 목표 ${goalPlan.targetWeightKg}kg (D-${goalPlan.daysLeft})`
              : `${thisWeek.titleLabel} · ${thisWeek.rangeLabel}`
          }
          right={
            <Pressable onPress={() => setReportModalOpen(true)} hitSlop={6}>
              <Text style={styles.linkText}>체크인</Text>
            </Pressable>
          }
        />

        {state.profile.weeklyPushNote ? (
          <Pressable
            onPress={() => setReportModalOpen(true)}
            style={styles.pushNoticeRow}
          >
            <Text style={styles.pushNoticeText} numberOfLines={2}>
              {state.profile.weeklyPushNote}
            </Text>
          </Pressable>
        ) : null}

        <View style={styles.weeklyStats}>
          <View style={styles.weeklyStatItem}>
            <Text style={styles.weeklyStatVal}>{thisWeek.workoutRate}%</Text>
            <Text style={styles.weeklyStatLbl}>
              운동 {thisWeek.workoutCompleted}/{thisWeek.workoutTarget}회
            </Text>
          </View>
          <View style={styles.weeklyStatItem}>
            <Text style={styles.weeklyStatVal}>{thisWeek.avgProtein}g</Text>
            <Text style={styles.weeklyStatLbl}>일평균 단백질</Text>
          </View>
          <View style={styles.weeklyStatItem}>
            <Text style={styles.weeklyStatVal}>
              {thisWeek.avgFormScore !== null ? thisWeek.avgFormScore : '-'}
            </Text>
            <Text style={styles.weeklyStatLbl}>자세 점수</Text>
          </View>
        </View>

        <View style={styles.weeklyDayStrip}>
          {thisWeek.days.map((d) => (
            <View key={d.date} style={styles.weeklyDayCol}>
              <View
                style={[
                  styles.weeklyDayDot,
                  d.workedOut && styles.weeklyDayDotActive,
                  !d.workedOut && d.mealCount > 0 && styles.weeklyDayDotMeal,
                ]}
              >
                {d.workedOut ? (
                  <Icon name="check" size={11} color={colors.white} strokeWidth={2.5} />
                ) : null}
              </View>
              <Text
                style={[
                  styles.weeklyDayText,
                  d.isToday && { color: colors.white, fontWeight: '700' },
                ]}
              >
                {d.dayLabel}
              </Text>
            </View>
          ))}
        </View>

        {thisWeekSavedReport ? (
          <Pressable
            onPress={() => setReportModalOpen(true)}
            style={styles.weeklySummaryRow}
          >
            <Text style={styles.weeklySummaryText} numberOfLines={2}>
              {thisWeekSavedReport.summary}
            </Text>
            <Icon name="chevronRight" size={16} color={colors.textMuted} />
          </Pressable>
        ) : (
          <Button
            title="체중 체크 & 주간 리포트"
            variant="secondary"
            size="sm"
            onPress={() => setReportModalOpen(true)}
            style={{ marginTop: spacing.md }}
          />
        )}
      </Card>

      {/* Feed Post 5: Latest Form Check */}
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

      {/* Feed Post 6: 12-Week Activity Grid */}
      <Card style={{ borderBottomWidth: 0 }}>
        <SectionHeader
          title="활동 기록"
          subtitle="최근 12주"
          right={
            <Pressable onPress={() => setReportModalOpen(true)} hitSlop={6}>
              <Text style={styles.linkText}>주차별 비교</Text>
            </Pressable>
          }
        />
        <MuscleGrass
          workoutLogs={state.workoutLogs}
          meals={state.meals}
          formAnalyses={state.formAnalyses}
        />
      </Card>

      <WeeklyReportModal
        visible={reportModalOpen}
        onClose={() => setReportModalOpen(false)}
      />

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
  weeklyStats: {
    flexDirection: 'row',
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  weeklyStatItem: { flex: 1, alignItems: 'center' },
  weeklyStatVal: { color: colors.white, fontSize: 19, fontWeight: '700', letterSpacing: -0.4 },
  weeklyStatLbl: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  weeklyDayStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: spacing.md,
  },
  weeklyDayCol: { flex: 1, alignItems: 'center', gap: 5 },
  weeklyDayDot: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weeklyDayDotActive: { backgroundColor: colors.primary },
  weeklyDayDotMeal: { borderWidth: 1.5, borderColor: colors.textSecondary },
  weeklyDayText: { color: colors.textMuted, fontSize: 11 },
  weeklySummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: spacing.md,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
  },
  weeklySummaryText: { flex: 1, color: colors.textSecondary, fontSize: 12, lineHeight: 18 },
  pushNoticeRow: {
    backgroundColor: colors.dangerSoft,
    borderRadius: radii.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: spacing.md,
  },
  pushNoticeText: { color: colors.danger, fontSize: 12, fontWeight: '600', lineHeight: 17 },
});
