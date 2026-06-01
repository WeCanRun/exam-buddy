export interface Question {
  id: string;
  examId: string;
  paperId: string;
  question: string;
  options: QuestionOption[];
  answer: string[];
  answerText?: string;
  source: string;
  type: 'single' | 'multiple';
}

export interface QuestionOption {
  key: string;
  text: string;
}

export interface Exam {
  examId: string;
  name: string;
  title: string;
  subtitle: string;
  version: string;
  sections: Array<{
    id: string;
    name: string;
  }>;
}

export interface Paper {
  id: string;
  name: string;
  source: string;
  section: 'special' | 'mock';
  total: number;
  single: number;
  multiple: number;
  answered: number;
  correct: number;
  wrong: number;
  status: 'not_started' | 'in_progress' | 'completed';
}

export interface User {
  id: string;
  phone: string;
  nickname?: string;
  role?: string;
  createdAt?: number;
}

export interface Device {
  id: string;
  user_id: string;
  device_id: string;
  device_type: string;
  device_name: string;
  token: string;
  last_active: number;
  created_at: number;
}

export interface Progress {
  questionId: string;
  selected: string[];
  correct: boolean;
  answered: boolean;
  answeredAt: number;
}

export interface WrongItem {
  id: string;
  examId: string;
  paperId: string;
  source: string;
  question: string;
  options: QuestionOption[];
  answer: string[];
  answerText?: string;
  type: string;
  userAnswer: string[];
  addedAt: number;
}

export interface History {
  id: string;
  examId: string;
  paperId: string;
  paperName: string;
  total: number;
  correct: number;
  wrong: number;
  unanswered: number;
  score: number;
  scoredAt: number;
  detail?: Record<string, { selected: string[]; correct: boolean }> | null;
}

export interface ApiResponse<T = unknown> {
  success?: boolean;
  error?: string;
  message?: string;
  data?: T;
}

export interface LoginResponse {
  token: string;
  kicked?: boolean;
  user: User;
}

export interface AuthPayload {
  userId: string;
  device: Device;
  token: string;
}
