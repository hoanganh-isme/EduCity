import type { BuildingJob } from './cityWorld.js';
import type { BoardChallenge } from './board.js';
import type { QuestionBlock } from './mathBank.js';

export type UserRole = 'student' | 'teacher' | 'admin';

/** Hồ sơ tài khoản người dùng lưu trên Firestore (collection: `users/{uid}`) */
export interface UserProfile {
  uid: string;
  username: string;
  displayName: string;
  phone: string;
  role: UserRole;
  createdAt?: unknown;
  updatedAt?: unknown;
}

/**
 * Các khu vực học tập trên bản đồ đảo EduCity
 * - lesson: Khu vực bài học (theo chủ đề)
 * - synthesis: Khu Tổng hợp kiến thức
 * - competition: Khu Thi đấu nâng cao
 */
export type QuestionZone = 'lesson' | 'synthesis' | 'competition';

export type LessonTopic = 'Toán học' | 'Khoa học' | 'Môi trường' | 'Tổng hợp';

export type QuestionDifficulty = 'easy' | 'medium' | 'hard';

/** Công trình có thể xây trên các ô đất của đảo */
export interface BuildingCatalogItem {
  type: string;
  name: string;
  icon: string;
  cost: number;
  greenBonus: number;
  scoreBonus: number;
  description: string;
}

/** Công trình đã được học sinh xây trên một ô bản đồ */
export interface BuiltStructure {
  plotId: string;
  buildingType: string;
  name: string;
  level: number;
  builtAt: number;
}

/** Hồ sơ học sinh lưu trên Firestore (collection: `students`) */
export interface StudentProfile {
  id: string;
  name: string;
  className: string;
  /** Số xu hiện có (mỗi câu đúng +10 xu) */
  coins: number;
  /** Số kim cương dùng để nâng cấp nhanh hoặc nhận thưởng Board Game */
  diamonds?: number;
  /** Năng lượng hiện tại (tối đa 10 câu/lượt trải nghiệm; 0 = cần nghỉ ngơi) */
  energy?: number;
  maxEnergy?: number;
  /** Chỉ số môi trường xanh (0 - 100). Nếu < 50 sẽ bị trừ xu bảo trì môi trường */
  greenIndex: number;
  /** Số lượt chơi mini board game xúc xắc */
  diceTurns: number;
  boardPosition?: number;
  boardMultiplier?: 1 | 2;
  boardVersion?: number;
  boardChallenge?: BoardChallenge | null;
  /** Danh sách công trình đã xây trên bản đồ đảo */
  buildings: BuiltStructure[];
  buildingJobs?: BuildingJob[];
  learningScore?: number;
  cityScore?: number;
  lastEnvironmentUpdateAt?: number;
  pollutionCursor?: number;
  litter?: Record<string, number>;
  plantedTrees?: Record<string, number>;
  inventory?: Record<string, number>;
  /** Danh sách ID các khu vực bài học đã hoàn thành (>50%) */
  completedZoneIds?: string[];
  /** Danh sách ID bạn học đã thả tim trong ngày (tối đa 3/ngày) */
  likedStudentIds?: string[];
  heartDay?: string;
  /** Điểm thi đua tổng hợp dùng để xếp hạng */
  competitionScore: number;
  createdAt: number;
  updatedAt: number;
}

/** Dữ liệu câu hỏi lưu trên Firestore (collection: `questions`) */
export interface Question {
  id: string;
  zone: QuestionZone;
  zoneId?: string;
  lessonTopic?: LessonTopic;
  difficulty: QuestionDifficulty;
  prompt: string;
  options: string[];
  correctIndex: number;
  curriculumVersion?: string;
  status?: 'active' | 'needsReview' | 'inactive';
  active?: boolean;
  blocks?: QuestionBlock[];
  sourceSha256?: string;
  explanation?: string;
  lessonId?: string;
  hintLevel1?: string;
  hintLevel2?: string;
  createdBy: 'system' | 'teacher' | 'admin';
  createdAt: number;
}

/** Payload tạo câu hỏi mới từ giáo viên/admin */
export interface CreateQuestionInput {
  zone: QuestionZone;
  zoneId?: string;
  lessonTopic?: LessonTopic;
  difficulty: QuestionDifficulty;
  prompt: string;
  options: string[];
  correctIndex: number;
  status?: Question['status'];
  curriculumVersion?: string;
  blocks?: QuestionBlock[];
  sourceSha256?: string;
  explanation?: string;
  hintLevel1?: string;
  hintLevel2?: string;
  createdBy?: 'teacher' | 'admin';
}

/** Dữ liệu rút gọn hiển thị trên Bảng xếp hạng */
export interface LeaderboardEntry {
  id: string;
  name: string;
  className: string;
  competitionScore: number;
  greenIndex: number;
  buildingCount: number;
}

export type VisitCity = Pick<StudentProfile,
  'id' | 'name' | 'className' | 'buildings' | 'competitionScore' | 'greenIndex' | 'completedZoneIds' | 'litter' | 'plantedTrees'>;

/** Kết quả sau khi hoàn thành 1 lượt làm bài (tối đa 10 câu) */
export interface QuizOutcome {
  totalQuestions: number;
  correctCount: number;
  coinsEarned: number;
  environmentPenaltyCoins: number;
  diceTurnsEarned: number;
  greenDelta: number;
  scoreEarned: number;
}

/** Chi tiết từng câu trả lời trong một lượt làm bài */
export interface QuizAnswerDetail {
  questionId: string;
  prompt: string;
  options: string[];
  blocks?: QuestionBlock[];
  selectedIndex: number | null;
  correctIndex: number;
  isCorrect: boolean;
  status?: 'answered' | 'skipped' | 'unanswered';
  firstSelectedIndex?: number | null;
  firstAnswerCorrect?: boolean | null;
  finalSelectedIndex?: number | null;
  finalAnswerCorrect?: boolean;
  answerAttempts?: { selectedIndex: number; correct: boolean; at: number }[];
  freeHintUsed?: boolean;
  paidHintUsed?: boolean;
  hintCost?: number;
  timeSpentSeconds?: number;
  explanation?: string;
}

/** Lịch sử 1 lượt làm bài của học sinh để giáo viên thống kê và kiểm tra */
export interface QuizAttempt {
  curriculumVersion?: string;
  /** Optional lesson reference when the attempt belongs to a specific lesson */
  lessonId?: string;
  /** IDs of questions presented in this attempt, if recorded. */
  completedQuestionIds?: string[];

  id: string;
  studentId: string;
  studentName: string;
  className: string;
  zoneId: string;
  zoneTitle: string;
  zone: QuestionZone;
  topic?: LessonTopic;
  totalQuestions: number;
  correctCount: number;
  coinsEarned: number;
  scoreEarned: number;
  diceTurnsEarned: number;
  answers: QuizAnswerDetail[];
  completedAt: number;
  startedAt?: number;
  deadlineAt?: number;
  durationSeconds?: number;
  completionReason?: 'submitted' | 'timeout';
  questionSource?: 'firebase' | 'builtin';
  examId?: string;
  schemaVersion?: number;
  status?: 'completed';
  isTeacherPreview?: boolean;
}
