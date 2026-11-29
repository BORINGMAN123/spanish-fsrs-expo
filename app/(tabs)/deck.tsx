import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useDeck } from '../../src/context/DeckContext';
import { CARD_IMAGES } from '../../src/data/cards';
import { formatInterval, STATE_LABELS } from '../../src/lib/fsrs';
import { speakSpanish, triggerHaptic } from '../../src/lib/speech';
import { useThemeColors } from '../../src/theme/colors';
import { Flashcard, PartOfSpeech } from '../../src/types/card';

const POS_OPTIONS: Array<'all' | PartOfSpeech> = [
  'all',
  'verb',
  'preposition',
  'determiner',
  'conjunction',
  'adverb',
  'pronoun',
];

export default function DeckScreen() {
  const colors = useThemeColors();
  const router = useRouter();
  const { cards, pinCardForStudy } = useDeck();

  const [query, setQuery] = useState('');
  const [posFilter, setPosFilter] = useState<'all' | PartOfSpeech>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cards.filter((c) => {
      if (posFilter !== 'all' && c.pos !== posFilter) return false;
      if (!q) return true;
      const hay = `${c.target_word} ${c.lemma} ${c.full_sentence} ${c.translation} ${c.hint} ${c.grammar_note}`.toLowerCase();
      return hay.includes(q);
    });
  }, [cards, query, posFilter]);

  const nowMs = Date.now();

  const renderCard = ({ item }: { item: Flashcard }) => {
    const dueMs = new Date(item.fsrs.due).getTime() - nowMs;
    const dueLabel = dueMs <= 0 ? 'Due now' : `In ${formatInterval(dueMs)}`;

    return (
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <View style={styles.imgWrap}>
          <Image source={CARD_IMAGES[item.id]} style={styles.img} resizeMode="cover" />
          <View style={styles.rankPill}>
            <Text style={styles.pillText}>#{item.rank}</Text>
          </View>
          <View style={styles.statePill}>
            <Text style={styles.pillText}>{STATE_LABELS[item.fsrs.state]}</Text>
          </View>
        </View>

        <View style={styles.body}>
          <View style={styles.rowBetween}>
            <Text style={[styles.word, { color: colors.foreground }]}>{item.target_word}</Text>
            <Text style={[styles.pos, { color: colors.muted }]}>{item.pos}</Text>
          </View>
          <Text style={[styles.sentence, { color: colors.foreground }]}>{item.full_sentence}</Text>
          <Text style={[styles.translation, { color: colors.muted }]}>{item.translation}</Text>
          <Text style={[styles.note, { color: colors.muted, borderTopColor: colors.border }]}>
            {item.grammar_note}
          </Text>

          <View style={styles.footer}>
            <Text style={[styles.meta, { color: colors.muted }]}>
              S: {item.fsrs.stability.toFixed(1)}d · {dueLabel}
            </Text>
            <View style={styles.actions}>
              <Pressable
                onPress={() => speakSpanish(item.full_sentence, 1.0)}
                style={[styles.iconBtn, { backgroundColor: colors.secondary, borderColor: colors.border }]}
              >
                <Ionicons name="volume-high-outline" size={16} color={colors.foreground} />
              </Pressable>
              <Pressable
                onPress={() => {
                  triggerHaptic('light');
                  pinCardForStudy(item.id);
                  router.navigate('/(tabs)');
                }}
                style={[styles.studyBtn, { backgroundColor: colors.primary }]}
              >
                <Text style={[styles.studyBtnText, { color: colors.primaryForeground }]}>Study</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <View style={styles.topArea}>
        <Text style={[styles.heading, { color: colors.foreground }]}>Illustrated Deck</Text>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search word, sentence, English, or grammar..."
          placeholderTextColor={colors.placeholder}
          style={[
            styles.searchInput,
            { backgroundColor: colors.card, borderColor: colors.border, color: colors.foreground },
          ]}
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
          {POS_OPTIONS.map((opt) => {
            const active = posFilter === opt;
            return (
              <Pressable
                key={opt}
                onPress={() => setPosFilter(opt)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.primary : colors.card,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    { color: active ? colors.primaryForeground : colors.foreground },
                  ]}
                >
                  {opt === 'all' ? 'All' : opt}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
        <Text style={[styles.countText, { color: colors.muted }]}>
          Showing {filtered.length} of {cards.length} cards
        </Text>
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={renderCard}
        contentContainerStyle={styles.listContent}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topArea: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6, gap: 10 },
  heading: { fontSize: 20, fontWeight: '700' },
  searchInput: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14 },
  filterRow: { gap: 8, paddingVertical: 2 },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  filterText: { fontSize: 12, fontWeight: '600', textTransform: 'capitalize' },
  countText: { fontSize: 12 },
  listContent: { padding: 16, paddingTop: 6, gap: 14 },
  card: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  imgWrap: { width: '100%', aspectRatio: 16 / 9, position: 'relative' },
  img: { width: '100%', height: '100%' },
  rankPill: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statePill: {
    position: 'absolute',
    top: 10,
    right: 10,
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  pillText: { color: '#FFF', fontSize: 11, fontWeight: '700' },
  body: { padding: 14, gap: 4 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  word: { fontSize: 18, fontWeight: '800' },
  pos: { fontSize: 12 },
  sentence: { fontSize: 14, fontWeight: '600', marginTop: 2 },
  translation: { fontSize: 13 },
  note: { fontSize: 12, marginTop: 6, paddingTop: 8, borderTopWidth: 1, lineHeight: 17 },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 },
  meta: { fontSize: 12 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconBtn: { padding: 8, borderRadius: 10, borderWidth: 1 },
  studyBtn: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  studyBtnText: { fontSize: 12, fontWeight: '700' },
});
