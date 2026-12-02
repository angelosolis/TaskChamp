import React, { useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { Text, Button, Card, Surface, ActivityIndicator } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import { useAppDispatch, useAppSelector } from '../store/store';
import { loadUser, logoutUser } from '../store/slices/authSlice';

export default function PendingApprovalScreen() {
  const dispatch = useAppDispatch();
  const { user } = useAppSelector((s) => s.auth);
  const [refreshing, setRefreshing] = useState(false);

  const isRejected = user?.status === 'rejected';

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await dispatch(loadUser()).unwrap();
    } finally {
      setRefreshing(false);
    }
  };

  const handleLogout = () => {
    dispatch(logoutUser());
  };

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={isRejected ? ['#DC2626', '#991B1B'] : ['#F59E0B', '#D97706']}
        style={styles.header}
      >
        <MaterialCommunityIcons
          name={isRejected ? 'account-cancel' : 'account-clock'}
          size={64}
          color="#FFFFFF"
        />
        <Text variant="headlineMedium" style={styles.headerTitle}>
          {isRejected ? 'Registration Rejected' : 'Awaiting Admin Approval'}
        </Text>
      </LinearGradient>

      <ScrollView contentContainerStyle={styles.content}>
        <Card style={styles.card}>
          <Card.Content style={styles.cardContent}>
            <Text variant="titleMedium" style={styles.cardTitle}>
              {isRejected ? 'Your account was not approved.' : 'Hi ' + (user?.name || '') + '!'}
            </Text>
            <Text variant="bodyMedium" style={styles.cardBody}>
              {isRejected
                ? 'A UCLM administrator reviewed your registration and chose not to approve it. If you think this was a mistake, please contact your administrator directly.'
                : 'Your registration has been received and is waiting for a UCLM administrator to verify your details. Once approved, you can start using TaskChamp.'}
            </Text>

            {!isRejected && (
              <Surface style={styles.detailsBox} elevation={0}>
                <Text variant="bodySmall" style={styles.detailsLabel}>Email</Text>
                <Text variant="bodyMedium" style={styles.detailsValue}>{user?.email || '—'}</Text>
                {user?.course ? (
                  <>
                    <Text variant="bodySmall" style={styles.detailsLabel}>Course</Text>
                    <Text variant="bodyMedium" style={styles.detailsValue}>{user.course}</Text>
                  </>
                ) : null}
                {user?.educationLevel ? (
                  <>
                    <Text variant="bodySmall" style={styles.detailsLabel}>Education Level</Text>
                    <Text variant="bodyMedium" style={styles.detailsValue}>{user.educationLevel}</Text>
                  </>
                ) : null}
              </Surface>
            )}

            {!isRejected && (
              <Button
                mode="contained"
                onPress={handleRefresh}
                disabled={refreshing}
                style={styles.refreshButton}
                buttonColor="#F59E0B"
                icon={refreshing ? undefined : 'refresh'}
              >
                {refreshing ? <ActivityIndicator color="#FFFFFF" size={16} /> : 'Check Status Again'}
              </Button>
            )}

            <Button
              mode="outlined"
              onPress={handleLogout}
              style={styles.logoutButton}
              icon="logout"
            >
              Sign Out
            </Button>
          </Card.Content>
        </Card>

        {!isRejected && (
          <Text variant="bodySmall" style={styles.tipText}>
            Tip: tap "Check Status Again" to refresh after your administrator approves you.
          </Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    paddingTop: 80,
    paddingBottom: 60,
    paddingHorizontal: 20,
    alignItems: 'center',
    gap: 16,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    textAlign: 'center',
  },
  content: { padding: 20 },
  card: { elevation: 2, marginBottom: 16 },
  cardContent: { padding: 20, gap: 16 },
  cardTitle: { color: '#1F2937', fontWeight: 'bold' },
  cardBody: { color: '#4B5563', lineHeight: 20 },
  detailsBox: {
    backgroundColor: '#F3F4F6',
    padding: 12,
    borderRadius: 8,
    gap: 4,
  },
  detailsLabel: { color: '#6B7280', marginTop: 4 },
  detailsValue: { color: '#1F2937', fontWeight: '600' },
  refreshButton: { marginTop: 8 },
  logoutButton: { marginTop: 4 },
  tipText: { color: '#6B7280', textAlign: 'center', paddingHorizontal: 20 },
});
