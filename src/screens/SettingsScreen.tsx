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
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import { useApp } from '../store/AppContext';
import {
  Badge,
  Button,
  Card,
  PersonaAvatar,
  SectionHeader,
} from '../components/ui/Primitives';
import {
  AIProviderId,
  BiologicalSex,
  ExperienceLevel,
  FitnessGoal,
  TrainerPersona,
} from '../types';
import { DEFAULT_MODELS } from '../services/storage/secureStorage';
import { testAIConnection } from '../services/ai/client';
import { calculateMacroTargets, GOAL_LABELS } from '../utils/nutrition';
import { createId } from '../utils/date';
import { syncWorkoutReminders } from '../services/notifications/reminderService';

const PROVIDERS: Array<{ id: AIProviderId; label: string; badge: string }> = [
  { id: 'gemini', label: 'Google Gemini', badge: '무료 티어 · 영상 최강' },
  { id: 'openai', label: 'OpenAI', badge: 'GPT-6' },
  { id: 'anthropic', label: 'Anthropic', badge: 'Claude' },
  { id: 'custom', label: '내 에이전트 (BYOA)', badge: 'OpenRouter · Ollama · 커스텀' },
];

const MODEL_OPTIONS: Record<
  AIProviderId,
  Array<{ id: string; label: string; desc: string }>
> = {
  gemini: [
    { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite', desc: '추천 · 무료/빠름 · 사진 OK' },
    { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', desc: '무료 · 더 똑똑한 자세·식단 분석' },
    { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash', desc: '무료 · 이전 세대 안정 모델' },
  ],
  openai: [
    { id: 'gpt-6-luna', label: 'GPT-6 Luna', desc: '추천 · 유료(가장 저렴) · 사진 OK' },
    { id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra', desc: '유료 · 균형형' },
    { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol', desc: '유료 · 고정밀 비전·코칭' },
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
    { id: 'llama3.2-vision', label: 'Ollama · Llama 3.2 Vision', desc: '완전 무료 로컬 AI' },
  ],
};

const CUSTOM_PRESETS = [
  {
    name: 'OpenRouter (GPT·Claude·Gemini 통합)',
    url: 'https://openrouter.ai/api/v1/chat/completions',
    model: 'google/gemini-3.5-flash-lite',
  },
  {
    name: '로컬 Ollama (완전 무료 로컬 AI)',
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

  const [showAdvancedAI, setShowAdvancedAI] = useState(aiConfig.provider !== 'gemini');
  const [showApiKey, setShowApiKey] = useState(false);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [customModelMode, setCustomModelMode] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; msg: string } | null>(null);

  // Custom Persona Studio
  const [showPersonaForm, setShowPersonaForm] = useState(false);
  const [pName, setPName] = useState('');
  const [pTitle, setPTitle] = useState('');
  const [pEmoji, setPEmoji] = useState('🏋️');
  const [pCatchphrase, setPCatchphrase] = useState('');
  const [pPrompt, setPPrompt] = useState('');

  // Backup / Restore
  const [backupText, setBackupText] = useState('');
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

  const macroTargets = useMemo(
    () => calculateMacroTargets(state.profile, state.schedule.weeklyTargetCount),
    [state.profile, state.schedule.weeklyTargetCount]
  );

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

    // Auto-detect provider from API key prefix so users never mismatch provider & key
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
          ? `✅ ${res.providerLabel} 연결 성공!\n"${res.message}"`
          : `❌ ${res.message}`,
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
      Alert.alert('입력 필요', '캐릭터 이름과 말투/지시문(System Prompt)을 입력해주세요.');
      return;
    }
    const persona: TrainerPersona = {
      id: createId('persona'),
      name: pName.trim(),
      title: pTitle.trim() || '나만의 커스텀 트레이너',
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
        setBackupMsg('백업 JSON을 클립보드에 복사했습니다! 메모장이나 드라이브에 보관하세요.');
        return;
      } catch {
        // fall through
      }
    }
    if (Platform.OS !== 'web') {
      try {
        await Share.share({ message: json, title: 'MuscleMemory 로컬 백업' });
        setBackupMsg('백업 데이터를 공유 시트로 내보냈습니다.');
        return;
      } catch {
        // fall through
      }
    }
    setBackupMsg('아래 텍스트 박스에 백업 JSON이 생성되었습니다.');
  };

  const handleImportBackup = () => {
    try {
      importBackup(backupText);
      setBackupMsg('✅ 백업 복원이 완료되었습니다!');
    } catch (err) {
      setBackupMsg(
        `❌ ${err instanceof Error ? err.message : 'JSON 형식을 확인해주세요.'}`
      );
    }
  };

  const handleConfirmReset = () => {
    if (Platform.OS === 'web') {
      resetAllData();
      setBackupMsg('모든 로컬 기록이 초기화되었습니다.');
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
      {/* 1. Beginner-friendly 30-sec AI Setup Wizard */}
      <Card accentBorder={colors.primary}>
        <SectionHeader
          title="🔑 AI 두뇌 연결 (서버비 0원 · 100% 로컬 보관)"
          subtitle="토큰을 몰라도 괜찮아요! 무료 구글 키로 30초 만에 켤 수 있습니다."
        />

        <View style={styles.wizardBox}>
          <Text style={styles.wizardTitle}>✨ 처음이라면? 무료 구글 AI 30초 연결</Text>
          <Text style={styles.wizardStep}>1. 아래 버튼을 눌러 Google AI Studio 열기 (카드 등록 불필요)</Text>
          <Text style={styles.wizardStep}>2. 구글 로그인 → "API 키 만들기(Create API key)" 클릭 후 복사</Text>
          <Text style={styles.wizardStep}>3. 앱으로 돌아와 아래 칸에 붙여넣고 [연결 테스트] 클릭!</Text>

          <Button
            title="🌐 무료 구글 AI 키 발급 페이지 열기"
            variant="secondary"
            size="sm"
            onPress={() => Linking.openURL('https://aistudio.google.com/apikey')}
            style={{ marginTop: spacing.sm }}
          />
        </View>

        <Text style={[styles.label, { marginTop: spacing.md }]}>
          {aiConfig.provider === 'custom'
            ? '에이전트 인증 토큰 (로컬 Ollama는 비워도 됨)'
            : `${aiConfig.provider.toUpperCase()} API 키 붙여넣기`}
        </Text>
        <View style={styles.keyInputRow}>
          <TextInput
            value={aiConfig.apiKey}
            onChangeText={handleSaveKey}
            placeholder={
              aiConfig.provider === 'gemini'
                ? 'AIza... 로 시작하는 구글 무료 키 붙여넣기'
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
            style={styles.eyeBtn}
          >
            <Text style={styles.eyeBtnText}>{showApiKey ? '숨김' : '보기'}</Text>
          </Pressable>
          {aiConfig.apiKey ? (
            <Pressable
              onPress={() => {
                updateAIConfig({ apiKey: '', demoMode: true });
                setTestResult(null);
              }}
              style={styles.clearKeyBtn}
            >
              <Text style={styles.clearKeyText}>지우기</Text>
            </Pressable>
          ) : null}
        </View>
        {aiConfig.apiKey ? (
          aiConfig.provider === 'gemini' && !aiConfig.apiKey.startsWith('AIza') ? (
            <Text style={styles.keyWarnText}>
              ⚠️ Gemini 키는 반드시 "AIza"로 시작해야 합니다! (현재 앞자리: "{aiConfig.apiKey.slice(0, 6)}...", {aiConfig.apiKey.length}자) — [지우기]를 누르고 Google AI Studio의 AIza... 키를 다시 넣어주세요.
            </Text>
          ) : (
            <Text style={styles.keyStatusText}>
              ✅ {aiConfig.provider.toUpperCase()} 키 감지됨 · 앞자리 "{aiConfig.apiKey.slice(0, 6)}..." ({aiConfig.apiKey.length}자)
            </Text>
          )
        ) : null}

        <View style={styles.switchRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.switchTitle}>체험 모드 (키 없이 미리 써보기)</Text>
            <Text style={styles.switchSub}>
              키를 넣으면 자동으로 꺼지며 실제 AI 코칭이 동작합니다.
            </Text>
          </View>
          <Switch
            value={aiConfig.demoMode}
            onValueChange={(v) => updateAIConfig({ demoMode: v })}
            trackColor={{ false: colors.surfaceBorder, true: colors.primaryDark }}
            thumbColor={aiConfig.demoMode ? colors.primary : colors.textMuted}
          />
        </View>

        <Button
          title="⚡ AI 연결 테스트"
          loading={testing}
          onPress={handleTestConnection}
          style={{ marginTop: spacing.sm }}
        />

        {testResult ? (
          <View
            style={[
              styles.testBox,
              {
                backgroundColor: testResult.ok
                  ? colors.successSoft
                  : colors.dangerSoft,
              },
            ]}
          >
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

        {/* Advanced / Developer BYOA Section */}
        <Pressable
          style={styles.advancedToggle}
          onPress={() => setShowAdvancedAI((v) => !v)}
        >
          <Text style={styles.advancedToggleText}>
            {showAdvancedAI
              ? '▲ 개발자 / 내 에이전트(BYOA) 고급 설정 접기'
              : '▼ 다른 AI(OpenAI·Claude) 또는 내 커스텀 에이전트 연결하기'}
          </Text>
        </Pressable>

        {showAdvancedAI ? (
          <View style={styles.advancedBox}>
            <Text style={styles.label}>AI 프로바이더 선택</Text>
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
                        active && { color: colors.primary },
                      ]}
                    >
                      {p.label}
                    </Text>
                    <Text style={styles.providerBadge}>{p.badge}</Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.label, { marginTop: spacing.md }]}>모델 선택</Text>
            <Pressable
              onPress={() => setModelPickerOpen(true)}
              style={styles.selectBox}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.selectValue}>
                  {currentModelOption ? currentModelOption.label : aiConfig.model || '모델을 선택하세요'}
                </Text>
                <Text style={styles.selectSub}>
                  {currentModelOption
                    ? currentModelOption.desc
                    : '직접 입력된 커스텀 모델'}
                </Text>
              </View>
              <Text style={styles.selectChevron}>▼</Text>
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
                  커스텀 에이전트 엔드포인트 URL (OpenAI 호환)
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

            <Text style={styles.privacyNote}>
              🔒 키는 iOS/Android 암호화 저장소(SecureStore)에만 보관되며 개발자 서버로 전송되지 않습니다.
            </Text>
          </View>
        ) : null}
      </Card>

      {/* 2. Trainer Persona Studio */}
      <Card>
        <SectionHeader
          title="🎭 트레이너 캐릭터 선택 & 스튜디오"
          subtitle="극한 헬창 선생부터 나만의 커스텀 캐릭터까지 자유롭게 교체"
          right={
            <Button
              title={showPersonaForm ? '취소' : '+ 직접 만들기'}
              size="sm"
              variant="secondary"
              onPress={() => setShowPersonaForm((v) => !v)}
            />
          }
        />

        {showPersonaForm ? (
          <View style={styles.customPersonaBox}>
            <Text style={styles.label}>커스텀 트레이너 만들기</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={pEmoji}
                onChangeText={setPEmoji}
                placeholder="이모지"
                placeholderTextColor={colors.textMuted}
                style={[styles.input, { width: 64, textAlign: 'center' }]}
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
              placeholder="직함 (예: 크로스핏 광인)"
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
              placeholder="말투와 성격을 자유롭게 적어주세요 (예: 부산 사투리를 쓰는 따뜻한 파워리프팅 코치로, 호흡과 복압을 항상 강조해줘)"
              placeholderTextColor={colors.textMuted}
              multiline
              style={[styles.input, { minHeight: 76, textAlignVertical: 'top' }]}
            />
            <Button
              title="캐릭터 저장 & 바로 적용"
              size="sm"
              onPress={handleCreateCustomPersona}
            />
          </View>
        ) : null}

        <View style={{ gap: 10 }}>
          {allPersonas.map((p) => {
            const selected = p.id === activePersona.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => handleSelectPersona(p.id)}
                style={[
                  styles.personaRow,
                  selected && {
                    borderColor: p.accentColor,
                    backgroundColor: colors.surfaceElevated,
                  },
                ]}
              >
                <PersonaAvatar persona={p} size={42} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.personaRowName}>{p.name}</Text>
                    <Badge
                      label={p.title}
                      color={p.accentColor}
                      bg={colors.bg}
                    />
                  </View>
                  <Text style={styles.personaRowDesc}>{p.tagline}</Text>
                </View>
                {p.isCustom ? (
                  <Pressable onPress={() => deleteCustomPersona(p.id)}>
                    <Text style={{ color: colors.danger, fontSize: 12, fontWeight: '700' }}>
                      삭제
                    </Text>
                  </Pressable>
                ) : selected ? (
                  <Text style={{ color: p.accentColor, fontWeight: '900', fontSize: 16 }}>
                    ✓
                  </Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </Card>

      {/* 3. Body Profile (MuscleMemory Core) */}
      <Card>
        <SectionHeader
          title="🧬 내 몸 프로필 (MuscleMemory)"
          subtitle={`자동 계산 목표: ${macroTargets.calories}kcal · 단백질 ${macroTargets.protein}g`}
        />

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

        <Text style={[styles.label, { marginTop: spacing.md }]}>성별 / 기초대사량 기준</Text>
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
        <View style={{ gap: 6 }}>
          {(Object.keys(GOAL_LABELS) as FitnessGoal[]).map((g) => (
            <Pressable
              key={g}
              onPress={() => updateProfile({ goal: g })}
              style={[
                styles.goalBtn,
                state.profile.goal === g && styles.optionBtnActive,
              ]}
            >
              <Text
                style={[
                  styles.optionText,
                  state.profile.goal === g && styles.optionTextActive,
                ]}
              >
                {GOAL_LABELS[g]}
              </Text>
            </Pressable>
          ))}
        </View>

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

        <Text style={[styles.label, { marginTop: spacing.md }]}>
          체형·가동성 특징 (영상 맞춤 티칭에 직접 반영!)
        </Text>
        <TextInput
          value={state.profile.bodyNotes}
          onChangeText={(bodyNotes) => updateProfile({ bodyNotes })}
          placeholder="예: 대퇴골이 길고 발목 배측굴곡 유연성이 부족해 스쿼트 시 상체가 숙여짐"
          placeholderTextColor={colors.textMuted}
          multiline
          style={[styles.input, { minHeight: 62, textAlignVertical: 'top' }]}
        />

        <Text style={[styles.label, { marginTop: spacing.md }]}>
          부상·통증 이력 (안전 큐잉 최우선 반영!)
        </Text>
        <TextInput
          value={state.profile.injuries}
          onChangeText={(injuries) => updateProfile({ injuries })}
          placeholder="예: 오른쪽 어깨 충돌증후군 기왕력, 요추 4-5번 경미한 디스크"
          placeholderTextColor={colors.textMuted}
          multiline
          style={[styles.input, { minHeight: 62, textAlignVertical: 'top' }]}
        />
      </Card>

      {/* 4. Zero-server Local Backup & Restore */}
      <Card>
        <SectionHeader
          title="💾 로컬 JSON 백업 / 복원"
          subtitle="서버 없이도 폰을 바꾸거나 재설치할 때 기록을 그대로 옮길 수 있어요"
        />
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
          placeholder="백업 JSON이 여기에 표시되거나, 복원할 JSON을 붙여넣으세요"
          placeholderTextColor={colors.textMuted}
          multiline
          style={[
            styles.input,
            { minHeight: 80, marginTop: spacing.sm, fontSize: 11, textAlignVertical: 'top' },
          ]}
        />
        {backupMsg ? <Text style={styles.backupMsg}>{backupMsg}</Text> : null}

        <Button
          title="모든 로컬 데이터 초기화"
          variant="danger"
          size="sm"
          onPress={handleConfirmReset}
          style={{ marginTop: spacing.md }}
        />
      </Card>

      {/* Model Select Box Modal */}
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
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {aiConfig.provider.toUpperCase()} 모델 선택
              </Text>
              <Pressable onPress={() => setModelPickerOpen(false)}>
                <Text style={styles.modalClose}>닫기</Text>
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
                    style={[styles.modelCard, active && styles.modelCardActive]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[
                          styles.modelTitle,
                          active && { color: colors.primary },
                        ]}
                      >
                        {m.label}
                      </Text>
                      <Text style={styles.modelDesc}>{m.desc}</Text>
                    </View>
                    <Text style={styles.modelCheck}>{active ? '✓' : ''}</Text>
                  </Pressable>
                );
              })}

              <Pressable
                onPress={() => {
                  setCustomModelMode(true);
                  setModelPickerOpen(false);
                }}
                style={[styles.modelCard, customModelMode && styles.modelCardActive]}
              >
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.modelTitle,
                      customModelMode && { color: colors.primary },
                    ]}
                  >
                    ✏️ 모델 ID 직접 입력
                  </Text>
                  <Text style={styles.modelDesc}>
                    목록에 없는 최신/커스텀 모델 ID를 직접 지정
                  </Text>
                </View>
                <Text style={styles.modelCheck}>{customModelMode ? '✓' : ''}</Text>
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
  content: { padding: spacing.lg, gap: spacing.lg, paddingBottom: 36 },
  wizardBox: {
    backgroundColor: colors.primarySoft,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 4,
  },
  wizardTitle: { color: colors.primary, fontSize: 13, fontWeight: '800', marginBottom: 4 },
  wizardStep: { color: colors.text, fontSize: 12, lineHeight: 18 },
  label: { color: colors.textSecondary, fontSize: 12, fontWeight: '700', marginBottom: 6 },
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
  keyInputRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  eyeBtn: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    borderRadius: radii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  eyeBtnText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  clearKeyBtn: {
    backgroundColor: colors.dangerSoft,
    borderWidth: 1,
    borderColor: colors.danger,
    borderRadius: radii.md,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  clearKeyText: { color: colors.danger, fontSize: 12, fontWeight: '700' },
  keyStatusText: { color: colors.success, fontSize: 11, marginTop: 6, fontWeight: '600' },
  keyWarnText: { color: colors.danger, fontSize: 11, marginTop: 6, lineHeight: 16, fontWeight: '700' },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  switchTitle: { color: colors.text, fontSize: 13, fontWeight: '700' },
  switchSub: { color: colors.textMuted, fontSize: 11, marginTop: 2 },
  testBox: { marginTop: spacing.sm, borderRadius: radii.md, padding: spacing.md },
  testText: { fontSize: 12, lineHeight: 18, fontWeight: '600' },
  advancedToggle: { marginTop: spacing.md, paddingVertical: 8, alignItems: 'center' },
  advancedToggleText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  advancedBox: {
    marginTop: spacing.sm,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.surfaceBorder,
  },
  providerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  providerBtn: {
    width: '48%',
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    padding: spacing.sm,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  providerBtnActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  providerName: { color: colors.text, fontSize: 13, fontWeight: '800' },
  providerBadge: { color: colors.textMuted, fontSize: 10, marginTop: 2 },
  selectBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    borderWidth: 1.2,
    borderColor: colors.primary,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
  },
  selectValue: { color: colors.text, fontSize: 14, fontWeight: '800' },
  selectSub: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  selectChevron: { color: colors.primary, fontSize: 13, fontWeight: '800', marginLeft: 8 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    borderTopWidth: 1,
    borderColor: colors.surfaceBorder,
    padding: spacing.xl,
    paddingBottom: 32,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  modalTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  modalClose: { color: colors.primary, fontSize: 14, fontWeight: '700' },
  modelList: { gap: 8 },
  modelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  modelCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  modelTitle: { color: colors.text, fontSize: 13, fontWeight: '800' },
  modelDesc: { color: colors.textSecondary, fontSize: 11, marginTop: 2 },
  modelCheck: { color: colors.primary, fontSize: 16, fontWeight: '900', marginLeft: 8 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 },
  smallChip: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  smallChipText: { color: colors.accent, fontSize: 11, fontWeight: '600' },
  privacyNote: { color: colors.textMuted, fontSize: 11, marginTop: spacing.md, lineHeight: 16 },
  customPersonaBox: {
    backgroundColor: colors.bg,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 8,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  personaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.bg,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  personaRowName: { color: colors.text, fontSize: 14, fontWeight: '800' },
  personaRowDesc: { color: colors.textSecondary, fontSize: 12, marginTop: 4 },
  tripleRow: { flexDirection: 'row', gap: 8, marginTop: spacing.md },
  optionRow: { flexDirection: 'row', gap: 8 },
  optionBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radii.md,
    alignItems: 'center',
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  goalBtn: {
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.surfaceBorder,
  },
  optionBtnActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft,
  },
  optionText: { color: colors.textSecondary, fontSize: 12, fontWeight: '700' },
  optionTextActive: { color: colors.primary },
  backupMsg: { color: colors.accent, fontSize: 12, marginTop: 8 },
});
