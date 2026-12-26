import React, { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useApp } from '../lib/AppContext';
import {
  PRIORITY_META,
  PRIORITY_OPTIONS,
  Priority,
  STATUS_OPTIONS,
  TaskStatus,
} from '../lib/types';
import { RADIUS, SHADOWS } from '../lib/theme';
import { getTodayISO, isTaskOverdue } from '../lib/dateUtils';
import { EmptyState } from '../components/Badges';
import { TaskRowCard } from '../components/TaskRowCard';

type QuickTab = 'all' | 'today' | 'upcoming' | 'overdue' | 'completed';
type SortBy = 'due_asc' | 'due_desc' | 'priority_desc' | 'created_desc';

const SORT_LABELS: Record<SortBy, string> = {
  due_asc: 'Due Soonest',
  due_desc: 'Due Latest',
  priority_desc: 'Highest Priority',
  created_desc: 'Newest',
};

export const TasksScreen: React.FC = () => {
  const { tasks, categories, colors, getCategoryById, openTaskForm } = useApp();

  const [search, setSearch] = useState('');
  const [quickTab, setQuickTab] = useState<QuickTab>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<Priority | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [sortBy, setSortBy] = useState<SortBy>('due_asc');
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);

  useEffect(() => {
    if (!filterSheetOpen || Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFilterSheetOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filterSheetOpen]);

  const today = getTodayISO();

  const tabCounts = useMemo(() => {
    return {
      all: tasks.length,
      today: tasks.filter((t) => t.due_date === today).length,
      upcoming: tasks.filter(
        (t) => t.due_date && t.due_date > today && t.status !== 'Completed'
      ).length,
      overdue: tasks.filter((t) => isTaskOverdue(t, today)).length,
      completed: tasks.filter((t) => t.status === 'Completed').length,
    };
  }, [tasks, today]);

  const filteredTasks = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = tasks.filter((t) => {
      if (q) {
        const match =
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.notes.toLowerCase().includes(q);
        if (!match) return false;
      }

      if (quickTab === 'today' && t.due_date !== today) return false;
      if (
        quickTab === 'upcoming' &&
        !(t.due_date && t.due_date > today && t.status !== 'Completed')
      )
        return false;
      if (quickTab === 'overdue' && !isTaskOverdue(t, today)) return false;
      if (quickTab === 'completed' && t.status !== 'Completed') return false;

      if (categoryFilter === 'none' && t.category_id !== null) return false;
      if (
        categoryFilter !== 'all' &&
        categoryFilter !== 'none' &&
        t.category_id !== categoryFilter
      )
        return false;

      if (priorityFilter !== 'all' && t.priority !== priorityFilter)
        return false;
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;

      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'due_asc') {
        const da = a.due_date || '9999-99-99';
        const db = b.due_date || '9999-99-99';
        if (da !== db) return da.localeCompare(db);
        return (a.due_time || '99:99').localeCompare(b.due_time || '99:99');
      }
      if (sortBy === 'due_desc') {
        const da = a.due_date || '0000-00-00';
        const db = b.due_date || '0000-00-00';
        return db.localeCompare(da);
      }
      if (sortBy === 'priority_desc') {
        const diff =
          PRIORITY_META[b.priority].weight - PRIORITY_META[a.priority].weight;
        if (diff !== 0) return diff;
        return (a.due_date || '9999-99-99').localeCompare(
          b.due_date || '9999-99-99'
        );
      }
      return b.created_at.localeCompare(a.created_at);
    });
  }, [
    tasks,
    search,
    quickTab,
    categoryFilter,
    priorityFilter,
    statusFilter,
    sortBy,
    today,
  ]);

  const activeFilterCount =
    (categoryFilter !== 'all' ? 1 : 0) +
    (priorityFilter !== 'all' ? 1 : 0) +
    (statusFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'due_asc' ? 1 : 0);

  const hasAnyFilter =
    search.trim() !== '' || quickTab !== 'all' || activeFilterCount > 0;

  const resetAllFilters = () => {
    setSearch('');
    setQuickTab('all');
    setCategoryFilter('all');
    setPriorityFilter('all');
    setStatusFilter('all');
    setSortBy('due_asc');
  };

  return (
    <View style={styles.container}>
      <View style={styles.topSection}>
        {/* Search & Filter Sheet Trigger */}
        <View style={styles.searchRow}>
          <View
            style={[
              styles.searchBox,
              SHADOWS.sm,
              {
                backgroundColor: colors.solidSurface,
                borderColor: colors.border,
              },
            ]}
          >
            <Ionicons name="search" size={16} color={colors.textMuted} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              value={search}
              onChangeText={setSearch}
              placeholder="Search tasks..."
              placeholderTextColor={colors.textMuted}
            />
            {search ? (
              <TouchableOpacity onPress={() => setSearch('')}>
                <Ionicons
                  name="close-circle"
                  size={16}
                  color={colors.textMuted}
                />
              </TouchableOpacity>
            ) : null}
          </View>

          <TouchableOpacity
            style={[
              styles.filterBtn,
              SHADOWS.sm,
              {
                backgroundColor:
                  activeFilterCount > 0
                    ? colors.primaryLight
                    : colors.solidSurface,
                borderColor:
                  activeFilterCount > 0
                    ? colors.primaryBorder
                    : colors.border,
              },
            ]}
            onPress={() => setFilterSheetOpen(true)}
            activeOpacity={0.75}
            accessibilityLabel="Filter and sort tasks"
          >
            <Ionicons
              name="options-outline"
              size={17}
              color={
                activeFilterCount > 0 ? colors.primary : colors.textSecondary
              }
            />
            {activeFilterCount > 0 ? (
              <View
                style={[styles.filterBadge, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.filterBadgeText, { color: colors.onPrimary }]}>
                  {activeFilterCount}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>
        </View>

        {/* Primary Segmented Tabs */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.tabsRow}
        >
          {(
            [
              { id: 'all', label: 'All', count: tabCounts.all },
              { id: 'today', label: 'Today', count: tabCounts.today },
              { id: 'upcoming', label: 'Upcoming', count: tabCounts.upcoming },
              { id: 'overdue', label: 'Overdue', count: tabCounts.overdue },
              { id: 'completed', label: 'Completed', count: tabCounts.completed },
            ] as { id: QuickTab; label: string; count: number }[]
          ).map((item) => {
            const active = quickTab === item.id;
            return (
              <TouchableOpacity
                key={item.id}
                style={[
                  styles.segTab,
                  {
                    backgroundColor: active
                      ? colors.isDark
                        ? colors.primaryLight
                        : colors.primary
                      : colors.solidSurface,
                    borderColor: active
                      ? colors.isDark
                        ? colors.primaryBorder
                        : colors.primary
                      : colors.border,
                  },
                ]}
                onPress={() => setQuickTab(item.id)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.segTabText,
                    {
                      color: active
                        ? colors.isDark
                          ? colors.primary
                          : colors.onPrimary
                        : colors.textSecondary,
                    },
                  ]}
                >
                  {item.label}
                </Text>
                <Text
                  style={[
                    styles.segCount,
                    {
                      color: active
                        ? colors.isDark
                          ? colors.primary
                          : colors.onPrimary
                        : colors.textMuted,
                    },
                  ]}
                >
                  {item.count}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Removable Active Filter Chips */}
        {activeFilterCount > 0 ? (
          <View style={styles.activeChipsWrap}>
            {categoryFilter !== 'all' ? (
              <TouchableOpacity
                style={[
                  styles.activeChip,
                  {
                    backgroundColor: colors.primaryLight,
                    borderColor: colors.primaryBorder,
                  },
                ]}
                onPress={() => setCategoryFilter('all')}
              >
                <Text style={[styles.activeChipText, { color: colors.primary }]}>
                  {categoryFilter === 'none'
                    ? 'No Category'
                    : getCategoryById(categoryFilter)?.category_name ||
                      'Category'}
                </Text>
                <Ionicons name="close" size={13} color={colors.primary} />
              </TouchableOpacity>
            ) : null}

            {priorityFilter !== 'all' ? (
              <TouchableOpacity
                style={[
                  styles.activeChip,
                  {
                    backgroundColor: colors.primaryLight,
                    borderColor: colors.primaryBorder,
                  },
                ]}
                onPress={() => setPriorityFilter('all')}
              >
                <Text style={[styles.activeChipText, { color: colors.primary }]}>
                  Priority: {priorityFilter}
                </Text>
                <Ionicons name="close" size={13} color={colors.primary} />
              </TouchableOpacity>
            ) : null}

            {statusFilter !== 'all' ? (
              <TouchableOpacity
                style={[
                  styles.activeChip,
                  {
                    backgroundColor: colors.primaryLight,
                    borderColor: colors.primaryBorder,
                  },
                ]}
                onPress={() => setStatusFilter('all')}
              >
                <Text style={[styles.activeChipText, { color: colors.primary }]}>
                  Status: {statusFilter}
                </Text>
                <Ionicons name="close" size={13} color={colors.primary} />
              </TouchableOpacity>
            ) : null}

            {sortBy !== 'due_asc' ? (
              <TouchableOpacity
                style={[
                  styles.activeChip,
                  {
                    backgroundColor: colors.primaryLight,
                    borderColor: colors.primaryBorder,
                  },
                ]}
                onPress={() => setSortBy('due_asc')}
              >
                <Text style={[styles.activeChipText, { color: colors.primary }]}>
                  Sort: {SORT_LABELS[sortBy]}
                </Text>
                <Ionicons name="close" size={13} color={colors.primary} />
              </TouchableOpacity>
            ) : null}
          </View>
        ) : null}

        <View style={styles.summaryBar}>
          <Text style={[styles.countText, { color: colors.textMuted }]}>
            Showing {filteredTasks.length} of {tasks.length} tasks
          </Text>
          {hasAnyFilter ? (
            <TouchableOpacity onPress={resetAllFilters}>
              <Text style={[styles.clearLink, { color: colors.primary }]}>
                Clear all
              </Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <FlatList
        data={filteredTasks}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ItemSeparatorComponent={() => <View style={{ height: 8 }} />}
        renderItem={({ item }) => <TaskRowCard task={item} />}
        ListEmptyComponent={
          <View
            style={[
              styles.emptyWrap,
              SHADOWS.sm,
              {
                backgroundColor: colors.solidSurface,
                borderColor: colors.border,
              },
            ]}
          >
            <EmptyState
              icon={hasAnyFilter ? 'search-outline' : 'checkmark-done-outline'}
              title={
                hasAnyFilter ? 'No matching tasks' : 'Your task list is empty'
              }
              description={
                hasAnyFilter
                  ? 'No tasks match your current filters. Clear filters to view everything.'
                  : 'Create your first task to start organizing your day.'
              }
              actionLabel={hasAnyFilter ? 'Clear Filters' : 'New Task'}
              onAction={
                hasAnyFilter ? resetAllFilters : () => openTaskForm()
              }
            />
          </View>
        }
      />

      {/* Compact Filter & Sort Bottom Sheet Modal */}
      <Modal
        visible={filterSheetOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setFilterSheetOpen(false)}
      >
        <View style={[styles.sheetBackdrop, { backgroundColor: colors.overlay }]}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setFilterSheetOpen(false)}
          />
          <View
            style={[
              styles.sheetCard,
              SHADOWS.md,
              {
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              },
            ]}
          >
            <View
              style={[styles.sheetHeader, { borderBottomColor: colors.border }]}
            >
              <Text style={[styles.sheetTitle, { color: colors.text }]}>
                Filter & Sort
              </Text>
              <View style={styles.sheetHeaderRight}>
                {activeFilterCount > 0 ? (
                  <TouchableOpacity
                    onPress={() => {
                      setCategoryFilter('all');
                      setPriorityFilter('all');
                      setStatusFilter('all');
                      setSortBy('due_asc');
                    }}
                  >
                    <Text
                      style={[styles.resetText, { color: colors.primary }]}
                    >
                      Reset
                    </Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  onPress={() => setFilterSheetOpen(false)}
                  style={[
                    styles.closeBtn,
                    { backgroundColor: colors.surfaceMuted },
                  ]}
                >
                  <Ionicons
                    name="close"
                    size={18}
                    color={colors.textSecondary}
                  />
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView
              style={styles.sheetScroll}
              contentContainerStyle={styles.sheetBody}
              showsVerticalScrollIndicator={false}
            >
              {/* Category */}
              <View style={styles.sheetGroup}>
                <Text
                  style={[styles.sheetLabel, { color: colors.textMuted }]}
                >
                  CATEGORY
                </Text>
                <View style={styles.wrapChips}>
                  <TouchableOpacity
                    style={[
                      styles.chip,
                      {
                        backgroundColor: colors.surfaceMuted,
                        borderColor: colors.border,
                      },
                      categoryFilter === 'all' && {
                        backgroundColor: colors.primaryLight,
                        borderColor: colors.primaryBorder,
                      },
                    ]}
                    onPress={() => setCategoryFilter('all')}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color:
                            categoryFilter === 'all'
                              ? colors.primary
                              : colors.textSecondary,
                        },
                      ]}
                    >
                      All
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.chip,
                      {
                        backgroundColor: colors.surfaceMuted,
                        borderColor: colors.border,
                      },
                      categoryFilter === 'none' && {
                        backgroundColor: colors.primaryLight,
                        borderColor: colors.primaryBorder,
                      },
                    ]}
                    onPress={() => setCategoryFilter('none')}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color:
                            categoryFilter === 'none'
                              ? colors.primary
                              : colors.textSecondary,
                        },
                      ]}
                    >
                      None
                    </Text>
                  </TouchableOpacity>
                  {categories.map((cat) => {
                    const active = categoryFilter === cat.id;
                    return (
                      <TouchableOpacity
                        key={cat.id}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: colors.surfaceMuted,
                            borderColor: colors.border,
                          },
                          active && {
                            backgroundColor: `${cat.color}1C`,
                            borderColor: cat.color,
                          },
                        ]}
                        onPress={() => setCategoryFilter(cat.id)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            {
                              color: active ? cat.color : colors.textSecondary,
                            },
                          ]}
                        >
                          {cat.category_name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Priority */}
              <View style={styles.sheetGroup}>
                <Text
                  style={[styles.sheetLabel, { color: colors.textMuted }]}
                >
                  PRIORITY
                </Text>
                <View style={styles.wrapChips}>
                  <TouchableOpacity
                    style={[
                      styles.chip,
                      {
                        backgroundColor: colors.surfaceMuted,
                        borderColor: colors.border,
                      },
                      priorityFilter === 'all' && {
                        backgroundColor: colors.primaryLight,
                        borderColor: colors.primaryBorder,
                      },
                    ]}
                    onPress={() => setPriorityFilter('all')}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color:
                            priorityFilter === 'all'
                              ? colors.primary
                              : colors.textSecondary,
                        },
                      ]}
                    >
                      All
                    </Text>
                  </TouchableOpacity>
                  {PRIORITY_OPTIONS.map((p) => {
                    const active = priorityFilter === p;
                    return (
                      <TouchableOpacity
                        key={p}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: colors.surfaceMuted,
                            borderColor: colors.border,
                          },
                          active && {
                            backgroundColor: colors.primaryLight,
                            borderColor: colors.primaryBorder,
                          },
                        ]}
                        onPress={() => setPriorityFilter(p)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            {
                              color: active
                                ? colors.primary
                                : colors.textSecondary,
                            },
                          ]}
                        >
                          {p}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Status */}
              <View style={styles.sheetGroup}>
                <Text
                  style={[styles.sheetLabel, { color: colors.textMuted }]}
                >
                  STATUS
                </Text>
                <View style={styles.wrapChips}>
                  <TouchableOpacity
                    style={[
                      styles.chip,
                      {
                        backgroundColor: colors.surfaceMuted,
                        borderColor: colors.border,
                      },
                      statusFilter === 'all' && {
                        backgroundColor: colors.primaryLight,
                        borderColor: colors.primaryBorder,
                      },
                    ]}
                    onPress={() => setStatusFilter('all')}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color:
                            statusFilter === 'all'
                              ? colors.primary
                              : colors.textSecondary,
                        },
                      ]}
                    >
                      All
                    </Text>
                  </TouchableOpacity>
                  {STATUS_OPTIONS.map((st) => {
                    const active = statusFilter === st;
                    return (
                      <TouchableOpacity
                        key={st}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: colors.surfaceMuted,
                            borderColor: colors.border,
                          },
                          active && {
                            backgroundColor: colors.primaryLight,
                            borderColor: colors.primaryBorder,
                          },
                        ]}
                        onPress={() => setStatusFilter(st)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            {
                              color: active
                                ? colors.primary
                                : colors.textSecondary,
                            },
                          ]}
                        >
                          {st}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Sort */}
              <View style={styles.sheetGroup}>
                <Text
                  style={[styles.sheetLabel, { color: colors.textMuted }]}
                >
                  SORT BY
                </Text>
                <View style={styles.wrapChips}>
                  {(
                    [
                      { id: 'due_asc', label: 'Due Soonest' },
                      { id: 'due_desc', label: 'Due Latest' },
                      { id: 'priority_desc', label: 'Highest Priority' },
                      { id: 'created_desc', label: 'Newest' },
                    ] as { id: SortBy; label: string }[]
                  ).map((s) => {
                    const active = sortBy === s.id;
                    return (
                      <TouchableOpacity
                        key={s.id}
                        style={[
                          styles.chip,
                          {
                            backgroundColor: colors.surfaceMuted,
                            borderColor: colors.border,
                          },
                          active && {
                            backgroundColor: colors.primaryLight,
                            borderColor: colors.primaryBorder,
                          },
                        ]}
                        onPress={() => setSortBy(s.id)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            {
                              color: active
                                ? colors.primary
                                : colors.textSecondary,
                            },
                          ]}
                        >
                          {s.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            <View
              style={[styles.sheetFooter, { borderTopColor: colors.border }]}
            >
              <TouchableOpacity
                style={[styles.doneBtn, { backgroundColor: colors.primary }]}
                onPress={() => setFilterSheetOpen(false)}
              >
                <Text style={[styles.doneBtnText, { color: colors.onPrimary }]}>
                  Show {filteredTasks.length} Task
                  {filteredTasks.length === 1 ? '' : 's'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topSection: {
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 8,
    gap: 9,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 13,
    paddingVertical: 8.5,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
  },
  filterBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  filterBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  filterBadgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 7,
  },
  segTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 6.5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  segTabText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  segCount: {
    fontSize: 11.5,
    fontWeight: '600',
    opacity: 0.85,
  },
  activeChipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  activeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  activeChipText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  summaryBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  countText: {
    fontSize: 12,
    fontWeight: '500',
  },
  clearLink: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  listContent: {
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 120,
  },
  emptyWrap: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 16,
  },
  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  sheetCard: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '82%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  sheetTitle: {
    fontSize: 16.5,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  sheetHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  resetText: {
    fontSize: 13,
    fontWeight: '600',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScroll: {
    flexGrow: 0,
  },
  sheetBody: {
    padding: 20,
    gap: 16,
  },
  sheetGroup: {
    gap: 8,
  },
  sheetLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  wrapChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 7,
  },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  sheetFooter: {
    padding: 16,
    borderTopWidth: 1,
  },
  doneBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  doneBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
