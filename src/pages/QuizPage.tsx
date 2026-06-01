import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { progressApi, questionsApi } from '../services/api';
import type { Progress, Question } from '../types';

const DEFAULT_EXAM_ID = 'llm-acp';
const AUTO_NEXT_DELAY = 520;

function displayPaperName(paperId: string) {
  return paperId.startsWith('专项训练_') ? paperId.replace('专项训练_', '') : paperId;
}

function sortAnswers(items: string[]) {
  return [...items].map(String).sort();
}

const QuizPage: React.FC = () => {
  const { paperName: paperId = '' } = useParams<{ paperName: string }>();
  const navigate = useNavigate();
  const [questions, setQuestions] = useState<Question[]>([]);
  const [progressMap, setProgressMap] = useState<Record<string, Progress>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptions, setSelectedOptions] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState<{
    correct: boolean;
    answer: string[];
    selected: string[];
    answerText?: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!paperId) return;

    async function loadQuestions() {
      setLoading(true);
      setError('');
      try {
        const [paperQuestions, progress] = await Promise.all([
          questionsApi.getByPaper(DEFAULT_EXAM_ID, paperId),
          progressApi.get(DEFAULT_EXAM_ID, paperId)
        ]);
        const sortedQuestions = [...paperQuestions].sort((a, b) => Number(a.id) - Number(b.id));
        const firstUnanswered = sortedQuestions.findIndex((question) => !progress[question.id]);

        setQuestions(sortedQuestions);
        setProgressMap(progress);
        setCurrentIndex(firstUnanswered >= 0 ? firstUnanswered : 0);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : '加载题目失败');
      } finally {
        setLoading(false);
      }
    }

    void loadQuestions();
  }, [paperId]);

  useEffect(() => {
    const currentQuestion = questions[currentIndex];
    if (!currentQuestion) return;

    const saved = progressMap[currentQuestion.id];
    setSelectedOptions(saved?.selected || []);
    setSubmitted(saved ? {
      correct: saved.correct,
      selected: saved.selected,
      answer: currentQuestion.answer,
      answerText: currentQuestion.answerText
    } : null);
    setError('');
  }, [currentIndex, progressMap, questions]);

  const currentQuestion = questions[currentIndex];
  const stats = useMemo(() => {
    const values = Object.values(progressMap);
    const answered = values.length;
    const correct = values.filter((item) => item.correct).length;
    const wrong = answered - correct;
    const unanswered = Math.max(questions.length - answered, 0);
    return { answered, correct, wrong, unanswered };
  }, [progressMap, questions.length]);
  const progressPercent = questions.length ? Math.round((stats.answered / questions.length) * 100) : 0;
  const selectedLabel = useMemo(() => sortAnswers(selectedOptions).join(', '), [selectedOptions]);

  async function submitAnswer(selected: string[]) {
    if (!currentQuestion || saving || submitted) return;

    const cleanSelected = sortAnswers(selected);
    if (cleanSelected.length === 0) {
      setError('请先选择答案');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const result = await progressApi.answer(DEFAULT_EXAM_ID, paperId, currentQuestion.id, cleanSelected);
      const nextSubmitted = {
        correct: result.correct,
        answer: result.answer,
        selected: result.selected,
        answerText: result.answerText
      };

      setSelectedOptions(result.selected);
      setSubmitted(nextSubmitted);
      setProgressMap((prev) => ({
        ...prev,
        [currentQuestion.id]: {
          questionId: currentQuestion.id,
          selected: result.selected,
          correct: result.correct,
          answered: true,
          answeredAt: Math.floor(Date.now() / 1000)
        }
      }));
      await progressApi.save(paperId, currentQuestion.id, result.selected, result.correct);

      if (result.correct && currentIndex < questions.length - 1) {
        window.setTimeout(() => setCurrentIndex((prev) => prev + 1), AUTO_NEXT_DELAY);
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : '保存进度失败');
    } finally {
      setSaving(false);
    }
  }

  function handleOptionSelect(option: string) {
    if (submitted || saving || !currentQuestion) return;

    if (currentQuestion.type === 'single') {
      setSelectedOptions([option]);
      void submitAnswer([option]);
      return;
    }

    setSelectedOptions((prev) => (
      prev.includes(option)
        ? prev.filter((item) => item !== option)
        : [...prev, option]
    ));
  }

  async function handleNext() {
    if (!currentQuestion) return;

    if (!submitted) {
      await submitAnswer(selectedOptions);
      return;
    }

    if (currentIndex < questions.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      return;
    }

    await handleFinish();
  }

  async function handleFinish() {
    if (!paperId || finishing) return;

    setFinishing(true);
    setError('');
    try {
      let history = null;
      if (questions.length > 0) {
        history = await progressApi.finishPaper(DEFAULT_EXAM_ID, paperId);
      }
      navigate(`/result/${encodeURIComponent(paperId)}`, {
        state: { history, questions, progressMap }
      });
    } catch (finishError) {
      setError(finishError instanceof Error ? finishError.message : '完成刷题失败，请稍后重试');
      setFinishing(false);
    }
  }

  function handlePrevious() {
    if (saving) return;
    setCurrentIndex((prev) => Math.max(prev - 1, 0));
  }

  if (loading) {
    return <div className="app-shell"><div className="loading-card">加载中...</div></div>;
  }

  if (!paperId || !currentQuestion) {
    return <div className="app-shell"><div className="loading-card">{error || '题目加载失败'}</div></div>;
  }

  return (
    <div className="app-shell quiz-shell">
      <div className="quiz-wrap">
        <header className="quiz-summary">
          <div className="quiz-summary-top">
            <button type="button" className="quiz-back" onClick={() => navigate('/')}>← 返回</button>
            <h1>{displayPaperName(paperId)}</h1>
            <button type="button" className="quiz-finish" onClick={() => void handleFinish()} disabled={finishing}>
              {finishing ? '完成中...' : '完成'}
            </button>
          </div>

          <div className="quiz-progress" aria-label={`当前进度 ${progressPercent}%`}>
            <span style={{ width: `${progressPercent}%` }} />
          </div>

          <div className="quiz-summary-bottom">
            <span>已答 {stats.answered}/{questions.length}</span>
            <strong>{progressPercent}%</strong>
          </div>
          <div className="quiz-counts">
            <span className="correct-mark">✓ {stats.correct}</span>
            <span className="wrong-mark">× {stats.wrong}</span>
            <span>○ {stats.unanswered}</span>
          </div>
        </header>

        <div className="quiz-nav-actions">
          <button type="button" disabled={currentIndex === 0 || saving} onClick={handlePrevious}>← 上一题</button>
          <button type="button" disabled={saving} onClick={() => void handleNext()}>
            {submitted ? (currentIndex === questions.length - 1 ? '完成刷题' : '下一题 →') : currentQuestion.type === 'multiple' ? '确认答案' : '下一题 →'}
          </button>
        </div>

        <main className="question-card">
          {error && <div className="error-message">{error}</div>}

          <div className="question-meta">
            <span>{currentQuestion.type === 'single' ? '单选题' : '多选题'}</span>
            <b>{currentIndex + 1} / {questions.length}</b>
          </div>

          <h2>{currentQuestion.question}</h2>

          <div className="option-list">
            {currentQuestion.options.map((option) => {
              const isSelected = selectedOptions.includes(option.key);
              const isAnswer = submitted?.answer.includes(option.key);
              const isWrongSelected = submitted && isSelected && !isAnswer;

              return (
                <button
                  key={option.key}
                  type="button"
                  onClick={() => handleOptionSelect(option.key)}
                  className={`choice-row ${isSelected ? 'selected' : ''} ${isAnswer ? 'correct' : ''} ${isWrongSelected ? 'wrong' : ''}`}
                  disabled={saving}
                >
                  <span>{option.key}</span>
                  <p>{option.text}</p>
                </button>
              );
            })}
          </div>

          {submitted && (
            <div className="answer-feedback">
              {!submitted.correct && <div className="answer-strip wrong">× 你的答案: {selectedLabel || '未作答'}</div>}
              <div className="answer-strip correct">✓ 正确答案: {submitted.answer.join(', ')}</div>
              {submitted.answerText && <div className="analysis-box">📖 {submitted.answerText}</div>}
            </div>
          )}
        </main>

        <section className="jump-panel">
          <h2>快速跳转</h2>
          <div className="jump-grid" aria-label="题目快速跳转">
            {questions.map((question, index) => {
              const saved = progressMap[question.id];
              return (
                <button
                  key={question.id}
                  type="button"
                  onClick={() => setCurrentIndex(index)}
                  className={`${index === currentIndex ? 'active' : ''} ${saved?.correct ? 'done-correct' : ''} ${saved && !saved.correct ? 'done-wrong' : ''}`}
                >
                  {index + 1}
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};

export default QuizPage;
