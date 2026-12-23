import React, { useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import { useApp } from '../store/AppContext';
import {
  Button,
  Card,
  PersonaAvatar,
  SectionHeader,
  Toggle,
} from '../components/ui/Primitives';
import { Icon, StoryRing } from '../components/ui/Icons';
import {
  AIProviderId,
  BiologicalSex,
  ExperienceLevel,
  FitnessGoal,
  MbtiGroup,
  TrainerPersona,
} from '../types';
import { MBTI_GROUPS } from '../personas/builtInPersonas';
import { DEFAULT_MODELS } from '../services/storage/secureStorage';
import { testAIConnection } from '../services/ai/client';
import { calculateGoalPlan, calculateMacroTargets, GOAL_LABELS } from '../utils/nutrition';
import { COACHING_INTENSITIES, ORDERED_INTENSITIES } from '../utils/weeklyPlan';
import { createId, formatDateKey } from '../utils/date';
import { syncWorkoutReminders } from '../services/notifications/reminderService';

const PROVIDERS: Array<{ id: AIProviderId; label: string; badge: string }> = [
  { id: 'gemini', label: 'Google Gemini', badge: '무료 · 영상 지원' },
  { id: 'openai', label: 'OpenAI', badge: 'GPT-6' },
  { id: 'anthropic', label: 'Anthropic', badge: 'Claude' },
  { id: 'custom', label: '커스텀 (BYOA)', badge: 'OpenRouter · Ollama' },
];

const MODEL_OPTIONS: Record<
  AIProviderId,
  Array<{ id: string; label: string; desc: string }>
> = {
  gemini: [
    { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', desc: '추천 · 무료/빠름 · 사진 OK' },
    { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', desc: '무료 · 더 똑똑한 분석' },
    { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', desc: '무료 · 안정 모델' },
  ],
  openai: [
    { id: 'gpt-6-luna', label: 'GPT-6 Luna', desc: '추천 · 유료 · 사진 OK' },
    { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra', desc: '유료 · 균형형' },
    { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol', desc: '유료 · 고정밀 비전' },
  ],
  anthropic: [
    { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', desc: '추천 · 유료 · 자연스러운 한국어' },
    { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', desc: '유료 · 가장 정밀한 코칭' },
    { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', desc: '유료 · 빠르고 저렴' },
  ],
  custom: [
    { id: 'google/gemini-3.5-flash-lite', label: 'OpenRouter · Gemini 3.5 Flash-Lite', desc: '통합 키 추천' },
    { id: 'openai/gpt-6-luna', label: 'OpenRouter · GPT-6 Luna', desc: '통합 키 가성비' },
    { id: 'anthropic/claude-sonnet-5.5', label: 'OpenRouter · Claude Sonnet 5.5', desc: '통합 키 고품질' },
    { id: 'llama3.2-vision', label: 'Ollama · Llama 3.2 Vision', desc: '무료 로컬 AI' },
  ],
};

const CUSTOM_PRESETS = [
  {
    name: 'OpenRouter',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'google/gemini-3.5-flash-lite',
  },
  {
    name: '로컬 Ollama',
    url: 'http://localhost:11434/v1/chat/completions',
    model: 'llama3.2-vision',
  },
];

export const SettingsScreen: React.FC = () => {
  const {
    state,
    aiConfig,
    activePersona,
    allPersonas,
    updateAIConfig,
    updateProfile,
    selectPersona,
    upsertCustomPersona,
    deleteCustomPersona,
    exportBackup,
    importBackup,
    resetAllData,
  } = useApp();

  const [showGuide, setShowGuide] = useState(!aiConfig.apiKey);
  const [showAdvancedAI, setShowAdvancedAI] = useState(aiConfig.provider !== 'gemini');
  const [showApiKey, setShowApiKey] = useState(false);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [customModelMode, setCustomModelMode] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  const [mbtiFilter, setMbtiFilter] = useState<'all' | MbtiGroup>('all');
  const [showAllTrainers, setShowAllTrainers] = useState(false);
  const [showPersonaForm, setShowPersonaForm] = useState(false);
  const [pName, setPName] = useState('');
  const [pTitle, setPTitle] = useState('');
  const [pMbti, setPMbti] = useState('');
  const [pEmoji, setPEmoji] = useState('🏋️');
  const [pCatchphrase, setPCatchphrase] = useState('');
  const [pPrompt, setPPrompt] = useState('');

  const filteredPersonas = useMemo(
    () =>
      mbtiFilter === 'all'
        ? allPersonas
        : allPersonas.filter((p) => p.mbtiGroup === mbtiFilter || p.isCustom),
    [allPersonas, mbtiFilter]
  );

  const [backupText, setBackupText] = useState('');
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

  const macroTargets = useMemo(
    () => calculateMacroTargets(state.profile, state.schedule.weeklyTargetCount),
    [state.profile, state.schedule.weeklyTargetCount]
  );

  const goalPlan = useMemo(
    () => calculateGoalPlan(state.profile),
    [state.profile]
  );

  const handleSetPlanWeeks = (weeks: number) => {
    const today = formatDateKey();
    const fallbackTarget =
      state.profile.targetWeightKg ??
      (state.profile.goal === 'cut'
        ? Math.max(40, Math.round(state.profile.weightKg - 4))
        : state.profile.goal === 'maintain'
          ? state.profile.weightKg
          : Math.round(state.profile.weightKg + 3));
    updateProfile({
      planWeeks: weeks,
      targetWeightKg: fallbackTarget,
      planStartDate: state.profile.planStartDate || today,
      planStartWeightKg: state.profile.planStartWeightKg || state.profile.weightKg,
    });
  };

  const handleSelectProvider = async (provider: AIProviderId) => {
    setCustomModelMode(false);
    await updateAIConfig({
      provider,
      model: DEFAULT_MODELS[provider],
    });
    setTestResult(null);
  };

  const currentModelOption = useMemo(
    () =>
      MODEL_OPTIONS[aiConfig.provider].find((m) => m.id === aiConfig.model),
    [aiConfig.provider, aiConfig.model]
  );

  const handleSaveKey = async (rawKey: string) => {
    const cleaned = rawKey
      .replace(/^Bearer\s+/i, '')
      .replace(/[^\x21-\x7E]/g, '')
      .replace(/["'`]/g, '');

    let nextProvider = aiConfig.provider;
    let nextModel = aiConfig.model;
    let nextCustomUrl = aiConfig.customBaseUrl;

    if (cleaned.startsWith('AIza')) {
      nextProvider = 'gemini';
      if (aiConfig.provider !== 'gemini') nextModel = DEFAULT_MODELS.gemini;
    } else if (cleaned.startsWith('sk-ant-')) {
      nextProvider = 'anthropic';
      if (aiConfig.provider !== 'anthropic') nextModel = DEFAULT_MODELS.anthropic;
    } else if (cleaned.startsWith('sk-or-')) {
      nextProvider = 'custom';
      nextCustomUrl = 'https://openrouter.ai/api/v1/chat/completions';
      if (aiConfig.provider !== 'custom') nextModel = 'google/gemini-3.5-flash-lite';
    } else if (cleaned.startsWith('sk-')) {
      nextProvider = 'openai';
      if (aiConfig.provider !== 'openai') nextModel = DEFAULT_MODELS.openai;
    }

    await updateAIConfig({
      apiKey: cleaned,
      provider: nextProvider,
      model: nextModel,
      customBaseUrl: nextCustomUrl,
      demoMode: cleaned ? false : aiConfig.demoMode,
    });
  };

  const handleTestConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await testAIConnection(aiConfig, activePersona);
      setTestResult({
        ok: res.ok,
        msg: res.ok
          ? `${res.providerLabel} 연결 성공 · "${res.message}"`
          : res.message,
      });
      if (res.ok && aiConfig.demoMode) {
        await updateAIConfig({ demoMode: false });
      }
    } finally {
      setTesting(false);
    }
  };

  const handleCreateCustomPersona = () => {
    if (!pName.trim() || !pPrompt.trim()) {
      Alert.alert('입력 필요', '캐릭터 이름과 말투/지시문을 입력해주세요.');
      return;
    }
    const persona: TrainerPersona = {
      id: createId('persona'),
      name: pName.trim(),
      title: pTitle.trim() || '커스텀 트레이너',
      mbti: pMbti.trim().toUpperCase().slice(0, 4) || undefined,
      emoji: pEmoji.trim() || '🏋️',
      accentColor: colors.primary,
      tagline: pCatchphrase.trim() || '나만의 맞춤형 트레이너',
      toneDescription: '커스텀 캐릭터',
      catchphrase: pCatchphrase.trim() || `${pName.trim()} 트레이너 출동!`,
      systemPrompt: pPrompt.trim(),
      morningCheerTemplates: [
        `${pName.trim()}: 오늘 {muscle} 하는 날입니다! 지금 바로 시작해봅시다!`,
      ],
      eveningCheckTemplates: [
        `${pName.trim()}: 오늘 {muscle} 체크 완료하셨나요?`,
      ],
      isCustom: true,
    };
    upsertCustomPersona(persona);
    setPName('');
    setPTitle('');
    setPMbti('');
    setPEmoji('🏋️');
    setPCatchphrase('');
    setPPrompt('');
    setShowPersonaForm(false);
  };

  const handleSelectPersona = async (personaId: string) => {
    selectPersona(personaId);
    const chosen = allPersonas.find((p) => p.id === personaId);
    if (chosen && state.schedule.reminderEnabled) {
      await syncWorkoutReminders(state.schedule, chosen);
    }
  };

  const handleExportBackup = async () => {
    const json = exportBackup();
    setBackupText(json);
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(json);
        setBackupMsg('백업 JSON을 클립보드에 복사했어요.');
        return;
      } catch {
        // fall through
      }
    }
    if (Platform.OS !== 'web') {
      try {
        await Share.share({ message: json, title: 'MuscleMemory 로컬 백업' });
        setBackupMsg('백업 데이터를 내보냈어요.');
        return;
      } catch {
        // fall through
      }
    }
    setBackupMsg('아래 칸에 백업 JSON이 생성됐어요.');
  };

  const handleImportBackup = () => {
    try {
      importBackup(backupText);
      setBackupMsg('백업 복원이 완료됐어요.');
    } catch (err) {
      setBackupMsg(
        err instanceof Error ? err.message : 'JSON 형식을 확인해주세요.'
      );
    }
  };

  const handleConfirmReset = () => {
    if (Platform.OS === 'web') {
      resetAllData();
      setBackupMsg('모든 로컬 기록이 초기화됐어요.');
      return;
    }
    Alert.alert('전체 초기화', '모든 식단·운동·자세 기록을 삭제할까요?', [
      { text: '취소', style: 'cancel' },
      { text: '삭제', style: 'destructive', onPress: resetAllData },
    ]);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Instagram Profile Header */}
      <View style={styles.profileHeader}>
        <View style={styles.profileTop}>
          <StoryRing size={68} active>
            <PersonaAvatar persona={activePersona} size={66} />
          </StoryRing>
          <View style={styles.profileStats}>
            <View style={styles.profileStat}>
              <Text style={styles.profileStatVal}>{macroTargets.calories}</Text>
              <Text style={styles.profileStatLbl}>목표 kcal</Text>
            </View>
            <View style={styles.profileStat}>
              <Text style={styles.profileStatVal}>{macroTargets.protein}g</Text>
              <Text style={styles.profileStatLbl}>단백질</Text>
            </View>
            <View style={styles.profileStat}>
              <Text style={styles.profileStatVal}>주 {state.schedule.weeklyTargetCount}회</Text>
              <Text style={styles.profileStatLbl}>운동</Text>
            </View>
          </View>
        </View>
        <Text style={styles.profileName}>{state.profile.nickname || '회원님'}</Text>
        <Text style={styles.profileBio}>
          {state.profile.heightCm}cm · {state.profile.weightKg}kg · {GOAL_LABELS[state.profile.goal]} · 담당 {activePersona.name}
        </Text>
      </View>

      {/* 1. AI Connection */}
      <Card>
        <SectionHeader
          title="AI 연결"
          subtitle="키는 기기 안에만 안전하게 보관돼요"
          right={
            <Pressable onPress={() => setShowGuide((v) => !v)} hitSlop={6}>
              <Text style={styles.linkText}>
                {showGuide ? '가이드 닫기' : '무료 키 발급'}
              </Text>
            </Pressable>
          }
        />

        {showGuide ? (
          <View style={styles.guideBox}>
            <Text style={styles.guideTitle}>무료 Google AI 키 30초 연결</Text>
            <Text style={styles.guideStep}>1. Google AI Studio 열기 (카드 등록 불필요)</Text>
            <Text style={styles.guideStep}>2. 구글 로그인 후 Create API key 복사</Text>
            <Text style={styles.guideStep}>3. 아래 칸에 붙여넣고 연결 테스트</Text>
            <Button
              title="Google AI Studio 열기"
              variant="secondary"
              size="sm"
              onPress={() => Linking.openURL('https://aistudio.google.com/apikey')}
              style={{ marginTop: spacing.sm }}
            />
          </View>
        ) : null}

        <Text style={styles.label}>
          {aiConfig.provider === 'custom'
            ? '인증 토큰 (로컬 Ollama는 비워도 됨)'
            : `${aiConfig.provider.toUpperCase()} API 키`}
        </Text>
        <View style={styles.keyInputRow}>
          <TextInput
            value={aiConfig.apiKey}
            onChangeText={handleSaveKey}
            placeholder={
              aiConfig.provider === 'gemini'
                ? 'AIza... 키 붙여넣기'
                : aiConfig.provider === 'openai'
                  ? 'sk-...'
                  : aiConfig.provider === 'anthropic'
                    ? 'sk-ant-...'
                    : 'Bearer 토큰 (선택)'
            }
            placeholderTextColor={colors.textMuted}
            secureTextEntry={Platform.OS !== 'web' ? !showApiKey : false}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="off"
            textContentType="none"
            style={[
              styles.input,
              { flex: 1 },
              Platform.OS === 'web' && !showApiKey
                ? ({ WebkitTextSecurity: 'disc' } as object)
                : null,
            ]}
          />
          <Pressable
            onPress={() => setShowApiKey((v) => !v)}
            style={styles.inlineBtn}
          >
            <Text style={styles.inlineBtnText}>{showApiKey ? '숨김' : '보기'}</Text>
          </Pressable>
          {aiConfig.apiKey ? (
            <Pressable
              onPress={() => {
                updateAIConfig({ apiKey: '', demoMode: true });
                setTestResult(null);
              }}
              style={styles.inlineBtn}
            >
              <Text style={[styles.inlineBtnText, { color: colors.danger }]}>삭제</Text>
            </Pressable>
          ) : null}
        </View>

        {aiConfig.apiKey ? (
          aiConfig.provider === 'gemini' && !aiConfig.apiKey.startsWith('AIza') ? (
            <Text style={styles.keyWarnText}>
              Gemini 키는 “AIza”로 시작해야 해요. 키를 지우고 다시 넣어주세요.
            </Text>
          ) : (
            <Text style={styles.keyOkText}>
              {aiConfig.provider.toUpperCase()} 키 연결됨 ({aiConfig.apiKey.slice(0, 6)}... · {aiConfig.apiKey.length}자)
            </Text>
          )
        ) : null}

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchTitle}>체험 모드</Text>
            <Text style={styles.switchSub}>키 없이 미리 써보기</Text>
          </View>
          <Toggle
            value={aiConfig.demoMode}
            onValueChange={(v) => updateAIConfig({ demoMode: v })}
          />
        </View>

        <Button
          title="AI 연결 테스트"
          loading={testing}
          onPress={handleTestConnection}
          style={{ marginTop: spacing.md }}
        />

        {testResult ? (
          <View style={styles.testBox}>
            <Text
              style={[
                styles.testText,
                { color: testResult.ok ? colors.success : colors.danger },
              ]}
            >
              {testResult.msg}
            </Text>
          </View>
        ) : null}

        <Pressable
          style={styles.advancedToggle}
          onPress={() => setShowAdvancedAI((v) => !v)}
        >
          <Text style={styles.advancedToggleText}>
            다른 AI · 모델 설정 ({currentModelOption?.label ?? aiConfig.model})
          </Text>
          <Icon
            name={showAdvancedAI ? 'chevronUp' : 'chevronDown'}
            size={16}
            color={colors.textMuted}
          />
        </Pressable>

        {showAdvancedAI ? (
          <View style={styles.advancedBox}>
            <Text style={styles.label}>AI 프로바이더</Text>
            <View style={styles.providerGrid}>
              {PROVIDERS.map((p) => {
                const active = aiConfig.provider === p.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => handleSelectProvider(p.id)}
                    style={[styles.providerBtn, active && styles.providerBtnActive]}
                  >
                    <Text
                      style={[
                        styles.providerName,
                        active && { color: colors.black },
                      ]}
                    >
                      {p.label}
                    </Text>
                    <Text
                      style={[
                        styles.providerBadge,
                        active && { color: colors.surfaceMuted },
                      ]}
                    >
                      {p.badge}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.label, { marginTop: spacing.md }]}>모델</Text>
            <Pressable
              onPress={() => setModelPickerOpen(true)}
              style={styles.selectBox}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.selectValue}>
                  {currentModelOption ? currentModelOption.label : aiConfig.model || '모델 선택'}
                </Text>
                <Text style={styles.selectSub}>
                  {currentModelOption ? currentModelOption.desc : '직접 입력된 모델'}
                </Text>
              </View>
              <Icon name="chevronRight" size={16} color={colors.textMuted} />
            </Pressable>

            {customModelMode ? (
              <TextInput
                value={aiConfig.model}
                onChangeText={(model) => updateAIConfig({ model })}
                placeholder={DEFAULT_MODELS[aiConfig.provider]}
                placeholderTextColor={colors.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={[styles.input, { marginTop: spacing.sm }]}
              />
            ) : null}

            {aiConfig.provider === 'custom' ? (
              <>
                <Text style={[styles.label, { marginTop: spacing.md }]}>
                  커스텀 엔드포인트 URL
                </Text>
                <View style={styles.presetRow}>
                  {CUSTOM_PRESETS.map((pr) => (
                    <Pressable
                      key={pr.name}
                      style={styles.smallChip}
                      onPress={() =>
                        updateAIConfig({
                          customBaseUrl: pr.url,
                          model: pr.model,
                        })
                      }
                    >
                      <Text style={styles.smallChipText}>{pr.name}</Text>
                    </Pressable>
                  ))}
                </View>
                <TextInput
                  value={aiConfig.customBaseUrl}
                  onChangeText={(customBaseUrl) => updateAIConfig({ customBaseUrl })}
                  placeholder="https://my-agent.example.com/v1/chat/completions"
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  style={styles.input}
                />

                <Text style={[styles.label, { marginTop: spacing.sm }]}>
                  추가 헤더 JSON (선택)
                </Text>
                <TextInput
                  value={aiConfig.customHeadersJson}
                  onChangeText={(customHeadersJson) =>
                    updateAIConfig({ customHeadersJson })
                  }
                  placeholder='{"X-Agent-Id": "trainer-01"}'
                  placeholderTextColor={colors.textMuted}
                  autoCapitalize="none"
                  style={styles.input}
                />
              </>
            ) : null}
          </View>
        ) : null}
      </Card>

      {/* 2. MBTI Trainer Picker */}
      <Card>
        <SectionHeader
          title="담당 트레이너 (MBTI)"
          subtitle={
            activePersona.mbti
              ? `현재 담당: ${activePersona.name} (${activePersona.mbti})`
              : `현재 담당: ${activePersona.name}`
          }
          right={
            <Pressable onPress={() => setShowPersonaForm((v) => !v)} hitSlop={6}>
              <Text style={styles.linkText}>
                {showPersonaForm ? '취소' : '+ 만들기'}
              </Text>
            </Pressable>
          }
        />

        {showPersonaForm ? (
          <View style={styles.customPersonaBox}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={pMbti}
                onChangeText={setPMbti}
                placeholder="MBTI"
                placeholderTextColor={colors.textMuted}
                autoCapitalize="characters"
                maxLength={4}
                style={[styles.input, { width: 72, textAlign: 'center' }]}
              />
              <TextInput
                value={pName}
                onChangeText={setPName}
                placeholder="이름 (예: 철수 관장)"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { flex: 1 }]}
              />
            </View>
            <TextInput
              value={pTitle}
              onChangeText={setPTitle}
              placeholder="직함 (예: 크로스핏 코치)"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <TextInput
              value={pCatchphrase}
              onChangeText={setPCatchphrase}
              placeholder="대표 대사 한 줄"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
            <TextInput
              value={pPrompt}
              onChangeText={setPPrompt}
              placeholder="말투와 성격 (예: 사투리를 쓰는 따뜻한 파워리프팅 코치)"
              placeholderTextColor={colors.textMuted}
              multiline
              style={[styles.input, { minHeight: 72, textAlignVertical: 'top' }]}
            />
            <Button
              title="저장 & 적용"
              size="sm"
              onPress={handleCreateCustomPersona}
            />
          </View>
        ) : null}

        {/* Current Active Trainer Summary */}
        <Pressable
          onPress={() => setShowAllTrainers((v) => !v)}
          style={styles.activeTrainerBox}
        >
          <StoryRing size={44} active>
            <PersonaAvatar persona={activePersona} size={42} />
          </StoryRing>
          <View style={{ flex: 1 }}>
            <View style={styles.personaTitleRow}>
              <Text style={styles.personaRowName}>{activePersona.name}</Text>
              {activePersona.mbti ? (
                <Text style={styles.mbtiPill}>{activePersona.mbti}</Text>
              ) : null}
            </View>
            <Text style={styles.personaRowDesc} numberOfLines={1}>
              {activePersona.title} · {activePersona.tagline}
            </Text>
          </View>
          <Text style={styles.changeTrainerText}>
            {showAllTrainers ? '닫기' : '변경'}
          </Text>
        </Pressable>

        {showAllTrainers ? (
          <View style={styles.trainerPickerBody}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.mbtiTabs}
            >
              {MBTI_GROUPS.map((g) => {
                const active = mbtiFilter === g.id;
                return (
                  <Pressable
                    key={g.id}
                    onPress={() => setMbtiFilter(g.id)}
                    style={[styles.mbtiTab, active && styles.mbtiTabActive]}
                  >
                    <Text
                      style={[
                        styles.mbtiTabText,
                        active && styles.mbtiTabTextActive,
                      ]}
                    >
                      {g.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            <View>
              {filteredPersonas.map((p, idx) => {
                const selected = p.id === activePersona.id;
                return (
                  <Pressable
                    key={p.id}
                    onPress={() => handleSelectPersona(p.id)}
                    style={[
                      styles.personaRow,
                      idx > 0 && styles.personaRowBorder,
                    ]}
                  >
                    <StoryRing size={38} active={selected}>
                      <PersonaAvatar persona={p} size={36} />
                    </StoryRing>
                    <View style={{ flex: 1 }}>
                      <View style={styles.personaTitleRow}>
                        <Text style={styles.personaRowName}>{p.name}</Text>
                        {p.mbti ? (
                          <Text style={styles.mbtiPill}>{p.mbti}</Text>
                        ) : null}
                      </View>
                      <Text style={styles.personaRowDesc} numberOfLines={1}>
                        {p.title} · {p.tagline}
                      </Text>
                    </View>
                    {p.isCustom ? (
                      <Pressable onPress={() => deleteCustomPersona(p.id)} hitSlop={8}>
                        <Icon name="trash" size={16} color={colors.danger} />
                      </Pressable>
                    ) : selected ? (
                      <Icon name="check" size={18} color={colors.primary} strokeWidth={2.4} />
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
      </Card>

      {/* 3. Body Profile */}
      <Card>
        <SectionHeader title="내 몸 정보" />

        <Text style={styles.label}>닉네임</Text>
        <TextInput
          value={state.profile.nickname}
          onChangeText={(nickname) => updateProfile({ nickname })}
          placeholder="회원님"
          placeholderTextColor={colors.textMuted}
          style={styles.input}
        />

        <View style={styles.tripleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>키 (cm)</Text>
            <TextInput
              value={String(state.profile.heightCm)}
              onChangeText={(v) => updateProfile({ heightCm: Number(v) || 0 })}
              keyboardType="numeric"
              style={styles.input}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>체중 (kg)</Text>
            <TextInput
              value={String(state.profile.weightKg)}
              onChangeText={(v) => updateProfile({ weightKg: Number(v) || 0 })}
              keyboardType="numeric"
              style={styles.input}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>나이</Text>
            <TextInput
              value={String(state.profile.age)}
              onChangeText={(v) => updateProfile({ age: Number(v) || 0 })}
              keyboardType="numeric"
              style={styles.input}
            />
          </View>
        </View>

        <Text style={[styles.label, { marginTop: spacing.md }]}>성별</Text>
        <View style={styles.optionRow}>
          {(
            [
              ['male', '남성'],
              ['female', '여성'],
              ['unspecified', '비공개'],
            ] as Array<[BiologicalSex, string]>
          ).map(([id, lbl]) => (
            <Pressable
              key={id}
              onPress={() => updateProfile({ sex: id })}
              style={[
                styles.optionBtn,
                state.profile.sex === id && styles.optionBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.optionText,
                  state.profile.sex === id && styles.optionTextActive,
                ]}
              >
                {lbl}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { marginTop: spacing.md }]}>운동 목표</Text>
        <View style={styles.goalGrid}>
          {(Object.keys(GOAL_LABELS) as FitnessGoal[]).map((g) => {
            const active = state.profile.goal === g;
            return (
              <Pressable
                key={g}
                onPress={() => updateProfile({ goal: g })}
                style={[styles.goalChip, active && styles.optionBtnActive]}
              >
                <Text
                  style={[styles.optionText, active && styles.optionTextActive]}
                >
                  {GOAL_LABELS[g]}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.planHeaderRow}>
          <Text style={[styles.label, { marginTop: spacing.md, marginBottom: 0 }]}>
            목표 체중 & 기간 플랜
          </Text>
          {goalPlan ? (
            <Pressable
              onPress={() =>
                updateProfile({
                  targetWeightKg: undefined,
                  planWeeks: undefined,
                  planStartDate: undefined,
                  planStartWeightKg: undefined,
                  adaptiveCalorieOffset: 0,
                  weeklyPushNote: undefined,
                  weeklyExtraSessions: 0,
                })
              }
              hitSlop={6}
            >
              <Text style={styles.resetPlanText}>초기화</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.planInputsRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.subLabel}>목표 체중 (kg)</Text>
            <TextInput
              value={
                state.profile.targetWeightKg
                  ? String(state.profile.targetWeightKg)
                  : ''
              }
              onChangeText={(v) => {
                const n = Number(v);
                updateProfile({
                  targetWeightKg: n > 0 ? n : undefined,
                  planWeeks: state.profile.planWeeks || (n > 0 ? 12 : undefined),
                  planStartDate: state.profile.planStartDate || formatDateKey(),
                  planStartWeightKg:
                    state.profile.planStartWeightKg || state.profile.weightKg,
                });
              }}
              keyboardType="numeric"
              placeholder={
                state.profile.goal === 'cut'
                  ? `예: ${Math.max(40, state.profile.weightKg - 5)}`
                  : `예: ${state.profile.weightKg + 3}`
              }
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.subLabel}>기간 (주)</Text>
            <TextInput
              value={
                state.profile.planWeeks ? String(state.profile.planWeeks) : ''
              }
              onChangeText={(v) => {
                const n = Number(v);
                if (n > 0) handleSetPlanWeeks(Math.min(52, Math.round(n)));
                else updateProfile({ planWeeks: undefined });
              }}
              keyboardType="numeric"
              placeholder="예: 12"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
            />
          </View>
        </View>

        <View style={[styles.optionRow, { marginTop: 8 }]}>
          {[4, 8, 12, 16].map((wk) => {
            const active = state.profile.planWeeks === wk;
            return (
              <Pressable
                key={wk}
                onPress={() => handleSetPlanWeeks(wk)}
                style={[styles.optionBtn, active && styles.optionBtnActive]}
              >
                <Text
                  style={[styles.optionText, active && styles.optionTextActive]}
                >
                  {wk}주
                </Text>
              </Pressable>
            );
          })}
        </View>

        {goalPlan ? (
          <View style={styles.planSummaryBox}>
            <Text style={styles.planSummaryMain}>
              {goalPlan.currentWeightKg}kg → {goalPlan.targetWeightKg}kg · D-
              {goalPlan.daysLeft} ({goalPlan.targetDate}까지)
            </Text>
            <Text style={styles.planSummarySub}>
              주당 {goalPlan.plannedWeeklyKg > 0 ? '+' : ''}
              {goalPlan.plannedWeeklyKg}kg 페이스 · 하루 {macroTargets.calories}kcal / 단백질{' '}
              {macroTargets.protein}g
            </Text>
            {goalPlan.isAggressive ? (
              <Text style={styles.planWarnText}>
                설정한 기간이 짧아 안전 상한선(주당 최대 1kg 감량)으로 자동 조절했어요.
              </Text>
            ) : null}
            {state.profile.weeklyPushNote ? (
              <Text style={styles.planPushText}>
                PT 보정 적용 중: {state.profile.weeklyPushNote}
              </Text>
            ) : null}
          </View>
        ) : null}

        <Text style={[styles.label, { marginTop: spacing.md }]}>PT 난이도</Text>
        <View style={styles.optionRow}>
          {ORDERED_INTENSITIES.map((id) => {
            const cfg = COACHING_INTENSITIES[id];
            const active = (state.profile.coachingIntensity ?? 'standard') === id;
            return (
              <Pressable
                key={id}
                onPress={() => updateProfile({ coachingIntensity: id })}
                style={[styles.optionBtn, active && styles.optionBtnActive]}
              >
                <Text
                  style={[styles.optionText, active && styles.optionTextActive]}
                >
                  {cfg.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.intensityDesc}>
          {COACHING_INTENSITIES[state.profile.coachingIntensity ?? 'standard'].desc}
        </Text>

        <Text style={[styles.label, { marginTop: spacing.md }]}>운동 경력</Text>
        <View style={styles.optionRow}>
          {(
            [
              ['beginner', '입문'],
              ['intermediate', '중급'],
              ['advanced', '고급'],
            ] as Array<[ExperienceLevel, string]>
          ).map(([id, lbl]) => (
            <Pressable
              key={id}
              onPress={() => updateProfile({ experience: id })}
              style={[
                styles.optionBtn,
                state.profile.experience === id && styles.optionBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.optionText,
                  state.profile.experience === id && styles.optionTextActive,
                ]}
              >
                {lbl}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.label, { marginTop: spacing.md }]}>체형 · 가동성 메모</Text>
        <TextInput
          value={state.profile.bodyNotes}
          onChangeText={(bodyNotes) => updateProfile({ bodyNotes })}
          placeholder="예: 발목 유연성이 부족해 스쿼트 시 상체가 숙여짐"
          placeholderTextColor={colors.textMuted}
          multiline
          style={[styles.input, { minHeight: 58, textAlignVertical: 'top' }]}
        />

        <Text style={[styles.label, { marginTop: spacing.md }]}>부상 · 통증 이력</Text>
        <TextInput
          value={state.profile.injuries}
          onChangeText={(injuries) => updateProfile({ injuries })}
          placeholder="예: 오른쪽 어깨 충돌증후군 기왕력"
          placeholderTextColor={colors.textMuted}
          multiline
          style={[styles.input, { minHeight: 58, textAlignVertical: 'top' }]}
        />
      </Card>

      {/* 4. Data Backup */}
      <Card style={{ borderBottomWidth: 0 }}>
        <SectionHeader title="데이터 관리" subtitle="로컬 JSON 백업 및 복원" />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button
            title="백업 내보내기"
            variant="secondary"
            size="sm"
            onPress={handleExportBackup}
            style={{ flex: 1 }}
          />
          <Button
            title="JSON 복원"
            variant="secondary"
            size="sm"
            disabled={!backupText.trim()}
            onPress={handleImportBackup}
            style={{ flex: 1 }}
          />
        </View>
        <TextInput
          value={backupText}
          onChangeText={setBackupText}
          placeholder="백업 JSON이 표시되거나 복원할 JSON을 붙여넣으세요"
          placeholderTextColor={colors.textMuted}
          multiline
          style={[
            styles.input,
            { minHeight: 72, marginTop: spacing.sm, fontSize: 11, textAlignVertical: 'top' },
          ]}
        />
        {backupMsg ? <Text style={styles.backupMsg}>{backupMsg}</Text> : null}

        <Button
          title="모든 데이터 초기화"
          variant="danger"
          size="sm"
          onPress={handleConfirmReset}
          style={{ marginTop: spacing.md }}
        />
      </Card>

      {/* Model Picker Bottom Sheet */}
      <Modal
        visible={modelPickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModelPickerOpen(false)}
      >
        <Pressable
          style={styles.modalBackdrop}
          onPress={() => setModelPickerOpen(false)}
        >
          <Pressable style={styles.modalSheet} onPress={() => {}}>
            <View style={styles.sheetHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {aiConfig.provider.toUpperCase()} 모델
              </Text>
              <Pressable onPress={() => setModelPickerOpen(false)} hitSlop={8}>
                <Icon name="close" size={20} color={colors.textSecondary} />
              </Pressable>
            </View>

            <View style={styles.modelList}>
              {MODEL_OPTIONS[aiConfig.provider].map((m) => {
                const active = !customModelMode && aiConfig.model === m.id;
                return (
                  <Pressable
                    key={m.id}
                    onPress={() => {
                      setCustomModelMode(false);
                      updateAIConfig({ model: m.id });
                      setModelPickerOpen(false);
                    }}
                    style={styles.modelRow}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={styles.modelTitle}>{m.label}</Text>
                      <Text style={styles.modelDesc}>{m.desc}</Text>
                    </View>
                    {active ? (
                      <Icon name="check" size={18} color={colors.primary} strokeWidth={2.4} />
                    ) : null}
                  </Pressable>
                );
              })}

              <Pressable
                onPress={() => {
                  setCustomModelMode(true);
                  setModelPickerOpen(false);
                }}
                style={styles.modelRow}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.modelTitle}>모델 ID 직접 입력</Text>
                  <Text style={styles.modelDesc}>목록에 없는 모델 ID 지정</Text>
                </View>
                {customModelMode ? (
                  <Icon name="check" size={18} color={colors.primary} strokeWidth={2.4} />
                ) : null}
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: { paddingBottom: 36 },
  profileHeader: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  profileTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xl,
  },
  profileStats: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  profileStat: { alignItems: 'center' },
  profileStatVal: { color: colors.white, fontSize: 17, fontWeight: '700' },
  profileStatLbl: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  profileName: { color: colors.white, fontSize: 15, fontWeight: '700', marginTop: 12 },
  profileBio: { color: colors.textSecondary, fontSize: 12, marginTop: 3 },
  linkText: { color: colors.primary, fontSize: 13, fontWeight: '600' },
  guideBox: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 4,
    marginBottom: spacing.md,
  },
  guideTitle: { color: colors.white, fontSize: 13, fontWeight: '600', marginBottom: 4 },
  guideStep: { color: colors.textSecondary, fontSize: 12, lineHeight: 18 },
  label: { color: colors.textSecondary, fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    color: colors.text,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
  },
  keyInputRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  inlineBtn: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  inlineBtnText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  keyOkText: { color: colors.success, fontSize: 12, marginTop: 6 },
  keyWarnText: { color: colors.danger, fontSize: 12, marginTop: 6, lineHeight: 17 },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  switchTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
  switchSub: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  testBox: {
    marginTop: spacing.sm,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  testText: { fontSize: 12, lineHeight: 18 },
  advancedToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
  },
  advancedToggleText: { color: colors.textSecondary, fontSize: 13, fontWeight: '500' },
  advancedBox: { marginTop: spacing.md },
  providerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  providerBtn: {
    width: '48.5%',
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: 11,
  },
  providerBtnActive: { backgroundColor: colors.white },
  providerName: { color: colors.white, fontSize: 13, fontWeight: '700' },
  providerBadge: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
  },
  selectValue: { color: colors.white, fontSize: 14, fontWeight: '600' },
  selectSub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  presetRow: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  smallChip: {
    backgroundColor: colors.surfaceElevated,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  smallChipText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  customPersonaBox: {
    backgroundColor: colors.surfaceSheet,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 8,
    marginBottom: spacing.md,
  },
  personaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  personaRowBorder: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.surfaceBorder,
  },
  activeTrainerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  personaTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  mbtiPill: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: '700',
  },
  changeTrainerText: {
    color: colors.primary,
    fontSize: 13,
    fontWeight: '600',
  },
  trainerPickerBody: { marginTop: spacing.md },
  mbtiTabs: { gap: 6, paddingBottom: spacing.sm },
  mbtiTab: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
  },
  mbtiTabActive: { backgroundColor: colors.white },
  mbtiTabText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  mbtiTabTextActive: { color: colors.black, fontWeight: '700' },
  personaRowName: { color: colors.white, fontSize: 14, fontWeight: '600' },
  personaRowDesc: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
  tripleRow: { flexDirection: 'row', gap: 8, marginTop: spacing.md },
  optionRow: { flexDirection: 'row', gap: 6 },
  optionBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radii.full,
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
  },
  goalGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  goalChip: {
    paddingVertical: 8,
    paddingHorizontal: 13,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceElevated,
  },
  planHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  resetPlanText: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  planInputsRow: { flexDirection: 'row', gap: 8 },
  subLabel: { color: colors.textMuted, fontSize: 11, marginBottom: 4 },
  planSummaryBox: {
    marginTop: 10,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 4,
  },
  planSummaryMain: { color: colors.white, fontSize: 13, fontWeight: '700' },
  planSummarySub: { color: colors.textSecondary, fontSize: 12 },
  planWarnText: { color: colors.warning, fontSize: 11, marginTop: 2 },
  planPushText: { color: colors.primary, fontSize: 12, fontWeight: '600', marginTop: 2 },
  intensityDesc: { color: colors.textMuted, fontSize: 12, marginTop: 6 },
  optionBtnActive: { backgroundColor: colors.white },
  optionText: { color: colors.textSecondary, fontSize: 12, fontWeight: '600' },
  optionTextActive: { color: colors.black, fontWeight: '700' },
  backupMsg: { color: colors.primary, fontSize: 12, marginTop: 8 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.surfaceSheet,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.sm,
    paddingBottom: 32,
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
  modelList: {},
  modelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.surfaceBorder,
  },
  modelTitle: { color: colors.white, fontSize: 14, fontWeight: '600' },
  modelDesc: { color: colors.textMuted, fontSize: 12, marginTop: 2 },
});
