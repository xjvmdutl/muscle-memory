import React, { useEffect, useState } from 'react';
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
import { DayOfWeek, DayWorkoutPlan, PlannedExercise } from '../types';
import { DAY_LABELS_KO, createId } from '../utils/date';
import { DAY_MUSCLE_PRESETS, DayMusclePreset } from '../utils/splits';
import { EXERCISE_VIDEOS } from '../data/exerciseVideos';
import { Button } from './ui/Primitives';

interface DayScheduleEditorModalProps {
  visible: boolean;
  day: DayOfWeek | null;
  initialPlan: DayWorkoutPlan | null;
  onSave: (day: DayOfWeek, nextPlan: DayWorkoutPlan | null) => void;
  onClose: () => void;
}

export const DayScheduleEditorModal: React.FC<DayScheduleEditorModalProps> = ({
  visible,
  day,
  initialPlan,
  onSave,
  onClose,
}) => {
  const [isRestDay, setIsRestDay] = useState(false);
  const [muscleGroup, setMuscleGroup] = useState('');
  const [exercises, setExercises] = useState<PlannedExercise[]>([]);
  const [newExName, setNewExName] = useState('');
  const [newSets, setNewSets] = useState('4');
  const [newReps, setNewReps] = useState('10회');
  const [showCatalogPicker, setShowCatalogPicker] = useState(false);

  useEffect(() => {
    if (!visible || day === null) return;
    if (!initialPlan) {
      setIsRestDay(true);
      setMuscleGroup('');
      setExercises([]);
    } else {
      setIsRestDay(false);
      setMuscleGroup(initialPlan.muscleGroup);
      setExercises(initialPlan.exercises.map((ex) => ({ ...ex })));
    }
    setNewExName('');
    setNewSets('4');
    setNewReps('10회');
    setShowCatalogPicker(false);
  }, [visible, day, initialPlan]);

  if (day === null) return null;

  const handleApplyPreset = (preset: DayMusclePreset) => {
    setIsRestDay(false);
    setMuscleGroup(preset.muscleGroup);
    setExercises(
      preset.exercises.map((ex, idx) => ({
        ...ex,
        id: createId(`custom_${day}_${idx}`),
        completed: false,
      }))
    );
  };

  const handleAddExercise = (nameOverride?: string) => {
    const name = (nameOverride ?? newExName).trim();
    if (!name) return;
    const setsNum = Math.max(1, Math.min(10, Number(newSets) || 4));
    const repsText = newReps.trim() || '10회';
    setIsRestDay(false);
    if (!muscleGroup.trim()) {
      setMuscleGroup(`${DAY_LABELS_KO[day]}요일 맞춤 루틴`);
    }
    setExercises((prev) => [
      ...prev,
      {
        id: createId(`ex_${day}`),
        name,
        sets: setsNum,
        reps: repsText,
        breathingTip: '내릴 때 들숨·복압 유지, 밀거나 당길 때 날숨',
        completed: false,
      },
    ]);
    setNewExName('');
    setShowCatalogPicker(false);
  };

  const handleRemoveExercise = (id: string) => {
    setExercises((prev) => prev.filter((ex) => ex.id !== id));
  };

  const handleUpdateSets = (id: string, delta: number) => {
    setExercises((prev) =>
      prev.map((ex) =>
        ex.id === id
          ? { ...ex, sets: Math.max(1, Math.min(10, ex.sets + delta)) }
          : ex
      )
    );
  };

  const handleSave = () => {
    if (isRestDay) {
      onSave(day, null);
      onClose();
      return;
    }

    const cleanMuscle =
      muscleGroup.trim() || `${DAY_LABELS_KO[day]}요일 맞춤 운동`;
    const finalExercises =
      exercises.length > 0
        ? exercises
        : DAY_MUSCLE_PRESETS[0].exercises.map((ex, idx) => ({
            ...ex,
            id: createId(`def_${day}_${idx}`),
            completed: false,
          }));

    onSave(day, {
      day,
      muscleGroup: cleanMuscle,
      exercises: finalExercises,
    });
    onClose();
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
            <Text style={styles.title}>
              📅 {DAY_LABELS_KO[day]}요일 스케줄 편집
            </Text>
            <Pressable onPress={onClose}>
              <Text style={styles.closeText}>닫기</Text>
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Workout vs Rest Toggle */}
            <View style={styles.modeRow}>
              <Pressable
                onPress={() => {
                  setIsRestDay(false);
                  if (!muscleGroup.trim() && exercises.length === 0) {
                    handleApplyPreset(DAY_MUSCLE_PRESETS[0]);
                  }
                }}
                style={[styles.modeBtn, !isRestDay && styles.modeBtnActive]}
              >
                <Text
                  style={[
                    styles.modeText,
                    !isRestDay && styles.modeTextActive,
                  ]}
                >
                  💪 운동하는 날
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setIsRestDay(true)}
                style={[styles.modeBtn, isRestDay && styles.modeBtnRestActive]}
              >
                <Text
                  style={[
                    styles.modeText,
                    isRestDay && styles.modeTextRestActive,
                  ]}
                >
                  🧘 휴식 / 회복일
                </Text>
              </Pressable>
            </View>

            {isRestDay ? (
              <View style={styles.restNotice}>
                <Text style={styles.restNoticeTitle}>
                  {DAY_LABELS_KO[day]}요일은 휴식일로 설정됩니다
                </Text>
                <Text style={styles.restNoticeSub}>
                  저장하면 요일별 알림에서 제외되고, 홈 화면에도 회복일로 표시됩니다.
                </Text>
              </View>
            ) : (
              <>
                {/* 1-tap Split Presets */}
                <Text style={styles.label}>부위 프리셋 바로 적용</Text>
                <View style={styles.presetWrap}>
                  {DAY_MUSCLE_PRESETS.map((pr) => {
                    const active = muscleGroup === pr.muscleGroup;
                    return (
                      <Pressable
                        key={pr.id}
                        onPress={() => handleApplyPreset(pr)}
                        style={[
                          styles.presetChip,
                          active && styles.presetChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.presetChipText,
                            active && styles.presetChipTextActive,
                          ]}
                        >
                          {pr.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {/* Custom Muscle Group Title */}
                <Text style={styles.label}>운동 부위 이름</Text>
                <TextInput
                  value={muscleGroup}
                  onChangeText={setMuscleGroup}
                  placeholder="예: 등 + 후면어깨, 하체 집중"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                />

                {/* Exercises List */}
                <View style={styles.listHeader}>
                  <Text style={styles.label}>
                    종목 구성 ({exercises.length}개)
                  </Text>
                  <Pressable
                    onPress={() => setShowCatalogPicker((v) => !v)}
                  >
                    <Text style={styles.catalogToggle}>
                      {showCatalogPicker
                        ? '▲ 27종 목록 닫기'
                        : '+ 27종 영상 종목에서 추가'}
                    </Text>
                  </Pressable>
                </View>

                {showCatalogPicker ? (
                  <View style={styles.catalogBox}>
                    <Text style={styles.catalogHint}>
                      누르면 가이드 영상이 연동된 종목으로 바로 추가됩니다
                    </Text>
                    <View style={styles.presetWrap}>
                      {EXERCISE_VIDEOS.map((vid) => (
                        <Pressable
                          key={vid.id}
                          onPress={() => handleAddExercise(vid.name)}
                          style={styles.catalogChip}
                        >
                          <Text style={styles.catalogChipText}>
                            + {vid.name}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                ) : null}

                {exercises.map((ex) => (
                  <View key={ex.id} style={styles.exItem}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.exName}>{ex.name}</Text>
                      <Text style={styles.exMeta}>
                        {ex.sets}세트 × {ex.reps}
                      </Text>
                    </View>
                    <View style={styles.stepBtns}>
                      <Pressable
                        onPress={() => handleUpdateSets(ex.id, -1)}
                        style={styles.stepBtn}
                      >
                        <Text style={styles.stepBtnText}>-</Text>
                      </Pressable>
                      <Text style={styles.stepVal}>{ex.sets}</Text>
                      <Pressable
                        onPress={() => handleUpdateSets(ex.id, 1)}
                        style={styles.stepBtn}
                      >
                        <Text style={styles.stepBtnText}>+</Text>
                      </Pressable>
                    </View>
                    <Pressable
                      onPress={() => handleRemoveExercise(ex.id)}
                      style={styles.removeBtn}
                    >
                      <Text style={styles.removeBtnText}>✕</Text>
                    </Pressable>
                  </View>
                ))}

                {/* Direct Custom Exercise Adder */}
                <Text style={[styles.label, { marginTop: spacing.sm }]}>
                  직접 종목 추가
                </Text>
                <View style={styles.addRow}>
                  <TextInput
                    value={newExName}
                    onChangeText={setNewExName}
                    placeholder="종목명 (예: 힙 쓰러스트)"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, { flex: 1 }]}
                  />
                  <TextInput
                    value={newSets}
                    onChangeText={setNewSets}
                    keyboardType="numeric"
                    placeholder="세트"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, { width: 48, textAlign: 'center' }]}
                  />
                  <TextInput
                    value={newReps}
                    onChangeText={setNewReps}
                    placeholder="횟수"
                    placeholderTextColor={colors.textMuted}
                    style={[styles.input, { width: 66, textAlign: 'center' }]}
                  />
                </View>
                <Button
                  title="+ 종목 추가"
                  variant="secondary"
                  size="sm"
                  disabled={!newExName.trim()}
                  onPress={() => handleAddExercise()}
                />
              </>
            )}
          </ScrollView>

          <View style={styles.footer}>
            <Button
              title="취소"
              variant="secondary"
              onPress={onClose}
              style={{ flex: 1 }}
            />
            <Button
              title={`${DAY_LABELS_KO[day]}요일 저장하기`}
              onPress={handleSave}
              style={{ flex: 2 }}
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
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderTopWidth: 1,
    borderColor: colors.surfaceBorder,
    padding: spacing.lg,
    maxHeight: '88%',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  title: { color: colors.text, fontSize: 17, fontWeight: '800' },
  closeText: { color: colors.textSecondary, fontSize: 14, fontWeight: '700' },
  scrollContent: { gap: spacing.sm, paddingBottom: spacing.lg },
  modeRow: { flexDirection: 'row', gap: 8, marginBottom: spacing.sm },
  modeBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: radii.md,
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  modeBtnActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  modeBtnRestActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accent,
  },
  modeText: { color: colors.textSecondary, fontSize: 13, fontWeight: '700' },
  modeTextActive: { color: colors.primary, fontWeight: '800' },
  modeTextRestActive: { color: colors.accent, fontWeight: '800' },
  restNotice: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 4,
  },
  restNoticeTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  restNoticeSub: { color: colors.textSecondary, fontSize: 12, lineHeight: 18 },
  label: { color: colors.textSecondary, fontSize: 12, fontWeight: '700', marginTop: 4 },
  presetWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  presetChip: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  presetChipActive: {
    backgroundColor: colors.primarySoft,
    borderColor: colors.primary,
  },
  presetChipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  presetChipTextActive: { color: colors.primary, fontWeight: '800' },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  catalogToggle: { color: colors.primary, fontSize: 12, fontWeight: '800' },
  catalogBox: {
    backgroundColor: colors.bg,
    borderRadius: radii.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    gap: 8,
  },
  catalogHint: { color: colors.textMuted, fontSize: 11 },
  catalogChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  catalogChipText: { color: colors.text, fontSize: 11, fontWeight: '600' },
  exItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  exName: { color: colors.text, fontSize: 13, fontWeight: '700' },
  exMeta: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  stepBtns: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepBtn: {
    width: 26,
    height: 26,
    borderRadius: 6,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  stepBtnText: { color: colors.text, fontSize: 14, fontWeight: '800' },
  stepVal: { color: colors.primary, fontSize: 12, fontWeight: '800', width: 18, textAlign: 'center' },
  removeBtn: { paddingHorizontal: 6, paddingVertical: 4 },
  removeBtnText: { color: colors.danger, fontSize: 14, fontWeight: '800' },
  addRow: { flexDirection: 'row', gap: 6 },
  footer: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
  },
});
