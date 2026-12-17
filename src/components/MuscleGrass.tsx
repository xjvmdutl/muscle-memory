import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, radii, spacing } from '../theme/tokens';
import { FormAnalysisRecord, MealEntry, WorkoutLog } from '../types';
import { getGrassGridDates } from '../utils/date';

interface MuscleGrassProps {
  workoutLogs: WorkoutLog[];
  meals: MealEntry[];
  formAnalyses: FormAnalysisRecord[];
}

/**
 * GitHub-style 12-week fitness activity heatmap ("운동 잔디").
 * Intensity combines completed workouts, meal logging, and form checks.
 */
export const MuscleGrass: React.FC<MuscleGrassProps> = ({
  workoutLogs,
  meals,
  formAnalyses,
}) => {
  const columns = useMemo(() => getGrassGridDates(12), []);

  const scoreByDate = useMemo(() => {
    const map: Record<string, number> = {};
    for (const w of workoutLogs) {
      if (w.completed) map[w.date] = (map[w.date] ?? 0) + 2;
    }
    for (const m of meals) {
      map[m.date] = (map[m.date] ?? 0) + 1;
    }
    for (const f of formAnalyses) {
      map[f.date] = (map[f.date] ?? 0) + 2;
    }
    return map;
  }, [workoutLogs, meals, formAnalyses]);

  const activeDaysCount = Object.keys(scoreByDate).length;

  const getCellColor = (dateKey: string) => {
    if (!dateKey) return 'transparent';
    const score = scoreByDate[dateKey] ?? 0;
    if (score === 0) return '#1B2333';
    if (score === 1) return '#2F4D1E';
    if (score === 2) return '#4E8225';
    if (score <= 4) return '#77BC2D';
    return colors.primary;
  };

  return (
    <View>
      <View style={styles.headerRow}>
        <Text style={styles.caption}>최근 12주 활동 기록 · {activeDaysCount}일 출석</Text>
        <View style={styles.legend}>
          <Text style={styles.legendLabel}>적음</Text>
          {['#1B2333', '#2F4D1E', '#4E8225', '#77BC2D', colors.primary].map((c) => (
            <View key={c} style={[styles.legendBox, { backgroundColor: c }]} />
          ))}
          <Text style={styles.legendLabel}>득근</Text>
        </View>
      </View>

      <View style={styles.grid}>
        {columns.map((col, colIdx) => (
          <View key={colIdx} style={styles.column}>
            {col.map((dateKey, rowIdx) => (
              <View
                key={`${colIdx}_${rowIdx}`}
                style={[styles.cell, { backgroundColor: getCellColor(dateKey) }]}
              />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
    flexWrap: 'wrap',
    gap: 6,
  },
  caption: {
    color: colors.textSecondary,
    fontSize: 12,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  legendLabel: {
    color: colors.textMuted,
    fontSize: 10,
  },
  legendBox: {
    width: 10,
    height: 10,
    borderRadius: 2,
  },
  grid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 4,
  },
  column: {
    flex: 1,
    gap: 4,
  },
  cell: {
    aspectRatio: 1,
    borderRadius: radii.sm / 2.5,
  },
});
