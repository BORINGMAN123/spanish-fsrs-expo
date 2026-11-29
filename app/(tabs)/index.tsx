import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useDeck } from '../../src/context/DeckContext';
import { CARD_IMAGES } from '../../src/data/cards';
import { formatInterval, STATE_LABELS, stripAccents } from '../../src/lib/fsrs';
import { speakSpanish, triggerHaptic } from '../../src/lib/speech';
import { useThemeColors } from '../../src/theme/colors';
import { CardState, Rating } from '../../src/types/card';

const ACCENT_CHARS = ['á', 'é', 'í', 'ó', 'ú', 'ñ', 'ü'];

type TypedFeedback =
  | null
  | { kind: 'exact' | 'accent' | 'wrong'; input: string };

export default function StudyScreen() {
  const colors = useThemeColors();
  const {
    loaded,
    cards,
    dueCards,
    currentCard,
    mode,
    autoSpeak,
    blurPic,
    cramMode,
    cramRemaining,
    sessionReviewed,
    canUndo,
    getOutcomes,
    rateCard,
    undoLast,
    reviewNextAhead,
    startCramMode,
    exitCramMode,
    toggleMode,
    toggleAutoSpeak,
    toggleBlurPic,
  } = useDeck();

  const [revealed, setRevealed] = useState(false);
  const [hintShown, setHintShown] = useState(false);
  const [transShown, setTransShown] = useState(false);
  const [typedInput, setTypedInput] = useState('');
  const [typedFeedback, setTypedFeedback] = useState<TypedFeedback>(null);
  const [suggestedRating, setSuggestedRating] = useState<Rating | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Reset per-card UI state whenever active card changes
  useEffect(() => {
    setRevealed(false);
    setHintShown(false);
    setTransShown(false);
    setTypedInput('');
    setTypedFeedback(null);
    setSuggestedRating(null);
  }, [currentCard?.id, sessionReviewed]);

  const counts = useMemo(() => {
    const c = { newCount: 0, learning: 0, review: 0 };
    cards.forEach((card) => {
      if (card.fsrs.state === CardState.New) c.newCount++;
      else if (card.fsrs.state === CardState.Review) c.review++;
      else c.learning++;
    });
    return c;
  }, [cards]);

  const outcomes = useMemo(() => {
    if (!currentCard || !revealed) return null;
    return getOutcomes(currentCard);
  }, [currentCard, revealed, getOutcomes]);

  const nextUpcomingText = useMemo(() => {
    if (currentCard || cards.length === 0) return '';
    const next = [...cards].sort(
      (a, b) => new Date(a.fsrs.due).getTime() - new Date(b.fsrs.due).getTime()
    )[0];
    const diffMs = Math.max(0, new Date(next.fsrs.due).getTime() - Date.now());
    return `Next review ("${next.target_word}") is due in ${formatInterval(diffMs)}.`;
  }, [cards, currentCard]);

  if (!loaded) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </SafeAreaView>
    );
  }

  const handleReveal = (inputOverride?: string) => {
    if (!currentCard || revealed) return;
    const raw = (inputOverride ?? typedInput).trim();
    if (mode === 'type' && raw.length > 0) {
      const a = raw.toLowerCase();
      const b = currentCard.target_word.trim().toLowerCase();
      if (a === b) {
        setTypedFeedback({ kind: 'exact', input: raw });
        setSuggestedRating(Rating.Good);
        triggerHaptic('success');
      } else if (stripAccents(a) === stripAccents(b)) {
        setTypedFeedback({ kind: 'accent', input: raw });
        setSuggestedRating(Rating.Hard);
        triggerHaptic('warning');
      } else {
        setTypedFeedback({ kind: 'wrong', input: raw });
        setSuggestedRating(Rating.Again);
        triggerHaptic('error');
      }
    } else {
      setTypedFeedback(null);
      setSuggestedRating(null);
      triggerHaptic('light');
    }
    setRevealed(true);
    if (autoSpeak) speakSpanish(currentCard.full_sentence, 1.0);
  };

  const handleRate = (rating: Rating) => {
    if (!currentCard) return;
    triggerHaptic(rating === Rating.Again ? 'warning' : 'light');
    rateCard(currentCard.id, rating);
  };

  const sentenceParts = currentCard ? currentCard.cloze_sentence.split('___') : [];

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top']}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.brandRow}>
              <View style={[styles.logo, { backgroundColor: colors.primary }]}>
                <Text style={[styles.logoText, { color: colors.primaryForeground }]}>ES</Text>
              </View>
              <View>
                <Text style={[styles.title, { color: colors.foreground }]}>Español</Text>
                <Text style={[styles.subtitle, { color: colors.muted }]}>
                  Fill the blank · Tap audio to listen
                </Text>
              </View>
            </View>
            <View style={styles.topActions}>
              <Pressable
                onPress={toggleMode}
                style={[styles.chipBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Text style={[styles.chipText, { color: colors.foreground }]}>
                  {mode === 'type' ? 'Type' : 'Flip'}
                </Text>
              </Pressable>
              <Pressable
                onPress={toggleAutoSpeak}
                style={[
                  styles.chipBtn,
                  {
                    backgroundColor: autoSpeak ? colors.primary : colors.card,
                    borderColor: autoSpeak ? colors.primary : colors.border,
                  },
                ]}
              >
                <Ionicons
                  name={autoSpeak ? 'volume-high' : 'volume-mute-outline'}
                  size={15}
                  color={autoSpeak ? colors.primaryForeground : colors.foreground}
                />
              </Pressable>
              <Pressable
                disabled={!canUndo}
                onPress={() => {
                  triggerHaptic('light');
                  undoLast();
                }}
                style={[
                  styles.chipBtn,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    opacity: canUndo ? 1 : 0.4,
                  },
                ]}
              >
                <Ionicons name="arrow-undo-outline" size={15} color={colors.foreground} />
              </Pressable>
            </View>
          </View>

          {/* Compact Queue Strip */}
          <View style={styles.statsStrip}>
            {[
              { label: 'Due', value: dueCards.length, color: colors.foreground },
              { label: 'New', value: counts.newCount, color: colors.link },
              { label: 'Learn', value: counts.learning, color: colors.warning },
              { label: 'Review', value: counts.review, color: colors.success },
              { label: 'Done', value: sessionReviewed, color: colors.muted },
            ].map((item) => (
              <View
                key={item.label}
                style={[styles.statBox, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <Text style={[styles.statLabel, { color: colors.muted }]}>{item.label}</Text>
                <Text style={[styles.statVal, { color: item.color }]}>{item.value}</Text>
              </View>
            ))}
          </View>

          {/* Cram Mode Banner */}
          {cramMode && (
            <View
              style={[
                styles.cramBanner,
                { backgroundColor: colors.secondary, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.cramText, { color: colors.foreground }]}>
                Practice Mode ({cards.length - cramRemaining + 1}/{cards.length}) · FSRS paused
              </Text>
              <Pressable onPress={exitCramMode}>
                <Text style={{ color: colors.primary, fontWeight: '700', fontSize: 12 }}>
                  Exit
                </Text>
              </Pressable>
            </View>
          )}

          {/* Active Card OR Caught Up */}
          {currentCard ? (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
              {/* 16:9 Illustration Banner */}
              <Pressable
                onPress={() => {
                  if (!blurPic || revealed) setLightboxOpen(true);
                }}
                style={[styles.heroWrap, { backgroundColor: colors.secondary }]}
              >
                <Image
                  source={CARD_IMAGES[currentCard.id]}
                  style={styles.heroImage}
                  resizeMode="cover"
                  blurRadius={blurPic && !revealed ? 18 : 0}
                />
                <View style={styles.heroTopOverlay}>
                  <View style={styles.heroBadgeGroup}>
                    <View style={styles.darkPill}>
                      <Text style={styles.darkPillText}>#{currentCard.rank}</Text>
                    </View>
                    <View style={styles.darkPill}>
                      <Text style={styles.darkPillText}>{currentCard.pos}</Text>
                    </View>
                    <View style={styles.darkPill}>
                      <Text style={styles.darkPillText}>{STATE_LABELS[currentCard.fsrs.state]}</Text>
                    </View>
                  </View>
                  <View style={styles.heroBadgeGroup}>
                    <Pressable onPress={toggleBlurPic} style={styles.darkBtn}>
                      <Ionicons
                        name={blurPic ? 'eye-off-outline' : 'eye-outline'}
                        size={14}
                        color="#FFF"
                      />
                    </Pressable>
                    <Pressable
                      onPress={() => speakSpanish(currentCard.full_sentence, 1.0)}
                      style={styles.darkBtn}
                    >
                      <Ionicons name="volume-high-outline" size={14} color="#FFF" />
                    </Pressable>
                    <Pressable
                      onPress={() => speakSpanish(currentCard.full_sentence, 0.72)}
                      style={styles.darkBtn}
                    >
                      <Text style={styles.darkPillText}>0.7x</Text>
                    </Pressable>
                  </View>
                </View>
              </Pressable>

              {/* Card Body */}
              <View style={styles.cardBody}>
                <Text style={[styles.sentence, { color: colors.foreground }]}>
                  {sentenceParts[0]}
                  <Text
                    style={
                      revealed
                        ? [
                            styles.revealedWord,
                            { backgroundColor: colors.primary, color: colors.primaryForeground },
                          ]
                        : [styles.blankWord, { color: colors.primary }]
                    }
                  >
                    {revealed ? ` ${currentCard.target_word} ` : ' _____ '}
                  </Text>
                  {sentenceParts[1] ?? ''}
                </Text>

                {!revealed && (
                  <>
                    <View style={styles.helperRow}>
                      <Pressable
                        onPress={() => setHintShown((v) => !v)}
                        style={[
                          styles.helperChip,
                          { backgroundColor: colors.secondary, borderColor: colors.border },
                        ]}
                      >
                        <Text style={[styles.helperChipText, { color: colors.foreground }]}>
                          {hintShown ? 'Hide Hint' : 'Hint'}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => setTransShown((v) => !v)}
                        style={[
                          styles.helperChip,
                          { backgroundColor: colors.secondary, borderColor: colors.border },
                        ]}
                      >
                        <Text style={[styles.helperChipText, { color: colors.foreground }]}>
                          {transShown ? 'Hide English' : 'English'}
                        </Text>
                      </Pressable>
                    </View>

                    {hintShown && (
                      <Text style={[styles.hintLine, { color: colors.muted }]}>
                        Hint:{' '}
                        <Text style={{ color: colors.foreground, fontWeight: '600' }}>
                          {currentCard.hint}
                        </Text>
                      </Text>
                    )}
                    {transShown && (
                      <Text style={[styles.transPreview, { color: colors.muted }]}>
                        {currentCard.translation}
                      </Text>
                    )}

                    {mode === 'type' ? (
                      <View style={styles.typeWrap}>
                        <View style={styles.inputRow}>
                          <TextInput
                            value={typedInput}
                            onChangeText={setTypedInput}
                            placeholder="Type missing Spanish word..."
                            placeholderTextColor={colors.placeholder}
                            autoCapitalize="none"
                            autoCorrect={false}
                            returnKeyType="done"
                            onSubmitEditing={() => handleReveal()}
                            style={[
                              styles.input,
                              {
                                backgroundColor: colors.background,
                                borderColor: colors.border,
                                color: colors.foreground,
                              },
                            ]}
                          />
                          <Pressable
                            onPress={() => handleReveal()}
                            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                          >
                            <Text style={[styles.primaryBtnText, { color: colors.primaryForeground }]}>
                              Check
                            </Text>
                          </Pressable>
                        </View>

                        <View style={styles.accentRow}>
                          {ACCENT_CHARS.map((ch) => (
                            <Pressable
                              key={ch}
                              onPress={() => setTypedInput((prev) => prev + ch)}
                              style={[
                                styles.accentBtn,
                                { backgroundColor: colors.secondary, borderColor: colors.border },
                              ]}
                            >
                              <Text style={[styles.accentText, { color: colors.foreground }]}>
                                {ch}
                              </Text>
                            </Pressable>
                          ))}
                        </View>

                        <Pressable
                          onPress={() => handleReveal('')}
                          style={styles.skipRevealBtn}
                        >
                          <Text style={[styles.skipRevealText, { color: colors.muted }]}>
                            Reveal without typing
                          </Text>
                        </Pressable>
                      </View>
                    ) : (
                      <Pressable
                        onPress={() => handleReveal('')}
                        style={[
                          styles.primaryBtn,
                          { backgroundColor: colors.primary, marginTop: 12, paddingVertical: 14 },
                        ]}
                      >
                        <Text style={[styles.primaryBtnText, { color: colors.primaryForeground }]}>
                          Show Answer
                        </Text>
                      </Pressable>
                    )}
                  </>
                )}

                {/* Answer & FSRS Ratings */}
                {revealed && outcomes && (
                  <View style={[styles.answerSection, { borderTopColor: colors.border }]}>
                    {typedFeedback && (
                      <View
                        style={[
                          styles.feedbackBox,
                          {
                            backgroundColor: colors.secondary,
                            borderColor:
                              typedFeedback.kind === 'exact'
                                ? colors.success
                                : typedFeedback.kind === 'accent'
                                ? colors.warning
                                : colors.error,
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontSize: 13,
                            fontWeight: '600',
                            color:
                              typedFeedback.kind === 'exact'
                                ? colors.success
                                : typedFeedback.kind === 'accent'
                                ? colors.warning
                                : colors.error,
                          }}
                        >
                          {typedFeedback.kind === 'exact'
                            ? `Exact match: "${currentCard.target_word}"`
                            : typedFeedback.kind === 'accent'
                            ? `Watch the accent — you typed "${typedFeedback.input}", target is "${currentCard.target_word}".`
                            : `You typed "${typedFeedback.input}" — correct word is "${currentCard.target_word}".`}
                        </Text>
                      </View>
                    )}

                    <View
                      style={[
                        styles.grammarCard,
                        { backgroundColor: colors.secondary, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.translationText, { color: colors.foreground }]}>
                        {currentCard.translation}
                      </Text>
                      <Text style={[styles.lemmaText, { color: colors.muted }]}>
                        Word:{' '}
                        <Text style={{ color: colors.foreground, fontWeight: '700' }}>
                          {currentCard.target_word}
                        </Text>{' '}
                        · Lemma:{' '}
                        <Text style={{ color: colors.foreground, fontWeight: '700' }}>
                          {currentCard.lemma}
                        </Text>
                      </Text>
                      <Text style={[styles.grammarNote, { color: colors.muted }]}>
                        {currentCard.grammar_note}
                      </Text>
                      <Text style={[styles.fsrsMeta, { color: colors.muted }]}>
                        S: {currentCard.fsrs.stability.toFixed(1)}d · D:{' '}
                        {currentCard.fsrs.difficulty.toFixed(1)} · Reps: {currentCard.fsrs.reps} ·
                        Lapses: {currentCard.fsrs.lapses}
                      </Text>
                    </View>

                    <Text style={[styles.ratePrompt, { color: colors.muted }]}>
                      How well did you know this word?
                    </Text>
                    <View style={styles.ratingGrid}>
                      {[
                        { r: Rating.Again, name: 'Again', color: colors.error },
                        { r: Rating.Hard, name: 'Hard', color: colors.warning },
                        { r: Rating.Good, name: 'Good', color: colors.success },
                        { r: Rating.Easy, name: 'Easy', color: colors.link },
                      ].map((item) => {
                        const isSuggested = suggestedRating === item.r;
                        return (
                          <Pressable
                            key={item.r}
                            onPress={() => handleRate(item.r)}
                            style={[
                              styles.rateBtn,
                              {
                                backgroundColor: colors.background,
                                borderColor: isSuggested ? colors.primary : colors.border,
                                borderWidth: isSuggested ? 2 : 1,
                              },
                            ]}
                          >
                            <Text style={[styles.rateTitle, { color: item.color }]}>
                              {item.name}
                            </Text>
                            <Text style={[styles.rateInterval, { color: colors.muted }]}>
                              {cramMode ? 'Practice' : outcomes[item.r].label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                )}
              </View>
            </View>
          ) : (
            <View
              style={[
                styles.caughtUpCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Ionicons name="checkmark-circle" size={44} color={colors.success} />
              <Text style={[styles.caughtUpTitle, { color: colors.foreground }]}>
                All caught up!
              </Text>
              <Text style={[styles.caughtUpSub, { color: colors.muted }]}>
                {nextUpcomingText}
              </Text>
              <View style={styles.caughtUpActions}>
                <Pressable
                  onPress={reviewNextAhead}
                  style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                >
                  <Text style={[styles.primaryBtnText, { color: colors.primaryForeground }]}>
                    Review Next Card Ahead
                  </Text>
                </Pressable>
                <Pressable
                  onPress={startCramMode}
                  style={[
                    styles.secondaryBtn,
                    { backgroundColor: colors.secondary, borderColor: colors.border },
                  ]}
                >
                  <Text style={[styles.secondaryBtnText, { color: colors.foreground }]}>
                    Practice All 25 (No FSRS Change)
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Lightbox Modal */}
      {currentCard && (
        <Modal
          visible={lightboxOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setLightboxOpen(false)}
        >
          <Pressable style={styles.modalBackdrop} onPress={() => setLightboxOpen(false)}>
            <View style={styles.modalCard}>
              <Image
                source={CARD_IMAGES[currentCard.id]}
                style={styles.modalImage}
                resizeMode="contain"
              />
              <Text style={styles.modalCaption}>
                #{currentCard.rank} ·{' '}
                {revealed
                  ? `${currentCard.full_sentence} — ${currentCard.translation}`
                  : currentCard.cloze_sentence}
              </Text>
            </View>
          </Pressable>
        </Modal>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scrollContent: { padding: 16, paddingBottom: 32, gap: 14 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logo: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  logoText: { fontWeight: '800', fontSize: 14 },
  title: { fontSize: 17, fontWeight: '700' },
  subtitle: { fontSize: 12 },
  topActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipText: { fontSize: 12, fontWeight: '600' },
  statsStrip: { flexDirection: 'row', gap: 6 },
  statBox: { flex: 1, borderRadius: 12, borderWidth: 1, paddingVertical: 8, paddingHorizontal: 8 },
  statLabel: { fontSize: 11 },
  statVal: { fontSize: 16, fontWeight: '700', marginTop: 2 },
  cramBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  cramText: { fontSize: 12, fontWeight: '500' },
  card: { borderRadius: 20, borderWidth: 1, overflow: 'hidden' },
  heroWrap: { width: '100%', aspectRatio: 16 / 9, position: 'relative' },
  heroImage: { width: '100%', height: '100%' },
  heroTopOverlay: {
    position: 'absolute',
    top: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  heroBadgeGroup: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  darkPill: {
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  darkBtn: {
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 9,
    paddingVertical: 6,
    borderRadius: 10,
  },
  darkPillText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
  cardBody: { padding: 18 },
  sentence: { fontSize: 22, fontWeight: '700', textAlign: 'center', lineHeight: 32 },
  blankWord: { fontWeight: '800', letterSpacing: 1 },
  revealedWord: { fontWeight: '800', borderRadius: 6, overflow: 'hidden' },
  helperRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 12 },
  helperChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10, borderWidth: 1 },
  helperChipText: { fontSize: 12, fontWeight: '600' },
  hintLine: { textAlign: 'center', fontSize: 13, marginTop: 10 },
  transPreview: { textAlign: 'center', fontSize: 13, fontStyle: 'italic', marginTop: 6 },
  typeWrap: { marginTop: 14, gap: 10 },
  inputRow: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontSize: 16,
  },
  primaryBtn: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { fontSize: 14, fontWeight: '700' },
  accentRow: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 6 },
  accentBtn: {
    minWidth: 36,
    paddingVertical: 7,
    paddingHorizontal: 9,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
  },
  accentText: { fontSize: 14, fontWeight: '600' },
  skipRevealBtn: { alignItems: 'center', paddingVertical: 4 },
  skipRevealText: { fontSize: 12, textDecorationLine: 'underline' },
  answerSection: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, gap: 12 },
  feedbackBox: { padding: 12, borderRadius: 12, borderWidth: 1 },
  grammarCard: { padding: 14, borderRadius: 14, borderWidth: 1, gap: 5 },
  translationText: { fontSize: 15, fontWeight: '700' },
  lemmaText: { fontSize: 12 },
  grammarNote: { fontSize: 13, lineHeight: 19 },
  fsrsMeta: { fontSize: 11, fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace', marginTop: 2 },
  ratePrompt: { textAlign: 'center', fontSize: 12 },
  ratingGrid: { flexDirection: 'row', gap: 8 },
  rateBtn: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 4,
    alignItems: 'center',
    gap: 3,
  },
  rateTitle: { fontSize: 13, fontWeight: '700' },
  rateInterval: { fontSize: 11, fontWeight: '600' },
  caughtUpCard: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
    gap: 10,
  },
  caughtUpTitle: { fontSize: 20, fontWeight: '700' },
  caughtUpSub: { fontSize: 14, textAlign: 'center' },
  caughtUpActions: { width: '100%', gap: 10, marginTop: 8 },
  secondaryBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  secondaryBtnText: { fontSize: 13, fontWeight: '600' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.86)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: { width: '100%', alignItems: 'center', gap: 12 },
  modalImage: { width: '100%', aspectRatio: 16 / 9, borderRadius: 16 },
  modalCaption: { color: '#FFF', fontSize: 14, textAlign: 'center', fontWeight: '600' },
});
