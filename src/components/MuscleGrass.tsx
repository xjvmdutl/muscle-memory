import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../theme/tokens';
import { FormAnalysisRecord, MealEntry, WorkoutLog } from '../types';
import { getGrassGridDates } from '../utils/date';

interface MuscleGrassProps {
  workoutLogs: WorkoutLog[];
  meals: MealEntry[];
  formAnalyses: FormAnalysisRecord[];
}

const LEVELS = ['#161618', '#0C3559', '#0A5A9E', '#007CD4', '#0095F6'];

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
    if (score === 0) return LEVELS[0];
    if (score === 1) return LEVELS[1];
    if (score === 2) return LEVELS[2];
    if (score <= 4) return LEVELS[3];
    return LEVELS[4];
  };

  return (
    <View>
      <View style={styles.headerRow}>
        <Text style={styles.caption}>{activeDaysCount}일 기록</Text>
        <View style={styles.legend}>
          {LEVELS.map((c) => (
            <View key={c} style={[styles.legendBox, { backgroundColor: c }]} />
          ))}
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
  },
  caption: {
    color: colors.textMuted,
    fontSize: 12,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  legendBox: {
    width: 9,
    height: 9,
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
    borderRadius: 3,
  },
});
