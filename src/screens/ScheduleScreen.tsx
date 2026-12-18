import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import { useApp } from '../store/AppContext';
import { Badge, Button, Card, SectionHeader } from '../components/ui/Primitives';
import { ExternalAIHandoffBar } from '../components/ExternalAIHandoffBar';
import { ExerciseVideoModal } from '../components/ExerciseVideoModal';
import { DayScheduleEditorModal } from '../components/DayScheduleEditorModal';
import {
  EXERCISE_VIDEOS,
  ExerciseVideoGuide,
  findExerciseVideo,
  MUSCLE_CATEGORIES,
  MuscleCategory,
} from '../data/exerciseVideos';
import { DayOfWeek, DayWorkoutPlan, SplitPresetId } from '../types';
import {
  DAY_LABELS_KO,
  formatDateKey,
  getCurrentWeekRange,
  getDayOfWeek,
  ORDERED_WEEK_DAYS,
} from '../utils/date';
import {
  buildPlansFromPreset,
  DAY_MUSCLE_PRESETS,
  getSuggestedDays,
  SPLIT_TEMPLATES,
  updateDayPlanInSchedule,
} from '../utils/splits';
import { pivotTodayWorkoutWithAI } from '../services/ai/client';
import { syncWorkoutReminders } from '../services/notifications/reminderService';

const CONDITION_PRESETS = [
  '어제 야근해서 피곤함',
  '어깨가 살짝 뻐근함',
  '허리가 묵직함',
  '시간이 30분밖에 없음',
];

export const ScheduleScreen: React.FC = () => {
  const {
    state,
    aiConfig,
    activePersona,
    updateSchedule,
    toggleTodayExercise,
    toggleWorkoutCompleted,
    upsertWorkoutLog,
  } = useApp();

  const { schedule } = state;
  const todayKey = formatDateKey();
  const todayDow = getDayOfWeek(todayKey);
  const todayPlan = schedule.plansByDay[todayDow];
  const todayLog = state.workoutLogs.find((l) => l.date === todayKey);

  const [conditionNote, setConditionNote] = useState('');
  const [pivoting, setPivoting] = useState(false);
  const [pivotMsg, setPivotMsg] = useState<string | null>(null);
  const [reminderStatus, setReminderStatus] = useState<string | null>(null);
  const [videoCategory, setVideoCategory] = useState<'all' | MuscleCategory>('all');
  const [editingDay, setEditingDay] = useState<DayOfWeek | null>(null);
  const [activeVideo, setActiveVideo] = useState<{
    exerciseName: string;
    breathingTip?: string;
    setsReps?: string;
    guide: ExerciseVideoGuide | null;
  } | null>(null);

  const filteredVideos = useMemo(
    () =>
      videoCategory === 'all'
        ? EXERCISE_VIDEOS
        : EXERCISE_VIDEOS.filter((v) => v.category === videoCategory),
    [videoCategory]
  );

  const weekRange = useMemo(() => getCurrentWeekRange(todayKey), [todayKey]);
  const completedDatesSet = useMemo(
    () =>
      new Set(
        state.workoutLogs.filter((l) => l.completed).map((l) => l.date)
      ),
    [state.workoutLogs]
  );

  const handleChangeWeeklyTarget = async (count: number) => {
    const activeDays = getSuggestedDays(count);
    const plansByDay = buildPlansFromPreset(schedule.preset, activeDays);
    const next = {
      ...schedule,
      weeklyTargetCount: count,
      activeDays,
      plansByDay,
    };
    updateSchedule(next);
    if (next.reminderEnabled) {
      const res = await syncWorkoutReminders(next, activePersona);
      setReminderStatus(res.message);
    }
  };

  const handleToggleDay = async (day: DayOfWeek) => {
    const exists = schedule.activeDays.includes(day);
    let next;

    if (schedule.preset === 'custom') {
      // Preserve custom per-day assignments instead of overwriting them!
      if (exists) {
        if (schedule.activeDays.length <= 1) return;
        next = updateDayPlanInSchedule(schedule, day, null);
      } else {
        const presetSlot =
          DAY_MUSCLE_PRESETS[schedule.activeDays.length % DAY_MUSCLE_PRESETS.length];
        next = updateDayPlanInSchedule(schedule, day, {
          day,
          muscleGroup: presetSlot.muscleGroup,
          exercises: presetSlot.exercises.map((ex, idx) => ({
            ...ex,
            id: `ex_${day}_${idx}`,
            completed: false,
          })),
        });
      }
    } else {
      const activeDays = exists
        ? schedule.activeDays.filter((d) => d !== day)
        : [...schedule.activeDays, day];

      if (activeDays.length === 0) return;

      const plansByDay = buildPlansFromPreset(schedule.preset, activeDays);
      next = {
        ...schedule,
        weeklyTargetCount: activeDays.length,
        activeDays,
        plansByDay,
      };
    }

    updateSchedule(next);
    if (next.reminderEnabled) {
      const res = await syncWorkoutReminders(next, activePersona);
      setReminderStatus(res.message);
    }
  };

  const handleSaveDaySchedule = async (
    day: DayOfWeek,
    nextPlan: DayWorkoutPlan | null
  ) => {
    const next = updateDayPlanInSchedule(schedule, day, nextPlan);
    updateSchedule(next);

    // If editing today's schedule and today wasn't manually pivoted/completed yet, sync today's checklist immediately
    if (day === todayDow && todayLog && !todayLog.completed && nextPlan) {
      upsertWorkoutLog({
        ...todayLog,
        muscleGroup: nextPlan.muscleGroup,
        exercises: nextPlan.exercises,
        wasPivoted: false,
      });
    }

    if (next.reminderEnabled) {
      const res = await syncWorkoutReminders(next, activePersona);
      setReminderStatus(res.message);
    }
  };

  const handleChangePreset = async (preset: SplitPresetId) => {
    const plansByDay = buildPlansFromPreset(preset, schedule.activeDays);
    const next = {
      ...schedule,
      preset,
      plansByDay,
    };
    updateSchedule(next);
    if (next.reminderEnabled) {
      const res = await syncWorkoutReminders(next, activePersona);
      setReminderStatus(res.message);
    }
  };

  const handleToggleReminder = async (enabled: boolean) => {
    const next = { ...schedule, reminderEnabled: enabled };
    updateSchedule(next);
    const res = await syncWorkoutReminders(next, activePersona);
    setReminderStatus(res.message);
  };

  const handlePivotWorkout = async () => {
    const note = conditionNote.trim();
    if (!note) return;

    setPivoting(true);
    setPivotMsg(null);
    try {
      const baseMuscle =
        todayLog?.muscleGroup ?? todayPlan?.muscleGroup ?? '전신 컨디셔닝';
      const pivoted = await pivotTodayWorkoutWithAI({
        config: aiConfig,
        state,
        persona: activePersona,
        todayMuscleGroup: baseMuscle,
        conditionNote: note,
      });

      upsertWorkoutLog({
        id: todayLog?.id ?? `wlog_${todayKey}`,
        date: todayKey,
        muscleGroup: pivoted.muscleGroup,
        exercises: pivoted.exercises,
        completed: false,
        conditionNote: note,
        wasPivoted: true,
        coachCheer: pivoted.coachMessage,
      });
      setPivotMsg(pivoted.coachMessage);
      setConditionNote('');
    } catch (err) {
      setPivotMsg(
        err instanceof Error ? err.message : '루틴 자동 조절에 실패했습니다.'
      );
    } finally {
      setPivoting(false);
    }
  };

  const activeExercises = todayLog?.exercises ?? todayPlan?.exercises ?? [];
  const activeMuscle = todayLog?.muscleGroup ?? todayPlan?.muscleGroup;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Weekly Target & Day Picker */}
      <Card>
        <SectionHeader
          title="📅 주간 운동 횟수 & 요일 설정"
          subtitle="내가 정한 일자에 맞춰 부위별 루틴과 응원 알림을 맞춰드려요"
        />

        <Text style={styles.label}>일주일에 몇 번 운동할까요?</Text>
        <View style={styles.freqRow}>
          {[2, 3, 4, 5, 6].map((cnt) => {
            const active = schedule.weeklyTargetCount === cnt;
            return (
              <Pressable
                key={cnt}
                onPress={() => handleChangeWeeklyTarget(cnt)}
                style={[styles.freqBtn, active && styles.freqBtnActive]}
              >
                <Text style={[styles.freqText, active && styles.freqTextActive]}>
                  주 {cnt}회
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.label, { marginTop: spacing.md }]}>
          운동 요일 직접 선택 (이번 주 출석 표시)
        </Text>
        <View style={styles.weekStrip}>
          {ORDERED_WEEK_DAYS.map((dow, idx) => {
            const isPlanned = schedule.activeDays.includes(dow);
            const dateForDow = weekRange.dates[idx];
            const isDone = completedDatesSet.has(dateForDow);
            const isToday = dateForDow === todayKey;
            return (
              <Pressable
                key={dow}
                onPress={() => handleToggleDay(dow)}
                style={[
                  styles.dayPill,
                  isPlanned && styles.dayPillPlanned,
                  isDone && styles.dayPillDone,
                  isToday && styles.dayPillToday,
                ]}
              >
                <Text
                  style={[
                    styles.dayPillLabel,
                    (isPlanned || isDone) && { color: colors.text, fontWeight: '800' },
                  ]}
                >
                  {DAY_LABELS_KO[dow]}
                </Text>
                <Text style={styles.dayPillMark}>
                  {isDone ? '✓' : isPlanned ? '💪' : '·'}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Split Preset Selector */}
        <Text style={[styles.label, { marginTop: spacing.md }]}>분할 루틴 선택</Text>
        <View style={styles.presetGrid}>
          {SPLIT_TEMPLATES.map((tpl) => {
            const active = schedule.preset === tpl.id;
            return (
              <Pressable
                key={tpl.id}
                onPress={() => handleChangePreset(tpl.id)}
                style={[styles.presetCard, active && styles.presetCardActive]}
              >
                <Text
                  style={[
                    styles.presetTitle,
                    active && { color: colors.primary },
                  ]}
                >
                  {tpl.label}
                </Text>
                <Text style={styles.presetDesc}>{tpl.description}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* On-device Local Notification Toggle */}
        <View style={styles.reminderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.reminderTitle}>
              🔔 {activePersona.name}의 요일별 응원 알림
            </Text>
            <Text style={styles.reminderSub}>
              운동 예정일 오전 {schedule.reminderHour}:
              {String(schedule.reminderMinute).padStart(2, '0')} 기기 로컬 알림 (서버 0원)
            </Text>
          </View>
          <Switch
            value={schedule.reminderEnabled}
            onValueChange={handleToggleReminder}
            trackColor={{ false: colors.surfaceBorder, true: colors.primaryDark }}
            thumbColor={schedule.reminderEnabled ? colors.primary : colors.textMuted}
          />
        </View>
        {reminderStatus ? (
          <Text style={styles.reminderStatus}>{reminderStatus}</Text>
        ) : null}
      </Card>

      {/* Today's Detailed Checklist */}
      <Card accentBorder={todayLog?.completed ? colors.success : undefined}>
        <SectionHeader
          title={activeMuscle ? `오늘 루틴 · ${activeMuscle}` : '오늘은 휴식일입니다'}
          subtitle={
            todayLog?.wasPivoted
              ? '⚡ 컨디션 맞춤 자동 조절이 적용된 루틴이에요'
              : '종목별 호흡 큐잉을 확인하며 체크해보세요'
          }
          right={
            activeMuscle ? (
              <Badge
                label={todayLog?.completed ? '완료됨 ✓' : '진행 중'}
                color={todayLog?.completed ? colors.success : colors.primary}
                bg={todayLog?.completed ? colors.successSoft : colors.primarySoft}
              />
            ) : null
          }
        />

        {todayLog?.coachCheer || pivotMsg ? (
          <View style={styles.cheerBanner}>
            <Text style={styles.cheerText}>
              {activePersona.emoji} {pivotMsg ?? todayLog?.coachCheer}
            </Text>
          </View>
        ) : null}

        {activeExercises.length > 0 ? (
          <View style={styles.exerciseList}>
            {activeExercises.map((ex) => {
              const videoGuide = findExerciseVideo(ex.name);
              return (
                <View
                  key={ex.id}
                  style={[styles.exRow, ex.completed && styles.exRowDone]}
                >
                  <Pressable
                    onPress={() =>
                      toggleTodayExercise(
                        todayKey,
                        ex.id,
                        activeMuscle ?? '오늘 운동',
                        activeExercises
                      )
                    }
                    style={styles.exMainPress}
                  >
                    <View style={[styles.checkbox, ex.completed && styles.checkboxDone]}>
                      {ex.completed ? <Text style={styles.checkMark}>✓</Text> : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.exName, ex.completed && styles.exNameDone]}>
                        {ex.name}
                      </Text>
                      <Text style={styles.exMeta}>
                        {ex.sets}세트 × {ex.reps}
                      </Text>
                      <Text style={styles.exBreath}>🫁 {ex.breathingTip}</Text>
                    </View>
                  </Pressable>

                  <Pressable
                    onPress={() =>
                      setActiveVideo({
                        exerciseName: ex.name,
                        breathingTip: ex.breathingTip,
                        setsReps: `${ex.sets}세트 × ${ex.reps}`,
                        guide: videoGuide,
                      })
                    }
                    style={styles.videoPillBtn}
                  >
                    <Text style={styles.videoPillText}>
                      {videoGuide ? '▶ 운동법 영상' : '🔍 영상 검색'}
                    </Text>
                  </Pressable>
                </View>
              );
            })}

            <Button
              title={todayLog?.completed ? '오늘 운동 완료 취소' : '오늘 운동 전체 완료 ✓'}
              variant={todayLog?.completed ? 'secondary' : 'primary'}
              onPress={() =>
                toggleWorkoutCompleted(
                  todayKey,
                  activeMuscle ?? '오늘 운동',
                  activeExercises
                )
              }
              style={{ marginTop: spacing.sm }}
            />
          </View>
        ) : (
          <Text style={styles.restInfo}>
            충분한 수면과 단백질 보충으로 근성장을 챙기는 날! 원하면 아래 컨디션 조절로 가벼운 스트레칭 루틴을 받을 수 있어요.
          </Text>
        )}
      </Card>

      {/* Condition Auto-Pivot Feature */}
      <Card>
        <SectionHeader
          title="⚡ 컨디션·통증 기반 당일 루틴 자동 조절"
          subtitle="피곤하거나 특정 관절이 불편하면 AI가 안전한 대체 루틴으로 바꿔줘요"
        />

        <View style={styles.condChips}>
          {CONDITION_PRESETS.map((c) => (
            <Pressable
              key={c}
              style={styles.condChip}
              onPress={() => setConditionNote(c)}
            >
              <Text style={styles.condChipText}>{c}</Text>
            </Pressable>
          ))}
        </View>

        <TextInput
          value={conditionNote}
          onChangeText={setConditionNote}
          placeholder="오늘 컨디션이나 불편한 부위를 적어주세요"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />

        <Button
          title={`${activePersona.emoji} 오늘 루틴 안전하게 자동 변경`}
          variant="secondary"
          loading={pivoting}
          disabled={!conditionNote.trim()}
          onPress={handlePivotWorkout}
          style={{ marginTop: spacing.sm }}
        />

        <ExternalAIHandoffBar
          taskTitle="컨디션 기반 오늘 루틴 자동 조절"
          taskInstruction={`원래 오늘 예정 부위: ${
            activeMuscle ?? '회복일'
          }\n오늘 컨디션/통증: ${
            conditionNote.trim() || '컨디션이 살짝 떨어짐'
          }\n내 부상 이력과 컨디션을 고려해서 안전하게 할 수 있는 오늘 대체 루틴 3~4종목과 호흡 팁을 캐릭터 말투로 짜주세요.`}
        />
      </Card>

      {/* Full Weekly Split Map (Tappable to edit any day!) */}
      <Card>
        <SectionHeader
          title="요일별 부위 스케줄"
          subtitle="원하는 요일을 눌러 부위·종목·휴식일을 자유롭게 변경하세요"
          right={
            schedule.preset === 'custom' ? (
              <Badge label="커스텀" color={colors.accent} bg={colors.accentSoft} />
            ) : null
          }
        />
        <View style={{ gap: 8 }}>
          {ORDERED_WEEK_DAYS.map((dow) => {
            const plan = schedule.plansByDay[dow];
            return (
              <Pressable
                key={dow}
                onPress={() => setEditingDay(dow)}
                style={[
                  styles.mapRow,
                  dow === todayDow && styles.mapRowToday,
                ]}
              >
                <View
                  style={[
                    styles.mapDayBadge,
                    dow === todayDow && { borderColor: colors.primary, borderWidth: 1.5 },
                  ]}
                >
                  <Text style={styles.mapDayText}>{DAY_LABELS_KO[dow]}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.mapMuscle,
                      !plan && { color: colors.textMuted },
                    ]}
                  >
                    {plan ? plan.muscleGroup : '휴식 / 회복'}
                  </Text>
                  {plan ? (
                    <Text style={styles.mapSub} numberOfLines={1}>
                      {plan.exercises.length}종목 ·{' '}
                      {plan.exercises.map((e) => e.name.split('(')[0].trim()).join(', ')}
                    </Text>
                  ) : null}
                </View>
                <Text style={styles.editTag}>변경 ›</Text>
              </Pressable>
            );
          })}
        </View>
      </Card>
      {/* Full 27-Exercise Video Guide Library */}
      <Card>
        <SectionHeader
          title="🎬 운동법 가이드 영상 27종"
          subtitle="종목을 누르면 앱 안에서 바로 자세 쇼츠를 볼 수 있어요"
        />

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.catRow}
        >
          {MUSCLE_CATEGORIES.map((cat) => {
            const active = videoCategory === cat.id;
            return (
              <Pressable
                key={cat.id}
                onPress={() => setVideoCategory(cat.id)}
                style={[styles.catChip, active && styles.catChipActive]}
              >
                <Text
                  style={[styles.catChipText, active && styles.catChipTextActive]}
                >
                  {cat.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.videoGrid}>
          {filteredVideos.map((vid) => (
            <Pressable
              key={vid.id}
              onPress={() =>
                setActiveVideo({
                  exerciseName: vid.name,
                  guide: vid,
                })
              }
              style={styles.videoGridItem}
            >
              <Text style={styles.videoGridNum}>
                {String(vid.number).padStart(2, '0')} · {vid.categoryLabel}
              </Text>
              <Text style={styles.videoGridName} numberOfLines={1}>
                {vid.name}
              </Text>
              <Text style={styles.videoGridPlay}>▶ 쇼츠 보기</Text>
            </Pressable>
          ))}
        </View>
      </Card>

      <ExerciseVideoModal
        visible={Boolean(activeVideo)}
        exerciseName={activeVideo?.exerciseName ?? ''}
        breathingTip={activeVideo?.breathingTip}
        setsReps={activeVideo?.setsReps}
        guide={activeVideo?.guide ?? null}
        onClose={() => setActiveVideo(null)}
      />

      <DayScheduleEditorModal
        visible={editingDay !== null}
        day={editingDay}
        initialPlan={editingDay !== null ? schedule.plansByDay[editingDay] ?? null : null}
        onSave={handleSaveDaySchedule}
        onClose={() => setEditingDay(null)}
      />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 32 },
  label: { color: colors.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: 8 },
  freqRow: { flexDirection: 'row', gap: 6 },
  freqBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radii.md,
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  freqBtnActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  freqText: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
  freqTextActive: { color: colors.primary },
  weekStrip: { flexDirection: 'row', gap: 6 },
  dayPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.md,
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    gap: 4,
  },
  dayPillPlanned: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  dayPillDone: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  dayPillToday: { borderWidth: 2, borderColor: colors.primary },
  dayPillLabel: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  dayPillMark: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  presetGrid: { gap: 8 },
  presetCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  presetCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  presetTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  presetDesc: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.lg,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
  },
  reminderTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  reminderSub: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  reminderStatus: { color: colors.accent, fontSize: 12, marginTop: 8, lineHeight: 18 },
  cheerBanner: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderLeftWidth: 3,
    borderLeftColor: colors.primary,
  },
  cheerText: { color: colors.text, fontSize: 13, lineHeight: 20 },
  exerciseList: { gap: 10 },
  exRow: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    gap: 10,
  },
  exMainPress: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
  },
  exRowDone: { opacity: 0.65, borderColor: colors.success },
  videoPillBtn: {
    alignSelf: 'flex-start',
    marginLeft: 34,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radii.full,
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  videoPillText: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '800',
  },
  catRow: { gap: 6, paddingBottom: spacing.md },
  catChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  catChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  catChipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  catChipTextActive: { color: colors.primary, fontWeight: '800' },
  videoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  videoGridItem: {
    width: '48%',
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    padding: spacing.sm,
    gap: 3,
  },
  videoGridNum: { color: colors.textMuted, fontSize: 10, fontWeight: '700' },
  videoGridName: { color: colors.text, fontSize: 13, fontWeight: '800' },
  videoGridPlay: { color: colors.primary, fontSize: 11, fontWeight: '700', marginTop: 2 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxDone: { backgroundColor: colors.success, borderColor: colors.success },
  checkMark: { color: colors.bg, fontSize: 13, fontWeight: '900' },
  exName: { color: colors.text, fontSize: 14, fontWeight: '700' },
  exNameDone: { textDecorationLine: 'line-through', color: colors.textSecondary },
  exMeta: { color: colors.primary, fontSize: 12, fontWeight: '600', marginTop: 2 },
  exBreath: { color: colors.textSecondary, fontSize: 12, marginTop: 4, lineHeight: 17 },
  restInfo: { color: colors.textSecondary, fontSize: 13, lineHeight: 20 },
  condChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing.sm },
  condChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  condChipText: { color: colors.textSecondary, fontSize: 12 },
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
  mapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  mapRowToday: {
    borderColor: colors.primary,
  },
  mapDayBadge: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapDayText: { color: colors.text, fontSize: 12, fontWeight: '800' },
  mapMuscle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  mapSub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  editTag: { color: colors.primary, fontSize: 12, fontWeight: '800', paddingHorizontal: 4 },
});
