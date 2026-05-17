import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { progressApi, questionsApi } from '../services/api';
import type { Progress, Question } from '../types';

const DEFAULT_EXAM_ID = 'llm-acp';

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
    answerText?: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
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
        const firstUnanswered = sortedQuestions.findIndex(question => !progress[question.id]);

        setQuestions(sortedQuestions);
        setProgressMap(progress);
        setCurrentIndex(firstUnanswered > 0 ? firstUnanswered : 0);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : '加载题目失败');
      } finally {
        setLoading(false);
      }
    }

    loadQuestions();
  }, [paperId]);

  useEffect(() => {
    const currentQuestion = questions[currentIndex];
    if (!currentQuestion) return;

    const saved = progressMap[currentQuestion.id];
    setSelectedOptions(saved?.selected || []);
    setSubmitted(saved ? {
      correct: saved.correct,
      answer: currentQuestion.answer,
      answerText: currentQuestion.answerText
    } : null);
  }, [currentIndex, progressMap, questions]);

  const handleOptionSelect = (option: string) => {
    if (submitted) return;

    const currentQuestion = questions[currentIndex];
    if (currentQuestion.type === 'single') {
      setSelectedOptions([option]);
      return;
    }

    setSelectedOptions(prev => (
      prev.includes(option)
        ? prev.filter(item => item !== option)
        : [...prev, option]
    ));
  };

  const handleNext = async () => {
    const currentQuestion = questions[currentIndex];
    if (!currentQuestion) return;

    if (!submitted && selectedOptions.length === 0) {
      setError('请先选择答案');
      return;
    }

    if (!submitted) {
      try {
        const result = await progressApi.answer(DEFAULT_EXAM_ID, paperId, currentQuestion.id, selectedOptions);
        setSubmitted({
          correct: result.correct,
          answer: result.answer,
          answerText: result.answerText
        });
        setProgressMap(prev => ({
          ...prev,
          [currentQuestion.id]: {
            questionId: currentQuestion.id,
            selected: result.selected,
            correct: result.correct,
            answered: true,
            answeredAt: Math.floor(Date.now() / 1000)
          }
        }));
        progressApi.save(paperId, currentQuestion.id, selectedOptions, result.correct);
        setError('');
        if (result.correct && currentIndex < questions.length - 1) {
          setTimeout(() => setCurrentIndex(prev => prev + 1), 600);
        }
      } catch (saveError) {
        setError(saveError instanceof Error ? saveError.message : '保存进度失败');
      }
      return;
    }

    if (currentIndex < questions.length - 1) {
      setCurrentIndex(prev => prev + 1);
      return;
    }

    await progressApi.finishPaper(DEFAULT_EXAM_ID, paperId);
    navigate('/');
  };

  const handlePrevious = () => {
    setCurrentIndex(prev => Math.max(prev - 1, 0));
  };

  if (loading) {
    return <div className="flex items-center justify-center min-h-screen">加载中...</div>;
  }

  if (!paperId || questions.length === 0) {
    return <div className="flex items-center justify-center min-h-screen">{error || '题目加载失败'}</div>;
  }

  const currentQuestion = questions[currentIndex];
  const pageProgress = ((currentIndex + 1) / questions.length) * 100;
  const answeredCount = Object.keys(progressMap).length;

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 bg-card shadow-sm">
        <div className="max-w-2xl mx-auto px-4 py-3.5">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/')}
              className="w-8 h-8 rounded-full bg-input flex items-center justify-center tab-btn text-gray-500 hover:text-foreground"
              aria-label="返回首页"
            >
              ←
            </button>
            <div className="flex-1">
              <h2 className="text-sm font-semibold text-foreground">{paperId}</h2>
              <p className="text-xs text-gray-500 dark:text-gray-400">
                {currentIndex + 1} / {questions.length} · 已答 {answeredCount}
              </p>
            </div>
          </div>
        </div>
      </header>

      <div className="h-1.5 bg-input">
        <div className="h-full bg-primary progress-bar" style={{ width: `${pageProgress}%` }} />
      </div>

      <div className="max-w-2xl mx-auto px-4 py-6 pb-24">
        <div className="bg-card rounded-xl p-6 shadow-sm border border-border animate-slide-up">
          {error && <div className="error-message">{error}</div>}

          <div className="flex items-center justify-between mb-4">
            <span className={`text-xs px-3 py-1.5 rounded-full ${
              currentQuestion.type === 'single'
                ? 'bg-primary/20 text-primary'
                : 'bg-purple-100 text-purple-600 dark:bg-purple-900/30 dark:text-purple-400'
            }`}>
              {currentQuestion.type === 'single' ? '单选题' : '多选题'}
            </span>
            <span className="text-xs text-gray-500 dark:text-gray-400">
              {currentIndex + 1}/{questions.length}
            </span>
          </div>

          <p className="text-sm text-foreground leading-relaxed mb-6">
            {currentQuestion.question}
          </p>

          <div className="space-y-3">
            {currentQuestion.options.map((option) => {
              const isSelected = selectedOptions.includes(option.key);
              const isAnswer = Boolean(submitted?.answer.includes(option.key));
              const isWrongSelected = Boolean(submitted && isSelected && !isAnswer);

              const optionClass = submitted && isAnswer
                ? 'border-success bg-success/10'
                : isWrongSelected
                  ? 'border-danger bg-danger/10'
                  : isSelected
                    ? 'border-primary bg-primary/5'
                    : 'border-border';

              const keyClass = submitted && isAnswer
                ? 'bg-success text-white'
                : isWrongSelected
                  ? 'bg-danger text-white'
                  : isSelected
                    ? 'bg-primary text-white'
                    : 'bg-input text-gray-500 dark:text-gray-400';

              return (
                <button
                  key={option.key}
                  onClick={() => handleOptionSelect(option.key)}
                  className={`w-full flex items-center gap-4 p-4 rounded-xl border-2 text-left option-btn ${optionClass}`}
                >
                  <span className={`w-8 h-8 flex items-center justify-center rounded-full text-sm font-semibold ${keyClass}`}>
                    {option.key}
                  </span>
                  <span className="text-sm text-foreground">{option.text}</span>
                </button>
              );
            })}
          </div>

          {submitted && (
            <div className={`answer-result ${submitted.correct ? 'correct' : 'wrong'}`}>
              <div className="answer-result-title">
                <span>{submitted.correct ? '回答正确' : '回答错误'}</span>
                <span>正确答案：{submitted.answer.join(', ')}</span>
              </div>
              {submitted.answerText && <p>{submitted.answerText}</p>}
            </div>
          )}
        </div>

        <div className="mt-6">
          <p className="text-xs font-medium text-gray-500 dark:text-gray-400 mb-3">快速跳转</p>
          <div className="grid grid-cols-10 gap-2">
            {questions.map((question, index) => {
              const saved = progressMap[question.id];
              const navClass = index === currentIndex
                ? 'bg-primary text-white'
                : saved
                  ? saved.correct
                    ? 'bg-success text-white'
                    : 'bg-danger text-white'
                  : 'bg-input text-gray-500 dark:text-gray-400';

              return (
                <button
                  key={question.id}
                  onClick={() => setCurrentIndex(index)}
                  className={`h-8 text-xs rounded-lg quick-nav-btn flex items-center justify-center ${navClass}`}
                >
                  {index + 1}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="fixed bottom-0 left-0 right-0 bg-card border-t border-border p-4 shadow-lg">
        <div className="max-w-2xl mx-auto flex gap-3">
          <button
            onClick={handlePrevious}
            disabled={currentIndex === 0}
            className="flex-1 py-3 bg-input text-foreground rounded-xl font-medium disabled:opacity-40 disabled:cursor-not-allowed btn-secondary text-sm"
          >
            ← 上一题
          </button>
          <button
            onClick={handleNext}
            className="flex-1 py-3 bg-primary text-white rounded-xl font-medium btn-primary text-sm"
          >
            {!submitted ? '提交答案' : currentIndex === questions.length - 1 ? '完成刷题' : '下一题 →'}
          </button>
          <button
            onClick={() => navigate('/')}
            className="px-4 py-3 bg-blue-500 text-white rounded-xl font-medium hover:bg-blue-600 text-sm"
          >
            完成答题
          </button>
        </div>
      </div>
    </div>
  );
};

export default QuizPage;
