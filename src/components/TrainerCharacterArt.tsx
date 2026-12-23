import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { TrainerPersona } from '../types';
import { colors } from '../theme/tokens';

export type TrainerMood = 'hype' | 'proud' | 'rest';

interface TrainerCharacterArtProps {
  persona: TrainerPersona;
  size?: number;
  mood?: TrainerMood;
  rounded?: boolean;
}

const renderMouth = (mood: TrainerMood, style: 'bold' | 'soft' | 'cool') => {
  if (mood === 'proud') {
    return (
      <>
        <Path d="M40 60 Q50 70 60 60 Z" fill="#FFFFFF" stroke="#2D161A" strokeWidth="1.6" />
        <Path d="M43 62 Q50 67 57 62" stroke="#FB7185" strokeWidth="1.8" fill="none" />
      </>
    );
  }
  if (mood === 'rest') {
    return (
      <Path
        d={style === 'soft' ? 'M43 60 Q50 65 57 60' : 'M43 61 Q50 64 57 59'}
        stroke="#2D161A"
        strokeWidth="2.2"
        strokeLinecap="round"
        fill="none"
      />
    );
  }
  // hype
  if (style === 'bold') {
    return (
      <>
        <Path d="M41 59 Q50 56 59 59 L57 66 Q50 69 43 66 Z" fill="#7F1D1D" stroke="#2D161A" strokeWidth="1.6" />
        <Path d="M43 59.5 H57" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
      </>
    );
  }
  if (style === 'soft') {
    return (
      <Path
        d="M42 59 Q50 67 58 59"
        stroke="#7C2D43"
        strokeWidth="2.3"
        strokeLinecap="round"
        fill="none"
      />
    );
  }
  return (
    <Path
      d="M42 61 Q51 64 58 58"
      stroke="#1E293B"
      strokeWidth="2.2"
      strokeLinecap="round"
      fill="none"
    />
  );
};

/**
 * Stylized vector webtoon character portraits for all 5 MuscleMemory trainers,
 * supporting dynamic moods ('hype' | 'proud' | 'rest') and crisp retina scaling.
 */
export const TrainerCharacterArt: React.FC<TrainerCharacterArtProps> = ({
  persona,
  size = 96,
  mood = 'hype',
  rounded = true,
}) => {
  const borderRadius = rounded ? size / 2 : 18;

  if (persona.isCustom || !['iron_kim', 'gentle_dajeong', 'dr_form', 'sergeant_kang', 'buddy_jinho'].includes(persona.id)) {
    const label = persona.mbti || persona.emoji;
    const isMbti = Boolean(persona.mbti);
    return (
      <View
        style={[
          styles.customWrap,
          {
            width: size,
            height: size,
            borderRadius,
            backgroundColor: isMbti ? '#141417' : colors.surfaceElevated,
            borderColor: persona.accentColor,
            borderWidth: isMbti ? 1.4 : StyleSheet.hairlineWidth,
          },
        ]}
      >
        <Text
          style={{
            fontSize: isMbti ? Math.max(10, Math.round(size * 0.25)) : size * 0.48,
            fontWeight: '800',
            color: isMbti ? persona.accentColor : colors.text,
            letterSpacing: isMbti ? -0.3 : 0,
          }}
        >
          {label}
        </Text>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.frame,
        {
          width: size,
          height: size,
          borderRadius,
          borderColor: persona.accentColor,
        },
      ]}
    >
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={`bg_${persona.id}`} cx="50%" cy="42%" r="58%">
            <Stop offset="0%" stopColor={persona.accentColor} stopOpacity="0.42" />
            <Stop offset="65%" stopColor="#171F2E" stopOpacity="0.96" />
            <Stop offset="100%" stopColor="#0B0E14" stopOpacity="1" />
          </RadialGradient>
          <LinearGradient id="skinWarm" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#FFD7B5" />
            <Stop offset="100%" stopColor="#EBB086" />
          </LinearGradient>
          <LinearGradient id="skinLight" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0%" stopColor="#FFE4CF" />
            <Stop offset="100%" stopColor="#F5C3A2" />
          </LinearGradient>
        </Defs>

        {/* Backdrop */}
        <Rect x="0" y="0" width="100" height="100" fill={`url(#bg_${persona.id})`} />

        {/* 1. 김관장 (극한 헬창 선생) */}
        {persona.id === 'iron_kim' && (
          <>
            {/* Fiery aura flames */}
            <Path
              d="M14 82 Q8 55 24 44 Q18 30 32 22 Q50 8 68 22 Q82 30 76 44 Q92 55 86 82 Z"
              fill="#FB7185"
              opacity="0.24"
            />
            <Path
              d="M22 86 Q18 62 31 50 Q50 28 69 50 Q82 62 78 86 Z"
              fill="#F97316"
              opacity="0.22"
            />
            {/* Muscular shoulders & gym tank top */}
            <Path d="M12 100 Q18 72 34 70 L66 70 Q82 72 88 100 Z" fill="url(#skinWarm)" />
            <Path d="M24 100 L30 70 L41 72 Q50 82 59 72 L70 70 L76 100 Z" fill="#1E2430" />
            <Path d="M35 72 L41 85 M65 72 L59 85" stroke="#FB7185" strokeWidth="2.5" strokeLinecap="round" />
            {/* Neck & Whistle lanyard */}
            <Rect x="42" y="62" width="16" height="14" rx="5" fill="#E3A378" />
            <Path d="M40 72 L50 87 L60 72" stroke="#FB7185" strokeWidth="2" fill="none" />
            <Ellipse cx="50" cy="89" rx="5.5" ry="3.5" fill="#FBBF24" stroke="#78350F" strokeWidth="1" />
            <Circle cx="54" cy="88" r="1.4" fill="#FEF08A" />
            {/* Head */}
            <Path d="M30 36 Q30 20 50 20 Q70 20 70 36 L68 56 Q66 69 50 70 Q34 69 32 56 Z" fill="url(#skinWarm)" />
            {/* Spiky hair */}
            <Path
              d="M27 38 Q26 20 38 17 L44 12 L52 16 L60 11 L65 18 Q75 21 73 38 Q67 27 50 27 Q33 27 27 38 Z"
              fill="#171923"
            />
            {/* Red Gym Headband */}
            <Path d="M29 33 Q50 28 71 33 L70 39 Q50 34 30 39 Z" fill="#E11D48" />
            <Path d="M70 35 L80 31 L77 39 Z" fill="#FB7185" />
            {/* Intense Eyes & Thick Eyebrows */}
            <Path
              d={mood === 'rest' ? 'M35 45 L45 46' : 'M35 43 L46 47'}
              stroke="#171923"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            <Path
              d={mood === 'rest' ? 'M65 45 L55 46' : 'M65 43 L54 47'}
              stroke="#171923"
              strokeWidth="3.2"
              strokeLinecap="round"
            />
            {mood === 'proud' ? (
              <>
                <Path d="M36 51 Q41 47 46 51" stroke="#171923" strokeWidth="2.4" fill="none" strokeLinecap="round" />
                <Path d="M54 51 Q59 47 64 51" stroke="#171923" strokeWidth="2.4" fill="none" strokeLinecap="round" />
              </>
            ) : (
              <>
                <Circle cx="41" cy="51" r="2.7" fill="#171923" />
                <Circle cx="59" cy="51" r="2.7" fill="#171923" />
                <Circle cx="42" cy="50" r="0.9" fill="#FFFFFF" />
                <Circle cx="60" cy="50" r="0.9" fill="#FFFFFF" />
              </>
            )}
            {renderMouth(mood, 'bold')}
          </>
        )}

        {/* 2. 다정쌤 (칭찬 폭격기 웰니스 코치) */}
        {persona.id === 'gentle_dajeong' && (
          <>
            {/* Soft floating sparkles */}
            <Circle cx="18" cy="26" r="2.5" fill="#F9A8D4" opacity="0.85" />
            <Circle cx="82" cy="24" r="3" fill="#F472B6" opacity="0.8" />
            <Circle cx="84" cy="56" r="2" fill="#FBCFE8" opacity="0.7" />
            {/* High ponytail behind head */}
            <Path d="M62 24 Q84 22 86 48 Q78 52 70 42 Z" fill="#3B232A" />
            <Circle cx="65" cy="25" r="4.5" fill="#F472B6" />
            {/* Shoulders & rose athletic top */}
            <Path d="M18 100 Q24 75 38 73 L62 73 Q76 75 82 100 Z" fill="#F472B6" />
            <Path d="M36 73 Q50 85 64 73 L61 100 L39 100 Z" fill="#FDF2F8" opacity="0.22" />
            {/* Neck */}
            <Rect x="44" y="63" width="12" height="13" rx="5" fill="#F1BDA0" />
            {/* Face */}
            <Path d="M32 37 Q32 22 50 22 Q68 22 68 37 L66 55 Q64 68 50 69 Q36 68 34 55 Z" fill="url(#skinLight)" />
            {/* Hair bangs */}
            <Path
              d="M30 42 Q30 19 50 18 Q70 19 70 42 Q64 31 56 30 Q47 36 37 31 Q33 35 30 42 Z"
              fill="#3B232A"
            />
            {/* Rosy cheeks */}
            <Ellipse cx="37" cy="55" rx="4.2" ry="2.4" fill="#FB7185" opacity="0.38" />
            <Ellipse cx="63" cy="55" rx="4.2" ry="2.4" fill="#FB7185" opacity="0.38" />
            {/* Warm eyes */}
            {mood === 'proud' ? (
              <>
                <Path d="M36 49 Q41 44 46 49" stroke="#3B232A" strokeWidth="2.4" fill="none" strokeLinecap="round" />
                <Path d="M54 49 Q59 44 64 49" stroke="#3B232A" strokeWidth="2.4" fill="none" strokeLinecap="round" />
              </>
            ) : (
              <>
                <Circle cx="41" cy="49" r="2.7" fill="#3B232A" />
                <Circle cx="59" cy="49" r="2.7" fill="#3B232A" />
                <Circle cx="42" cy="48" r="1" fill="#FFFFFF" />
                <Circle cx="60" cy="48" r="1" fill="#FFFFFF" />
              </>
            )}
            <Path d="M36 42 Q41 40 45 42" stroke="#3B232A" strokeWidth="1.8" strokeLinecap="round" fill="none" />
            <Path d="M55 42 Q59 40 64 42" stroke="#3B232A" strokeWidth="1.8" strokeLinecap="round" fill="none" />
            {renderMouth(mood, 'soft')}
          </>
        )}

        {/* 3. 닥터 폼 (스포츠과학 분석가) */}
        {persona.id === 'dr_form' && (
          <>
            {/* Cyan telemetry HUD arcs */}
            <Circle cx="50" cy="46" r="40" stroke="#38BDF8" strokeWidth="1" strokeDasharray="5 5" fill="none" opacity="0.45" />
            <Path d="M12 30 H24 M76 30 H88 M16 66 H25" stroke="#38BDF8" strokeWidth="1.4" opacity="0.55" />
            {/* Tech athletic zip-up jacket */}
            <Path d="M16 100 Q22 74 37 72 L63 72 Q78 74 84 100 Z" fill="#1E293B" />
            <Path d="M40 72 L50 86 L60 72" fill="#0F172A" />
            <Path d="M50 86 V100" stroke="#38BDF8" strokeWidth="2" />
            <Path d="M35 73 L41 80 M65 73 L59 80" stroke="#38BDF8" strokeWidth="1.6" />
            {/* Neck */}
            <Rect x="44" y="62" width="12" height="13" rx="5" fill="#E3B394" />
            {/* Face */}
            <Path d="M32 36 Q32 21 50 21 Q68 21 68 36 L66 56 Q64 68 50 69 Q36 68 34 56 Z" fill="url(#skinLight)" />
            {/* Sleek parted hair */}
            <Path
              d="M30 40 Q29 19 49 17 Q70 18 70 40 Q65 29 53 28 L44 33 Q36 30 30 40 Z"
              fill="#0F172A"
            />
            {/* Analytical cyan-tinted glasses */}
            <Rect x="34" y="44" width="13" height="9" rx="2.5" fill="#38BDF8" fillOpacity="0.22" stroke="#38BDF8" strokeWidth="1.8" />
            <Rect x="53" y="44" width="13" height="9" rx="2.5" fill="#38BDF8" fillOpacity="0.22" stroke="#38BDF8" strokeWidth="1.8" />
            <Path d="M47 48 H53" stroke="#38BDF8" strokeWidth="1.8" />
            <Circle cx="40.5" cy="48.5" r="2.1" fill="#0F172A" />
            <Circle cx="59.5" cy="48.5" r="2.1" fill="#0F172A" />
            <Path d="M36 46 L40 46" stroke="#FFFFFF" strokeWidth="1.1" opacity="0.7" />
            <Path d="M55 46 L59 46" stroke="#FFFFFF" strokeWidth="1.1" opacity="0.7" />
            {renderMouth(mood, 'cool')}
          </>
        )}

        {/* 4. 강교관 (특전사 악마 조교) */}
        {persona.id === 'sergeant_kang' && (
          <>
            {/* Tactical lime chevron stripes */}
            <Path d="M12 36 L22 28 L12 20" stroke="#A3E635" strokeWidth="2.5" fill="none" opacity="0.45" />
            <Path d="M88 36 L78 28 L88 20" stroke="#A3E635" strokeWidth="2.5" fill="none" opacity="0.45" />
            {/* Broad tactical compression shirt */}
            <Path d="M13 100 Q19 72 35 70 L65 70 Q81 72 87 100 Z" fill="#1F2A1F" />
            <Path d="M30 82 L50 92 L70 82" stroke="#A3E635" strokeWidth="2.2" fill="none" opacity="0.8" />
            {/* Neck */}
            <Rect x="42" y="62" width="16" height="13" rx="4" fill="#DEA078" />
            {/* Square jawline face */}
            <Path d="M31 37 Q31 23 50 23 Q69 23 69 37 L67 57 Q64 68 50 69 Q36 68 33 57 Z" fill="url(#skinWarm)" />
            {/* Special Forces Beret */}
            <Path d="M25 35 Q28 14 55 15 Q77 16 74 34 Q52 29 25 35 Z" fill="#182218" stroke="#A3E635" strokeWidth="1.3" />
            <Polygon points="56,21 59,26 53,26" fill="#A3E635" />
            {/* Sharp gaze / tactical shades */}
            <Path d="M33 45 H48 L46 53 H35 Z" fill="#0B0E14" stroke="#A3E635" strokeWidth="1.3" />
            <Path d="M52 45 H67 L65 53 H54 Z" fill="#0B0E14" stroke="#A3E635" strokeWidth="1.3" />
            <Path d="M48 47 H52" stroke="#A3E635" strokeWidth="1.6" />
            <Path d="M36 48 L43 48" stroke="#A3E635" strokeWidth="1.2" opacity="0.65" />
            <Path d="M55 48 L62 48" stroke="#A3E635" strokeWidth="1.2" opacity="0.65" />
            {renderMouth(mood, 'bold')}
          </>
        )}

        {/* 5. 진호 형/누나 (동네 친한 헬스 메이트) */}
        {persona.id === 'buddy_jinho' && (
          <>
            {/* Warm amber glow rings */}
            <Circle cx="50" cy="48" r="39" stroke="#F59E0B" strokeWidth="1.5" opacity="0.28" fill="none" />
            {/* Oversized gym hoodie */}
            <Path d="M14 100 Q20 73 36 71 L64 71 Q80 73 86 100 Z" fill="#27272A" />
            <Path d="M36 73 Q50 84 64 73" stroke="#F59E0B" strokeWidth="2.4" fill="none" />
            <Path d="M43 78 V94 M57 78 V94" stroke="#FDE68A" strokeWidth="1.8" strokeLinecap="round" />
            {/* Over-ear headphones around neck */}
            <Rect x="32" y="70" width="7" height="12" rx="3.5" fill="#F59E0B" />
            <Rect x="61" y="70" width="7" height="12" rx="3.5" fill="#F59E0B" />
            {/* Neck */}
            <Rect x="44" y="62" width="12" height="12" rx="5" fill="#E6AE86" />
            {/* Face */}
            <Path d="M32 37 Q32 21 50 21 Q68 21 68 37 L66 56 Q64 68 50 69 Q36 68 34 56 Z" fill="url(#skinWarm)" />
            {/* Trendy wavy hair */}
            <Path
              d="M28 41 Q27 19 48 16 Q72 17 72 41 Q64 29 56 32 Q48 25 39 33 Q33 32 28 41 Z"
              fill="#27211E"
            />
            {/* Playful winking / cheerful eyes */}
            <Circle cx="41" cy="49" r="2.6" fill="#1F1A17" />
            <Circle cx="42" cy="48" r="0.9" fill="#FFFFFF" />
            {mood === 'hype' || mood === 'proud' ? (
              <Path d="M54 49 Q59 45 64 49" stroke="#1F1A17" strokeWidth="2.4" strokeLinecap="round" fill="none" />
            ) : (
              <>
                <Circle cx="59" cy="49" r="2.6" fill="#1F1A17" />
                <Circle cx="60" cy="48" r="0.9" fill="#FFFFFF" />
              </>
            )}
            <Path d="M36 42 Q41 40 45 43" stroke="#27211E" strokeWidth="2" strokeLinecap="round" fill="none" />
            <Path d="M55 42 Q59 40 64 42" stroke="#27211E" strokeWidth="2" strokeLinecap="round" fill="none" />
            {renderMouth(mood, 'cool')}
          </>
        )}
      </Svg>
    </View>
  );
};

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: colors.surfaceElevated,
  },
  customWrap: {
    backgroundColor: colors.surfaceElevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
