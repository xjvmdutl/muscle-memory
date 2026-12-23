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
import { Icon } from './ui/Icons';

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
          <View style={styles.sheetHandle} />
          <View style={styles.header}>
            <Text style={styles.title}>{DAY_LABELS_KO[day]}요일 스케줄</Text>
            <Pressable onPress={onClose} hitSlop={8}>
              <Icon name="close" size={20} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Workout vs Rest */}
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
                  운동하는 날
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setIsRestDay(true)}
                style={[styles.modeBtn, isRestDay && styles.modeBtnActive]}
              >
                <Text
                  style={[
                    styles.modeText,
                    isRestDay && styles.modeTextActive,
                  ]}
                >
                  휴식일
                </Text>
              </Pressable>
            </View>

            {isRestDay ? (
              <View style={styles.restNotice}>
                <Text style={styles.restNoticeTitle}>
                  {DAY_LABELS_KO[day]}요일은 쉬는 날이에요
                </Text>
                <Text style={styles.restNoticeSub}>
                  저장하면 요일별 알림에서 제외되고 회복일로 표시돼요.
                </Text>
              </View>
            ) : (
              <>
                <Text style={styles.label}>부위 프리셋</Text>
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

                <Text style={styles.label}>운동 부위</Text>
                <TextInput
                  value={muscleGroup}
                  onChangeText={setMuscleGroup}
                  placeholder="예: 등 + 후면어깨, 하체 집중"
                  placeholderTextColor={colors.textMuted}
                  style={styles.input}
                />

                <View style={styles.listHeader}>
                  <Text style={styles.label}>종목 ({exercises.length})</Text>
                  <Pressable onPress={() => setShowCatalogPicker((v) => !v)} hitSlop={6}>
                    <Text style={styles.catalogToggle}>
                      {showCatalogPicker ? '목록 닫기' : '+ 가이드 종목에서 추가'}
                    </Text>
                  </Pressable>
                </View>

                {showCatalogPicker ? (
                  <View style={styles.catalogBox}>
                    <View style={styles.presetWrap}>
                      {EXERCISE_VIDEOS.map((vid) => (
                        <Pressable
                          key={vid.id}
                          onPress={() => handleAddExercise(vid.name)}
                          style={styles.catalogChip}
                        >
                          <Text style={styles.catalogChipText}>+ {vid.name}</Text>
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
                      hitSlop={6}
                    >
                      <Icon name="close" size={15} color={colors.textMuted} />
                    </Pressable>
                  </View>
                ))}

                <Text style={[styles.label, { marginTop: spacing.sm }]}>
                  직접 추가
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
                    style={[styles.input, { width: 64, textAlign: 'center' }]}
                  />
                </View>
                <Button
                  title="종목 추가"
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
              size="sm"
              onPress={onClose}
              style={{ flex: 1 }}
            />
            <Button
              title="저장"
              size="sm"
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
    backgroundColor: colors.surfaceSheet,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
    maxHeight: '88%',
  },
  sheetHandle: {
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
    marginBottom: spacing.md,
  },
  title: { color: colors.white, fontSize: 16, fontWeight: '700' },
  scrollContent: { gap: spacing.sm, paddingBottom: spacing.lg },
  modeRow: { flexDirection: 'row', gap: 6, marginBottom: spacing.sm },
  modeBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.full,
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  modeBtnActive: { backgroundColor: colors.white },
  modeText: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  modeTextActive: { color: colors.black, fontWeight: '700' },
  restNotice: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 4,
  },
  restNoticeTitle: { color: colors.white, fontSize: 14, fontWeight: '600' },
  restNoticeSub: { color: colors.textMuted, fontSize: 12, lineHeight: 18 },
  label: { color: colors.textSecondary, fontSize: 12, fontWeight: '600', marginTop: 4 },
  presetWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  presetChip: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
  },
  presetChipActive: { backgroundColor: colors.white },
  presetChipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  presetChipTextActive: { color: colors.black, fontWeight: '700' },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  catalogToggle: { color: colors.primary, fontSize: 12, fontWeight: '600' },
  catalogBox: {
    backgroundColor: colors.bg,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  catalogChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
  },
  catalogChipText: { color: colors.text, fontSize: 11, fontWeight: '500' },
  exItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  exName: { color: colors.white, fontSize: 13, fontWeight: '600' },
  exMeta: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  stepBtns: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  stepBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { color: colors.white, fontSize: 14, fontWeight: '600' },
  stepVal: { color: colors.white, fontSize: 12, fontWeight: '700', width: 18, textAlign: 'center' },
  removeBtn: { padding: 4 },
  addRow: { flexDirection: 'row', gap: 6 },
  footer: {
    flexDirection: 'row',
    gap: 8,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
  },
});
