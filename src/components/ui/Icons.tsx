import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Line,
  LinearGradient,
  Path,
  Polygon,
  Polyline,
  Rect,
  Stop,
} from 'react-native-svg';
import { colors } from '../../theme/tokens';

export type IconName =
  | 'home'
  | 'meals'
  | 'form'
  | 'schedule'
  | 'chat'
  | 'settings'
  | 'camera'
  | 'image'
  | 'mic'
  | 'stop'
  | 'send'
  | 'volume'
  | 'volumeOff'
  | 'bookmark'
  | 'refresh'
  | 'chevronRight'
  | 'chevronLeft'
  | 'chevronDown'
  | 'chevronUp'
  | 'plus'
  | 'check'
  | 'close'
  | 'trash'
  | 'play'
  | 'bell'
  | 'sparkles'
  | 'key'
  | 'share'
  | 'video';

interface IconProps {
  name: IconName;
  size?: number;
  color?: string;
  filled?: boolean;
  strokeWidth?: number;
}

/**
 * Crisp inline SVG icons (Instagram-style thin outline / solid active).
 * Zero external font assets so icons always render reliably on iOS, Android, and Web/PWA.
 */
export const Icon: React.FC<IconProps> = ({
  name,
  size = 22,
  color = colors.text,
  filled = false,
  strokeWidth = 1.85,
}) => {
  const sw = filled ? 1.6 : strokeWidth;

  switch (name) {
    case 'home':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6.5h-5V21H4a1 1 0 0 1-1-1v-9.5Z"
            fill={filled ? color : 'none'}
            stroke={color}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case 'meals':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M4 11h16a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7Z"
            fill={filled ? color : 'none'}
            stroke={color}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M8 20h8M8 7.5c0-1.1.7-1.6.7-2.5M12 7.5c0-1.1.7-1.6.7-2.5M16 7.5c0-1.1.7-1.6.7-2.5"
            stroke={color}
            strokeWidth={sw}
            strokeLinecap="round"
          />
        </Svg>
      );

    case 'form':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect
            x="3"
            y="3"
            width="18"
            height="18"
            rx="5"
            fill={filled ? color : 'none'}
            stroke={color}
            strokeWidth={sw}
          />
          <Line
            x1="3"
            y1="8.5"
            x2="21"
            y2="8.5"
            stroke={filled ? colors.bg : color}
            strokeWidth={sw}
          />
          <Line
            x1="9"
            y1="3"
            x2="11"
            y2="8.5"
            stroke={filled ? colors.bg : color}
            strokeWidth={sw}
          />
          <Line
            x1="15"
            y1="3"
            x2="17"
            y2="8.5"
            stroke={filled ? colors.bg : color}
            strokeWidth={sw}
          />
          <Polygon
            points="10,12 16,15 10,18"
            fill={filled ? colors.bg : color}
          />
        </Svg>
      );

    case 'schedule':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect
            x="3"
            y="4.5"
            width="18"
            height="16.5"
            rx="3.5"
            fill={filled ? color : 'none'}
            stroke={color}
            strokeWidth={sw}
          />
          <Line
            x1="3"
            y1="9.5"
            x2="21"
            y2="9.5"
            stroke={filled ? colors.bg : color}
            strokeWidth={sw}
          />
          <Line x1="8" y1="2.5" x2="8" y2="6" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Line x1="16" y1="2.5" x2="16" y2="6" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Polyline
            points="9,15 11.2,17.2 15.5,12.8"
            stroke={filled ? colors.bg : color}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
            fill="none"
          />
        </Svg>
      );

    case 'chat':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M21 11.5a8.5 8.5 0 0 1-12.5 7.5L3 20.5l1.6-4.7A8.5 8.5 0 1 1 21 11.5Z"
            fill={filled ? color : 'none'}
            stroke={color}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {filled ? (
            <>
              <Circle cx="9" cy="11.5" r="1.1" fill={colors.bg} />
              <Circle cx="12.5" cy="11.5" r="1.1" fill={colors.bg} />
              <Circle cx="16" cy="11.5" r="1.1" fill={colors.bg} />
            </>
          ) : null}
        </Svg>
      );

    case 'settings':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle
            cx="12"
            cy="8.5"
            r="4"
            fill={filled ? color : 'none'}
            stroke={color}
            strokeWidth={sw}
          />
          <Path
            d="M4.5 20.2c1.4-3.4 4.2-5.2 7.5-5.2s6.1 1.8 7.5 5.2"
            fill={filled ? color : 'none'}
            stroke={color}
            strokeWidth={sw}
            strokeLinecap="round"
          />
        </Svg>
      );

    case 'camera':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.3-2h5.2l1.3 2h1.6A2.5 2.5 0 0 1 20 8.5v9A2.5 2.5 0 0 1 17.5 20h-11A2.5 2.5 0 0 1 4 17.5v-9Z"
            stroke={color}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <Circle cx="12" cy="13" r="3.4" stroke={color} strokeWidth={sw} />
        </Svg>
      );

    case 'image':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect x="3.5" y="4.5" width="17" height="15" rx="3" stroke={color} strokeWidth={sw} />
          <Circle cx="9" cy="9.5" r="1.4" fill={color} />
          <Path
            d="M4.5 17.5l4.8-4.5 3.4 3.2 2.8-2.6 4 3.9"
            stroke={color}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case 'video':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect x="3" y="6" width="13" height="12" rx="2.5" stroke={color} strokeWidth={sw} />
          <Path d="M16 10l5-2.8v9.6L16 14v-4Z" stroke={color} strokeWidth={sw} strokeLinejoin="round" />
        </Svg>
      );

    case 'mic':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect x="9" y="3" width="6" height="11" rx="3" stroke={color} strokeWidth={sw} />
          <Path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3M8.5 21h7" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </Svg>
      );

    case 'stop':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Rect x="6" y="6" width="12" height="12" rx="2.5" fill={color} />
        </Svg>
      );

    case 'send':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M21 3L10 14M21 3l-7 18-4-7-7-4 18-7Z"
            stroke={color}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case 'volume':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M11 5L6.5 9H3.5v6h3L11 19V5Z"
            stroke={color}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <Path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </Svg>
      );

    case 'volumeOff':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M11 5L6.5 9H3.5v6h3L11 19V5Z"
            stroke={color}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
          <Line x1="16" y1="9.5" x2="21" y2="14.5" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Line x1="21" y1="9.5" x2="16" y2="14.5" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </Svg>
      );

    case 'bookmark':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M6 4h12v17l-6-4.2L6 21V4Z"
            fill={filled ? color : 'none'}
            stroke={color}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
        </Svg>
      );

    case 'refresh':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M20 12a8 8 0 1 1-2.3-5.6L20 8.5M20 4v4.5h-4.5"
            stroke={color}
            strokeWidth={sw}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Svg>
      );

    case 'chevronRight':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Polyline points="9,6 15,12 9,18" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );

    case 'chevronLeft':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Polyline points="15,6 9,12 15,18" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );

    case 'chevronDown':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Polyline points="6,9 12,15 18,9" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );

    case 'chevronUp':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Polyline points="6,15 12,9 18,15" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );

    case 'plus':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Line x1="12" y1="5" x2="12" y2="19" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Line x1="5" y1="12" x2="19" y2="12" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </Svg>
      );

    case 'check':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Polyline points="5,12.5 10,17.5 19,7" stroke={color} strokeWidth={sw + 0.3} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );

    case 'close':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Line x1="6" y1="6" x2="18" y2="18" stroke={color} strokeWidth={sw} strokeLinecap="round" />
          <Line x1="18" y1="6" x2="6" y2="18" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </Svg>
      );

    case 'trash':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path d="M4 7h16M9.5 7V4.5h5V7M7 7l1 13h8l1-13" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );

    case 'play':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Polygon points="7,5 19,12 7,19" fill={color} />
        </Svg>
      );

    case 'bell':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path d="M18 15.5V10a6 6 0 1 0-12 0v5.5L4.5 18h15L18 15.5Z" stroke={color} strokeWidth={sw} strokeLinejoin="round" />
          <Path d="M9.8 20.5a2.4 2.4 0 0 0 4.4 0" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </Svg>
      );

    case 'sparkles':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path
            d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"
            stroke={color}
            strokeWidth={sw}
            strokeLinejoin="round"
          />
        </Svg>
      );

    case 'key':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="8.5" cy="12" r="4" stroke={color} strokeWidth={sw} />
          <Path d="M12.5 12H21M18 12v3M21 12v2.5" stroke={color} strokeWidth={sw} strokeLinecap="round" />
        </Svg>
      );

    case 'share':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path d="M12 15V4M8 8l4-4 4 4M5 14v5a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-5" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      );
  }
};

/**
 * Instagram-style circular gradient Story Ring.
 * Active rings display the signature warm-magenta-indigo gradient; inactive show a clean muted hairline.
 */
export const StoryRing: React.FC<{
  size: number;
  active?: boolean;
  children: React.ReactNode;
}> = ({ size, active = false, children }) => {
  const ringSize = size + 8;
  const stroke = active ? 2.4 : 1.2;
  const r = (ringSize - stroke) / 2;

  return (
    <View style={[ringStyles.wrap, { width: ringSize, height: ringSize }]}>
      <Svg width={ringSize} height={ringSize} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="igStoryGrad" x1="0%" y1="100%" x2="100%" y2="0%">
            <Stop offset="0%" stopColor="#FEDA75" />
            <Stop offset="32%" stopColor="#FA7E1E" />
            <Stop offset="65%" stopColor="#D62976" />
            <Stop offset="100%" stopColor="#4F5BD5" />
          </LinearGradient>
        </Defs>
        <Circle
          cx={ringSize / 2}
          cy={ringSize / 2}
          r={r}
          stroke={active ? 'url(#igStoryGrad)' : colors.surfaceBorder}
          strokeWidth={stroke}
          fill="none"
        />
      </Svg>
      <View style={[ringStyles.inner, { width: size + 2, height: size + 2, borderRadius: (size + 2) / 2 }]}>
        {children}
      </View>
    </View>
  );
};

const ringStyles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  inner: {
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
