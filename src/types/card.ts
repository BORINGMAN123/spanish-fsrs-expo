export enum CardState {
  New = 0,
  Learning = 1,
  Review = 2,
  Relearning = 3,
}

export enum Rating {
  Again = 1,
  Hard = 2,
  Good = 3,
  Easy = 4,
}

export type PartOfSpeech =
  | 'preposition'
  | 'determiner'
  | 'conjunction'
  | 'pronoun'
  | 'adverb'
  | 'verb';

export interface FSRSState {
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  reps: number;
  lapses: number;
  state: CardState;
  last_review: string | null;
}

export interface Flashcard {
  id: string;
  rank: number;
  target_word: string;
  lemma: string;
  cloze_sentence: string;
  full_sentence: string;
  translation: string;
  hint: string;
  pos: PartOfSpeech;
  grammar_note: string;
  fsrs: FSRSState;
}

export interface SchedulingOutcome {
  card: FSRSState;
  intervalMs: number;
  label: string;
}

export type SchedulingMap = Record<Rating, SchedulingOutcome>;

export type ReviewLog = Record<Rating, number>;

export type StudyMode = 'type' | 'flip';

export interface HistoryEntry {
  cardId: string;
  prevFsrs: FSRSState;
  rating: Rating;
}
