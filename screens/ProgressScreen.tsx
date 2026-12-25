import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../lib/AppContext';
import { RADIUS, SHADOWS } from '../lib/theme';
import {
  addDaysISO,
  getTodayISO,
  getWeekDates,
  isTaskOverdue,
  parseISODate,
} from '../lib/dateUtils';
import { EmptyState, KPICard, ProgressBar } from '../components/Badges';
import { GlassSurface } from '../components/GlassView';

export const ProgressScreen: React.FC = () => {
  const { tasks, categories, colors } = useApp();
  const today = getTodayISO();

  const stats = useMemo(() => {
    const totalTasks = tasks.length;
    const completedAll = tasks.filter((t) => t.status === 'Completed').length;
    const pendingAll = tasks.filter((t) => t.status !== 'Completed').length;
    const overdueAll = tasks.filter((t) => isTaskOverdue(t, today)).length;

    const todayTasks = tasks.filter((t) => t.due_date === today);
    const completedToday = todayTasks.filter(
      (t) => t.status === 'Completed'
    ).length;

    const weekDates = getWeekDates(today);
    const weekSet = new Set(weekDates);
    const weekTasks = tasks.filter((t) => weekSet.has(t.due_date));
    const completedThisWeek = weekTasks.filter(
      (t) => t.status === 'Completed'
    ).length;

    const overallCompletionPct =
      totalTasks > 0 ? Math.round((completedAll / totalTasks) * 100) : 0;

    const weeklyBars = weekDates.map((iso) => {
      const dayTasks = tasks.filter((t) => t.due_date === iso);
      const done = dayTasks.filter((t) => t.status === 'Completed').length;
      const d = parseISODate(iso);
      return {
        iso,
        label: d.toLocaleDateString('en-US', { weekday: 'short' }).slice(0, 2),
        total: dayTasks.length,
        completed: done,
        isToday: iso === today,
      };
    });
    const maxWeekBar = Math.max(1, ...weeklyBars.map((b) => b.total));

    const sevenDaysAgo = addDaysISO(today, -6);
    const completedRecent7d = tasks.filter((t) => {
      if (t.status !== 'Completed') return false;
      const dateStr = (t.completed_at || t.due_date || '').slice(0, 10);
      return dateStr >= sevenDaysAgo && dateStr <= today;
    }).length;

    const categoryStats = categories.map((cat) => {
      const catTasks = tasks.filter((t) => t.category_id === cat.id);
      const done = catTasks.filter((t) => t.status === 'Completed').length;
      return {
        id: cat.id,
        name: cat.category_name,
        color: cat.color,
        icon: cat.icon,
        total: catTasks.length,
        completed: done,
        pct: catTasks.length > 0 ? Math.round((done / catTasks.length) * 100) : 0,
      };
    });

    const uncategorizedTasks = tasks.filter((t) => !t.category_id);
    if (uncategorizedTasks.length > 0) {
      const done = uncategorizedTasks.filter(
        (t) => t.status === 'Completed'
      ).length;
      categoryStats.push({
        id: 'uncategorized',
        name: 'No Category',
        color: '#6B7280',
        icon: 'pricetag-outline',
        total: uncategorizedTasks.length,
        completed: done,
        pct: Math.round((done / uncategorizedTasks.length) * 100),
      });
    }

    return {
      totalTasks,
      completedAll,
      pendingAll,
      overdueAll,
      completedToday,
      todayTotal: todayTasks.length,
      completedThisWeek,
      completedRecent7d,
      overallCompletionPct,
      weeklyBars,
      maxWeekBar,
      categoryStats,
    };
  }, [tasks, categories, today]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* 4 Core KPI Cards */}
      <View style={styles.kpiGrid}>
        <KPICard
          label="Completed Today"
          value={stats.completedToday}
          subtitle={
            stats.todayTotal > 0
              ? `of ${stats.todayTotal} due today`
              : 'Today'
          }
          icon="checkmark-circle-outline"
          accentColor={colors.success}
          bgTint={colors.successLight}
        />
        <KPICard
          label="This Week"
          value={stats.completedThisWeek}
          subtitle={`${stats.completedRecent7d} in last 7 days`}
          icon="calendar-outline"
          accentColor={colors.primary}
          bgTint={colors.primaryLight}
        />
        <KPICard
          label="Pending"
          value={stats.pendingAll}
          subtitle={`${stats.overdueAll} overdue`}
          icon="time-outline"
          accentColor={colors.warning}
          bgTint={colors.warningLight}
        />
        <KPICard
          label="Completion Rate"
          value={`${stats.overallCompletionPct}%`}
          subtitle={`${stats.completedAll} of ${stats.totalTasks} tasks`}
          icon="trending-up-outline"
          accentColor={colors.blue}
          bgTint={colors.blueLight}
        />
      </View>

      {/* Glass Weekly Progress Chart */}
      <GlassSurface style={styles.card} intensity={38}>
        <View style={styles.cardHeader}>
          <View>
            <Text style={[styles.cardTitle, { color: colors.text }]}>
              Weekly Progress
            </Text>
            <Text style={[styles.cardSub, { color: colors.textMuted }]}>
              Tasks completed across this week
            </Text>
          </View>
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View
                style={[styles.legendDot, { backgroundColor: colors.primary }]}
              />
              <Text style={[styles.legendText, { color: colors.textMuted }]}>
                Done
              </Text>
            </View>
            <View style={styles.legendItem}>
              <View
                style={[
                  styles.legendDot,
                  { backgroundColor: colors.primaryBorder },
                ]}
              />
              <Text style={[styles.legendText, { color: colors.textMuted }]}>
                Total
              </Text>
            </View>
          </View>
        </View>

        {stats.totalTasks === 0 ? (
          <EmptyState
            icon="bar-chart-outline"
            title="No task data yet"
            description="Complete tasks to see your weekly momentum chart here."
          />
        ) : (
          <View style={styles.chartWrap}>
            {stats.weeklyBars.map((bar) => {
              const totalH = Math.round((bar.total / stats.maxWeekBar) * 108);
              const doneH = Math.round((bar.completed / stats.maxWeekBar) * 108);

              return (
                <View key={bar.iso} style={styles.barCol}>
                  <Text
                    style={[styles.barCount, { color: colors.textMuted }]}
                  >
                    {bar.total > 0 ? `${bar.completed}/${bar.total}` : ''}
                  </Text>
                  <View
                    style={[
                      styles.barPillarBg,
                      { backgroundColor: colors.surfaceMuted },
                    ]}
                  >
                    {bar.total > 0 ? (
                      <View
                        style={[
                          styles.barTotalFill,
                          {
                            height: Math.max(6, totalH),
                            backgroundColor: colors.primaryBorder,
                          },
                        ]}
                      >
                        {doneH > 0 ? (
                          <View
                            style={{
                              width: '100%',
                              height: doneH,
                              backgroundColor: colors.primary,
                              borderRadius: 6,
                            }}
                          />
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                  <Text
                    style={[
                      styles.barLabel,
                      {
                        color: bar.isToday ? colors.primary : colors.textMuted,
                        fontWeight: bar.isToday ? '700' : '500',
                      },
                    ]}
                  >
                    {bar.label}
                  </Text>
                </View>
              );
            })}
          </View>
        )}
      </GlassSurface>

      {/* Compact Category Breakdown */}
      <View
        style={[
          styles.card,
          SHADOWS.sm,
          {
            backgroundColor: colors.solidSurface,
            borderWidth: 1,
            borderColor: colors.border,
          },
        ]}
      >
        <Text style={[styles.cardTitle, { color: colors.text }]}>
          Category Breakdown
        </Text>
        <View style={styles.catList}>
          {stats.categoryStats.map((item) => (
            <View key={item.id} style={styles.catRow}>
              <View style={styles.catHeader}>
                <View style={styles.catNameWrap}>
                  <View
                    style={[styles.catDot, { backgroundColor: item.color }]}
                  />
                  <Text style={[styles.catName, { color: colors.text }]}>
                    {item.name}
                  </Text>
                </View>
                <Text
                  style={[styles.catNumbers, { color: colors.textMuted }]}
                >
                  {item.completed}/{item.total} ({item.pct}%)
                </Text>
              </View>
              <ProgressBar
                percentage={item.pct}
                color={item.color}
                height={5}
              />
            </View>
          ))}
        </View>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 120,
    gap: 12,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  card: {
    borderRadius: RADIUS.lg,
    padding: 15,
    gap: 11,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  cardTitle: {
    fontSize: 15.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  cardSub: {
    fontSize: 12.5,
    marginTop: 2,
  },
  legendRow: {
    flexDirection: 'row',
    gap: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  chartWrap: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 8,
    minHeight: 150,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  barCount: {
    fontSize: 10.5,
    fontWeight: '600',
    minHeight: 14,
  },
  barPillarBg: {
    height: 110,
    width: 18,
    borderRadius: 9,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barTotalFill: {
    width: '100%',
    borderRadius: 9,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barLabel: {
    fontSize: 11.5,
  },
  catList: {
    gap: 9,
  },
  catRow: {
    gap: 4,
  },
  catHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  catNameWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
  },
  catDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  catName: {
    fontSize: 13,
    fontWeight: '600',
  },
  catNumbers: {
    fontSize: 12,
    fontWeight: '600',
  },
});
