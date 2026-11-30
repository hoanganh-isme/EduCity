export type QuestionZone = 'lesson' | 'synthesis' | 'competition';
export type LessonTopic = 'Toán học' | 'Khoa học' | 'Môi trường' | 'Tổng hợp';
export type QuestionDifficulty = 'easy' | 'medium' | 'hard';

export interface BuiltStructureDoc {
  plotId: string;
  buildingType: string;
  name: string;
  level: number;
  builtAt: number;
}

export interface StudentDoc {
  id: string;
  name: string;
  className: string;
  coins: number;
  energy: number;
  maxEnergy: number;
  greenIndex: number;
  diceTurns: number;
  buildings: BuiltStructureDoc[];
  competitionScore: number;
  createdAt: number;
  updatedAt: number;
}

export interface QuestionDoc {
  id: string;
  zone: QuestionZone;
  lessonTopic?: LessonTopic;
  difficulty: QuestionDifficulty;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation?: string;
  createdBy: 'system' | 'teacher' | 'admin';
  createdAt: number;
}
