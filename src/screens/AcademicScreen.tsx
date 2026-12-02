import React, { useEffect, useState, useCallback } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Text, Card, Button, Surface, ProgressBar, IconButton, Divider, ActivityIndicator, Chip } from 'react-native-paper';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { CompositeScreenProps } from '@react-navigation/native';
import { StackScreenProps } from '@react-navigation/stack';

import { useAppDispatch, useAppSelector } from '../store/store';
import { loadCourses } from '../store/slices/academicSlice';
import StudyTimerWidget from '../components/StudyTimerWidget';
import ModernHeader from '../components/ModernHeader';
import { studyTimerService } from '../services/studyTimerService';
import { MainTabParamList, MainStackParamList } from '../types';
import { getAIBundle, getGradeForecasts, AIInsight, TaskRecommendation, GradeForecast } from '../services/geminiService';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Academic'>,
  StackScreenProps<MainStackParamList>
>;

export default function AcademicScreen({ navigation }: Props) {
  const dispatch = useAppDispatch();
  const { tasks } = useAppSelector((state) => state.tasks);
  const { courses } = useAppSelector((state) => state.academic);
  const [studyStats, setStudyStats] = useState<any>(null);
  const [aiInsights, setAiInsights] = useState<AIInsight[]>([]);
  const [recommendations, setRecommendations] = useState<TaskRecommendation[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [forecasts, setForecasts] = useState<GradeForecast[]>([]);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState<string | null>(null);

  useEffect(() => {
    dispatch(loadCourses());
    studyTimerService.getStudyStats(7).then(setStudyStats);
  }, [dispatch]);

  const fetchAIBundle = useCallback(async () => {
    if (tasks.length === 0) return;
    setAiLoading(true);
    setAiError(null);
    try {
      const bundle = await getAIBundle(tasks);
      setAiInsights(bundle.insights || []);
      setRecommendations(bundle.recommendations || []);
    } catch (e: any) {
      setAiError(e?.message || 'Task AI is unavailable right now.');
    } finally {
      setAiLoading(false);
    }
  }, [tasks]);

  const fetchForecasts = useCallback(async () => {
    if (courses.length === 0) return;
    setForecastLoading(true);
    setForecastError(null);
    try {
      const data = await getGradeForecasts(courses, tasks);
      setForecasts(data);
    } catch (e: any) {
      setForecastError(e?.message || 'Forecasts unavailable right now.');
    } finally {
      setForecastLoading(false);
    }
  }, [courses, tasks]);

  useEffect(() => {
    fetchAIBundle();
  }, [fetchAIBundle]);

  useEffect(() => {
    fetchForecasts();
  }, [fetchForecasts]);

  const priorityColor = (p: TaskRecommendation['priority']) => {
    const colors: Record<TaskRecommendation['priority'], string> = {
      urgent: '#DC2626',
      high: '#D97706',
      medium: '#4A90E2',
      low: '#059669',
    };
    return colors[p];
  };

  const riskColor = (risk: GradeForecast['riskLevel']) =>
    ({ low: '#059669', medium: '#D97706', high: '#DC2626' }[risk]);
  const riskBg = (risk: GradeForecast['riskLevel']) =>
    ({ low: '#ECFDF5', medium: '#FFFBEB', high: '#FEF2F2' }[risk]);
  const gradeColor = (grade: number) => {
    if (grade >= 90) return '#059669';
    if (grade >= 85) return '#4A90E2';
    if (grade >= 80) return '#D97706';
    if (grade >= 75) return '#F59E0B';
    return '#DC2626';
  };

  // Academic Statistics
  const getAcademicStats = () => {
    // Count every academic task (isAcademic flag), not just by task_type
    const academicTasks = tasks.filter(task => task.isAcademic !== false);
    const courseStats = new Map();

    // Seed an entry for EVERY subject so subjects with no tasks yet still appear
    courses.forEach((course) => {
      courseStats.set(course.id, {
        course,
        totalTasks: 0,
        completedTasks: 0,
        totalGrades: 0,
        gradeCount: 0,
        totalTime: 0,
      });
    });

    // Then aggregate task counts per subject
    academicTasks.forEach(task => {
      if (task.courseId && courseStats.has(task.courseId)) {
        const stats = courseStats.get(task.courseId);
        stats.totalTasks++;
        if (task.completed) stats.completedTasks++;
        if (task.grade !== undefined) {
          stats.totalGrades += task.grade;
          stats.gradeCount++;
        }
        if (task.actualTime) stats.totalTime += task.actualTime;
      }
    });

    return {
      totalAcademicTasks: academicTasks.length,
      completedAcademicTasks: academicTasks.filter(t => t.completed).length,
      averageGrade: academicTasks.filter(t => t.grade !== undefined).length > 0 
        ? academicTasks.filter(t => t.grade !== undefined).reduce((sum, t) => sum + (t.grade || 0), 0) / academicTasks.filter(t => t.grade !== undefined).length 
        : null,
      courseStats: Array.from(courseStats.values()),
    };
  };

  const stats = getAcademicStats();

  const CourseCard = ({ courseData }: { courseData: any }) => {
    const { course, totalTasks, completedTasks, totalGrades, gradeCount, totalTime } = courseData;
    const completion = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
    const averageGrade = gradeCount > 0 ? totalGrades / gradeCount : null;

    return (
      <Card style={[styles.courseCard, { borderLeftColor: course.color }]}>
        <Card.Content style={styles.courseContent}>
          <View style={styles.courseHeader}>
            <View style={styles.courseInfo}>
              <View style={[styles.courseColorDot, { backgroundColor: course.color }]} />
              <View style={{ flex: 1 }}>
                <Text variant="titleSmall" style={styles.courseCode} numberOfLines={1}>
                  {course.code}
                </Text>
                <Text variant="bodySmall" style={styles.courseName} numberOfLines={1}>
                  {course.name}
                </Text>
              </View>
            </View>
          </View>

          <ProgressBar
            progress={completion / 100}
            color={course.color}
            style={styles.courseProgress}
          />
          <Text variant="bodySmall" style={styles.completionText}>
            {Math.round(completion)}% complete
          </Text>

          <View style={styles.courseStats}>
            <View style={styles.courseStat}>
              <Text variant="bodySmall" style={styles.statLabel}>Tasks</Text>
              <Text variant="bodyMedium" style={styles.statValue}>
                {completedTasks}/{totalTasks}
              </Text>
            </View>

            {averageGrade !== null && (
              <View style={styles.courseStat}>
                <Text variant="bodySmall" style={styles.statLabel}>Avg</Text>
                <Text variant="bodyMedium" style={[styles.statValue, { color: course.color }]}>
                  {Math.round(averageGrade)}%
                </Text>
              </View>
            )}

            {totalTime > 0 && (
              <View style={styles.courseStat}>
                <Text variant="bodySmall" style={styles.statLabel}>Time</Text>
                <Text variant="bodyMedium" style={styles.statValue}>
                  {Math.round(totalTime / 60)}h
                </Text>
              </View>
            )}
          </View>
        </Card.Content>
      </Card>
    );
  };

  return (
    <View style={styles.container}>
      {/* Modern Header */}
      <ModernHeader
        title="Academic Hub"
        subtitle="Track your academic progress"
        gradient={['#8B5CF6', '#3B82F6']}
        rightElement={
          <IconButton
            icon="cog"
            size={24}
            iconColor="#FFFFFF"
            onPress={() => navigation.navigate('Profile')}
          />
        }
      />

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        
        {/* Study Timer Section */}
        <View style={styles.section}>
          <Text variant="titleLarge" style={styles.sectionTitle}>
            🧠 Study Timer
          </Text>
          <StudyTimerWidget 
            onTimerStart={() => console.log('Timer started')}
            onTimerComplete={(minutes) => console.log(`Completed ${minutes} minutes`)}
          />
          
          {studyStats && (
            <Card style={styles.statsCard}>
              <Card.Content>
                <Text variant="titleMedium" style={styles.cardTitle}>
                  Weekly Sessions
                </Text>
                <View style={styles.studyStatsGrid}>
                  <View style={styles.studyStat}>
                    <Text variant="headlineMedium" style={[styles.studyStatNumber, { color: '#10B981' }]}>
                      {studyStats.totalSessions}
                    </Text>
                    <Text variant="bodySmall" style={styles.studyStatLabel}>Sessions</Text>
                  </View>
                  <View style={styles.studyStat}>
                    <Text variant="headlineMedium" style={[styles.studyStatNumber, { color: '#F59E0B' }]}>
                      {Math.round(studyStats.totalMinutes / 60)}
                    </Text>
                    <Text variant="bodySmall" style={styles.studyStatLabel}>Hours</Text>
                  </View>
                  <View style={styles.studyStat}>
                    <Text variant="headlineMedium" style={[styles.studyStatNumber, { color: '#8B5CF6' }]}>
                      {studyStats.productivityStreak}
                    </Text>
                    <Text variant="bodySmall" style={styles.studyStatLabel}>Day Streak</Text>
                  </View>
                </View>
              </Card.Content>
            </Card>
          )}
        </View>

        <Divider style={styles.divider} />

        {/* Academic Overview */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text variant="titleLarge" style={styles.sectionTitle}>
              📚 Academic Overview
            </Text>
            <Button 
              mode="outlined" 
              compact
              onPress={() => navigation.navigate('Create')}
            >
              + Add Task
            </Button>
          </View>

          <View style={styles.overviewGrid}>
            <Surface style={styles.overviewCard} elevation={2}>
              <MaterialCommunityIcons name="clipboard-list" size={24} color="#667eea" />
              <Text variant="headlineSmall" style={styles.overviewNumber}>
                {stats.totalAcademicTasks}
              </Text>
              <Text variant="bodySmall" style={styles.overviewLabel}>
                Academic Tasks
              </Text>
            </Surface>

            <Surface style={styles.overviewCard} elevation={2}>
              <MaterialCommunityIcons name="check-circle" size={24} color="#10B981" />
              <Text variant="headlineSmall" style={styles.overviewNumber}>
                {stats.completedAcademicTasks}
              </Text>
              <Text variant="bodySmall" style={styles.overviewLabel}>
                Completed
              </Text>
            </Surface>

            <Surface style={styles.overviewCard} elevation={2}>
              <MaterialCommunityIcons name="trophy" size={24} color="#F59E0B" />
              <Text variant="headlineSmall" style={styles.overviewNumber}>
                {stats.averageGrade ? `${Math.round(stats.averageGrade)}%` : '--'}
              </Text>
              <Text variant="bodySmall" style={styles.overviewLabel}>
                Avg Grade
              </Text>
            </Surface>

            <Surface style={styles.overviewCard} elevation={2}>
              <MaterialCommunityIcons name="school" size={24} color="#8B5CF6" />
              <Text variant="headlineSmall" style={styles.overviewNumber}>
                {courses.length}
              </Text>
              <Text variant="bodySmall" style={styles.overviewLabel}>
                Subjects
              </Text>
            </Surface>
          </View>
        </View>

        <Divider style={styles.divider} />

        {/* Subject Progress — horizontally scrollable inside a card */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text variant="titleLarge" style={styles.sectionTitle}>
              🎓 Subject Progress
            </Text>
            <Button
              mode="text"
              compact
              onPress={() => navigation.navigate('ManageCourses')}
            >
              + Subject
            </Button>
          </View>

          {stats.courseStats.length > 0 ? (
            <Card style={styles.scrollPanel}>
              <Card.Content style={styles.scrollPanelContent}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.horizontalRow}
                >
                  {stats.courseStats.map((courseData: any) => (
                    <View key={courseData.course.id} style={styles.horizontalItem}>
                      <CourseCard courseData={courseData} />
                    </View>
                  ))}
                </ScrollView>
              </Card.Content>
            </Card>
          ) : (
            <Card style={styles.emptyCard}>
              <Card.Content style={styles.emptyContent}>
                <MaterialCommunityIcons name="school-outline" size={48} color="#9CA3AF" />
                <Text variant="titleMedium" style={styles.emptyTitle}>
                  No Subject Data Yet
                </Text>
                <Text variant="bodyMedium" style={styles.emptyText}>
                  Create tasks and assign them to subjects to see progress here
                </Text>
                <Button
                  mode="contained"
                  onPress={() => navigation.navigate('Create')}
                  style={styles.emptyButton}
                  buttonColor="#667eea"
                >
                  Create Academic Task
                </Button>
              </Card.Content>
            </Card>
          )}
        </View>

        <Divider style={styles.divider} />

        {/* AI Insight — Task + Productivity Recommendations */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text variant="titleLarge" style={styles.sectionTitle}>
              🤖 AI Insight
            </Text>
            <Chip icon="robot" style={styles.aiChip} textStyle={styles.aiChipText}>TASK AI</Chip>
          </View>

          {aiLoading ? (
            <Card style={styles.compactLoadingCard}>
              <Card.Content style={styles.compactLoadingContent}>
                <ActivityIndicator color="#8B5CF6" />
                <Text variant="bodySmall" style={styles.compactLoadingText}>
                  Analyzing your tasks...
                </Text>
              </Card.Content>
            </Card>
          ) : aiError ? (
            <Card style={styles.errorCard}>
              <Card.Content style={styles.errorContent}>
                <MaterialIcons name="error-outline" size={18} color="#DC2626" />
                <Text variant="bodySmall" style={styles.errorText} numberOfLines={2}>
                  {aiError}
                </Text>
                <Button mode="text" compact onPress={fetchAIBundle}>Retry</Button>
              </Card.Content>
            </Card>
          ) : recommendations.length === 0 && aiInsights.length === 0 ? (
            <Card style={styles.compactEmptyCard}>
              <Card.Content>
                <Text variant="bodySmall" style={styles.emptyText}>
                  Add tasks to unlock personalized AI insights.
                </Text>
              </Card.Content>
            </Card>
          ) : (
            <>
              {recommendations.length > 0 && (
                <Card style={styles.aiBlockCard}>
                  <Card.Content>
                    <Text variant="titleSmall" style={styles.aiBlockTitle}>
                      Task Recommendation
                    </Text>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={styles.horizontalRow}
                    >
                      {recommendations.slice(0, 5).map((rec, i) => (
                        <View key={i} style={[styles.recCompactCard, { borderLeftColor: priorityColor(rec.priority) }]}>
                          <View style={styles.recCompactHeader}>
                            <View style={[styles.priorityBadge, { backgroundColor: priorityColor(rec.priority) + '20' }]}>
                              <Text style={[styles.priorityBadgeText, { color: priorityColor(rec.priority) }]}>
                                {rec.priority.toUpperCase()}
                              </Text>
                            </View>
                          </View>
                          <Text variant="bodySmall" style={styles.recCompactTitle} numberOfLines={2}>
                            {rec.taskTitle}
                          </Text>
                          <Text variant="bodySmall" style={styles.recCompactReason} numberOfLines={3}>
                            {rec.suggestedAction}
                          </Text>
                        </View>
                      ))}
                    </ScrollView>
                  </Card.Content>
                </Card>
              )}

              {aiInsights.length > 0 && (
                <Card style={styles.aiBlockCard}>
                  <Card.Content>
                    <Text variant="titleSmall" style={styles.aiBlockTitle}>
                      Productivity Recommendation
                    </Text>
                    {aiInsights.slice(0, 2).map((insight, i) => (
                      <View key={i} style={styles.insightCompactRow}>
                        <MaterialIcons name={insight.icon as any} size={20} color={insight.color} />
                        <View style={{ flex: 1 }}>
                          <Text variant="bodySmall" style={styles.insightCompactTitle}>
                            {insight.title}
                          </Text>
                          <Text variant="bodySmall" style={styles.insightCompactDesc} numberOfLines={3}>
                            {insight.description}
                          </Text>
                        </View>
                      </View>
                    ))}
                  </Card.Content>
                </Card>
              )}
            </>
          )}
        </View>

        <Divider style={styles.divider} />

        {/* Grade Forecast — compact, scrollable */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text variant="titleLarge" style={styles.sectionTitle}>
              📈 Grade Forecast
            </Text>
            <Button
              mode="text"
              compact
              onPress={() => navigation.navigate('GradeForecast')}
            >
              See all
            </Button>
          </View>

          {forecastLoading ? (
            <Card style={styles.compactLoadingCard}>
              <Card.Content style={styles.compactLoadingContent}>
                <ActivityIndicator color="#059669" />
                <Text variant="bodySmall" style={styles.compactLoadingText}>
                  Calculating forecasts...
                </Text>
              </Card.Content>
            </Card>
          ) : forecastError ? (
            <Card style={styles.errorCard}>
              <Card.Content style={styles.errorContent}>
                <MaterialIcons name="error-outline" size={18} color="#DC2626" />
                <Text variant="bodySmall" style={styles.errorText} numberOfLines={2}>
                  {forecastError}
                </Text>
                <Button mode="text" compact onPress={fetchForecasts}>Retry</Button>
              </Card.Content>
            </Card>
          ) : forecasts.length === 0 ? (
            <Card style={styles.compactEmptyCard}>
              <Card.Content>
                <Text variant="bodySmall" style={styles.emptyText}>
                  Add subjects and grades to see forecasts.
                </Text>
              </Card.Content>
            </Card>
          ) : (
            <Card style={styles.scrollPanel}>
              <Card.Content style={styles.scrollPanelContent}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.horizontalRow}
                >
                  {forecasts.map((f, i) => (
                    <View key={i} style={[styles.forecastCompactCard, { borderLeftColor: gradeColor(f.forecastedGrade) }]}>
                      <Text variant="bodySmall" style={styles.forecastSubject} numberOfLines={1}>
                        {f.courseName}
                      </Text>
                      <View style={styles.forecastGradeRow}>
                        <Text variant="headlineSmall" style={[styles.forecastGrade, { color: gradeColor(f.forecastedGrade) }]}>
                          {f.forecastedGrade.toFixed(1)}
                        </Text>
                        <View style={[styles.riskPill, { backgroundColor: riskBg(f.riskLevel) }]}>
                          <Text style={[styles.riskPillText, { color: riskColor(f.riskLevel) }]}>
                            {f.riskLevel.toUpperCase()}
                          </Text>
                        </View>
                      </View>
                      <ProgressBar
                        progress={Math.min(f.forecastedGrade / 100, 1)}
                        color={gradeColor(f.forecastedGrade)}
                        style={styles.forecastBar}
                      />
                      <Text variant="bodySmall" style={styles.forecastSuggestion} numberOfLines={3}>
                        💡 {f.recommendation}
                      </Text>
                    </View>
                  ))}
                </ScrollView>
              </Card.Content>
            </Card>
          )}
        </View>

        {/* Quick Actions */}
        <View style={styles.quickActions}>
          <Button
            mode="contained"
            onPress={() => navigation.navigate('Create')}
            style={styles.actionButton}
            buttonColor="#10B981"
          >
            <MaterialCommunityIcons name="plus" size={20} />
            New Task
          </Button>
          <Button
            mode="outlined"
            onPress={() => navigation.navigate('KanbanBoard')}
            style={styles.actionButton}
          >
            <MaterialCommunityIcons name="view-column" size={20} />
            Kanban View
          </Button>
        </View>

        <View style={styles.bottomPadding} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
  },
  section: {
    marginVertical: 16,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    color: '#2E3A59',
    fontWeight: 'bold',
  },
  divider: {
    marginVertical: 8,
  },
  
  // Study Stats
  statsCard: {
    marginTop: 12,
    elevation: 2,
  },
  cardTitle: {
    color: '#2E3A59',
    marginBottom: 16,
    textAlign: 'center',
  },
  studyStatsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  studyStat: {
    alignItems: 'center',
  },
  studyStatNumber: {
    fontWeight: 'bold',
  },
  studyStatLabel: {
    color: '#6B7280',
    marginTop: 4,
  },

  // Overview Grid
  overviewGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  overviewCard: {
    flex: 1,
    minWidth: '45%',
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  overviewNumber: {
    color: '#2E3A59',
    fontWeight: 'bold',
    marginVertical: 8,
  },
  overviewLabel: {
    color: '#6B7280',
    textAlign: 'center',
  },

  // Horizontal scroll panel (Subject Progress + Grade Forecast)
  scrollPanel: {
    elevation: 2,
    borderRadius: 12,
  },
  scrollPanelContent: {
    paddingHorizontal: 4,
    paddingVertical: 12,
  },
  horizontalRow: {
    paddingHorizontal: 8,
    gap: 12,
  },
  horizontalItem: {
    width: 220,
  },

  // AI Insight section
  aiChip: { backgroundColor: '#EDE9FE', height: 28 },
  aiChipText: { color: '#7C3AED', fontSize: 11 },
  aiBlockCard: { marginBottom: 12, elevation: 2 },
  aiBlockTitle: { color: '#2E3A59', fontWeight: 'bold', marginBottom: 10 },
  recCompactCard: {
    width: 220,
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderLeftWidth: 4,
    elevation: 1,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
  recCompactHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 6 },
  priorityBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  priorityBadgeText: { fontSize: 10, fontWeight: 'bold' },
  recCompactTitle: { color: '#2E3A59', fontWeight: '600', marginBottom: 4 },
  recCompactReason: { color: '#6B7280', lineHeight: 16 },
  insightCompactRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingVertical: 8,
  },
  insightCompactTitle: { color: '#2E3A59', fontWeight: '600', marginBottom: 2 },
  insightCompactDesc: { color: '#4B5563', lineHeight: 16 },

  // Forecast compact cards
  forecastCompactCard: {
    width: 220,
    padding: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    borderLeftWidth: 4,
    elevation: 1,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
  },
  forecastSubject: { color: '#2E3A59', fontWeight: '600', marginBottom: 6 },
  forecastGradeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  forecastGrade: { fontWeight: 'bold' },
  riskPill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  riskPillText: { fontSize: 10, fontWeight: 'bold' },
  forecastBar: { height: 6, borderRadius: 3, marginBottom: 8 },
  forecastSuggestion: { color: '#4B5563', lineHeight: 16 },

  // Loading / error / empty (compact)
  compactLoadingCard: { elevation: 1 },
  compactLoadingContent: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center', paddingVertical: 8 },
  compactLoadingText: { color: '#6B7280' },
  compactEmptyCard: { elevation: 1, backgroundColor: '#F9FAFB' },
  errorCard: { elevation: 1, backgroundColor: '#FEF2F2' },
  errorContent: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  errorText: { color: '#DC2626', flex: 1 },

  // Course Cards
  courseCard: {
    marginBottom: 0,
    elevation: 1,
    borderLeftWidth: 4,
    borderRadius: 8,
    backgroundColor: '#FFFFFF',
  },
  courseContent: {
    padding: 12,
  },
  courseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  courseInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  courseColorDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  courseCode: {
    color: '#2E3A59',
    fontWeight: 'bold',
  },
  courseName: {
    color: '#6B7280',
    marginTop: 2,
  },
  completionText: {
    color: '#10B981',
    fontWeight: '500',
  },
  courseProgress: {
    height: 6,
    borderRadius: 3,
    marginBottom: 16,
  },
  courseStats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  courseStat: {
    alignItems: 'center',
  },
  statLabel: {
    color: '#9CA3AF',
    marginBottom: 4,
  },
  statValue: {
    color: '#2E3A59',
    fontWeight: '600',
  },

  // Empty State
  emptyCard: {
    elevation: 2,
  },
  emptyContent: {
    alignItems: 'center',
    paddingVertical: 32,
  },
  emptyTitle: {
    color: '#2E3A59',
    marginTop: 16,
    marginBottom: 8,
  },
  emptyText: {
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 24,
  },
  emptyButton: {
    borderRadius: 8,
  },

  // Quick Actions
  quickActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
  },
  actionButton: {
    flex: 1,
    borderRadius: 12,
  },
  bottomPadding: {
    height: 32,
  },
});
