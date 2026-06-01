import axios from 'axios';
import type { ApiResponse, Exam, History, LoginResponse, Paper, Progress, Question, WrongItem } from '../types';

const API_BASE = '';
const DEFAULT_EXAM_ID = 'llm-acp';

function getDeviceId(): string {
  if (typeof localStorage === 'undefined') return '';

  let deviceId = localStorage.getItem('device_id');
  if (!deviceId) {
    deviceId = 'device_' + crypto.randomUUID();
    localStorage.setItem('device_id', deviceId);
  }
  return deviceId;
}

export function getAuthToken(): string | null {
  if (typeof localStorage === 'undefined') return null;
  return localStorage.getItem('auth_token');
}

export function setAuthToken(token: string | null): void {
  if (typeof localStorage === 'undefined') return;
  if (token) {
    localStorage.setItem('auth_token', token);
  } else {
    localStorage.removeItem('auth_token');
  }
}

const apiClient = axios.create({
  baseURL: API_BASE,
  headers: {
    'Content-Type': 'application/json',
    'x-device-id': getDeviceId()
  }
});

apiClient.interceptors.request.use((config) => {
  const token = getAuthToken();
  if (token) {
    config.headers.Authorization = 'Bearer ' + token;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Don't redirect on login/register — let the calling code handle the error
      const isAuthRequest = error.config?.url?.includes('/api/auth/');
      if (!isAuthRequest) {
        setAuthToken(null);
        if (window.location.pathname !== '/login') {
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

function unwrap<T>(response: { data: ApiResponse<T> }): T {
  if (!response.data.success) {
    throw new Error(response.data.error || response.data.message || '请求失败');
  }

  return response.data.data as T;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<ApiResponse>(error)) {
    return error.response?.data?.error || error.response?.data?.message || error.message || fallback;
  }

  return error instanceof Error ? error.message : fallback;
}

export const authApi = {
  async register(phone: string, password: string): Promise<LoginResponse> {
    try {
      const result = unwrap<LoginResponse>(await apiClient.post('/api/auth/register', { phone, password }));
      setAuthToken(result.token);
      return result;
    } catch (error) {
      throw new Error(getErrorMessage(error, '注册失败，请重试'));
    }
  },

  async login(phone: string, password: string): Promise<LoginResponse> {
    try {
      const result = unwrap<LoginResponse>(await apiClient.post('/api/auth/login', { phone, password }));
      setAuthToken(result.token);
      return result;
    } catch (error) {
      throw new Error(getErrorMessage(error, '登录失败，请重试'));
    }
  },

  async logout(): Promise<void> {
    try {
      await apiClient.post('/api/auth/logout');
    } finally {
      setAuthToken(null);
    }
  },

  async me(): Promise<LoginResponse['user']> {
    const result = unwrap<{ user: LoginResponse['user'] }>(await apiClient.get('/api/auth/me'));
    return result.user;
  }
};

export const examsApi = {
  async getAll(): Promise<Exam[]> {
    return unwrap<Exam[]>(await apiClient.get('/api/exams'));
  },

  async getPapers(examId = DEFAULT_EXAM_ID): Promise<Paper[]> {
    return unwrap<Paper[]>(await apiClient.get(`/api/exams/${encodeURIComponent(examId)}/papers`));
  }
};

export const questionsApi = {
  async getAll(examId = DEFAULT_EXAM_ID): Promise<Question[]> {
    return unwrap<Question[]>(await apiClient.get(`/api/exams/${encodeURIComponent(examId)}/questions`));
  },

  async getByPaper(examId: string, paperId: string): Promise<Question[]> {
    return unwrap<Question[]>(await apiClient.get(`/api/exams/${encodeURIComponent(examId)}/questions`, {
      params: { paperId }
    }));
  }
};

export const progressApi = {
  async get(examId: string, paperId: string): Promise<Record<string, Progress>> {
    return unwrap<Record<string, Progress>>(await apiClient.get('/api/progress', {
      params: { examId, paperId }
    }));
  },

  async answer(examId: string, paperId: string, questionId: string, selected: string[]): Promise<{
    questionId: string;
    selected: string[];
    correct: boolean;
    answer: string[];
    answerText?: string;
  }> {
    return unwrap(await apiClient.post('/api/progress/answer', { examId, paperId, questionId, selected }));
  },

  async save(paperName: string, questionId: string, selected: string[], correct: boolean): Promise<void> {
    try {
      const key = `progress_${paperName}`;
      const existing = JSON.parse(localStorage.getItem(key) || '{}');
      existing[questionId] = { selected, correct, answered: true, answeredAt: Math.floor(Date.now() / 1000) };
      localStorage.setItem(key, JSON.stringify(existing));
    } catch {
      // Silently fail for localStorage save
    }
  },

  async finishPaper(examId: string, paperId: string): Promise<History> {
    return unwrap<History>(await apiClient.post('/api/progress/finish-paper', { examId, paperId }));
  }
};

export const wrongApi = {
  async getAll(examId = DEFAULT_EXAM_ID): Promise<WrongItem[]> {
    return unwrap<WrongItem[]>(await apiClient.get('/api/wrong', {
      params: { examId }
    }));
  },

  async remove(examId: string, paperId: string, questionId: string): Promise<void> {
    unwrap(await apiClient.post('/api/wrong/remove', { examId, paperId, questionId }));
  }
};

export const historyApi = {
  async getAll(): Promise<History[]> {
    return unwrap<History[]>(await apiClient.get('/api/history'));
  }
};

export interface AdminUser {
  id: string;
  phone: string;
  nickname: string;
  role: string;
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export const adminApi = {
  async listUsers(): Promise<AdminUser[]> {
    return unwrap<AdminUser[]>(await apiClient.get('/api/admin/users'));
  },

  async createUser(phone: string, password: string, nickname?: string): Promise<{ phone: string; created: boolean }> {
    return unwrap(await apiClient.post('/api/admin/users', { phone, password, nickname }));
  },

  async toggleUser(phone: string): Promise<{ phone: string; active: boolean }> {
    return unwrap(await apiClient.post('/api/admin/users/toggle', { phone }));
  },

  async resetPassword(phone: string, password: string): Promise<{ phone: string }> {
    return unwrap(await apiClient.post('/api/admin/users/reset-password', { phone, password }));
  }
};
