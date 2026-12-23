import React, { useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import { useApp } from '../store/AppContext';
import { Badge, Button, Card, SectionHeader, Toggle } from '../components/ui/Primitives';
import { Icon } from '../components/ui/Icons';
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

  const [showPivot, setShowPivot] = useState(false);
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
      {/* Top Bar */}
      <View style={styles.topBar}>
        <Text style={styles.screenTitle}>운동 일정</Text>
        <Text style={styles.freqSummary}>주 {schedule.weeklyTargetCount}회</Text>
      </View>

      {/* 1. Today's Routine Checklist */}
      <Card>
        <SectionHeader
          title={activeMuscle ? `오늘 · ${activeMuscle}` : '오늘은 휴식일'}
          subtitle={
            todayLog?.wasPivoted ? '컨디션 맞춤 조절됨' : undefined
          }
          right={
            activeMuscle ? (
              <Badge
                label={todayLog?.completed ? '완료' : '진행 중'}
                color={todayLog?.completed ? colors.success : colors.primary}
                bg={todayLog?.completed ? colors.successSoft : colors.primarySoft}
              />
            ) : null
          }
        />

        {todayLog?.coachCheer || pivotMsg ? (
          <View style={styles.cheerBanner}>
            <Text style={styles.cheerText}>
              <Text style={styles.cheerAuthor}>{activePersona.name} </Text>
              {pivotMsg ?? todayLog?.coachCheer}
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
                    <View
                      style={[
                        styles.checkbox,
                        ex.completed && styles.checkboxDone,
                      ]}
                    >
                      {ex.completed ? (
                        <Icon name="check" size={13} color={colors.white} strokeWidth={2.5} />
                      ) : null}
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.exName,
                          ex.completed && styles.exNameDone,
                        ]}
                      >
                        {ex.name}
                      </Text>
                      <Text style={styles.exMeta}>
                        {ex.sets}세트 × {ex.reps}
                      </Text>
                      <Text style={styles.exBreath}>{ex.breathingTip}</Text>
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
                    style={styles.videoIconBtn}
                    hitSlop={6}
                  >
                    <Icon name="play" size={12} color={colors.text} />
                  </Pressable>
                </View>
              );
            })}

            <View style={styles.todayBtnRow}>
              <Button
                title={todayLog?.completed ? '완료 취소' : '오늘 운동 완료'}
                variant={todayLog?.completed ? 'secondary' : 'primary'}
                size="sm"
                onPress={() =>
                  toggleWorkoutCompleted(
                    todayKey,
                    activeMuscle ?? '오늘 운동',
                    activeExercises
                  )
                }
                style={{ flex: 1 }}
              />
              <Button
                title="컨디션 조절"
                variant="secondary"
                size="sm"
                onPress={() => setShowPivot((v) => !v)}
              />
            </View>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <Text style={styles.restInfo}>
              수면과 단백질로 회복하는 날이에요. 가벼운 루틴이 필요하면 컨디션 조절을 열어보세요.
            </Text>
            <Button
              title="가벼운 대체 루틴 받기"
              variant="secondary"
              size="sm"
              onPress={() => setShowPivot((v) => !v)}
            />
          </View>
        )}

        {showPivot ? (
          <View style={styles.pivotBox}>
            <Text style={styles.label}>오늘 컨디션이나 불편한 부위</Text>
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
              placeholder="직접 입력 (예: 무릎이 살짝 뻐근함)"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <Button
              title="오늘 루틴 자동 조절"
              size="sm"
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
          </View>
        ) : null}
      </Card>

      {/* 2. Weekly Days & Frequency */}
      <Card>
        <SectionHeader title="주간 일정" />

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
                style={styles.dayCol}
              >
                <View
                  style={[
                    styles.dayCircle,
                    isPlanned && styles.dayCirclePlanned,
                    isDone && styles.dayCircleDone,
                  ]}
                >
                  {isDone ? (
                    <Icon name="check" size={16} color={colors.white} strokeWidth={2.4} />
                  ) : (
                    <Text
                      style={[
                        styles.dayCircleText,
                        isPlanned && styles.dayCircleTextActive,
                      ]}
                    >
                      {DAY_LABELS_KO[dow]}
                    </Text>
                  )}
                </View>
                <View
                  style={[
                    styles.todayDot,
                    !isToday && { opacity: 0 },
                  ]}
                />
              </Pressable>
            );
          })}
        </View>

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

        <Text style={[styles.label, { marginTop: spacing.lg }]}>분할 루틴</Text>
        <View style={styles.presetList}>
          {SPLIT_TEMPLATES.map((tpl) => {
            const active = schedule.preset === tpl.id;
            return (
              <Pressable
                key={tpl.id}
                onPress={() => handleChangePreset(tpl.id)}
                style={styles.presetRow}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.presetTitle, active && { color: colors.white }]}>
                    {tpl.label}
                  </Text>
                  <Text style={styles.presetDesc}>{tpl.description}</Text>
                </View>
                <View style={[styles.radio, active && styles.radioActive]}>
                  {active ? <View style={styles.radioDot} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.reminderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.reminderTitle}>운동 예정일 응원 알림</Text>
            <Text style={styles.reminderSub}>
              오전 {schedule.reminderHour}:
              {String(schedule.reminderMinute).padStart(2, '0')} · {activePersona.name}
            </Text>
          </View>
          <Toggle
            value={schedule.reminderEnabled}
            onValueChange={handleToggleReminder}
          />
        </View>
        {reminderStatus ? (
          <Text style={styles.reminderStatus}>{reminderStatus}</Text>
        ) : null}
      </Card>

      {/* 3. Weekly Split Map */}
      <Card>
        <SectionHeader
          title="요일별 부위"
          subtitle="탭해서 부위나 종목을 변경할 수 있어요"
          right={
            schedule.preset === 'custom' ? (
              <Badge label="커스텀" color={colors.primary} bg={colors.primarySoft} />
            ) : null
          }
        />
        <View>
          {ORDERED_WEEK_DAYS.map((dow, i) => {
            const plan = schedule.plansByDay[dow];
            const isToday = dow === todayDow;
            return (
              <Pressable
                key={dow}
                onPress={() => setEditingDay(dow)}
                style={[
                  styles.mapRow,
                  i > 0 && styles.mapRowBorder,
                ]}
              >
                <Text
                  style={[
                    styles.mapDay,
                    isToday && { color: colors.primary, fontWeight: '700' },
                  ]}
                >
                  {DAY_LABELS_KO[dow]}
                </Text>
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.mapMuscle,
                      !plan && { color: colors.textMuted, fontWeight: '400' },
                    ]}
                  >
                    {plan ? plan.muscleGroup : '휴식'}
                  </Text>
                  {plan ? (
                    <Text style={styles.mapSub} numberOfLines={1}>
                      {plan.exercises.map((e) => e.name.split('(')[0].trim()).join(' · ')}
                    </Text>
                  ) : null}
                </View>
                <Icon name="chevronRight" size={16} color={colors.textMuted} />
              </Pressable>
            );
          })}
        </View>
      </Card>

      {/* 4. Exercise Video Library */}
      <Card style={{ borderBottomWidth: 0 }}>
        <SectionHeader title="운동법 쇼츠" subtitle={`${EXERCISE_VIDEOS.length}종`} />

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
              <View style={styles.videoGridTop}>
                <Text style={styles.videoGridCat}>{vid.categoryLabel}</Text>
                <Icon name="play" size={11} color={colors.textSecondary} />
              </View>
              <Text style={styles.videoGridName} numberOfLines={1}>
                {vid.name}
              </Text>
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
  freqSummary: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  label: { color: colors.textSecondary, fontSize: 12, fontWeight: '600', marginBottom: 8 },
  cheerBanner: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  cheerText: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  cheerAuthor: { color: colors.white, fontWeight: '700' },
  exerciseList: { gap: 2 },
  exRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
    gap: 10,
  },
  exRowDone: { opacity: 0.55 },
  exMainPress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  checkboxDone: { backgroundColor: colors.primary, borderColor: colors.primary },
  exName: { color: colors.white, fontSize: 14, fontWeight: '600' },
  exNameDone: { textDecorationLine: 'line-through', color: colors.textSecondary },
  exMeta: { color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  exBreath: { color: colors.textMuted, fontSize: 12, marginTop: 3, lineHeight: 17 },
  videoIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  todayBtnRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  restInfo: { color: colors.textSecondary, fontSize: 13, lineHeight: 20 },
  pivotBox: {
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
  },
  condChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing.sm },
  condChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
  },
  condChipText: { color: colors.textSecondary, fontSize: 12 },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  weekStrip: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md },
  dayCol: { alignItems: 'center', gap: 5 },
  dayCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  dayCirclePlanned: {
    backgroundColor: colors.bg,
    borderColor: colors.white,
  },
  dayCircleDone: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  dayCircleText: { color: colors.textMuted, fontSize: 13, fontWeight: '600' },
  dayCircleTextActive: { color: colors.white, fontWeight: '700' },
  todayDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: colors.primary },
  freqRow: { flexDirection: 'row', gap: 6 },
  freqBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radii.full,
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  freqBtnActive: { backgroundColor: colors.white },
  freqText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  freqTextActive: { color: colors.black, fontWeight: '700' },
  presetList: {},
  presetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
    gap: spacing.md,
  },
  presetTitle: { color: colors.textSecondary, fontSize: 14, fontWeight: '600' },
  presetDesc: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.textMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { borderColor: colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  reminderTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
  reminderSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  reminderStatus: { color: colors.primary, fontSize: 11, marginTop: 6, lineHeight: 16 },
  mapRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
  },
  mapRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
  },
  mapDay: { width: 22, color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  mapMuscle: { color: colors.white, fontSize: 14, fontWeight: '600' },
  mapSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  catRow: { gap: 6, paddingBottom: spacing.md },
  catChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
  },
  catChipActive: { backgroundColor: colors.white },
  catChipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  catChipTextActive: { color: colors.black, fontWeight: '700' },
  videoGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  videoGridItem: {
    width: '48.5%',
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 4,
  },
  videoGridTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  videoGridCat: { color: colors.textMuted, fontSize: 11, fontWeight: '500' },
  videoGridName: { color: colors.white, fontSize: 13, fontWeight: '600' },
});
