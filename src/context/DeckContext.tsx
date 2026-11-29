import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createInitialCards } from '../data/cards';
import { FSRSScheduler } from '../lib/fsrs';
import {
  CardState,
  Flashcard,
  HistoryEntry,
  Rating,
  ReviewLog,
  SchedulingMap,
  StudyMode,
} from '../types/card';

const STORAGE_KEY = 'spanish_fsrs_expo_v1';

interface PersistedState {
  cards: Flashcard[];
  retention: number;
  mode: StudyMode;
  autoSpeak: boolean;
  blurPic: boolean;
  reviewLog: ReviewLog;
}

interface DeckContextValue {
  loaded: boolean;
  cards: Flashcard[];
  dueCards: Flashcard[];
  currentCard: Flashcard | null;
  retention: number;
  mode: StudyMode;
  autoSpeak: boolean;
  blurPic: boolean;
  cramMode: boolean;
  cramRemaining: number;
  sessionReviewed: number;
  reviewLog: ReviewLog;
  canUndo: boolean;
  getOutcomes: (card: Flashcard) => SchedulingMap;
  rateCard: (cardId: string, rating: Rating) => void;
  undoLast: () => void;
  pinCardForStudy: (cardId: string) => void;
  reviewNextAhead: () => void;
  startCramMode: () => void;
  exitCramMode: () => void;
  setRetention: (val: number) => void;
  toggleMode: () => void;
  toggleAutoSpeak: () => void;
  toggleBlurPic: () => void;
  importCardsJson: (raw: string) => { ok: boolean; message: string };
  resetProgress: () => void;
}

const DeckContext = createContext<DeckContextValue | null>(null);

const EMPTY_LOG: ReviewLog = {
  [Rating.Again]: 0,
  [Rating.Hard]: 0,
  [Rating.Good]: 0,
  [Rating.Easy]: 0,
};

function sortDueCards(cards: Flashcard[], nowMs: number): Flashcard[] {
  const prio = (s: CardState) => (s === CardState.Learning || s === CardState.Relearning ? 0 : s === CardState.Review ? 1 : 2);
  return cards
    .filter((c) => new Date(c.fsrs.due).getTime() <= nowMs)
    .sort((a, b) => {
      const pd = prio(a.fsrs.state) - prio(b.fsrs.state);
      if (pd !== 0) return pd;
      const dd = new Date(a.fsrs.due).getTime() - new Date(b.fsrs.due).getTime();
      if (dd !== 0) return dd;
      return a.rank - b.rank;
    });
}

export const DeckProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loaded, setLoaded] = useState(false);
  const [cards, setCards] = useState<Flashcard[]>(() => createInitialCards());
  const [retention, setRetentionState] = useState(0.9);
  const [mode, setMode] = useState<StudyMode>('type');
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [blurPic, setBlurPic] = useState(false);
  const [reviewLog, setReviewLog] = useState<ReviewLog>(EMPTY_LOG);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [sessionReviewed, setSessionReviewed] = useState(0);
  const [pinnedCardId, setPinnedCardId] = useState<string | null>(null);
  const [cramMode, setCramMode] = useState(false);
  const [cramQueue, setCramQueue] = useState<string[]>([]);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed: Partial<PersistedState> = JSON.parse(raw);
          if (Array.isArray(parsed.cards) && parsed.cards.length > 0) {
            setCards(parsed.cards);
            if (typeof parsed.retention === 'number') setRetentionState(parsed.retention);
            if (parsed.mode === 'type' || parsed.mode === 'flip') setMode(parsed.mode);
            if (typeof parsed.autoSpeak === 'boolean') setAutoSpeak(parsed.autoSpeak);
            if (typeof parsed.blurPic === 'boolean') setBlurPic(parsed.blurPic);
            if (parsed.reviewLog) setReviewLog(parsed.reviewLog);
          }
        }
      } catch {
        // Fallback to default dataset
      } finally {
        setLoaded(true);
      }
    })();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    const payload: PersistedState = {
      cards,
      retention,
      mode,
      autoSpeak,
      blurPic,
      reviewLog,
    };
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(payload)).catch(() => {});
  }, [loaded, cards, retention, mode, autoSpeak, blurPic, reviewLog]);

  // Refresh due queue every 30s so 1m/5m learning cards reappear automatically
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 30000);
    return () => clearInterval(id);
  }, []);

  const scheduler = useMemo(() => new FSRSScheduler(retention), [retention]);

  const dueCards = useMemo(() => {
    void tick;
    return sortDueCards(cards, Date.now());
  }, [cards, tick]);

  const currentCard = useMemo(() => {
    if (pinnedCardId) {
      const pinned = cards.find((c) => c.id === pinnedCardId);
      if (pinned) return pinned;
    }
    if (cramMode) {
      if (cramQueue.length === 0) return null;
      return cards.find((c) => c.id === cramQueue[0]) || null;
    }
    return dueCards[0] || null;
  }, [cards, dueCards, pinnedCardId, cramMode, cramQueue]);

  const getOutcomes = useCallback(
    (card: Flashcard) => scheduler.repeat(card.fsrs, new Date()),
    [scheduler]
  );

  const rateCard = useCallback(
    (cardId: string, rating: Rating) => {
      if (cramMode) {
        setSessionReviewed((s) => s + 1);
        setPinnedCardId(null);
        setCramQueue((prev) => {
          const rest = prev.slice(1);
          if (rating === Rating.Again) rest.push(cardId);
          return rest.length > 0 ? rest : cards.map((c) => c.id);
        });
        return;
      }

      setCards((prev) => {
        const target = prev.find((c) => c.id === cardId);
        if (!target) return prev;
        const outcomes = scheduler.repeat(target.fsrs, new Date());
        setHistory((h) => [
          ...h.slice(-29),
          { cardId, prevFsrs: { ...target.fsrs }, rating },
        ]);
        return prev.map((c) => (c.id === cardId ? { ...c, fsrs: outcomes[rating].card } : c));
      });
      setReviewLog((prev) => ({ ...prev, [rating]: (prev[rating] || 0) + 1 }));
      setSessionReviewed((s) => s + 1);
      setPinnedCardId(null);
      setTick((t) => t + 1);
    },
    [cramMode, cards, scheduler]
  );

  const undoLast = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setCards((cs) =>
        cs.map((c) => (c.id === last.cardId ? { ...c, fsrs: last.prevFsrs } : c))
      );
      setReviewLog((log) => ({
        ...log,
        [last.rating]: Math.max(0, (log[last.rating] || 1) - 1),
      }));
      setSessionReviewed((s) => Math.max(0, s - 1));
      setPinnedCardId(last.cardId);
      setTick((t) => t + 1);
      return prev.slice(0, -1);
    });
  }, []);

  const pinCardForStudy = useCallback((cardId: string) => {
    setCramMode(false);
    setPinnedCardId(cardId);
  }, []);

  const reviewNextAhead = useCallback(() => {
    const next = [...cards].sort(
      (a, b) => new Date(a.fsrs.due).getTime() - new Date(b.fsrs.due).getTime()
    )[0];
    if (next) setPinnedCardId(next.id);
  }, [cards]);

  const startCramMode = useCallback(() => {
    setPinnedCardId(null);
    setCramMode(true);
    setCramQueue(cards.map((c) => c.id));
  }, [cards]);

  const exitCramMode = useCallback(() => {
    setCramMode(false);
    setCramQueue([]);
    setTick((t) => t + 1);
  }, []);

  const setRetention = useCallback((val: number) => {
    setRetentionState(Math.round(Math.min(0.97, Math.max(0.8, val)) * 100) / 100);
  }, []);

  const toggleMode = useCallback(() => setMode((m) => (m === 'type' ? 'flip' : 'type')), []);
  const toggleAutoSpeak = useCallback(() => setAutoSpeak((v) => !v), []);
  const toggleBlurPic = useCallback(() => setBlurPic((v) => !v), []);

  const importCardsJson = useCallback((raw: string) => {
    try {
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || parsed.length === 0 || !parsed[0]?.id || !parsed[0]?.fsrs) {
        return { ok: false, message: 'Expected a JSON array of cards with id and fsrs fields.' };
      }
      setCards(parsed);
      setHistory([]);
      setPinnedCardId(null);
      setTick((t) => t + 1);
      return { ok: true, message: `Imported ${parsed.length} cards.` };
    } catch (err) {
      return { ok: false, message: err instanceof Error ? err.message : 'Invalid JSON' };
    }
  }, []);

  const resetProgress = useCallback(() => {
    setCards(createInitialCards());
    setHistory([]);
    setReviewLog(EMPTY_LOG);
    setSessionReviewed(0);
    setCramMode(false);
    setCramQueue([]);
    setPinnedCardId(null);
    setTick((t) => t + 1);
  }, []);

  return (
    <DeckContext.Provider
      value={{
        loaded,
        cards,
        dueCards,
        currentCard,
        retention,
        mode,
        autoSpeak,
        blurPic,
        cramMode,
        cramRemaining: cramQueue.length,
        sessionReviewed,
        reviewLog,
        canUndo: history.length > 0,
        getOutcomes,
        rateCard,
        undoLast,
        pinCardForStudy,
        reviewNextAhead,
        startCramMode,
        exitCramMode,
        setRetention,
        toggleMode,
        toggleAutoSpeak,
        toggleBlurPic,
        importCardsJson,
        resetProgress,
      }}
    >
      {children}
    </DeckContext.Provider>
  );
};

export function useDeck(): DeckContextValue {
  const ctx = useContext(DeckContext);
  if (!ctx) throw new Error('useDeck must be used inside DeckProvider');
  return ctx;
}
