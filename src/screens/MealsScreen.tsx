import React, { useMemo, useState } from 'react';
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
import {
  Badge,
  Button,
  Card,
  ProgressBar,
  SectionHeader,
  Toggle,
} from '../components/ui/Primitives';
import { Icon } from '../components/ui/Icons';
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

const SLOTS: Array<{ id: MealSlot; label: string }> = [
  { id: 'breakfast', label: '아침' },
  { id: 'lunch', label: '점심' },
  { id: 'dinner', label: '저녁' },
  { id: 'snack', label: '간식' },
];

const SLOT_LABEL: Record<MealSlot, string> = {
  breakfast: '아침',
  lunch: '점심',
  dinner: '저녁',
  snack: '간식',
};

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
      setErrorMsg('먹은 음식을 입력하거나 사진을 첨부해주세요.');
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
      {/* Top Date Bar */}
      <View style={styles.dateBar}>
        <Pressable
          style={styles.dateIconBtn}
          onPress={() => setSelectedDate((d) => addDays(d, -1))}
          hitSlop={8}
        >
          <Icon name="chevronLeft" size={20} color={colors.text} />
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.dateTitle}>{formatKoreanDate(selectedDate)}</Text>
          <Text style={styles.dateSub}>
            남은 열량 {rem.calories}kcal · 단백질 {rem.protein}g
          </Text>
        </View>
        <Pressable
          style={styles.dateIconBtn}
          onPress={() => setSelectedDate((d) => addDays(d, 1))}
          hitSlop={8}
        >
          <Icon name="chevronRight" size={20} color={colors.text} />
        </Pressable>
      </View>

      {/* Daily Nutrition Summary */}
      <Card>
        <SectionHeader
          title="일일 영양"
          right={
            <Pressable
              onPress={handleSuggestNextMeal}
              disabled={suggesting}
              hitSlop={6}
            >
              <Text style={styles.linkText}>
                {suggesting ? '추천 중...' : '다음 끼니 추천'}
              </Text>
            </Pressable>
          }
        />

        <View style={styles.macroGrid}>
          <View style={styles.macroCol}>
            <Text style={styles.macroVal}>{consumed.calories}</Text>
            <Text style={styles.macroName}>칼로리 / {targets.calories}</Text>
            <ProgressBar
              value={consumed.calories}
              max={targets.calories}
              color={colors.white}
            />
          </View>
          <View style={styles.macroCol}>
            <Text style={styles.macroVal}>{consumed.protein}g</Text>
            <Text style={styles.macroName}>단백질 / {targets.protein}g</Text>
            <ProgressBar
              value={consumed.protein}
              max={targets.protein}
              color={colors.primary}
            />
          </View>
        </View>

        <View style={[styles.macroGrid, { marginTop: spacing.md }]}>
          <View style={styles.macroCol}>
            <Text style={styles.macroSubVal}>
              {consumed.carbs}g{' '}
              <Text style={styles.macroTarget}>/ {targets.carbs}g</Text>
            </Text>
            <Text style={styles.macroName}>탄수화물</Text>
            <ProgressBar
              value={consumed.carbs}
              max={targets.carbs}
              color={colors.textSecondary}
              height={2}
            />
          </View>
          <View style={styles.macroCol}>
            <Text style={styles.macroSubVal}>
              {consumed.fat}g{' '}
              <Text style={styles.macroTarget}>/ {targets.fat}g</Text>
            </Text>
            <Text style={styles.macroName}>지방</Text>
            <ProgressBar
              value={consumed.fat}
              max={targets.fat}
              color={colors.textSecondary}
              height={2}
            />
          </View>
        </View>

        {suggestionText ? (
          <View style={styles.callout}>
            <Text style={styles.calloutHead}>{activePersona.name} 추천</Text>
            <Text style={styles.calloutBody}>{suggestionText}</Text>
          </View>
        ) : null}
      </Card>

      {/* Meal Composer */}
      <Card>
        <SectionHeader title="식단 기록" />

        <View style={styles.slotTabs}>
          {SLOTS.map((s) => {
            const active = slot === s.id;
            return (
              <Pressable
                key={s.id}
                onPress={() => setSlot(s.id)}
                style={[styles.slotChip, active && styles.slotChipActive]}
              >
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
          placeholder="먹은 음식을 적거나 사진을 올려보세요 (예: 닭가슴살 150g, 현미밥)"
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
              hitSlop={6}
            >
              <Icon name="close" size={16} color={colors.white} />
            </Pressable>
          </View>
        ) : null}

        <View style={styles.photoRow}>
          <Pressable
            style={styles.mediaBtn}
            onPress={() => handlePickPhoto(true)}
          >
            <Icon name="camera" size={17} color={colors.text} />
            <Text style={styles.mediaBtnText}>카메라</Text>
          </Pressable>
          <Pressable
            style={styles.mediaBtn}
            onPress={() => handlePickPhoto(false)}
          >
            <Icon name="image" size={17} color={colors.text} />
            <Text style={styles.mediaBtnText}>앨범</Text>
          </Pressable>
        </View>

        {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

        <Button
          title="AI 분석 & 기록"
          loading={analyzing}
          onPress={handleAnalyzeMeal}
          style={{ marginTop: spacing.md }}
        />

        <ExternalAIHandoffBar
          taskTitle="식단 매크로 분석 & 코칭"
          taskInstruction={`오늘 ${slot} 식단: ${
            description.trim() || '(첨부한 음식 사진을 분석해주세요)'
          }\n칼로리·탄수화물·단백질·지방을 추정하고, 오늘 남은 목표 대비 다음 끼니 팁을 캐릭터 말투로 알려주세요.`}
        />
      </Card>

      {/* Meal Feed */}
      <Card>
        <SectionHeader
          title="오늘의 기록"
          subtitle={dayMeals.length > 0 ? `${dayMeals.length}끼` : undefined}
        />

        {dayMeals.length === 0 ? (
          <Text style={styles.emptyFeed}>
            아직 기록된 식단이 없어요. 위에서 첫 끼니를 올려보세요.
          </Text>
        ) : (
          <View style={styles.feedList}>
            {dayMeals.map((item) => (
              <View key={item.id} style={styles.mealPost}>
                <View style={styles.mealTop}>
                  <View style={{ flex: 1 }}>
                    <View style={styles.mealTitleRow}>
                      <Badge label={SLOT_LABEL[item.slot]} />
                      <Text style={styles.mealTitle} numberOfLines={1}>
                        {item.title}
                      </Text>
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
                  <Pressable onPress={() => deleteMeal(item.id)} hitSlop={8}>
                    <Icon name="trash" size={16} color={colors.textMuted} />
                  </Pressable>
                </View>

                {item.imageUri ? (
                  <Image
                    source={{ uri: item.imageUri }}
                    style={styles.mealThumb}
                  />
                ) : null}

                <Text style={styles.commentLine}>
                  <Text style={styles.commentAuthor}>{activePersona.name} </Text>
                  {item.coachFeedback}
                </Text>
              </View>
            ))}
          </View>
        )}
      </Card>

      {/* Meal Time Pattern & Notification */}
      <Card style={{ borderBottomWidth: 0 }}>
        <SectionHeader
          title="식사 시간 패턴"
          subtitle={`${proactiveRec.scheduledTimeText} ${proactiveRec.slotLabel} 추천`}
        />

        <View style={styles.patternStrip}>
          {learnedPatterns.map((p) => (
            <View key={p.slot} style={styles.patternCell}>
              <Text style={styles.patternTime}>
                {formatHourMinute(p.hour, p.minute)}
              </Text>
              <Text style={styles.patternSlot}>
                {p.label} · {p.isLearned ? `${p.sampleCount}회` : '기본'}
              </Text>
            </View>
          ))}
        </View>

        <View style={styles.callout}>
          <Text style={styles.calloutHead}>{proactiveRec.concreteMenu}</Text>
          <Text style={styles.calloutBody}>{proactiveRec.personaPitch}</Text>
        </View>

        <View style={styles.reminderRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.reminderTitle}>식사 시간 맞춤 알림</Text>
            <Text style={styles.reminderSub}>
              학습된 시간에 메뉴 추천 로컬 알림 발송
            </Text>
          </View>
          <Toggle
            value={Boolean(state.schedule.mealReminderEnabled)}
            onValueChange={handleToggleMealReminders}
          />
        </View>
        {mealReminderMsg ? (
          <Text style={styles.reminderMsg}>{mealReminderMsg}</Text>
        ) : null}
      </Card>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { paddingBottom: 32 },
  dateBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  dateIconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateTitle: { color: colors.white, fontSize: 16, fontWeight: '700' },
  dateSub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  linkText: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  macroGrid: { flexDirection: 'row', gap: spacing.lg },
  macroCol: { flex: 1, gap: 5 },
  macroVal: { color: colors.white, fontSize: 22, fontWeight: '700', letterSpacing: -0.5 },
  macroSubVal: { color: colors.text, fontSize: 15, fontWeight: '600' },
  macroTarget: { color: colors.textMuted, fontSize: 12, fontWeight: '400' },
  macroName: { color: colors.textMuted, fontSize: 11 },
  callout: {
    marginTop: spacing.md,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 4,
  },
  calloutHead: { color: colors.white, fontSize: 13, fontWeight: '600' },
  calloutBody: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  slotTabs: { flexDirection: 'row', gap: 6, marginBottom: spacing.md },
  slotChip: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
  },
  slotChipActive: {
    backgroundColor: colors.white,
  },
  slotLabel: { color: colors.textSecondary, fontSize: 13, fontWeight: '600' },
  slotLabelActive: { color: colors.black, fontWeight: '700' },
  textArea: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    color: colors.text,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    minHeight: 72,
    fontSize: 14,
    textAlignVertical: 'top',
  },
  previewWrap: { marginTop: spacing.md, position: 'relative' },
  previewImg: { width: '100%', height: 220, borderRadius: radii.md },
  removeImgBtn: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  mediaBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.sm,
    paddingVertical: 10,
  },
  mediaBtnText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  errorText: { color: colors.danger, fontSize: 12, marginTop: spacing.sm },
  emptyFeed: { color: colors.textMuted, fontSize: 13, paddingVertical: 8 },
  feedList: { gap: spacing.lg },
  mealPost: {
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
    gap: 10,
  },
  mealTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  mealTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  mealTitle: { color: colors.white, fontSize: 14, fontWeight: '600' },
  mealMacros: { color: colors.textMuted, fontSize: 12, marginTop: 4 },
  mealThumb: { width: '100%', height: 220, borderRadius: radii.md },
  commentLine: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
  commentAuthor: { color: colors.white, fontWeight: '700' },
  patternStrip: {
    flexDirection: 'row',
    paddingVertical: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderColor: colors.surfaceBorder,
  },
  patternCell: { flex: 1, alignItems: 'center', gap: 2 },
  patternTime: { color: colors.white, fontSize: 16, fontWeight: '700' },
  patternSlot: { color: colors.textMuted, fontSize: 11 },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  reminderTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
  reminderSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  reminderMsg: { color: colors.primary, fontSize: 11, marginTop: 6, lineHeight: 16 },
});
