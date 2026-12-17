# Contributing to MuscleMemory 💪

MuscleMemory는 오픈소스 AI 퍼스널 트레이너 프로젝트입니다. 아이디어, 버그 제보, 새로운 트레이너 캐릭터 PR 모두 환영합니다!

## 🎭 새로운 트레이너 캐릭터 추가하기

1. `src/personas/builtInPersonas.ts`의 `BUILT_IN_PERSONAS` 배열에 새 `TrainerPersona` 객체를 추가하세요.
2. `prompts/README.md`에도 동일한 캐릭터 복붙용 프롬프트를 추가해 주시면 비앱 사용자도 함께 즐길 수 있습니다.
3. 안전 원칙: 캐릭터 컨셉이 아무리 빡세더라도 **부상/통증 호소 시 무게를 낮추고 호흡과 안전 자세를 우선**하도록 `systemPrompt`에 명시해주세요.

## 🔌 새로운 AI 프로바이더 어댑터 추가하기

1. `src/services/ai/providers/` 아래에 새 어댑터 파일을 추가합니다 (`AICompletionRequest -> AICompletionResponse`).
2. `src/services/ai/client.ts`의 `runAICompletion`과 `src/types/index.ts`의 `AIProviderId`에 등록합니다.

## ✅ PR 전 체크리스트

```bash
npm run typecheck
npm test
npm run build:web
```
