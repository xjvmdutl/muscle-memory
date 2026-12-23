import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import { useApp } from '../store/AppContext';
import { Button, PersonaAvatar, ProgressBar, Toggle } from './ui/Primitives';
import { Icon } from './ui/Icons';
import { computeWeeklySnapshot, getWeekAnchorDate } from '../utils/weeklyReport';
import { calculateGoalPlan } from '../utils/nutrition';
import {
  COACHING_INTENSITIES,
  evaluateWeeklyCheckIn,
  ORDERED_INTENSITIES,
} from '../utils/weeklyPlan';
import { CoachingIntensity } from '../types';
import { generateWeeklyReportWithAI } from '../services/ai/client';
import { formatDateKey } from '../utils/date';

interface WeeklyReportModalProps {
  visible: boolean;
  initialWeekOffset?: number;
  onClose: () => void;
}

const MAX_BACK_WEEKS = -11;

/**
 * Instagram Insights-inspired weekly report bottom sheet with real-PT weekly check-in:
 * checks weight change & plan adherence each week and automatically tightens or adjusts
 * next week's calorie & workout targets.
 */
export const WeeklyReportModal: React.FC<WeeklyReportModalProps> = ({
  visible,
  initialWeekOffset = 0,
  onClose,
}) => {
  const {
    state,
    aiConfig,
    activePersona,
    updateProfile,
    addWeeklyReport,
    applyWeeklyCheckIn,
  } = useApp();
  const [weekOffset, setWeekOffset] = useState(initialWeekOffset);
  const [weightInput, setWeightInput] = useState(String(state.profile.weightKg));
  const [intensity, setIntensity] = useState<CoachingIntensity>(
    state.profile.coachingIntensity ?? 'standard'
  );
  const [addExtraDay, setAddExtraDay] = useState(true);
  const [appliedBanner, setAppliedBanner] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setWeightInput(String(state.profile.weightKg));
      setIntensity(state.profile.coachingIntensity ?? 'standard');
      setAppliedBanner(null);
    }
  }, [visible, state.profile.weightKg, state.profile.coachingIntensity]);

  const todayKey = formatDateKey();
  const snapshot = useMemo(
    () => computeWeeklySnapshot(state, weekOffset, todayKey),
    [state, weekOffset, todayKey]
  );

  const goalPlan = useMemo(
    () => calculateGoalPlan(state.profile, todayKey),
    [state.profile, todayKey]
  );

  const parsedWeight = Number(weightInput);
  const validWeight = Number.isFinite(parsedWeight) && parsedWeight >= 35 && parsedWeight <= 220;

  const checkInPreview = useMemo(() => {
    if (!validWeight) return null;
    return evaluateWeeklyCheckIn({
      state,
      newWeightKg: parsedWeight,
      weekOffset,
      todayKey,
      intensityOverride: intensity,
    });
  }, [state, parsedWeight, validWeight, weekOffset, todayKey, intensity]);

  const savedReport = useMemo(
    () => state.weeklyReports.find((r) => r.weekStart === snapshot.weekStart) ?? null,
    [state.weeklyReports, snapshot.weekStart]
  );

  const handleApplyCheckIn = () => {
    if (!checkInPreview) return;
    applyWeeklyCheckIn(checkInPreview, addExtraDay);
    const deltaText =
      checkInPreview.recommendedCalorieDelta === 0
        ? '칼로리 유지'
        : `${checkInPreview.recommendedCalorieDelta > 0 ? '+' : ''}${checkInPreview.recommendedCalorieDelta}kcal 보정`;
    setAppliedBanner(
      `${checkInPreview.newWeightKg}kg 기록 완료 · 하루 ${checkInPreview.nextTargets.calories}kcal (${deltaText}) 적용됨`
    );
  };

  const handleGenerate = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const anchorDateKey = getWeekAnchorDate(weekOffset, todayKey);
      const report = await generateWeeklyReportWithAI({
        config: aiConfig,
        state,
        persona: activePersona,
        anchorDateKey,
      });
      addWeeklyReport(report);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : '주간 리포트를 생성하지 못했습니다.'
      );
    } finally {
      setLoading(false);
    }
  };

  const recentWeights = (state.weightLogs ?? []).slice(0, 6);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <Text style={styles.title}>주간 리포트</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Icon name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          {/* Week Switcher */}
          <View style={styles.weekBar}>
            <Pressable
              onPress={() => {
                setWeekOffset((w) => Math.max(MAX_BACK_WEEKS, w - 1));
                setAppliedBanner(null);
              }}
              disabled={weekOffset <= MAX_BACK_WEEKS}
              style={[styles.weekNavBtn, weekOffset <= MAX_BACK_WEEKS && { opacity: 0.3 }]}
              hitSlop={8}
            >
              <Icon name="chevronLeft" size={18} color={colors.white} />
            </Pressable>
            <View style={{ alignItems: 'center' }}>
              <Text style={styles.weekTitle}>{snapshot.titleLabel}</Text>
              <Text style={styles.weekRange}>{snapshot.rangeLabel}</Text>
            </View>
            <Pressable
              onPress={() => {
                setWeekOffset((w) => Math.min(0, w + 1));
                setAppliedBanner(null);
              }}
              disabled={weekOffset >= 0}
              style={[styles.weekNavBtn, weekOffset >= 0 && { opacity: 0.3 }]}
              hitSlop={8}
            >
              <Icon name="chevronRight" size={18} color={colors.white} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollBody}
          >
            {/* Active Goal Plan Strip */}
            {goalPlan ? (
              <View style={styles.planStrip}>
                <View style={styles.planStripTop}>
                  <Text style={styles.planStripTitle}>
                    목표 {goalPlan.targetWeightKg}kg · D-{goalPlan.daysLeft}
                  </Text>
                  <Text style={styles.planStripPace}>
                    주당 {goalPlan.plannedWeeklyKg > 0 ? '+' : ''}
                    {goalPlan.plannedWeeklyKg}kg
                  </Text>
                </View>
                <ProgressBar
                  value={goalPlan.progressPct}
                  max={100}
                  color={colors.primary}
                />
              </View>
            ) : null}

            {/* 3-Column Insights Stats */}
            <View style={styles.statsRow}>
              <View style={styles.statCol}>
                <Text style={styles.statVal}>{snapshot.workoutRate}%</Text>
                <Text style={styles.statSub}>
                  운동 {snapshot.workoutCompleted}/{snapshot.workoutTarget}회
                </Text>
              </View>
              <View style={styles.statCol}>
                <Text style={styles.statVal}>{snapshot.avgProtein}g</Text>
                <Text style={styles.statSub}>일평균 단백질</Text>
              </View>
              <View style={styles.statCol}>
                <Text style={styles.statVal}>
                  {snapshot.avgFormScore !== null ? `${snapshot.avgFormScore}` : '-'}
                </Text>
                <Text style={styles.statSub}>
                  자세 {snapshot.formCount > 0 ? `${snapshot.formCount}건` : '미측정'}
                </Text>
              </View>
            </View>

            {/* Calorie & Protein Progress */}
            <View style={styles.progressSection}>
              <View style={styles.progressRow}>
                <View style={styles.progressHead}>
                  <Text style={styles.progressLabel}>일평균 칼로리</Text>
                  <Text style={styles.progressNums}>
                    {snapshot.avgCalories} / {snapshot.targetCalories} kcal
                  </Text>
                </View>
                <ProgressBar
                  value={snapshot.avgCalories}
                  max={snapshot.targetCalories}
                  color={colors.white}
                />
              </View>
              <View style={styles.progressRow}>
                <View style={styles.progressHead}>
                  <Text style={styles.progressLabel}>일평균 단백질</Text>
                  <Text style={styles.progressNums}>
                    {snapshot.avgProtein}g / {snapshot.targetProtein}g
                  </Text>
                </View>
                <ProgressBar
                  value={snapshot.avgProtein}
                  max={snapshot.targetProtein}
                  color={colors.primary}
                />
              </View>
            </View>

            {/* Mon–Sun Daily Activity Bars */}
            <View style={styles.chartCard}>
              <View style={styles.chartHeader}>
                <Text style={styles.chartTitle}>요일별 활동</Text>
                <Text style={styles.chartLegend}>파란 점 · 운동 완료</Text>
              </View>
              <View style={styles.barRow}>
                {snapshot.days.map((d) => {
                  const pct =
                    snapshot.targetProtein > 0
                      ? Math.min(100, Math.round((d.protein / snapshot.targetProtein) * 100))
                      : 0;
                  const barHeight = Math.max(
                    d.workedOut || d.mealCount > 0 ? 12 : 4,
                    Math.round((pct / 100) * 56)
                  );
                  return (
                    <View key={d.date} style={styles.barCol}>
                      <View style={styles.barTrack}>
                        <View
                          style={[
                            styles.barFill,
                            {
                              height: d.isFuture ? 4 : barHeight,
                              backgroundColor: d.workedOut
                                ? colors.primary
                                : d.mealCount > 0
                                  ? colors.textSecondary
                                  : colors.surfaceMuted,
                              opacity: d.isFuture ? 0.35 : 1,
                            },
                          ]}
                        />
                      </View>
                      <View
                        style={[
                          styles.workoutDot,
                          !d.workedOut && { backgroundColor: 'transparent' },
                        ]}
                      />
                      <Text
                        style={[
                          styles.barDay,
                          d.isToday && { color: colors.white, fontWeight: '700' },
                        ]}
                      >
                        {d.dayLabel}
                      </Text>
                    </View>
                  );
                })}
              </View>
            </View>

            {/* Real-PT Weekly Check-In & Auto Target Adjustment */}
            <View style={styles.checkInCard}>
              <View style={styles.checkInHead}>
                <Text style={styles.checkInTitle}>주간 체중 체크 & 목표 자동 조정</Text>
                {checkInPreview ? (
                  <Text
                    style={[
                      styles.adherenceTag,
                      checkInPreview.verdict === 'push_harder' && {
                        color: colors.danger,
                      },
                    ]}
                  >
                    준수율 {checkInPreview.adherenceRate}%
                  </Text>
                ) : null}
              </View>

              <View style={styles.intensityRow}>
                {ORDERED_INTENSITIES.map((id) => {
                  const cfg = COACHING_INTENSITIES[id];
                  const active = intensity === id;
                  return (
                    <Pressable
                      key={id}
                      onPress={() => {
                        setIntensity(id);
                        updateProfile({ coachingIntensity: id });
                        setAppliedBanner(null);
                      }}
                      style={[
                        styles.intensityBtn,
                        active && styles.intensityBtnActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.intensityBtnText,
                          active && styles.intensityBtnTextActive,
                        ]}
                      >
                        {cfg.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.weightInputRow}>
                <Text style={styles.weightPrompt}>현재 체중 (kg)</Text>
                <TextInput
                  value={weightInput}
                  onChangeText={(v) => {
                    setWeightInput(v);
                    setAppliedBanner(null);
                  }}
                  keyboardType="decimal-pad"
                  placeholder="72.0"
                  placeholderTextColor={colors.textMuted}
                  style={styles.weightInput}
                />
              </View>

              {checkInPreview ? (
                <View style={styles.previewBox}>
                  <View style={styles.previewDeltaRow}>
                    <Text style={styles.previewMeta}>
                      체중 변화{' '}
                      <Text style={styles.previewStrong}>
                        {checkInPreview.weightChangeKg > 0 ? '+' : ''}
                        {checkInPreview.weightChangeKg}kg
                      </Text>
                    </Text>
                    <Text style={styles.previewMeta}>
                      다음 목표{' '}
                      <Text
                        style={[
                          styles.previewStrong,
                          checkInPreview.recommendedCalorieDelta < 0 && {
                            color: colors.danger,
                          },
                          checkInPreview.recommendedCalorieDelta > 0 && {
                            color: colors.primary,
                          },
                        ]}
                      >
                        {checkInPreview.nextTargets.calories}kcal
                        {checkInPreview.recommendedCalorieDelta !== 0
                          ? ` (${checkInPreview.recommendedCalorieDelta > 0 ? '+' : ''}${checkInPreview.recommendedCalorieDelta})`
                          : ''}
                      </Text>
                    </Text>
                  </View>

                  <Text style={styles.previewReason}>{checkInPreview.reason}</Text>

                  {checkInPreview.recommendedExtraSessions > 0 &&
                  state.schedule.weeklyTargetCount < 6 ? (
                    <View style={styles.extraRow}>
                      <Text style={styles.extraText}>
                        보충 운동 +{checkInPreview.recommendedExtraSessions}회 (주{' '}
                        {Math.min(
                          6,
                          state.schedule.weeklyTargetCount +
                            checkInPreview.recommendedExtraSessions
                        )}
                        회)로 올리기
                      </Text>
                      <Toggle value={addExtraDay} onValueChange={setAddExtraDay} />
                    </View>
                  ) : null}

                  <Button
                    title="체중 기록 & 목표에 바로 적용"
                    size="sm"
                    onPress={handleApplyCheckIn}
                  />
                </View>
              ) : null}

              {appliedBanner ? (
                <Text style={styles.appliedText}>{appliedBanner}</Text>
              ) : null}

              {recentWeights.length > 0 ? (
                <View style={styles.weightHistory}>
                  {recentWeights.map((w) => (
                    <View key={w.id} style={styles.weightHistRow}>
                      <Text style={styles.weightHistDate}>{w.date.slice(5)}</Text>
                      <Text style={styles.weightHistVal}>{w.weightKg}kg</Text>
                      <Text style={styles.weightHistNote} numberOfLines={1}>
                        준수율 {w.adherenceRate ?? '-'}%
                        {w.calorieDeltaApplied
                          ? ` · ${w.calorieDeltaApplied > 0 ? '+' : ''}${w.calorieDeltaApplied}kcal`
                          : ''}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>

            {/* AI Trainer Weekly Coaching */}
            <View style={styles.aiSection}>
              <View style={styles.aiHeader}>
                <View style={styles.aiAuthorRow}>
                  <PersonaAvatar persona={activePersona} size={28} />
                  <Text style={styles.aiAuthor}>{activePersona.name} 주간 총평</Text>
                </View>
                {savedReport ? (
                  <Pressable onPress={handleGenerate} disabled={loading} hitSlop={8}>
                    <Icon name="refresh" size={16} color={colors.textSecondary} />
                  </Pressable>
                ) : null}
              </View>

              {savedReport ? (
                <View style={styles.reportBody}>
                  <Text style={styles.reportSummary}>{savedReport.summary}</Text>

                  <View style={styles.highlightsWrap}>
                    {savedReport.highlights.map((h, i) => (
                      <Text key={i} style={styles.highlightItem}>
                        · {h}
                      </Text>
                    ))}
                  </View>

                  <View style={styles.nextActionBox}>
                    <Text style={styles.nextActionLabel}>다음 주 목표</Text>
                    <Text style={styles.nextActionText}>
                      {savedReport.nextWeekAction}
                    </Text>
                  </View>
                </View>
              ) : (
                <View style={styles.emptyAiBox}>
                  <Text style={styles.emptyAiText}>
                    이 주의 운동·식단·자세 기록을 바탕으로 트레이너 코멘트를 받아보세요.
                  </Text>
                  <Button
                    title="AI 주간 리포트 생성"
                    size="sm"
                    variant="secondary"
                    loading={loading}
                    onPress={handleGenerate}
                  />
                </View>
              )}

              {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
            </View>

            {/* Quick jump to past weeks */}
            {state.weeklyReports.length > 0 ? (
              <View style={styles.savedList}>
                <Text style={styles.savedTitle}>저장된 리포트</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.savedChips}
                >
                  {state.weeklyReports.map((r) => {
                    const active = r.weekStart === snapshot.weekStart;
                    const diffDays = Math.round(
                      (new Date(r.weekStart).getTime() -
                        new Date(
                          computeWeeklySnapshot(state, 0, todayKey).weekStart
                        ).getTime()) /
                        (7 * 24 * 3600 * 1000)
                    );
                    const offset = Math.min(0, Math.max(MAX_BACK_WEEKS, diffDays));
                    return (
                      <Pressable
                        key={r.id}
                        onPress={() => setWeekOffset(offset)}
                        style={[styles.savedChip, active && styles.savedChipActive]}
                      >
                        <Text
                          style={[
                            styles.savedChipText,
                            active && styles.savedChipTextActive,
                          ]}
                        >
                          {r.weekStart.slice(5)} ~ {r.weekEnd.slice(5)} ({r.workoutRate}%)
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.78)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surfaceSheet,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
    maxHeight: '90%',
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.surfaceMuted,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  title: { color: colors.white, fontSize: 17, fontWeight: '700' },
  weekBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  weekNavBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  weekTitle: { color: colors.white, fontSize: 15, fontWeight: '700' },
  weekRange: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  scrollBody: { paddingTop: spacing.md, gap: spacing.lg, paddingBottom: 16 },
  planStrip: { gap: 6 },
  planStripTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  planStripTitle: { color: colors.white, fontSize: 13, fontWeight: '700' },
  planStripPace: { color: colors.primary, fontSize: 12, fontWeight: '600' },
  statsRow: {
    flexDirection: 'row',
    paddingBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  statCol: { flex: 1, alignItems: 'center' },
  statVal: { color: colors.white, fontSize: 21, fontWeight: '700', letterSpacing: -0.4 },
  statSub: { color: colors.textMuted, fontSize: 11, marginTop: 3 },
  progressSection: { gap: 12 },
  progressRow: { gap: 6 },
  progressHead: { flexDirection: 'row', justifyContent: 'space-between' },
  progressLabel: { color: colors.textSecondary, fontSize: 12 },
  progressNums: { color: colors.textMuted, fontSize: 12 },
  chartCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 12,
  },
  chartHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  chartTitle: { color: colors.white, fontSize: 13, fontWeight: '600' },
  chartLegend: { color: colors.textMuted, fontSize: 11 },
  barRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  barCol: { flex: 1, alignItems: 'center', gap: 5 },
  barTrack: { height: 58, justifyContent: 'flex-end', alignItems: 'center' },
  barFill: { width: 12, borderRadius: 6 },
  workoutDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: colors.primary },
  barDay: { color: colors.textMuted, fontSize: 11 },
  checkInCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 10,
  },
  checkInHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  checkInTitle: { color: colors.white, fontSize: 14, fontWeight: '700' },
  adherenceTag: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  intensityRow: { flexDirection: 'row', gap: 6 },
  intensityBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: radii.full,
    alignItems: 'center',
    backgroundColor: colors.bg,
  },
  intensityBtnActive: { backgroundColor: colors.white },
  intensityBtnText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  intensityBtnTextActive: { color: colors.black, fontWeight: '700' },
  weightInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  weightPrompt: { color: colors.textSecondary, fontSize: 13 },
  weightInput: {
    width: 96,
    backgroundColor: colors.bg,
    borderRadius: radii.sm,
    color: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  previewBox: {
    gap: 10,
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
  },
  previewDeltaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewMeta: { color: colors.textMuted, fontSize: 12 },
  previewStrong: { color: colors.white, fontWeight: '700' },
  previewReason: { color: colors.text, fontSize: 13, lineHeight: 19 },
  extraRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  extraText: { color: colors.textSecondary, fontSize: 12, flex: 1 },
  appliedText: { color: colors.success, fontSize: 12, fontWeight: '600' },
  weightHistory: {
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
    gap: 6,
  },
  weightHistRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  weightHistDate: { color: colors.textMuted, fontSize: 11, width: 38 },
  weightHistVal: { color: colors.white, fontSize: 12, fontWeight: '700', width: 48 },
  weightHistNote: { color: colors.textSecondary, fontSize: 11, flex: 1 },
  aiSection: { gap: 10 },
  aiHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  aiAuthorRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  aiAuthor: { color: colors.white, fontSize: 14, fontWeight: '700' },
  reportBody: { gap: 10 },
  reportSummary: { color: colors.text, fontSize: 14, lineHeight: 21 },
  highlightsWrap: { gap: 4 },
  highlightItem: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  nextActionBox: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 4,
  },
  nextActionLabel: { color: colors.primary, fontSize: 11, fontWeight: '700' },
  nextActionText: { color: colors.white, fontSize: 13, lineHeight: 19 },
  emptyAiBox: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 10,
  },
  emptyAiText: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  errorText: { color: colors.danger, fontSize: 12 },
  savedList: { gap: 8 },
  savedTitle: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  savedChips: { gap: 6 },
  savedChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
  },
  savedChipActive: { backgroundColor: colors.white },
  savedChipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '500' },
  savedChipTextActive: { color: colors.black, fontWeight: '700' },
});
