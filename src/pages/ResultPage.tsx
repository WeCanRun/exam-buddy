import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { historyApi, progressApi, questionsApi } from '../services/api';
import type { History, Progress, Question } from '../types';

interface ResultState {
  history: History;
  questions: Question[];
  progressMap: Record<string, Progress>;
}

function displayPaperName(paperId: string) {
  return paperId.startsWith('专项训练_') ? paperId.replace('专项训练_', '') : paperId;
}

function getScoreLevel(score: number): { label: string; color: string; emoji: string } {
  if (score >= 90) return { label: '优秀', color: 'var(--success)', emoji: '🎉' };
  if (score >= 75) return { label: '良好', color: 'var(--primary)', emoji: '👍' };
  if (score >= 60) return { label: '及格', color: 'var(--warning)', emoji: '💪' };
  return { label: '需努力', color: 'var(--danger)', emoji: '📚' };
}

const ResultPage: React.FC = () => {
  const { paperName: paperId = '' } = useParams<{ paperName: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const state = location.state as ResultState | null;

  const [history, setHistory] = useState<History | null>(state?.history || null);
  const [questions, setQuestions] = useState<Question[]>(state?.questions || []);
  const [progressMap, setProgressMap] = useState<Record<string, Progress>>(state?.progressMap || {});
  const [loading, setLoading] = useState(!state?.history);

  const DEFAULT_EXAM_ID = 'llm-acp';

  useEffect(() => {
    // If we have full data from quiz flow, just use it
    if (state?.history && state?.questions?.length) return;

    // Fetch history and questions from API
    async function fetchData() {
      setLoading(true);
      try {
        const [histories, paperQuestions, progress] = await Promise.all([
          historyApi.getAll(),
          questionsApi.getByPaper(DEFAULT_EXAM_ID, paperId),
          progressApi.get(DEFAULT_EXAM_ID, paperId)
        ]);
        const match = histories.find(
          (h) => h.paperId === paperId || h.paperName === paperId
        );
        if (match) setHistory(match);
        if (paperQuestions.length > 0) {
          const sorted = [...paperQuestions].sort((a, b) => Number(a.id) - Number(b.id));
          setQuestions(sorted);
          // Use API progress first, fall back to history.detail
          const hasApiProgress = Object.keys(progress).length > 0;
          if (hasApiProgress) {
            setProgressMap(progress);
          } else if (match?.detail) {
            setProgressMap(match.detail as Record<string, Progress>);
          }
        }
      } catch {
        // stay on loading state
      } finally {
        setLoading(false);
      }
    }

    void fetchData();
  }, [paperId, state]);

  if (loading) {
    return <div className="app-shell"><div className="loading-card">加载结果中...</div></div>;
  }

  if (!history) {
    return (
      <div className="app-shell">
        <div className="loading-card">
          <p>暂无结果数据</p>
          <button type="button" className="pill primary" onClick={() => navigate('/')} style={{ marginTop: 16 }}>
            返回首页
          </button>
        </div>
      </div>
    );
  }

  const level = getScoreLevel(history.score);
  const answered = history.correct + history.wrong;

  // Compute per-question status for the grid
  const questionResults = questions.map((q, index) => {
    const progress = progressMap[q.id];
    return {
      index: index + 1,
      questionId: q.id,
      answered: !!progress,
      correct: progress?.correct ?? false,
      type: q.type
    };
  });

  return (
    <div className="app-shell">
      <div className="result-wrap">
        <header className="result-hero">
          <button type="button" className="quiz-back" onClick={() => navigate('/')}>
            ← 返回首页
          </button>
          <h1>{displayPaperName(paperId)}</h1>
          <span className="result-badge">{level.emoji} 刷题完成</span>
        </header>

        {/* Score ring */}
        <div className="result-score-section">
          <div className="score-ring-wrap">
            <svg className="score-ring" viewBox="0 0 160 160" aria-label={`得分 ${history.score}%`}>
              <circle
                cx="80" cy="80" r="68"
                fill="none"
                stroke="var(--border)"
                strokeWidth="10"
              />
              <circle
                cx="80" cy="80" r="68"
                fill="none"
                stroke={level.color}
                strokeWidth="10"
                strokeLinecap="round"
                strokeDasharray={`${2 * Math.PI * 68}`}
                strokeDashoffset={`${2 * Math.PI * 68 * (1 - history.score / 100)}`}
                transform="rotate(-90 80 80)"
                style={{ transition: 'stroke-dashoffset 0.8s cubic-bezier(0.4, 0, 0.2, 1)' }}
              />
              <text x="80" y="72" textAnchor="middle" className="score-ring-value">
                {history.score}%
              </text>
              <text x="80" y="98" textAnchor="middle" className="score-ring-label">
                {level.label}
              </text>
            </svg>
          </div>
        </div>

        {/* KPI cards */}
        <div className="result-kpis">
          <article>
            <span className="result-kpi-icon">📝</span>
            <strong>{history.total}</strong>
            <span>总题数</span>
          </article>
          <article className="kpi-correct">
            <span className="result-kpi-icon">✅</span>
            <strong>{history.correct}</strong>
            <span>正确</span>
          </article>
          <article className="kpi-wrong">
            <span className="result-kpi-icon">❌</span>
            <strong>{history.wrong}</strong>
            <span>错误</span>
          </article>
          <article>
            <span className="result-kpi-icon">○</span>
            <strong>{history.unanswered}</strong>
            <span>未答</span>
          </article>
        </div>

        {/* Stats bar */}
        <div className="result-stats-bar">
          <div className="result-stat-row">
            <span>正确率</span>
            <div className="result-stat-track">
              <span style={{ width: `${history.score}%`, background: level.color }} />
            </div>
            <strong>{history.score}%</strong>
          </div>
          <div className="result-stat-row">
            <span>完成度</span>
            <div className="result-stat-track">
              <span style={{ width: `${history.total > 0 ? Math.round((answered / history.total) * 100) : 0}%`, background: 'var(--primary)' }} />
            </div>
            <strong>{answered}/{history.total}</strong>
          </div>
        </div>

        {/* Question grid */}
        {questionResults.length > 0 && (
          <section className="result-questions">
            <h2>答题详情</h2>
            <div className="result-question-grid">
              {questionResults.map((qr) => (
                <div
                  key={qr.questionId}
                  className={`result-q-chip ${!qr.answered ? 'q-unanswered' : qr.correct ? 'q-correct' : 'q-wrong'}`}
                  title={`第${qr.index}题: ${!qr.answered ? '未作答' : qr.correct ? '正确' : '错误'}`}
                >
                  {qr.index}
                </div>
              ))}
            </div>
            <div className="result-q-legend">
              <span><i className="dot-correct" /> 正确</span>
              <span><i className="dot-wrong" /> 错误</span>
              <span><i className="dot-unanswered" /> 未答</span>
            </div>
          </section>
        )}

        {/* Actions */}
        <div className="result-actions">
          <button type="button" className="result-btn primary" onClick={() => navigate('/')}>
            📋 返回首页
          </button>
          <button type="button" className="result-btn secondary" onClick={() => navigate('/', { state: { activeTab: 'wrong' } })}>
            📝 查看错题本
          </button>
        </div>
      </div>
    </div>
  );
};

export default ResultPage;
