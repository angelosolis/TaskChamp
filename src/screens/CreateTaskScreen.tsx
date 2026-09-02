import React, { useState, useEffect } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform, Alert, Linking, Modal } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { VideoView, useVideoPlayer } from 'expo-video';
import { Text, TextInput, Button, Card, Snackbar, SegmentedButtons, Surface, Menu, Chip, Divider, IconButton, Portal, Dialog } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import { LinearGradient } from 'expo-linear-gradient';
import { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { CompositeScreenProps } from '@react-navigation/native';
import { StackScreenProps } from '@react-navigation/stack';
import ModernHeader from '../components/ModernHeader';

import { useAppDispatch, useAppSelector } from '../store/store';
import { createTask } from '../store/slices/taskSlice';
import { loadCourses } from '../store/slices/academicSlice';
import { detectTaskPriority } from '../services/geminiService';
import { MainTabParamList, MainStackParamList, Course, AcademicResource } from '../types';
import { inAppAlertService } from '../services/inAppAlertService';
import { useNotification } from '../components/NotificationProvider';
import StudyTimerWidget from '../components/StudyTimerWidget';
import { useMenu } from '../hooks/useMenu';

type Props = CompositeScreenProps<
  BottomTabScreenProps<MainTabParamList, 'Create'>,
  StackScreenProps<MainStackParamList>
>;

export default function CreateTaskScreen({ navigation }: Props) {
  const [isAcademic, setIsAcademic] = useState(true);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high'>('medium');
  const [category, setCategory] = useState('');
  const [dueDate, setDueDate] = useState<Date | undefined>(undefined);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  // After picking the date, we open the time picker — this carries the chosen
  // date forward so we combine date + time into a single Date.
  const [pendingDate, setPendingDate] = useState<Date | undefined>(undefined);
  const [successVisible, setSuccessVisible] = useState(false);

  // Academic fields
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [taskType, setTaskType] = useState<'assignment' | 'exam' | 'project' | 'reading' | 'study' | 'other'>('other');
  const [estimatedTime, setEstimatedTime] = useState('');
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [gradeWeight, setGradeWeight] = useState('');
  const [resources, setResources] = useState<AcademicResource[]>([]);
  
  // UI state
  const courseMenu = useMenu();
  const [showResourceDialog, setShowResourceDialog] = useState(false);
  const [newResourceTitle, setNewResourceTitle] = useState('');
  const [newResourceUrl, setNewResourceUrl] = useState('');
  const [newResourceType, setNewResourceType] = useState<'link' | 'file' | 'note' | 'video' | 'document'>('link');
  const [pickedFileName, setPickedFileName] = useState<string>('');
  const [pickedFileSize, setPickedFileSize] = useState<number | null>(null);
  const [showTimer, setShowTimer] = useState(false);
  // Priority is set by AI by default. Picker only shows when user opts in
  // OR when the due-date conflicts with another upcoming task.
  const [priorityOverridden, setPriorityOverridden] = useState(false);
  // In-app video preview (for video resources)
  const [videoUrl, setVideoUrl] = useState<string | null>(null);

  const dispatch = useAppDispatch();
  const { isLoading, error } = useAppSelector((state) => state.tasks);
  const { courses } = useAppSelector((state) => state.academic);
  const { tasks: existingTasks } = useAppSelector((state) => state.tasks);
  const { showInfo, showError } = useNotification();

  // Detect if any other upcoming (incomplete) task shares the same due-date date
  const hasConflictingDueDate = (() => {
    if (!dueDate) return false;
    const sel = dueDate.toDateString();
    return existingTasks.some(
      (t) => !t.completed && t.dueDate && new Date(t.dueDate).toDateString() === sel
    );
  })();
  const showPriorityPicker = priorityOverridden || hasConflictingDueDate;

  useEffect(() => {
    dispatch(loadCourses());
  }, [dispatch]);

  const handleCreateTask = async () => {
    if (!title.trim()) {
      return;
    }

    try {
      // If user didn't override and there's no conflict, let AI determine priority.
      let finalPriority: 'low' | 'medium' | 'high' = priority;
      if (!priorityOverridden && !hasConflictingDueDate) {
        finalPriority = await detectTaskPriority({
          title: title.trim(),
          description: description.trim() || undefined,
          isAcademic,
          taskType,
          course: courses.find((c) => c.id === selectedCourseId)?.code,
          dueDate: dueDate?.toISOString(),
          weight: gradeWeight ? parseFloat(gradeWeight) : undefined,
        });
      }

      const taskData: any = {
        title: title.trim(),
        description: description.trim() || undefined,
        priority: finalPriority,
        category: category.trim() || undefined,
        dueDate: dueDate?.toISOString(),
        completed: false,

        isAcademic,
        // Academic-only fields are blanked out for personal tasks
        courseId: isAcademic ? (selectedCourseId || undefined) : undefined,
        taskType: isAcademic ? taskType : 'other',
        estimatedTime: estimatedTime ? parseInt(estimatedTime) : undefined,
        difficulty,
        weight: isAcademic && gradeWeight ? parseFloat(gradeWeight) : undefined,
        resources: resources,
      };

      await dispatch(createTask(taskData)).unwrap();

      // Reset form
      setTitle('');
      setDescription('');
      setPriority('medium');
      setCategory('');
      setDueDate(undefined);
      setIsAcademic(true);
      setSelectedCourseId('');
      setTaskType('other');
      setEstimatedTime('');
      setDifficulty('medium');
      setGradeWeight('');
      setResources([]);
      setShowTimer(false);
      setPriorityOverridden(false);
      
      // Show success message
      setSuccessVisible(true);
      
      // Navigate to task list after a short delay
      setTimeout(() => {
        navigation.navigate('MainTabs', { screen: 'Dashboard' });
      }, 1000);
    } catch (error) {
      // Error is handled by Redux
    }
  };


  const handleDateChange = (event: any, selectedDate?: Date) => {
    setShowDatePicker(false);
    if (event.type === 'dismissed' || !selectedDate) return;
    // Stash the date and immediately open the time picker so user picks both
    setPendingDate(selectedDate);
    setShowTimePicker(true);
  };

  const handleTimeChange = (event: any, selectedTime?: Date) => {
    setShowTimePicker(false);
    if (event.type === 'dismissed' || !selectedTime || !pendingDate) {
      // user cancelled time — fall back to just the date (midnight)
      if (pendingDate) setDueDate(pendingDate);
      setPendingDate(undefined);
      return;
    }
    const combined = new Date(pendingDate);
    combined.setHours(selectedTime.getHours());
    combined.setMinutes(selectedTime.getMinutes());
    combined.setSeconds(0);
    setDueDate(combined);
    setPendingDate(undefined);
  };

  // Resource management functions
  const handleAddResource = () => {
    if (!newResourceTitle.trim()) return;

    const newResource: AcademicResource = {
      id: Date.now().toString(),
      type: newResourceType,
      title: newResourceTitle.trim(),
      url: newResourceUrl.trim() || undefined,
      attachedAt: new Date().toISOString(),
    };

    setResources([...resources, newResource]);
    handleCloseResourceDialog();
  };

  const handleCloseResourceDialog = () => {
    setNewResourceTitle('');
    setNewResourceUrl('');
    setNewResourceType('link');
    setPickedFileName('');
    setPickedFileSize(null);
    setShowResourceDialog(false);
  };

  const handlePickFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: newResourceType === 'video' ? 'video/*' : '*/*',
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset) return;

      setNewResourceUrl(asset.uri);
      setPickedFileName(asset.name);
      setPickedFileSize(asset.size ?? null);
      if (!newResourceTitle.trim()) {
        setNewResourceTitle(asset.name);
      }
    } catch (err) {
      showError('Could not pick file', 'Please try again.');
    }
  };

  const handleOpenResource = async (resource: AcademicResource) => {
    if (!resource.url) {
      Alert.alert(resource.title, 'No content stored for this resource.');
      return;
    }
    // Video: play inside the app via expo-video modal
    if (resource.type === 'video') {
      setVideoUrl(resource.url);
      return;
    }
    // Web links: open in browser
    if (resource.type === 'link') {
      try {
        await Linking.openURL(resource.url);
      } catch {
        Alert.alert('Cannot open link', resource.url);
      }
      return;
    }
    // Plain text notes: just show inline
    if (resource.type === 'note') {
      Alert.alert(resource.title, resource.url);
      return;
    }
    // Documents / other files: use the OS share sheet so user picks an app
    try {
      const canShare = await Sharing.isAvailableAsync();
      if (canShare) {
        await Sharing.shareAsync(resource.url);
      } else {
        await Linking.openURL(resource.url);
      }
    } catch (e: any) {
      Alert.alert('Cannot open file', e?.message || 'No app available to open this file.');
    }
  };

  const formatFileSize = (bytes: number | null) => {
    if (!bytes) return '';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  };

  const handleRemoveResource = (resourceId: string) => {
    setResources(resources.filter(r => r.id !== resourceId));
  };

  const isFormValid = () => {
    return title.trim().length > 0;
  };

  // Form options
  const taskTypeOptions = [
    { value: 'assignment', label: 'Assignment', icon: 'file-document' },
    { value: 'exam', label: 'Exam', icon: 'school' },
    { value: 'project', label: 'Project', icon: 'folder' },
    { value: 'reading', label: 'Reading', icon: 'book' },
    { value: 'study', label: 'Study', icon: 'brain' },
    { value: 'other', label: 'Other', icon: 'dots-horizontal' },
  ];

  const getTaskTypeIcon = (type: string) => {
    const option = taskTypeOptions.find(opt => opt.value === type);
    return option?.icon || 'dots-horizontal';
  };

  const priorityOptions = [
    { value: 'low', label: 'Low', icon: 'keyboard-arrow-down' },
    { value: 'medium', label: 'Medium', icon: 'remove' },
    { value: 'high', label: 'High', icon: 'keyboard-arrow-up' },
  ];

  const personalCategoryOptions = [
    { value: 'Health', label: 'Health', icon: 'heart-pulse' },
    { value: 'Fitness', label: 'Fitness', icon: 'run' },
    { value: 'Home', label: 'Home', icon: 'home' },
    { value: 'Errand', label: 'Errand', icon: 'cart' },
    { value: 'Finance', label: 'Finance', icon: 'cash' },
    { value: 'Hobby', label: 'Hobby', icon: 'palette' },
    { value: 'Family', label: 'Family', icon: 'account-group' },
    { value: 'Work', label: 'Work', icon: 'briefcase' },
  ];

  const switchMode = (academic: boolean) => {
    if (academic === isAcademic) return;
    setIsAcademic(academic);
    if (academic) {
      // entering Academic — drop personal-only state
      setCategory('');
    } else {
      // entering Personal — drop academic-only state
      setSelectedCourseId('');
      setTaskType('other');
      setGradeWeight('');
      setDifficulty('medium'); // reset since the picker is hidden in Personal
    }
  };

  return (
    <View style={styles.container}>
      {/* Modern Header */}
      <ModernHeader
        title="Create New Task"
        subtitle="Add a new task to your list"
        gradient={['#10B981', '#059669']}
      />
      
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView contentContainerStyle={styles.content}>

        <Card style={styles.formCard} elevation={8}>
          <Card.Content style={styles.formContent}>
            {/* Title */}
            <TextInput
              label="Task Title *"
              value={title}
              onChangeText={setTitle}
              mode="outlined"
              style={styles.input}
              placeholder="What needs to be done?"
              left={<TextInput.Icon icon="clipboard-text" />}
            />

            {/* Description */}
            <TextInput
              label="Description (Optional)"
              value={description}
              onChangeText={setDescription}
              mode="outlined"
              multiline
              numberOfLines={3}
              style={styles.input}
              placeholder="Add more details about your task..."
              left={<TextInput.Icon icon="note-text" />}
            />

            {/* Priority — hidden by default; AI auto-detects on Save.
                Shows when user explicitly overrides OR when due-date conflicts
                with another upcoming task. */}
            {showPriorityPicker ? (
              <View style={styles.section}>
                <View style={styles.priorityHeaderRow}>
                  <Text variant="titleSmall" style={styles.sectionTitle}>
                    Priority Level
                  </Text>
                  {hasConflictingDueDate && !priorityOverridden ? (
                    <Text style={styles.priorityHelpText} numberOfLines={2}>
                      Same due-date as another task — please pick a priority.
                    </Text>
                  ) : (
                    <Button
                      mode="text"
                      compact
                      onPress={() => setPriorityOverridden(false)}
                      labelStyle={styles.priorityToggleLabel}
                    >
                      Use AI auto
                    </Button>
                  )}
                </View>
                <SegmentedButtons
                  value={priority}
                  onValueChange={(v) => { setPriority(v as any); setPriorityOverridden(true); }}
                  buttons={[
                    {
                      value: 'low',
                      label: 'Low',
                      icon: () => <MaterialCommunityIcons name="chevron-down" size={16} color="#059669" />,
                    },
                    {
                      value: 'medium',
                      label: 'Medium',
                      icon: () => <MaterialCommunityIcons name="minus" size={16} color="#D97706" />,
                    },
                    {
                      value: 'high',
                      label: 'High',
                      icon: () => <MaterialCommunityIcons name="chevron-up" size={16} color="#DC2626" />,
                    },
                  ]}
                  style={styles.segmentedButtons}
                />
              </View>
            ) : (
              <Surface style={styles.aiPriorityCard} elevation={1}>
                <MaterialCommunityIcons name="robot-happy-outline" size={20} color="#8B5CF6" />
                <View style={{ flex: 1 }}>
                  <Text variant="bodyMedium" style={styles.aiPriorityTitle}>
                    Task AI will set the priority
                  </Text>
                  <Text variant="bodySmall" style={styles.aiPriorityHint}>
                    Based on title, deadline, and complexity. You can override.
                  </Text>
                </View>
                <Button
                  mode="text"
                  compact
                  onPress={() => setPriorityOverridden(true)}
                  labelStyle={styles.priorityToggleLabel}
                >
                  Set manually
                </Button>
              </Surface>
            )}

            {/* Due Date */}
            <View style={styles.section}>
              <Text variant="titleSmall" style={styles.sectionTitle}>
                Due Date (Optional)
              </Text>
              <Button
                mode="outlined"
                onPress={() => setShowDatePicker(true)}
                style={styles.dateButton}
                contentStyle={styles.dateButtonContent}
              >
                <MaterialCommunityIcons name="clock" size={20} />
                {dueDate
                  ? `${dueDate.toLocaleDateString()} · ${dueDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : 'Select due date & time'}
              </Button>
              {dueDate && (
                <Button
                  mode="text"
                  compact
                  onPress={() => setDueDate(undefined)}
                  style={styles.clearDateButton}
                >
                  Clear date
                </Button>
              )}
            </View>

            {/* Academic / Personal toggle */}
            <View style={styles.toggleRow}>
              <Surface
                style={[styles.toggleOption, isAcademic && styles.toggleOptionActive]}
                elevation={isAcademic ? 2 : 0}
              >
                <Button
                  mode="text"
                  onPress={() => switchMode(true)}
                  style={styles.toggleButton}
                  contentStyle={styles.toggleContent}
                  labelStyle={[styles.toggleLabel, isAcademic && styles.toggleLabelActive]}
                  icon={({ color }) => (
                    <MaterialCommunityIcons name="school" size={18} color={isAcademic ? '#FFFFFF' : '#6B7280'} />
                  )}
                >
                  Academic
                </Button>
              </Surface>
              <Surface
                style={[styles.toggleOption, !isAcademic && styles.toggleOptionActive]}
                elevation={!isAcademic ? 2 : 0}
              >
                <Button
                  mode="text"
                  onPress={() => switchMode(false)}
                  style={styles.toggleButton}
                  contentStyle={styles.toggleContent}
                  labelStyle={[styles.toggleLabel, !isAcademic && styles.toggleLabelActive]}
                  icon={({ color }) => (
                    <MaterialCommunityIcons name="run" size={18} color={!isAcademic ? '#FFFFFF' : '#6B7280'} />
                  )}
                >
                  Personal
                </Button>
              </Surface>
            </View>

            {/* Academic Section — only when isAcademic */}
            {isAcademic && (
            <View style={styles.academicSection}>
              <Surface style={styles.academicHeader} elevation={1}>
                <MaterialCommunityIcons name="school" size={24} color="#667eea" />
                <Text variant="titleLarge" style={styles.academicTitle}>
                  Academic Details
                </Text>
                <Text variant="bodySmall" style={styles.academicSubtitle}>
                  Optional - for academic task tracking
                </Text>
              </Surface>

              {/* Course Selection */}
              <View style={styles.academicField}>
                <View style={styles.fieldLabelRow}>
                  <MaterialCommunityIcons name="book-open-variant" size={16} color="#374151" />
                  <Text variant="titleSmall" style={styles.fieldLabelText}>
                    Subject
                  </Text>
                </View>
                <Menu
                  visible={courseMenu.visible}
                  onDismiss={courseMenu.close}
                  anchor={
                    <Surface style={styles.courseSelector} elevation={1}>
                      <Button
                        mode="text"
                        onPress={courseMenu.open}
                        style={styles.courseSelectorButton}
                        contentStyle={styles.courseSelectorContent}
                        labelStyle={styles.courseSelectorLabel}
                      >
                        {selectedCourseId ? (
                          <View style={styles.selectedCourse}>
                            <View style={[
                              styles.courseDot, 
                              { backgroundColor: courses.find(c => c.id === selectedCourseId)?.color || '#667eea' }
                            ]} />
                            <Text style={styles.selectedCourseText}>
                              {courses.find(c => c.id === selectedCourseId)?.code}
                            </Text>
                          </View>
                        ) : (
                          <Text style={styles.placeholderText}>Select Subject</Text>
                        )}
                        <MaterialCommunityIcons name="chevron-down" size={20} color="#6B7280" />
                      </Button>
                    </Surface>
                  }
                >
                  {courses.map((course) => (
                    <Menu.Item
                      key={course.id}
                      onPress={() => {
                        setSelectedCourseId(course.id);
                        courseMenu.close();
                      }}
                      title={course.code}
                      titleStyle={{ fontWeight: '600' }}
                      leadingIcon={() => (
                        <View style={[styles.menuCourseDot, { backgroundColor: course.color }]} />
                      )}
                    />
                  ))}
                  <Divider />
                  <Menu.Item
                    onPress={() => {
                      courseMenu.close();
                      navigation.navigate('ManageCourses');
                    }}
                    title="Add New Subject"
                    leadingIcon="plus"
                  />
                  {selectedCourseId && (
                    <Menu.Item
                      onPress={() => {
                        setSelectedCourseId('');
                        courseMenu.close();
                      }}
                      title="Clear Selection"
                      leadingIcon="close"
                    />
                  )}
                </Menu>
              </View>

              {/* Task Type */}
              <View style={styles.academicField}>
                <View style={styles.fieldLabelRow}>
                  <MaterialCommunityIcons name="clipboard-text-outline" size={16} color="#374151" />
                  <Text variant="titleSmall" style={styles.fieldLabelText}>
                    Task Type
                  </Text>
                </View>
                <View style={styles.taskTypeGrid}>
                  {taskTypeOptions.map((option) => (
                    <Surface 
                      key={option.value}
                      style={[
                        styles.taskTypeCard,
                        taskType === option.value && styles.selectedTaskTypeCard
                      ]}
                      elevation={taskType === option.value ? 3 : 1}
                    >
                      <Button
                        mode="text"
                        onPress={() => setTaskType(option.value as any)}
                        style={styles.taskTypeButton}
                        contentStyle={styles.taskTypeButtonContent}
                        labelStyle={[
                          styles.taskTypeLabel,
                          taskType === option.value && styles.selectedTaskTypeLabel
                        ]}
                      >
                        <MaterialCommunityIcons 
                          name={option.icon as any} 
                          size={20} 
                          color={taskType === option.value ? '#FFFFFF' : '#6B7280'} 
                        />
                        {option.label}
                      </Button>
                    </Surface>
                  ))}
                </View>
              </View>

              {/* Grade Weight — only when a course is selected */}
              {selectedCourseId && (
                <View style={styles.academicField}>
                  <View style={styles.fieldLabelRow}>
                    <MaterialCommunityIcons name="chart-bar" size={16} color="#374151" />
                    <Text variant="titleSmall" style={styles.fieldLabelText}>
                      Grade Weight
                    </Text>
                  </View>
                  <Surface style={styles.inputSurface} elevation={1}>
                    <TextInput
                      value={gradeWeight}
                      onChangeText={setGradeWeight}
                      mode="flat"
                      keyboardType="numeric"
                      placeholder="25"
                      right={<TextInput.Affix text="%" />}
                      style={styles.flatInput}
                      contentStyle={styles.flatInputContent}
                    />
                  </Surface>
                </View>
              )}
            </View>
            )}

            {/* Personal section — only when Personal mode */}
            {!isAcademic && (
              <View style={styles.academicSection}>
                <Surface style={styles.academicHeader} elevation={1}>
                  <MaterialCommunityIcons name="run" size={24} color="#10B981" />
                  <Text variant="titleLarge" style={styles.academicTitle}>
                    Personal Details
                  </Text>
                  <Text variant="bodySmall" style={styles.academicSubtitle}>
                    Optional - for personal task tracking
                  </Text>
                </Surface>

                <View style={styles.academicField}>
                  <View style={styles.fieldLabelRow}>
                    <MaterialCommunityIcons name="clipboard-text-outline" size={16} color="#374151" />
                    <Text variant="titleSmall" style={styles.fieldLabelText}>
                      Task Type
                    </Text>
                  </View>
                  <View style={styles.taskTypeGrid}>
                    {personalCategoryOptions.map((option) => (
                      <Surface
                        key={option.value}
                        style={[
                          styles.taskTypeCard,
                          category === option.value && styles.selectedTaskTypeCard,
                        ]}
                        elevation={category === option.value ? 3 : 1}
                      >
                        <Button
                          mode="text"
                          onPress={() => setCategory(category === option.value ? '' : option.value)}
                          style={styles.taskTypeButton}
                          contentStyle={styles.taskTypeButtonContent}
                          labelStyle={[
                            styles.taskTypeLabel,
                            category === option.value && styles.selectedTaskTypeLabel,
                          ]}
                        >
                          <MaterialCommunityIcons
                            name={option.icon as any}
                            size={20}
                            color={category === option.value ? '#FFFFFF' : '#6B7280'}
                          />
                          {option.label}
                        </Button>
                      </Surface>
                    ))}
                  </View>
                </View>
              </View>
            )}

            {/* Est. Time removed per panel feedback — priority + due date cover effort */}

            {/* Resources — Academic mode only */}
            {isAcademic && (
            <View style={styles.academicField}>
              <View style={styles.resourcesHeader}>
                <View style={styles.fieldLabelRow}>
                  <MaterialCommunityIcons name="paperclip" size={16} color="#374151" />
                  <Text variant="titleSmall" style={styles.fieldLabelText}>
                    Resources
                  </Text>
                </View>
                <Button
                  mode="text"
                  compact
                  onPress={() => setShowResourceDialog(true)}
                  labelStyle={styles.addResourceLabel}
                >
                  <MaterialCommunityIcons name="plus" size={16} />
                  Add Resource
                </Button>
              </View>

              {resources.length > 0 ? (
                <View style={styles.resourcesList}>
                  {resources.map((resource) => (
                    <Surface key={resource.id} style={styles.resourceChipSurface} elevation={1}>
                      <Chip
                        mode="flat"
                        onPress={() => handleOpenResource(resource)}
                        onClose={() => handleRemoveResource(resource.id)}
                        icon={
                          resource.type === 'link' ? 'link' :
                          resource.type === 'video' ? 'play' :
                          resource.type === 'document' ? 'file-document' :
                          resource.type === 'note' ? 'note-text' : 'paperclip'
                        }
                        style={styles.resourceChip}
                        textStyle={styles.resourceChipText}
                      >
                        {resource.title}
                      </Chip>
                    </Surface>
                  ))}
                </View>
              ) : (
                <Surface style={styles.emptyResourcesCard} elevation={0}>
                  <Text variant="bodySmall" style={styles.emptyResourcesText}>
                    No resources added yet
                  </Text>
                </Surface>
              )}
            </View>
            )}

            {/* Focus Timer removed from Create Task — use the Academic Hub tab to run the timer */}

            {/* Create Task Button */}
            <Button
              mode="contained"
              onPress={handleCreateTask}
              style={styles.createButton}
              contentStyle={styles.createButtonContent}
              disabled={!isFormValid() || isLoading}
              loading={isLoading}
              icon="plus"
              buttonColor="#667eea"
              textColor="#FFFFFF"
            >
              Create Task
            </Button>

          </Card.Content>
        </Card>

        {/* Date Picker — opens first, then auto-opens Time Picker */}
        {showDatePicker && (
          <DateTimePicker
            value={dueDate || new Date()}
            mode="date"
            display="default"
            onChange={handleDateChange}
            minimumDate={new Date()}
          />
        )}
        {showTimePicker && (
          <DateTimePicker
            value={pendingDate || dueDate || new Date()}
            mode="time"
            display="default"
            is24Hour={false}
            onChange={handleTimeChange}
          />
        )}

        {/* Resource Dialog — Paper Dialog (reliable on Android) */}
        <Portal>
          <Dialog visible={showResourceDialog} onDismiss={handleCloseResourceDialog} style={styles.resourceDialogV2}>
            <Dialog.Title>Add Resource</Dialog.Title>
            <Dialog.ScrollArea style={styles.resourceDialogScroll}>
              <ScrollView contentContainerStyle={styles.resourceDialogContent}>
                <Text variant="bodySmall" style={styles.resourceTypeLabel}>Type</Text>
                <View style={styles.typeGrid}>
                  {[
                    { value: 'link', label: 'Web Link', icon: 'link', color: '#3B82F6' },
                    { value: 'document', label: 'Document', icon: 'file-document', color: '#10B981' },
                    { value: 'video', label: 'Video', icon: 'play-circle', color: '#F59E0B' },
                    { value: 'note', label: 'Note', icon: 'note-text', color: '#8B5CF6' },
                  ].map((type) => (
                    <Card
                      key={type.value}
                      style={[
                        styles.typeCard,
                        newResourceType === type.value && styles.selectedTypeCard,
                      ]}
                      onPress={() => setNewResourceType(type.value as any)}
                    >
                      <Card.Content style={styles.typeCardContent}>
                        <View style={[
                          styles.typeIconContainer,
                          { backgroundColor: newResourceType === type.value ? type.color : '#F3F4F6' },
                        ]}>
                          <MaterialCommunityIcons
                            name={type.icon as any}
                            size={20}
                            color={newResourceType === type.value ? '#FFFFFF' : type.color}
                          />
                        </View>
                        <Text style={[
                          styles.typeCardLabel,
                          { color: newResourceType === type.value ? type.color : '#6B7280' },
                        ]}>
                          {type.label}
                        </Text>
                      </Card.Content>
                    </Card>
                  ))}
                </View>

                <TextInput
                  label="Title *"
                  value={newResourceTitle}
                  onChangeText={setNewResourceTitle}
                  mode="outlined"
                  placeholder="e.g., Chapter 5 PDF"
                  style={styles.dialogInput}
                  left={<TextInput.Icon icon="text" />}
                />

                {(newResourceType === 'document' || newResourceType === 'video') ? (
                  <>
                    <Button
                      mode="outlined"
                      onPress={handlePickFile}
                      icon={pickedFileName ? 'file-check' : 'file-upload'}
                      style={styles.pickFileButton}
                      contentStyle={styles.pickFileButtonContent}
                    >
                      {pickedFileName ? 'Replace File' : `Pick ${newResourceType === 'video' ? 'Video' : 'Document'}`}
                    </Button>
                    {pickedFileName ? (
                      <Surface style={styles.pickedFileCard} elevation={1}>
                        <MaterialCommunityIcons
                          name={newResourceType === 'video' ? 'play-circle' : 'file-document'}
                          size={22}
                          color={newResourceType === 'video' ? '#F59E0B' : '#10B981'}
                        />
                        <View style={styles.pickedFileInfo}>
                          <Text style={styles.pickedFileName} numberOfLines={1}>{pickedFileName}</Text>
                          {pickedFileSize !== null && (
                            <Text style={styles.pickedFileMeta}>{formatFileSize(pickedFileSize)}</Text>
                          )}
                        </View>
                        <IconButton
                          icon="close"
                          size={16}
                          onPress={() => {
                            setPickedFileName('');
                            setPickedFileSize(null);
                            setNewResourceUrl('');
                          }}
                        />
                      </Surface>
                    ) : (
                      <Text style={styles.pickFileHint}>
                        Tap to choose a file from your device.
                      </Text>
                    )}
                  </>
                ) : (
                  <TextInput
                    label={newResourceType === 'link' ? 'URL' : 'Your Notes'}
                    value={newResourceUrl}
                    onChangeText={setNewResourceUrl}
                    mode="outlined"
                    placeholder={newResourceType === 'link' ? 'https://example.com' : 'Type your notes…'}
                    multiline={newResourceType === 'note'}
                    numberOfLines={newResourceType === 'note' ? 4 : 1}
                    style={styles.dialogInput}
                    left={<TextInput.Icon icon={newResourceType === 'link' ? 'web' : 'pencil'} />}
                  />
                )}
              </ScrollView>
            </Dialog.ScrollArea>
            <Dialog.Actions>
              <Button onPress={handleCloseResourceDialog}>Cancel</Button>
              <Button
                mode="contained"
                onPress={handleAddResource}
                disabled={
                  !newResourceTitle.trim() ||
                  ((newResourceType === 'document' || newResourceType === 'video') && !newResourceUrl)
                }
                buttonColor="#667eea"
              >
                Add
              </Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>

        {/* Success Snackbar */}
        <Snackbar
          visible={successVisible}
          onDismiss={() => setSuccessVisible(false)}
          duration={3000}
          style={styles.successSnackbar}
        >
          Task created successfully!
        </Snackbar>

        {/* Error Snackbar */}
        <Snackbar
          visible={!!error}
          onDismiss={() => {}}
          duration={4000}
          style={styles.errorSnackbar}
        >
          {error}
        </Snackbar>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* In-app video preview */}
      {videoUrl && <VideoPreviewModal url={videoUrl} onClose={() => setVideoUrl(null)} />}
    </View>
  );
}

// ----- In-app video preview modal -----
function VideoPreviewModal({ url, onClose }: { url: string; onClose: () => void }) {
  const player = useVideoPlayer(url, (p) => {
    p.loop = false;
    p.play();
  });

  return (
    <Modal visible animationType="slide" onRequestClose={onClose} transparent={false}>
      <View style={styles.videoModalContainer}>
        <View style={styles.videoModalHeader}>
          <IconButton icon="close" iconColor="#FFFFFF" size={28} onPress={onClose} />
        </View>
        <VideoView
          player={player}
          style={styles.videoPlayer}
          allowsFullscreen
          contentFit="contain"
        />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  keyboardContainer: {
    flex: 1,
  },
  content: {
    padding: 16,
    paddingTop: 8,
  },
  formCard: {
    borderRadius: 16,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    marginBottom: 20,
  },
  formContent: {
    padding: 24,
  },
  input: {
    marginBottom: 16,
    backgroundColor: '#FAFAFA',
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    color: '#2E3A59',
    fontWeight: 'bold',
    marginBottom: 12,
  },
  segmentedButtons: {
    backgroundColor: '#F9FAFB',
  },
  categoryChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  categoryChip: {
    marginBottom: 4,
  },
  dateButton: {
    alignSelf: 'flex-start',
    marginBottom: 8,
  },
  dateButtonContent: {
    flexDirection: 'row-reverse',
    paddingVertical: 8,
  },
  clearDateButton: {
    alignSelf: 'flex-start',
    marginTop: -4,
  },
  createButton: {
    marginTop: 20,
    borderRadius: 12,
    elevation: 6,
    shadowColor: '#667eea',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
  },
  createButtonContent: {
    height: 52,
    paddingHorizontal: 16,
  },
  successSnackbar: {
    backgroundColor: '#059669',
  },
  errorSnackbar: {
    backgroundColor: '#DC2626',
  },
  divider: {
    marginVertical: 24,
  },

  // Academic / Personal toggle
  toggleRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 16,
    marginBottom: 8,
  },
  toggleOption: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: '#F3F4F6',
    overflow: 'hidden',
  },
  toggleOptionActive: {
    backgroundColor: '#667eea',
  },
  toggleButton: {
    width: '100%',
    margin: 0,
  },
  toggleContent: {
    height: 44,
    flexDirection: 'row',
  },
  toggleLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#6B7280',
    marginHorizontal: 6,
  },
  toggleLabelActive: {
    color: '#FFFFFF',
  },
  timerToggleButton: {
    borderRadius: 12,
    borderColor: '#C7D2FE',
  },
  timerToggleContent: {
    height: 44,
  },
  timerWidgetWrap: {
    marginTop: 12,
  },
  priorityHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  priorityHelpText: {
    color: '#D97706',
    fontSize: 12,
    flex: 1,
    textAlign: 'right',
    marginLeft: 12,
  },
  priorityToggleLabel: {
    fontSize: 12,
    color: '#6366F1',
  },
  aiPriorityCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F5F3FF',
    marginBottom: 16,
  },
  aiPriorityTitle: {
    color: '#1F2937',
    fontWeight: '600',
  },
  aiPriorityHint: {
    color: '#6B7280',
    marginTop: 2,
  },
  // Academic Section Styles
  academicSection: {
    marginTop: 24,
    marginBottom: 16,
  },
  academicHeader: {
    padding: 20,
    borderRadius: 16,
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    marginBottom: 20,
  },
  academicTitle: {
    color: '#2E3A59',
    fontWeight: 'bold',
    marginTop: 8,
  },
  academicSubtitle: {
    color: '#6B7280',
    marginTop: 4,
  },
  academicField: {
    marginBottom: 20,
  },
  fieldLabel: {
    color: '#374151',
    fontWeight: '600',
    marginBottom: 8,
  },
  fieldLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  fieldLabelText: {
    color: '#374151',
    fontWeight: '600',
  },

  // Course Selection
  courseSelector: {
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  courseSelectorButton: {
    justifyContent: 'space-between',
    paddingHorizontal: 0,
  },
  courseSelectorContent: {
    height: 48,
    paddingHorizontal: 16,
    justifyContent: 'space-between',
  },
  courseSelectorLabel: {
    flex: 1,
  },
  selectedCourse: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  selectedCourseText: {
    color: '#2E3A59',
    fontWeight: '600',
  },
  placeholderText: {
    color: '#9CA3AF',
  },
  courseDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  menuCourseDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },

  // Task Type Grid
  taskTypeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  taskTypeCard: {
    flex: 1,
    minWidth: '30%',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
  },
  selectedTaskTypeCard: {
    backgroundColor: '#667eea',
  },
  taskTypeButton: {
    width: '100%',
  },
  taskTypeButtonContent: {
    height: 48,
    paddingHorizontal: 8,
  },
  taskTypeLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#6B7280',
  },
  selectedTaskTypeLabel: {
    color: '#FFFFFF',
  },

  // Academic Row
  academicRow: {
    flexDirection: 'row',
    gap: 16,
  },
  academicFieldHalf: {
    flex: 1,
  },

  // Input Surfaces
  inputSurface: {
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
  },
  flatInput: {
    backgroundColor: 'transparent',
  },
  flatInputContent: {
    paddingHorizontal: 16,
  },

  // Difficulty
  difficultyContainer: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  difficultyChip: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
    borderWidth: 2,
    borderColor: '#E5E7EB',
    minHeight: 44,
    justifyContent: 'center',
  },
  selectedDifficultyChip: {
    backgroundColor: '#667eea',
    borderColor: '#667eea',
  },
  difficultyButton: {
    width: '100%',
    height: 44,
    margin: 0,
    justifyContent: 'center',
    minWidth: 0,
  },
  difficultyButtonContent: {
    paddingHorizontal: 0,
    minWidth: 0,
  },
  difficultyLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#6B7280',
    textAlign: 'center',
    marginHorizontal: 0,
  },
  selectedDifficultyLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
  },

  // Resources
  resourcesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  addResourceLabel: {
    color: '#667eea',
    fontSize: 12,
    fontWeight: '600',
  },
  resourcesList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  resourceChipSurface: {
    borderRadius: 8,
  },
  resourceChip: {
    backgroundColor: '#F3F4F6',
    borderRadius: 8,
  },
  resourceChipText: {
    fontSize: 12,
    color: '#374151',
  },
  emptyResourcesCard: {
    backgroundColor: '#F9FAFB',
    borderRadius: 8,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderStyle: 'dashed',
  },
  emptyResourcesText: {
    color: '#9CA3AF',
    textAlign: 'center',
  },

  // Beautiful Dialog Styles
  dialogOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1000,
    padding: 20,
  },
  dialogBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  resourceDialog: {
    width: '100%',
    maxWidth: 400,
    height: 600,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 10,
  },

  // Gradient Header
  dialogGradientHeader: {
    padding: 24,
    paddingBottom: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
  },
  dialogHeaderContent: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  dialogTitleContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  dialogMainTitle: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  dialogSubtitle: {
    color: 'rgba(255, 255, 255, 0.9)',
    marginTop: 4,
  },
  dialogCloseButton: {
    margin: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },

  // Main Dialog Body
  contentContainer: {
    flex: 1,
    padding: 24,
  },
  dialogSection: {
    marginBottom: 24,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },

  // Resource Type Cards
  typeGrid: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  typeCard: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
    borderColor: '#F3F4F6',
    minHeight: 80,
  },
  selectedTypeCard: {
    borderColor: '#667eea',
    backgroundColor: '#F8FAFC',
  },
  typeCardContent: {
    alignItems: 'center',
    paddingVertical: 12,
    minHeight: 70,
  },
  typeIconContainer: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
  },
  typeCardLabel: {
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },

  // Dialog Input
  dialogInput: {
    backgroundColor: '#FFFFFF',
    marginBottom: 4,
  },
  pickFileButton: {
    borderRadius: 12,
    borderColor: '#D1D5DB',
    marginBottom: 8,
  },
  pickFileButtonContent: {
    height: 48,
  },
  pickedFileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 12,
    backgroundColor: '#F9FAFB',
  },
  pickedFileInfo: {
    flex: 1,
    minWidth: 0,
  },
  pickedFileName: {
    color: '#1F2937',
    fontWeight: '600',
  },
  pickedFileMeta: {
    color: '#6B7280',
    fontSize: 12,
    marginTop: 2,
  },
  pickFileHint: {
    color: '#9CA3AF',
    fontSize: 12,
    marginTop: 4,
  },
  resourceDialogV2: { maxHeight: '85%' },
  resourceDialogScroll: { paddingHorizontal: 0 },
  resourceDialogContent: { paddingHorizontal: 24, paddingVertical: 8, gap: 8 },
  resourceTypeLabel: { color: '#6B7280', fontWeight: '600', marginBottom: 4 },
  videoModalContainer: { flex: 1, backgroundColor: '#000000' },
  videoModalHeader: {
    paddingTop: 40,
    paddingHorizontal: 8,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  videoPlayer: { flex: 1 },

  // Footer with Actions
  dialogFooter: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 20,
  },
  actionButtons: {
    flexDirection: 'row',
    padding: 20,
    gap: 12,
  },
  cancelButton: {
    flex: 1,
    borderRadius: 12,
    borderColor: '#E5E7EB',
    borderWidth: 1.5,
  },
  addButton: {
    flex: 2,
    borderRadius: 12,
    elevation: 3,
    shadowColor: '#667eea',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
  },
  buttonContent: {
    height: 48,
    paddingHorizontal: 16,
  },
  cancelLabel: {
    color: '#6B7280',
    fontWeight: '600',
  },
  addLabel: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
});
