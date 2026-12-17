import React, { useMemo, useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { colors, radii, spacing } from '../theme/tokens';
import { useApp } from '../store/AppContext';
import {
  Badge,
  Button,
  Card,
  ProgressBar,
  SectionHeader,
} from '../components/ui/Primitives';
import { ExternalAIHandoffBar } from '../components/ExternalAIHandoffBar';
import { MealSlot } from '../types';
import { addDays, createId, formatDateKey, formatKoreanDate } from '../utils/date';
import { calculateMacroTargets, remainingMacros, sumMacros } from '../utils/nutrition';
import {
  buildProactiveMealRecommendation,
  formatHourMinute,
  learnMealTimePatterns,
} from '../utils/mealPattern';
import { analyzeMealWithAI, suggestNextMealWithAI } from '../services/ai/client';
import { syncAllReminders } from '../services/notifications/reminderService';

const SLOTS: Array<{ id: MealSlot; label: string; emoji: string }> = [
  { id: 'breakfast', label: '아침', emoji: '🌅' },
  { id: 'lunch', label: '점심', emoji: '☀️' },
  { id: 'dinner', label: '저녁', emoji: '🌙' },
  { id: 'snack', label: '간식', emoji: '🥜' },
];

export const MealsScreen: React.FC = () => {
  const {
    state,
    aiConfig,
    activePersona,
    addMeal,
    deleteMeal,
    updateSchedule,
  } = useApp();
  const [selectedDate, setSelectedDate] = useState<string>(() => formatDateKey());
  const [slot, setSlot] = useState<MealSlot>('breakfast');
  const [description, setDescription] = useState('');
  const [imageUri, setImageUri] = useState<string | undefined>(undefined);
  const [analyzing, setAnalyzing] = useState(false);
  const [suggesting, setSuggesting] = useState(false);
  const [suggestionText, setSuggestionText] = useState<string | null>(null);
  const [mealReminderMsg, setMealReminderMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const targets = useMemo(
    () => calculateMacroTargets(state.profile, state.schedule.weeklyTargetCount),
    [state.profile, state.schedule.weeklyTargetCount]
  );

  const dayMeals = useMemo(
    () => state.meals.filter((m) => m.date === selectedDate),
    [state.meals, selectedDate]
  );
  const consumed = useMemo(() => sumMacros(dayMeals), [dayMeals]);
  const rem = useMemo(() => remainingMacros(targets, consumed), [targets, consumed]);

  const learnedPatterns = useMemo(
    () => learnMealTimePatterns(state.meals),
    [state.meals]
  );

  const proactiveRec = useMemo(
    () =>
      buildProactiveMealRecommendation({
        allMeals: state.meals,
        todayMeals: dayMeals,
        targets,
        persona: activePersona,
      }),
    [state.meals, dayMeals, targets, activePersona]
  );

  const handleToggleMealReminders = async (enabled: boolean) => {
    const nextSchedule = {
      ...state.schedule,
      mealReminderEnabled: enabled,
    };
    updateSchedule(nextSchedule);
    const res = await syncAllReminders({
      schedule: nextSchedule,
      persona: activePersona,
      meals: state.meals,
      macroTargets: targets,
    });
    setMealReminderMsg(res.message);
  };

  const handlePickPhoto = async (useCamera: boolean) => {
    try {
      const perm = useCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!perm.granted) {
        Alert.alert('권한 필요', '식단 사진 분석을 위해 카메라/앨범 권한을 허용해주세요.');
        return;
      }

      const result = useCamera
        ? await ImagePicker.launchCameraAsync({
            mediaTypes: ['images'],
            quality: 0.7,
          })
        : await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ['images'],
            quality: 0.7,
          });

      if (!result.canceled && result.assets[0]?.uri) {
        setImageUri(result.assets[0].uri);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '사진을 불러오지 못했습니다.');
    }
  };

  const handleAnalyzeMeal = async () => {
    if (!description.trim() && !imageUri) {
      setErrorMsg('먹은 음식을 입력하거나 식단 사진을 첨부해주세요.');
      return;
    }

    setErrorMsg(null);
    setAnalyzing(true);
    try {
      const res = await analyzeMealWithAI({
        config: aiConfig,
        state,
        persona: activePersona,
        slot,
        description: description.trim(),
        imageUri,
      });

      addMeal({
        id: createId('meal'),
        date: selectedDate,
        slot,
        title: res.title,
        notes: description.trim() || undefined,
        imageUri,
        macros: res.macros,
        coachFeedback: res.coachFeedback,
        createdAt: new Date().toISOString(),
        isDemo: res.isDemo,
      });

      setDescription('');
      setImageUri(undefined);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '식단 분석에 실패했습니다.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSuggestNextMeal = async () => {
    setSuggesting(true);
    setErrorMsg(null);
    try {
      const res = await suggestNextMealWithAI({
        config: aiConfig,
        state,
        persona: activePersona,
        dateKey: selectedDate,
      });
      setSuggestionText(res.text);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : '메뉴 추천에 실패했습니다.');
    } finally {
      setSuggesting(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Date Navigator */}
      <View style={styles.dateBar}>
        <Pressable
          style={styles.dateBtn}
          onPress={() => setSelectedDate((d) => addDays(d, -1))}
        >
          <Text style={styles.dateBtnText}>◀ 어제</Text>
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.dateTitle}>{formatKoreanDate(selectedDate)}</Text>
          <Text style={styles.dateSub}>아침 · 점심 · 저녁 식단 관리</Text>
        </View>
        <Pressable
          style={styles.dateBtn}
          onPress={() => setSelectedDate((d) => addDays(d, 1))}
        >
          <Text style={styles.dateBtnText}>내일 ▶</Text>
        </Pressable>
      </View>

      {/* Daily Macro Summary */}
      <Card>
        <SectionHeader
          title="일일 영양 목표"
          subtitle={`남은 열량 ${rem.calories}kcal · 남은 단백질 ${rem.protein}g`}
          right={
            <Button
              title="다음 끼니 추천"
              size="sm"
              variant="secondary"
              loading={suggesting}
              onPress={handleSuggestNextMeal}
            />
          }
        />

        <View style={styles.macroRow}>
          <View style={styles.macroCol}>
            <Text style={styles.macroName}>칼로리</Text>
            <Text style={styles.macroVal}>
              {consumed.calories}/{targets.calories}
            </Text>
            <ProgressBar
              value={consumed.calories}
              max={targets.calories}
              color={colors.primary}
            />
          </View>
          <View style={styles.macroCol}>
            <Text style={styles.macroName}>단백질</Text>
            <Text style={styles.macroVal}>
              {consumed.protein}g/{targets.protein}g
            </Text>
            <ProgressBar
              value={consumed.protein}
              max={targets.protein}
              color={colors.accent}
            />
          </View>
        </View>

        <View style={[styles.macroRow, { marginTop: 10 }]}>
          <View style={styles.macroCol}>
            <Text style={styles.macroName}>탄수화물</Text>
            <Text style={styles.macroSubVal}>
              {consumed.carbs}g / {targets.carbs}g
            </Text>
            <ProgressBar
              value={consumed.carbs}
              max={targets.carbs}
              color={colors.warning}
              height={6}
            />
          </View>
          <View style={styles.macroCol}>
            <Text style={styles.macroName}>지방</Text>
            <Text style={styles.macroSubVal}>
              {consumed.fat}g / {targets.fat}g
            </Text>
            <ProgressBar
              value={consumed.fat}
              max={targets.fat}
              color={colors.purple}
              height={6}
            />
          </View>
        </View>

        {suggestionText ? (
          <View style={styles.suggestionBox}>
            <Text style={styles.suggestionHead}>
              {activePersona.emoji} {activePersona.name}의 다음 끼니 추천
            </Text>
            <Text style={styles.suggestionBody}>{suggestionText}</Text>
          </View>
        ) : null}
      </Card>

      {/* Learned Meal-Time Pattern & Proactive Reverse Recommendation */}
      <Card accentBorder={colors.accent}>
        <SectionHeader
          title="⏰ 내 식사 시간 맞춤 역추천"
          subtitle={
            state.meals.length > 0
              ? `누적 식단 ${state.meals.length}건에서 식사 시간을 자동 학습 중`
              : '식단을 기록할수록 내 밥 먹는 시간을 자동으로 학습해요'
          }
          right={
            <Badge
              label={`${proactiveRec.scheduledTimeText} ${proactiveRec.slotLabel}`}
              color={colors.accent}
              bg={colors.accentSoft}
            />
          }
        />

        <View style={styles.patternStrip}>
          {learnedPatterns.map((p) => (
            <View key={p.slot} style={styles.patternPill}>
              <Text style={styles.patternSlot}>{p.label}</Text>
              <Text style={styles.patternTime}>
                {formatHourMinute(p.hour, p.minute)}
              </Text>
              <Text style={styles.patternMeta}>
                {p.isLearned ? `${p.sampleCount}회 학습` : '기본'}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.proactiveBox}>
          <Text style={styles.proactiveMenu}>
            🍗 추천 분량: {proactiveRec.concreteMenu}
          </Text>
          <Text style={styles.proactivePitch}>
            {activePersona.emoji} {proactiveRec.personaPitch}
          </Text>
        </View>

        <View style={styles.mealReminderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.mealReminderTitle}>
              🔔 내 식사 시간에 맞춰 역추천 알림 받기
            </Text>
            <Text style={styles.mealReminderSub}>
              학습된 아침·점심·저녁 시간에 구체적 메뉴 알림 자동 발송 (서버 0원)
            </Text>
          </View>
          <Switch
            value={Boolean(state.schedule.mealReminderEnabled)}
            onValueChange={handleToggleMealReminders}
            trackColor={{ false: colors.surfaceBorder, true: colors.primaryDark }}
            thumbColor={
              state.schedule.mealReminderEnabled ? colors.primary : colors.textMuted
            }
          />
        </View>
        {mealReminderMsg ? (
          <Text style={styles.mealReminderMsg}>{mealReminderMsg}</Text>
        ) : null}
      </Card>

      {/* Meal Composer */}
      <Card>
        <SectionHeader
          title="식단 기록 & AI 매크로 분석"
          subtitle="텍스트나 음식 사진만 올리면 칼로리·탄단지와 피드백을 계산해요"
        />

        <View style={styles.slotTabs}>
          {SLOTS.map((s) => {
            const active = slot === s.id;
            return (
              <Pressable
                key={s.id}
                onPress={() => setSlot(s.id)}
                style={[styles.slotChip, active && styles.slotChipActive]}
              >
                <Text style={styles.slotEmoji}>{s.emoji}</Text>
                <Text style={[styles.slotLabel, active && styles.slotLabelActive]}>
                  {s.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="예: 닭가슴살 150g, 현미밥 한 공기, 계란후라이 2개"
          placeholderTextColor={colors.textMuted}
          style={styles.textArea}
          multiline
        />

        {imageUri ? (
          <View style={styles.previewWrap}>
            <Image source={{ uri: imageUri }} style={styles.previewImg} />
            <Pressable
              style={styles.removeImgBtn}
              onPress={() => setImageUri(undefined)}
            >
              <Text style={styles.removeImgText}>사진 제거 ✕</Text>
            </Pressable>
          </View>
        ) : null}

        <View style={styles.photoActions}>
          <Button
            title="📷 카메라 촬영"
            variant="secondary"
            size="sm"
            onPress={() => handlePickPhoto(true)}
            style={{ flex: 1 }}
          />
          <Button
            title="🖼️ 앨범에서 선택"
            variant="secondary"
            size="sm"
            onPress={() => handlePickPhoto(false)}
            style={{ flex: 1 }}
          />
        </View>

        {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

        <Button
          title={`${activePersona.emoji} AI 식단 분석 & 기록하기`}
          loading={analyzing}
          onPress={handleAnalyzeMeal}
          style={{ marginTop: spacing.md }}
        />

        <ExternalAIHandoffBar
          taskTitle="식단 매크로 분석 & 코칭"
          taskInstruction={`오늘 ${slot} 식단: ${
            description.trim() || '(첨부한 음식 사진을 분석해주세요)'
          }\n칼로리·탄수화물·단백질·지방을 추정하고, 오늘 남은 목표 대비 다음 끼니 팁을 캐릭터 말투로 알려주세요.`}
          hint="토큰이 없다면 버튼 한 번으로 내 체형·목표·식단 프롬프트를 복사해 원래 쓰던 AI 앱에 음식 사진과 함께 보내세요!"
        />
      </Card>

      {/* Meal Logs by Slot */}
      {SLOTS.map((s) => {
        const items = dayMeals.filter((m) => m.slot === s.id);
        return (
          <Card key={s.id}>
            <View style={styles.slotHeader}>
              <Text style={styles.slotTitle}>
                {s.emoji} {s.label}
              </Text>
              <Text style={styles.slotCount}>
                {items.length > 0
                  ? `${items.reduce((sum, x) => sum + x.macros.calories, 0)} kcal`
                  : '미기록'}
              </Text>
            </View>

            {items.length === 0 ? (
              <Text style={styles.emptySlot}>아직 {s.label} 기록이 없습니다.</Text>
            ) : (
              items.map((item) => (
                <View key={item.id} style={styles.mealItem}>
                  <View style={styles.mealTop}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={styles.mealTitle}>{item.title}</Text>
                        {item.isDemo ? (
                          <Badge
                            label="DEMO"
                            color={colors.warning}
                            bg={colors.warningSoft}
                          />
                        ) : null}
                      </View>
                      <Text style={styles.mealMacros}>
                        {item.macros.calories}kcal · 탄 {item.macros.carbs}g · 단{' '}
                        {item.macros.protein}g · 지 {item.macros.fat}g
                      </Text>
                    </View>
                    <Pressable onPress={() => deleteMeal(item.id)}>
                      <Text style={styles.deleteText}>삭제</Text>
                    </Pressable>
                  </View>

                  {item.imageUri ? (
                    <Image
                      source={{ uri: item.imageUri }}
                      style={styles.mealThumb}
                    />
                  ) : null}

                  <View style={styles.feedbackBox}>
                    <Text style={styles.feedbackText}>
                      {activePersona.emoji} {item.coachFeedback}
                    </Text>
                  </View>
                </View>
              ))
            )}
          </Card>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 32 },
  dateBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  dateBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceElevated,
  },
  dateBtnText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  dateTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  dateSub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  macroRow: { flexDirection: 'row', gap: spacing.md },
  macroCol: { flex: 1, gap: 5 },
  macroName: { color: colors.textSecondary, fontSize: 12 },
  macroVal: { color: colors.text, fontSize: 16, fontWeight: '800' },
  macroSubVal: { color: colors.text, fontSize: 13, fontWeight: '700' },
  suggestionBox: {
    marginTop: spacing.md,
    backgroundColor: colors.primarySoft,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  suggestionHead: { color: colors.primary, fontSize: 12, fontWeight: '800', marginBottom: 4 },
  suggestionBody: { color: colors.text, fontSize: 13, lineHeight: 20 },
  slotTabs: { flexDirection: 'row', gap: 8, marginBottom: spacing.md },
  slotChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 9,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  slotChipActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  slotEmoji: { fontSize: 14 },
  slotLabel: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  slotLabelActive: { color: colors.primary, fontWeight: '800' },
  textArea: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    color: colors.text,
    padding: spacing.md,
    minHeight: 74,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  previewWrap: { marginTop: spacing.md, position: 'relative' },
  previewImg: { width: '100%', height: 170, borderRadius: radii.md },
  removeImgBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(0,0,0,0.72)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  removeImgText: { color: colors.white, fontSize: 12, fontWeight: '700' },
  photoActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  errorText: { color: colors.danger, fontSize: 12, marginTop: spacing.sm },
  slotHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  slotTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
  slotCount: { color: colors.primary, fontSize: 13, fontWeight: '700' },
  emptySlot: { color: colors.textMuted, fontSize: 12 },
  mealItem: {
    marginTop: spacing.sm,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
    gap: 8,
  },
  mealTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  mealTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  mealMacros: { color: colors.textSecondary, fontSize: 12, marginTop: 3 },
  deleteText: { color: colors.danger, fontSize: 12, fontWeight: '600' },
  mealThumb: { width: '100%', height: 140, borderRadius: radii.md },
  feedbackBox: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  feedbackText: { color: colors.text, fontSize: 13, lineHeight: 19 },
  patternStrip: { flexDirection: 'row', gap: 8, marginBottom: spacing.md },
  patternPill: {
    flex: 1,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  patternSlot: { color: colors.textSecondary, fontSize: 11, fontWeight: '700' },
  patternTime: { color: colors.text, fontSize: 15, fontWeight: '800', marginTop: 2 },
  patternMeta: { color: colors.accent, fontSize: 10, marginTop: 2 },
  proactiveBox: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    borderLeftWidth: 3,
    borderLeftColor: colors.accent,
    gap: 6,
  },
  proactiveMenu: { color: colors.primary, fontSize: 13, fontWeight: '800' },
  proactivePitch: { color: colors.text, fontSize: 13, lineHeight: 20 },
  mealReminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
  },
  mealReminderTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
  mealReminderSub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  mealReminderMsg: { color: colors.accent, fontSize: 11, marginTop: 6, lineHeight: 16 },
});
