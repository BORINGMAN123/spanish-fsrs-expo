import React, { useMemo, useState } from 'react';
import {
  Alert,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDeck } from '../../src/context/DeckContext';
import { STATE_LABELS } from '../../src/lib/fsrs';
import { useThemeColors } from '../../src/theme/colors';
import { CardState, Rating } from '../../src/types/card';

export default function StatsScreen() {
  const colors = useThemeColors();
  const { cards, retention, reviewLog, setRetention, importCardsJson, resetProgress } = useDeck();

  const [jsonInput, setJsonInput] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const metrics = useMemo(() => {
    const dist = [0, 0, 0, 0];
    let sSum = 0,
      sN = 0,
      dSum = 0,
      dN = 0;
    cards.forEach((c) => {
      dist[c.fsrs.state] = (dist[c.fsrs.state] || 0) + 1;
      if (c.fsrs.stability > 0) {
        sSum += c.fsrs.stability;
        sN++;
      }
      if (c.fsrs.difficulty > 0) {
        dSum += c.fsrs.difficulty;
        dN++;
      }
    });
    const totalReviews =
      (reviewLog[Rating.Again] || 0) +
      (reviewLog[Rating.Hard] || 0) +
      (reviewLog[Rating.Good] || 0) +
      (reviewLog[Rating.Easy] || 0);
    const passed =
      (reviewLog[Rating.Hard] || 0) +
      (reviewLog[Rating.Good] || 0) +
      (reviewLog[Rating.Easy] || 0);

    return {
      dist,
      totalReviews,
      passRate: totalReviews > 0 ? `${Math.round((passed / totalReviews) * 100)}%` : '—',
      avgStability: sN > 0 ? `${(sSum / sN).toFixed(1)}d` : '0.0d',
      avgDifficulty: dN > 0 ? (dSum / dN).toFixed(2) : '—',
    };
  }, [cards, reviewLog]);

  const handleShareJson = async () => {
    const json = JSON.stringify(cards, null, 2);
    try {
      await Share.share({
        title: 'spanish_fsrs_cards.json',
        message: json,
      });
    } catch {
      setStatusMsg('Unable to open share sheet on this platform.');
    }
  };

  const handleImport = () => {
    const res = importCardsJson(jsonInput);
    setStatusMsg(res.message);
    if (res.ok) {
      setImportOpen(false);
      setJsonInput('');
    }
  };

  const confirmReset = () => {
    if (Platform.OS === 'web') {
      resetProgress();
      setStatusMsg('FSRS progress reset.');
      return;
    }
    Alert.alert(
      'Reset FSRS Progress?',
      'This resets all 25 cards back to New with zero reviews.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: () => {
            resetProgress();
            setStatusMsg('All FSRS progress reset.');
          },
        },
      ]
    );
  };

  const barColors = [
    colors.chartNew,
    colors.chartLearning,
    colors.chartReview,
    colors.chartRelearning,
  ];
  const totalCards = Math.max(cards.length, 1);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.heading, { color: colors.foreground }]}>FSRS Stats & Data</Text>

        {/* Desired Retention */}
        <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.rowBetween}>
            <Text style={[styles.panelTitle, { color: colors.foreground }]}>
              Desired Retention (FSRS-4.5)
            </Text>
            <Text style={[styles.retentionVal, { color: colors.primary }]}>
              {Math.round(retention * 100)}%
            </Text>
          </View>
          <Text style={[styles.subText, { color: colors.muted }]}>
            Higher retention schedules shorter intervals for stronger recall.
          </Text>
          <View style={styles.stepperRow}>
            {[0.85, 0.9, 0.92, 0.95].map((preset) => {
              const active = Math.abs(retention - preset) < 0.005;
              return (
                <Pressable
                  key={preset}
                  onPress={() => setRetention(preset)}
                  style={[
                    styles.presetBtn,
                    {
                      backgroundColor: active ? colors.primary : colors.secondary,
                      borderColor: active ? colors.primary : colors.border,
                    },
                  ]}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      fontWeight: '700',
                      color: active ? colors.primaryForeground : colors.foreground,
                    }}
                  >
                    {Math.round(preset * 100)}%
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.distSection}>
            <Text style={[styles.smallTitle, { color: colors.foreground }]}>
              Deck Distribution
            </Text>
            <View style={[styles.distBar, { backgroundColor: colors.secondary }]}>
              {metrics.dist.map((n, idx) =>
                n > 0 ? (
                  <View
                    key={idx}
                    style={{
                      flex: n / totalCards,
                      backgroundColor: barColors[idx],
                    }}
                  />
                ) : null
              )}
            </View>
            <View style={styles.legendRow}>
              {[CardState.New, CardState.Learning, CardState.Review, CardState.Relearning].map(
                (st, idx) => (
                  <View key={st} style={styles.legendItem}>
                    <View style={[styles.dot, { backgroundColor: barColors[idx] }]} />
                    <Text style={[styles.subText, { color: colors.muted }]}>
                      {STATE_LABELS[st]}: <Text style={{ color: colors.foreground, fontWeight: '700' }}>{metrics.dist[st]}</Text>
                    </Text>
                  </View>
                )
              )}
            </View>
          </View>
        </View>

        {/* Summary Metrics */}
        <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.panelTitle, { color: colors.foreground }]}>Memory Summary</Text>
          <View style={styles.metricGrid}>
            {[
              { label: 'Total Reviews', val: String(metrics.totalReviews) },
              { label: 'Pass Rate', val: metrics.passRate },
              { label: 'Avg Stability', val: metrics.avgStability },
              { label: 'Avg Difficulty', val: metrics.avgDifficulty },
            ].map((m) => (
              <View key={m.label} style={[styles.metricTile, { backgroundColor: colors.secondary }]}>
                <Text style={[styles.subText, { color: colors.muted }]}>{m.label}</Text>
                <Text style={[styles.metricNum, { color: colors.foreground }]}>{m.val}</Text>
              </View>
            ))}
          </View>

          <View style={styles.breakdownRow}>
            {[
              { r: Rating.Again, label: 'Again', color: colors.error },
              { r: Rating.Hard, label: 'Hard', color: colors.warning },
              { r: Rating.Good, label: 'Good', color: colors.success },
              { r: Rating.Easy, label: 'Easy', color: colors.link },
            ].map((b) => (
              <View key={b.r} style={[styles.breakdownBox, { backgroundColor: colors.secondary }]}>
                <Text style={{ fontSize: 11, fontWeight: '700', color: b.color }}>{b.label}</Text>
                <Text style={[styles.breakdownVal, { color: colors.foreground }]}>
                  {reviewLog[b.r] || 0}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* JSON Export / Import / Reset */}
        <View style={[styles.panel, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.panelTitle, { color: colors.foreground }]}>
            FSRS Data Sync (JSON)
          </Text>
          <Text style={[styles.subText, { color: colors.muted }]}>
            Export your live card schedule or paste updated JSON from another device.
          </Text>

          {statusMsg && (
            <Text style={{ fontSize: 12, fontWeight: '600', color: colors.success }}>
              {statusMsg}
            </Text>
          )}

          <View style={styles.btnCol}>
            <Pressable
              onPress={handleShareJson}
              style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
            >
              <Text style={[styles.primaryBtnText, { color: colors.primaryForeground }]}>
                Export / Share FSRS JSON
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setImportOpen((v) => !v)}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.secondary, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.foreground }]}>
                {importOpen ? 'Cancel Import' : 'Import FSRS JSON'}
              </Text>
            </Pressable>

            {importOpen && (
              <View style={{ gap: 8 }}>
                <TextInput
                  multiline
                  numberOfLines={6}
                  value={jsonInput}
                  onChangeText={setJsonInput}
                  placeholder="Paste JSON array of cards here..."
                  placeholderTextColor={colors.placeholder}
                  style={[
                    styles.jsonInput,
                    {
                      backgroundColor: colors.background,
                      borderColor: colors.border,
                      color: colors.foreground,
                    },
                  ]}
                />
                <Pressable
                  onPress={handleImport}
                  style={[styles.primaryBtn, { backgroundColor: colors.success }]}
                >
                  <Text style={[styles.primaryBtnText, { color: '#FFF' }]}>Apply JSON</Text>
                </Pressable>
              </View>
            )}

            <Pressable
              onPress={confirmReset}
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.secondaryBtnText, { color: colors.error }]}>
                Reset All FSRS Progress
              </Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 16, paddingBottom: 36, gap: 14 },
  heading: { fontSize: 20, fontWeight: '700' },
  panel: { borderRadius: 18, borderWidth: 1, padding: 16, gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  panelTitle: { fontSize: 15, fontWeight: '700' },
  smallTitle: { fontSize: 13, fontWeight: '600' },
  subText: { fontSize: 12, lineHeight: 17 },
  retentionVal: { fontSize: 16, fontWeight: '800' },
  stepperRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  presetBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  distSection: { marginTop: 8, gap: 8 },
  distBar: { height: 12, borderRadius: 999, overflow: 'hidden', flexDirection: 'row' },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 999 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metricTile: { width: '48%', flexGrow: 1, borderRadius: 12, padding: 12 },
  metricNum: { fontSize: 19, fontWeight: '800', marginTop: 3 },
  breakdownRow: { flexDirection: 'row', gap: 8 },
  breakdownBox: { flex: 1, borderRadius: 10, paddingVertical: 8, alignItems: 'center', gap: 2 },
  breakdownVal: { fontSize: 14, fontWeight: '700' },
  btnCol: { gap: 8, marginTop: 4 },
  primaryBtn: { paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  primaryBtnText: { fontSize: 13, fontWeight: '700' },
  secondaryBtn: { paddingVertical: 11, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  secondaryBtnText: { fontSize: 13, fontWeight: '600' },
  jsonInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 10,
    minHeight: 120,
    textAlignVertical: 'top',
    fontSize: 12,
  },
});
