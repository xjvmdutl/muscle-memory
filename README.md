# 💪 MuscleMemory

> **근육 기억 × AI 에이전트 메모리** — 서버 비용 0원으로 동작하는 오픈소스 AI 퍼스널 트레이너 앱 (iOS · Android · Web)

[![License: MIT](https://img.shields.io/badge/License-MIT-a3e635.svg)](./LICENSE)
[![Expo](https://img.shields.io/badge/Expo-React_Native-38bdf8.svg)](https://expo.dev)

**MuscleMemory**는 개발자 서버 없이 100% 사용자 기기에서 동작하는 오픈소스 AI PT 에이전트입니다.
- **토큰을 모르는 일반 사용자**도 식단·일정·알림·운동 잔디를 바로 무료로 쓰고, **[내 ChatGPT / Gemini / Claude로 바로 보내기]** 버튼으로 원래 쓰던 무료/구독 AI에서 맞춤 PT를 받을 수 있습니다.
- **개발자 & AI 파워유저**는 자기 **Gemini / OpenAI / Anthropic API 키** 또는 **커스텀 에이전트(BYOA — OpenRouter, Ollama, 사내/개인 에이전트)** 를 꽂아 앱 안에서 원클릭 자동 분석을 돌릴 수 있습니다.

---

## ✨ 핵심 기능

1. **🥗 식단 관리 (아침 · 점심 · 저녁 · 간식)**
   - 텍스트 또는 음식 사진 촬영/업로드로 칼로리·탄단지(매크로) 자동 추정 및 캐릭터 코칭
   - 내 체형·목표(벌크업/린매스업/다이어트/유지) 기반 일일 목표 자동 계산
   - 남은 단백질/열량 기준 **다음 끼니 원클릭 추천**
   - **⏰ 식사 시간 패턴 자동 학습 & 역추천 알림**: 식단 기록이 쌓이면 내 평균 아침·점심·저녁 시간을 자동 학습해 *"19:10 저녁 먹을 시간! 오늘은 닭가슴살 150g + 햇반 1개 먹을 때야!"*처럼 구체적 분량 추천 및 로컬 알림 발송
2. **🎥 운동 영상 맞춤 티칭 (자세 & 호흡 중심)**
   - 내 체형·유연성·부상 이력(`MuscleMemory`)을 프롬프트에 자동 주입해 내 몸에 맞는 교정 큐잉 제공
   - **Gemini**: 12MB 이하 클립 네이티브 영상 직접 분석
   - **OpenAI / Claude / 커스텀 에이전트**: 서버 없이 **온디바이스 6-키프레임 자동 추출** 폴백
   - 종합/자세/호흡 점수, 타임스탬프 체크포인트, 들숨·복압·날숨 리듬 가이드 저장
3. **📅 운동 날짜 관리 & 부위별 루틴 + 응원**
   - 주 2~7회 횟수 및 요일 선택, 무분할/2분할/3분할(PPL)/4분할 프리셋
   - **⚡ 컨디션·통증 기반 당일 루틴 자동 조절 (Auto-Pivot)**: 피곤하거나 관절이 뻐근할 때 안전한 대체 루틴으로 즉시 변경
   - **🔔 기기 로컬 푸시 알림**: 운동 예정일 아침마다 선택한 캐릭터 말투로 응원/잔소리 발송 (서버 0원)
4. **🎭 캐릭터(페르소나) 5종 + 커스텀 스튜디오**
   - 🔥 **김관장** (극한 헬창 선생) · 🌸 **다정쌤** (칭찬 폭격기) · 🧪 **닥터 폼** (스포츠과학 분석가) · 🫡 **강교관** (특전사 조교) · 😎 **진호 형/누나** (친한 헬스 메이트)
   - 앱 안에서 나만의 캐릭터 직접 생성/저장 가능
5. **🟩 운동 잔디 (Muscle Grass) & 📊 주간 성적표 & 💾 로컬 JSON 백업**
   - GitHub 잔디 스타일 12주 활동 히트맵 + 일주일 결산 리포트
   - 서버 없이 폰 교체 시 기록을 옮길 수 있는 로컬 JSON 백업/복원

---

## 🚀 빠른 시작 (Quick Start)

### 1) 로컬 실행 (iOS · Android · Web)
```bash
git clone <your-repo-url>
cd muscle-memory
npm install
npx expo start
```
- **스마트폰에서 바로 쓰기**: Expo Go 앱 설치 후 터미널 QR 코드 스캔
- **웹 브라우저 실행**: `npm run web`
- **iOS 시뮬레이터**: `npm run ios` / **Android**: `npm run android`

### 2) 환경 변수로 키 미리 넣기 (선택)
앱 UI([설정 → AI 두뇌 연결])에서 직접 입력해도 되고, 개발 시 `.env`를 사용할 수도 있습니다.
```bash
cp .env.example .env
```

### 3) 서버비 0원 무료 배포 방법
- **GitHub Pages 자동 배포 (포함됨!)**:
  레포를 GitHub에 push한 뒤 `Settings → Pages → Build and deployment → Source: GitHub Actions`만 선택하면 `.github/workflows/deploy-pages.yml`이 자동으로 테스트·빌드·배포까지 처리합니다! 스마트폰 브라우저에서 *"홈 화면에 추가"*로 앱처럼 사용 가능합니다.
- **수동 정적 웹 빌드**: `npm run build:web` → `dist/` 폴더를 Vercel / Cloudflare Pages에 업로드
- **Android APK 배포**: EAS Build 무료 플랜 또는 로컬 Gradle로 `.apk` 빌드 후 GitHub Releases 배포.

---

## 🔌 지원 AI 프로바이더 (BYOK / BYOA)

| 방식 | 특징 |
| --- | --- |
| **토큰 없음 (Handoff)** | 내 체형·식단·캐릭터 프롬프트를 자동 조립해 ChatGPT / Gemini / Claude 앱으로 원클릭 전송 |
| **Google Gemini** | 무료 티어(기본 모델 Gemini 3.5 Flash-Lite, 30초 키 발급 가이드 내장) + **네이티브 영상 분석** 지원 |
| **OpenAI** | GPT-6 Luna / Terra / Sol 비전 + 온디바이스 키프레임 자동 분석 |
| **Anthropic Claude** | Claude 비전 + 온디바이스 키프레임 자동 분석 |
| **Custom Agent (BYOA)** | OpenRouter, 로컬 Ollama, 개인 에이전트 등 모든 OpenAI 호환 API URL + 토큰 지원 |

---

## 🎭 앱 없이 바로 쓰는 프롬프트 팩

앱을 깔지 않고 ChatGPT / Gemini / Claude에서 바로 캐릭터 PT를 쓰고 싶다면 [`prompts/README.md`](./prompts/README.md)를 확인하세요!

---

## 📁 프로젝트 구조

```text
src/
├── personas/          # 내장 트레이너 캐릭터 5종
├── services/
│   ├── ai/            # 멀티 프로바이더 어댑터 (Gemini/OpenAI/Claude/Custom) + 데모 폴백
│   ├── handoff/       # 토큰 없는 일반인용 외부 AI 앱 원클릭 연동
│   ├── notifications/ # 온디바이스 주간 운동 알림 스케줄러
│   ├── storage/       # SecureStore(키) + AsyncStorage(로컬 기록 & JSON 백업)
│   └── video/         # 크로스플랫폼 온디바이스 영상 키프레임 추출기
├── screens/           # 홈 / 식단 / 자세랩 / 일정 / 상담 / 설정
├── store/             # 전역 AppContext 상태 관리
├── components/        # 공통 UI, 운동 잔디, 외부 AI 연동 바
└── utils/             # 영양/TDEE 계산기, 분할 루틴, MuscleMemory 컨텍스트 빌더
```

---

## 🤝 기여하기 (Contributing)

새로운 트레이너 캐릭터 추가, 운동 종목 프리셋, 신규 AI 프로바이더 어댑터 PR을 환영합니다! 자세한 내용은 [`CONTRIBUTING.md`](./CONTRIBUTING.md)를 참고해주세요.

## 📄 License

MIT License — 자유롭게 포크, 수정, 배포할 수 있습니다.
