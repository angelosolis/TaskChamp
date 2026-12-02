import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Card, Text, Button, ProgressBar, IconButton, TextInput } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { studyTimerService, TimerState } from '../services/studyTimerService';

interface StudyTimerWidgetProps {
  taskId?: string;
  onTimerStart?: () => void;
  onTimerComplete?: (minutes: number) => void;
  compact?: boolean;
}

export default function StudyTimerWidget({ 
  taskId, 
  onTimerStart, 
  onTimerComplete, 
  compact = false 
}: StudyTimerWidgetProps) {
  const [timerState, setTimerState] = useState<TimerState>(studyTimerService.getState());
  const [customMinutes, setCustomMinutes] = useState('');
  const [recentSessions, setRecentSessions] = useState<any[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [lastSessionSummary, setLastSessionSummary] = useState<{
    duration: number;
    type: 'focus' | 'break' | 'review';
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      studyTimerService.getRecentSessions(10).then((r) => { if (!cancelled) setRecentSessions(r); });
    };
    refresh();
    const unsubscribe = studyTimerService.subscribe((state) => {
      if (!state.isActive) refresh();
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  const applyDuration = (minutes: number) => {
    if (timerState.isActive || !Number.isFinite(minutes) || minutes <= 0) return;
    studyTimerService.setTimerDuration(Math.min(minutes, 180));
  };

  useEffect(() => {
    const unsubscribe = studyTimerService.subscribe((state) => {
      setTimerState(state);
      
      // Notify parent when timer completes
      if (!state.isActive && state.timeLeft === 0 && onTimerComplete) {
        const completedMinutes = Math.floor(state.initialTime / 60);
        onTimerComplete(completedMinutes);
      }
    });

    return unsubscribe;
  }, [onTimerComplete]);

  const handleStartStop = () => {
    if (timerState.isActive) {
      if (timerState.isPaused) {
        studyTimerService.startTimer(taskId);
        onTimerStart?.();
      } else {
        studyTimerService.pauseTimer();
      }
    } else {
      const parsed = parseInt(customMinutes, 10);
      if (!Number.isNaN(parsed) && parsed > 0) {
        applyDuration(parsed);
        setCustomMinutes('');
      }
      studyTimerService.startTimer(taskId);
      onTimerStart?.();
    }
  };

  const handleReset = () => {
    // Capture the current session info BEFORE stopping (stopTimer wipes it)
    const state = studyTimerService.getState();
    const elapsedMins = Math.max(
      Math.floor((state.initialTime - state.timeLeft) / 60),
      // Even sub-minute sessions get rounded to 1 so the user sees something
      state.initialTime - state.timeLeft > 0 ? 1 : 0,
    );
    if (elapsedMins > 0) {
      setLastSessionSummary({ duration: elapsedMins, type: state.sessionType });
      // Auto-dismiss after 8s so it doesn't linger
      setTimeout(() => setLastSessionSummary(null), 8000);
    }
    studyTimerService.stopTimer();
  };

  const handleSwitchMode = () => {
    if (!timerState.isActive) {
      const newMode = timerState.sessionType === 'focus' ? 'break' : 'focus';
      studyTimerService.switchSessionType(newMode);
    }
  };

  const progress = timerState.initialTime > 0 ? 
    (timerState.initialTime - timerState.timeLeft) / timerState.initialTime : 0;

  const formatTime = (seconds: number): string => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
  };

  const getSessionIcon = () => {
    return timerState.sessionType === 'focus' ? 'brain' : 'coffee';
  };

  const getSessionColor = () => {
    return timerState.sessionType === 'focus' ? '#2E3A59' : '#10B981';
  };

  if (compact) {
    return (
      <Card style={styles.compactCard}>
        <Card.Content style={styles.compactContent}>
          <View style={styles.compactTimer}>
            <MaterialCommunityIcons 
              name={getSessionIcon()} 
              size={20} 
              color={getSessionColor()} 
            />
            <Text variant="bodyMedium" style={[styles.compactTime, { color: getSessionColor() }]}>
              {formatTime(timerState.timeLeft)}
            </Text>
            <IconButton
              icon={timerState.isActive && !timerState.isPaused ? 'pause' : 'play'}
              size={16}
              onPress={handleStartStop}
              style={styles.compactButton}
            />
          </View>
          {timerState.isActive && (
            <ProgressBar 
              progress={progress} 
              color={getSessionColor()} 
              style={styles.compactProgress}
            />
          )}
        </Card.Content>
      </Card>
    );
  }

  return (
    <Card style={styles.card}>
      <Card.Content style={styles.content}>
        <View style={styles.header}>
          <View style={styles.sessionInfo}>
            <MaterialCommunityIcons 
              name={getSessionIcon()} 
              size={24} 
              color={getSessionColor()} 
            />
            <Text variant="titleMedium" style={[styles.sessionTitle, { color: getSessionColor() }]}>
              {timerState.sessionType === 'focus' ? 'Focus Time' : 'Break Time'}
            </Text>
          </View>
          <Text variant="bodySmall" style={styles.sessionCount}>
            Sessions: {timerState.completedSessions}
          </Text>
        </View>

        <View style={styles.timerDisplay}>
          <Text variant="headlineLarge" style={[styles.timeText, { color: getSessionColor() }]}>
            {formatTime(timerState.timeLeft)}
          </Text>
          <Text variant="bodyMedium" style={styles.initialTime}>
            / {formatTime(timerState.initialTime)}
          </Text>
        </View>

        {timerState.isActive && (
          <ProgressBar
            progress={progress}
            color={getSessionColor()}
            style={styles.progressBar}
          />
        )}

        {!timerState.isActive && timerState.sessionType === 'focus' && (
          <View style={styles.durationPicker}>
            <Text variant="bodySmall" style={styles.durationLabel}>Duration (minutes)</Text>
            <TextInput
              value={customMinutes}
              onChangeText={setCustomMinutes}
              mode="outlined"
              placeholder={`${Math.round(timerState.initialTime / 60)}`}
              keyboardType="numeric"
              dense
              style={styles.customInput}
              right={<TextInput.Affix text="min" />}
            />
          </View>
        )}

        <View style={styles.controls}>
          <Button
            mode={timerState.isActive && !timerState.isPaused ? 'contained' : 'outlined'}
            onPress={handleStartStop}
            style={styles.controlButton}
            buttonColor={timerState.isActive && !timerState.isPaused ? getSessionColor() : undefined}
          >
            <MaterialCommunityIcons 
              name={timerState.isActive && !timerState.isPaused ? 'pause' : 'play'} 
              size={16} 
            />
            {timerState.isActive && !timerState.isPaused ? 'Pause' : 'Start'}
          </Button>

          {timerState.isActive && (
            <Button
              mode="outlined"
              onPress={handleReset}
              style={styles.controlButton}
            >
              <MaterialCommunityIcons name="stop" size={16} />
              Stop
            </Button>
          )}

          {!timerState.isActive && (
            <Button
              mode="outlined"
              onPress={handleSwitchMode}
              style={styles.controlButton}
            >
              <MaterialCommunityIcons 
                name={timerState.sessionType === 'focus' ? 'coffee' : 'brain'} 
                size={16} 
              />
              {timerState.sessionType === 'focus' ? 'Break' : 'Focus'}
            </Button>
          )}
        </View>

        {timerState.currentTaskId && (
          <Text variant="bodySmall" style={styles.taskInfo}>
            📚 Studying for task
          </Text>
        )}

        {/* Last session summary — shows immediately on Stop */}
        {lastSessionSummary && (
          <View style={styles.sessionSummary}>
            <MaterialCommunityIcons name="check-circle" size={20} color="#10B981" />
            <View style={{ flex: 1 }}>
              <Text style={styles.summaryTitle}>
                {lastSessionSummary.type === 'focus' ? 'Focus session complete' : 'Session saved'}
              </Text>
              <Text style={styles.summarySubtitle}>
                You logged {lastSessionSummary.duration} min — added to your history below.
              </Text>
            </View>
          </View>
        )}

        {recentSessions.length > 0 && (
          <Button
            mode="text"
            compact
            onPress={() => setShowHistory((v) => !v)}
            style={styles.historyToggle}
            icon={showHistory ? 'chevron-up' : 'history'}
          >
            {showHistory ? 'Hide history' : `Show recent sessions (${recentSessions.length})`}
          </Button>
        )}

        {showHistory && (
          <View style={styles.historyList}>
            {recentSessions.map((s) => {
              const date = new Date(s.startTime);
              const isToday = date.toDateString() === new Date().toDateString();
              const dateLabel = isToday
                ? `Today, ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                : date.toLocaleDateString([], { month: 'short', day: 'numeric' }) +
                  `, ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
              return (
                <View key={s.id} style={styles.historyRow}>
                  <MaterialCommunityIcons
                    name={s.type === 'focus' ? 'brain' : s.type === 'break' ? 'coffee' : 'book-open'}
                    size={16}
                    color={s.type === 'focus' ? '#2E3A59' : s.type === 'break' ? '#10B981' : '#8B5CF6'}
                  />
                  <Text style={styles.historyDate}>{dateLabel}</Text>
                  <Text style={styles.historyDuration}>{s.duration} min</Text>
                </View>
              );
            })}
          </View>
        )}
      </Card.Content>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: {
    marginVertical: 8,
    elevation: 2,
  },
  content: {
    padding: 16,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sessionInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sessionTitle: {
    fontWeight: 'bold',
  },
  sessionCount: {
    color: '#6B7280',
  },
  timerDisplay: {
    alignItems: 'center',
    marginBottom: 16,
  },
  timeText: {
    fontWeight: 'bold',
    fontFamily: 'monospace',
  },
  initialTime: {
    color: '#9CA3AF',
    marginTop: 4,
  },
  progressBar: {
    height: 8,
    borderRadius: 4,
    marginBottom: 16,
  },
  durationPicker: {
    marginBottom: 16,
    gap: 8,
  },
  durationLabel: {
    color: '#6B7280',
    fontWeight: '600',
  },
  customInput: {
    height: 40,
    backgroundColor: '#FFFFFF',
  },
  historyToggle: { marginTop: 8 },
  historyList: { marginTop: 8, gap: 6 },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
  },
  historyDate: { flex: 1, color: '#1F2937', fontSize: 13 },
  historyDuration: { color: '#6B7280', fontSize: 12, fontWeight: '600' },
  sessionSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    backgroundColor: '#D1FAE5',
    borderRadius: 8,
    marginTop: 12,
  },
  summaryTitle: { color: '#065F46', fontWeight: 'bold', fontSize: 14 },
  summarySubtitle: { color: '#047857', fontSize: 12, marginTop: 2 },
  controls: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
  },
  controlButton: {
    flex: 1,
  },
  taskInfo: {
    textAlign: 'center',
    marginTop: 8,
    color: '#6B7280',
  },
  // Compact styles
  compactCard: {
    elevation: 1,
  },
  compactContent: {
    padding: 8,
  },
  compactTimer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  compactTime: {
    fontFamily: 'monospace',
    fontWeight: 'bold',
    flex: 1,
    textAlign: 'center',
  },
  compactButton: {
    margin: 0,
    width: 32,
    height: 32,
  },
  compactProgress: {
    height: 4,
    borderRadius: 2,
    marginTop: 8,
  },
});
