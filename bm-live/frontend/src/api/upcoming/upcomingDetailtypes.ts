// これからの試合の詳細（GET /v1/api/upcoming-detail）の型
import type { MatchVenue } from "../match/matchtypes";

/** 対戦成績の勝敗・得失点（ホームチーム視点） */
export type HeadToHeadRecord = {
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
};

/** 対戦成績の 1 試合 */
export type HeadToHeadMatch = {
  season: string;
  country: string;
  league: string;
  roundNo: number | null;
  dataCategory: string | null;
  /** 日本時間 "yyyy-MM-dd HH:mm:ss" */
  matchTime: string | null;
  /** team（ホームチーム）がホームなら H */
  ha: "H" | "A";
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number | null;
  awayScore: number | null;
  /** team（この試合のホームチーム）の結果 */
  result: "W" | "D" | "L";
  pk: boolean;
  pkGoalsFor: number | null;
  pkGoalsAgainst: number | null;
  goalsFor1st: number | null;
  goalsAgainst1st: number | null;
  firstGoal: "T" | "O" | "N" | "U";
};

/** 対戦成績（GET /v1/api/head-to-head と同じ形。team = この試合のホームチーム） */
export type HeadToHeadResponse = {
  team: string;
  opponent: string;
  total: HeadToHeadRecord;
  home: HeadToHeadRecord;
  away: HeadToHeadRecord;
  pkWins: number;
  pkLosses: number;
  cleanSheets: number;
  failedToScore: number;
  bothScored: number;
  scoredFirst: number;
  concededFirst: number;
  seasons: number;
  firstMatchTime: string | null;
  lastMatchTime: string | null;
  matches: HeadToHeadMatch[];
};

/** 順位表の 1 行 */
export type StandingRow = {
  rank: number;
  siteRank: number | null;
  team: string;
  games: number;
  win: number;
  draw: number;
  lose: number;
  points: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  /** 直近 5 試合（左が新しい） */
  form: string[];
  /** この試合のホーム H / アウェー A */
  side: "H" | "A" | null;
};

/** ゴール数などの統計（全試合 / ホーム時 / アウェー時） */
export type GoalStats = {
  scope: "ALL" | "HOME" | "AWAY";
  games: number;
  win: number;
  draw: number;
  lose: number;
  points: number;
  goalsFor: number;
  goalsAgainst: number;
  avgGoalsFor: number | null;
  avgGoalsAgainst: number | null;
  halfKnownGames: number;
  goalsFor1st: number;
  goalsFor2nd: number;
  goalsAgainst1st: number;
  goalsAgainst2nd: number;
  cleanSheets: number;
  failedToScore: number;
  bothScored: number;
  over15: number;
  over25: number;
  over35: number;
  scoredFirst: number;
  concededFirst: number;
  form: string[];
};

export type TeamGoalStats = {
  team: string;
  season: string | null;
  country: string | null;
  league: string | null;
  /** 試合のリーグと別のリーグで集計した（カップ戦など） */
  otherLeague: boolean;
  /** 統計がまだ無いので、終了済の試合から集計した */
  fromFinished?: boolean;
  all: GoalStats;
  home: GoalStats;
  away: GoalStats;
};

export type UpcomingDetailResponse = {
  country: string | null;
  league: string | null;
  leagueLabel: string | null;
  home: string;
  away: string;
  venue: MatchVenue | null;
  headToHead: HeadToHeadResponse;
  standingSeason: string | null;
  standings: StandingRow[];
  /** 順位表の元（STATS = 統計 / STATIC = 終了済の試合から計算） */
  standingSource?: "STATS" | "STATIC" | null;
  homeStats: TeamGoalStats;
  awayStats: TeamGoalStats;
};

/** 試合予定の詳細のチームのアイコン（GET /v1/api/upcoming-detail/badges。2026-11-27 追加） */
export type BadgeTone = "GOOD" | "BAD" | "INFO";

export type TeamBadge = {
  code: string;
  label: string;
  tone: BadgeTone;
  /** 流れ・前節・今季・リーグ順位・スタイル */
  category: string;
  /** 根拠 */
  detail: string;
};

export type UpcomingBadgeResponse = {
  season: string | null;
  round: number | null;
  home: string;
  away: string;
  homeBadges: TeamBadge[];
  awayBadges: TeamBadge[];
  /** この試合のアイコン（ダービーマッチ・首位攻防・今季の対戦 など。2026-12-04 追加。古い API では無い） */
  matchBadges?: TeamBadge[];
  /** 出さなかった理由など */
  notes: string[];
};

// ===== 試合直前のスタメン・控え・欠場者（GET /v1/api/upcoming-detail/lineup。2026-12-04 追加） =====
export type LineupStatus = "CONFIRMED" | "PREDICTED" | "NONE";

export type LineupPlayer = {
  number: string | null;
  name: string;
  nationality: string | null;
  gk: boolean;
  captain: boolean;
  row: number | null;
  col: number | null;
  /** 最近の試合のスタメン回数・得点（B016 で取れた試合から） */
  recentStarts: number;
  recentGoals: number;
  /** エース復帰 */
  aceReturn: boolean;
  // ---- 試合中（2026-12-06 追加） ----
  /** 出場した（スタメン・途中出場） / 今ピッチにいる */
  played: boolean;
  onPitch: boolean;
  /** 途中出場の分・代わった選手 / 途中交代の分・入った選手 */
  subInMinute: string | null;
  subInFor: string | null;
  subOutMinute: string | null;
  subOutBy: string | null;
  goals: number;
  ownGoals: number;
  yellow: number;
  red: number;
};

/** 交代 1 回（試合中。2026-12-06 追加） */
export type LineupSubstitution = {
  side: "HOME" | "AWAY" | string;
  minute: string | null;
  playerIn: string | null;
  playerOut: string | null;
};

export type LineupMissing = {
  name: string;
  nationality: string | null;
  reason: string | null;
  /** INJURY（負傷）/ SUSPENSION（出場停止）/ DOUBTFUL（出場が微妙）/ OTHER */
  type: "INJURY" | "SUSPENSION" | "DOUBTFUL" | "OTHER";
  keyPlayer: boolean;
  recentStarts: number;
  recentGoals: number;
};

export type TeamLineup = {
  team: string;
  formation: string | null;
  coach: string | null;
  starters: LineupPlayer[];
  bench: LineupPlayer[];
  missing: LineupMissing[];
  badges: TeamBadge[];
  historyMatches: number;
};

export type PreMatchLineupResponse = {
  found: boolean;
  mid: string | null;
  status: LineupStatus | null;
  fetchedAt: string | null;
  home: TeamLineup;
  away: TeamLineup;
  notes: string[];
  /** キックオフ後に取ったか・ページの試合の状態・終わったか・交代の履歴（2026-12-06 追加） */
  live: boolean;
  matchStatus: string | null;
  finished: boolean;
  substitutions: LineupSubstitution[];
};

/** 試合予定の詳細の追加の統計（GET /v1/api/upcoming-detail/extra-stats。2026-12-13 追加・同日 順位とアイコンを追加）
 *  〜Rank はリーグ・シーズンの中の順位（1試合平均で比べる。比べられなければ null） */
export type SegmentStats = {
  order: number;
  segment: string;
  goalsFor: number;
  goalsAgainst: number;
  yellow: number;
  goalsForRank: number | null;
  goalsAgainstRank: number | null;
  yellowRank: number | null;
};

export type RedCardStats = {
  games: number;
  win: number;
  draw: number;
  lose: number;
  goalsFor: number;
  goalsAgainst: number;
  /** 退場が出た時間帯が分かった試合 */
  timedGames: number;
  /** 退場が出た時間帯より後の得点・失点 */
  afterFor: number;
  afterAgainst: number;
  /** 勝ち点（1試合平均）のリーグ順位（同じ状況の試合があるチームの中） */
  rank: number | null;
  rankOf: number;
};

export type RecordRow = {
  band: string;
  label: string;
  games: number;
  win: number;
  draw: number;
  lose: number;
  goalsFor: number;
  goalsAgainst: number;
  rank: number | null;
  rankOf: number;
};

/** スタッツ 1 行（1試合平均。自チーム: 多い順 / 相手: 少ない順の順位） */
export type StatLine = {
  key: string;
  label: string;
  unit: string;
  games: number;
  forValue: number | null;
  againstValue: number | null;
  forRank: number | null;
  againstRank: number | null;
};

export type TeamExtraStats = {
  team: string;
  /** 元データ（STATS = 統計CSVから作った統計 / FINISHED = 終了済の試合から作った） */
  source?: "STATS" | "FINISHED" | null;
  season: string | null;
  country: string | null;
  league: string | null;
  otherLeague: boolean;
  leagueTeams: number;
  games: number;
  ppg: number | null;
  ppgRank: number | null;
  segmentGames: number;
  segments: SegmentStats[];
  firstHalfFor: number;
  firstHalfAgainst: number;
  secondHalfFor: number;
  secondHalfAgainst: number;
  firstHalfForRank: number | null;
  firstHalfAgainstRank: number | null;
  secondHalfForRank: number | null;
  secondHalfAgainstRank: number | null;
  yellow: number;
  oppYellow: number;
  yellowRank: number | null;
  oppYellowRank: number | null;
  ownRed: RedCardStats | null;
  oppRed: RedCardStats | null;
  distance: RecordRow[];
  noLocation: boolean;
  weather: RecordRow[];
  /** スタッツ（支配率・期待値・シュートなど） */
  statLines: StatLine[];
  /** 試合の流れ（先制した・された、前半リード・同点・ビハインドの試合の成績） */
  flow: RecordRow[];
  flowGames: number;
  comebackWins: number;
  leadsLost: number;
  comebackWinsRank: number | null;
  leadsLostRank: number | null;
  /** この統計から作ったアイコン（上り調子・終盤に強い など） */
  badges: TeamBadge[];
};

export type ExtraStatsResponse = {
  home: TeamExtraStats;
  away: TeamExtraStats;
  travelKm: number | null;
  travelBand: string | null;
};
