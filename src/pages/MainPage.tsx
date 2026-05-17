import React, { useState, useEffect, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { authApi, examsApi, wrongApi, historyApi } from '../services/api';
import type { Exam, History, Paper, WrongItem } from '../types';
import { ThemeContext } from '../App';

const DEFAULT_EXAM_ID = 'llm-acp';

const MainPage: React.FC = () => {
  const { isDarkMode, toggleTheme } = useContext(ThemeContext);
  const [activeTab, setActiveTab] = useState<'papers' | 'wrong' | 'history'>('papers');
  const [exam, setExam] = useState<Exam | null>(null);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [wrongItems, setWrongItems] = useState<WrongItem[]>([]);`n  const [selectedWrongItem, setSelectedWrongItem] = useState<WrongItem | null>(null);
  const [histories, setHistories] = useState<History[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    setError('');
    try {
      const [examsData, papersData, wrongData, historyData] = await Promise.all([
        examsApi.getAll(),
        examsApi.getPapers(DEFAULT_EXAM_ID),
        wrongApi.getAll(),
        historyApi.getAll()
      ]);
      setExam(examsData.find(item => item.examId === DEFAULT_EXAM_ID) || examsData[0] || null);
      setPapers(papersData);
      setWrongItems(wrongData);
      setHistories(historyData);
    } catch (error) {
      console.error('加载数据失败:', error);
      setError(error instanceof Error ? error.message : '加载数据失败');
    } finally {
      setLoading(false);
    }
  };

  const handleStartQuiz = (paperId: string) => {
    navigate(`/quiz/${encodeURIComponent(paperId)}`);
  };

  const handleLogout = async () => {
    await authApi.logout();
    window.location.href = '/login';
  };

  const mockPapers = papers.filter(paper => paper.section === 'mock');
  const specialPapers = papers.filter(paper => paper.section === 'special');
  const continuePaper = papers.find(paper => paper.status === 'in_progress') || papers.find(paper => paper.status === 'completed');

  const getStatusText = (status: Paper['status']) => {
    if (status === 'completed') return '已完成';
    if (status === 'in_progress') return '继续';
    return '开始';
  };

  const getDisplayName = (paper: Paper, index?: number) => {
    if (paper.section === 'mock') {
      return `大模型ACP认证模拟题${String((index ?? 0) + 1).padStart(2, '0')}`;
    }
    return paper.name.replace('专项训练_', '');
  };

  if (loading) {
    return <div className="flex items-center justify-center min-h-screen">加载中...</div>;
  }

  return (
    <div>
      <header className="header">
        <div className="container">
          <div className="header-content">
            <div className="header-title">
              <div className="header-icon">
                <span>📚</span>
              </div>
              <div className="header-text">
                <h1>{exam?.title || '刷题助手'}</h1>
                <p>{exam?.subtitle || '大模型 ACP 认证备考'}</p>
              </div>
            </div>
            <div className="header-actions">
              <button 
                onClick={toggleTheme}
                className="theme-toggle"
                aria-label={isDarkMode ? '切换到浅色模式' : '切换到深色模式'}
              >
                {isDarkMode ? '☀️' : '🌙'}
              </button>
              <button onClick={handleLogout} className="logout-btn">退出</button>
            </div>
          </div>
        </div>
      </header>

      <div className="container">
        <div className="tabs">
          <button 
            onClick={() => setActiveTab('papers')}
            className={`tab-btn ${activeTab === 'papers' ? 'active' : ''}`}
          >
            <span>📋</span>
            套卷
          </button>
          <button 
            onClick={() => setActiveTab('wrong')}
            className={`tab-btn ${activeTab === 'wrong' ? 'active' : ''}`}
          >
            <span>📝</span>
            错题本
            {wrongItems.length > 0 && (
              <span className="text-xs bg-danger text-white px-2 py-0.5 rounded-full">
                {wrongItems.length}
              </span>
            )}
          </button>
          <button 
            onClick={() => setActiveTab('history')}
            className={`tab-btn ${activeTab === 'history' ? 'active' : ''}`}
          >
            <span>📊</span>
            记录
          </button>
        </div>

        {activeTab === 'papers' && (
          <div className="filters">
            <select className="filter-select">
              <option>全部</option>
            </select>
            <select className="filter-select">
              <option>全部状态</option>
            </select>
          </div>
        )}

        <main className="main-content">
          {error && <div className="error-message">{error}</div>}

          {activeTab === 'papers' && (
            <div className="animate-fade-in">
              {continuePaper && (
                <div className="section">
                  <h2 className="section-title">继续上次</h2>
                  <button className="continue-card" onClick={() => handleStartQuiz(continuePaper.id)}>
                    <div className="continue-card-header">
                      <div className="continue-card-title">
                        <span>📌</span>
                        <span>{getDisplayName(continuePaper)}</span>
                      </div>
                      <span className="status-badge">
                        {continuePaper.status === 'completed' ? '已完成' : '进行中'}
                      </span>
                    </div>
                    <div className="continue-card-stats">
                      <span>{continuePaper.answered}/{continuePaper.total}</span>
                      <span className="stat-correct">✓ {continuePaper.correct}</span>
                      <span className="stat-wrong">✗ {continuePaper.wrong}</span>
                    </div>
                  </button>
                </div>
              )}

              <div className="section">
                <h2 className="section-title">专项训练</h2>
                <div className="papers-grid">
                  {specialPapers.map((paper) => (
                    <div key={paper.id} className="paper-card">
                      <div className="paper-card-header">
                        <span className="paper-card-title">{getDisplayName(paper)}</span>
                        <button onClick={() => handleStartQuiz(paper.id)} className="start-btn">
                          {getStatusText(paper.status)}
                        </button>
                      </div>
                      <div className="paper-card-stats">
                        <span>{paper.total}题</span>
                        <span>单{paper.single} 多{paper.multiple}</span>
                        <span>{paper.answered}/{paper.total}</span>
                        <span className="stat-correct">✓ {paper.correct}</span>
                        <span className="stat-wrong">✗ {paper.wrong}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="section">
                <h2 className="section-title">模拟题</h2>
                <div className="papers-grid">
                  {mockPapers.map((paper, index) => (
                    <div 
                      key={paper.id}
                      className="paper-card"
                    >
                      <div className="paper-card-header">
                        <span className="paper-card-title">{getDisplayName(paper, index)}</span>
                        <button 
                          onClick={() => handleStartQuiz(paper.id)}
                          className="start-btn"
                        >
                          {getStatusText(paper.status)}
                        </button>
                      </div>
                      <div className="paper-card-stats">
                        <span>{paper.total}题</span>
                        <span>单{paper.single} 多{paper.multiple}</span>
                        <span>{paper.answered}/{paper.total}</span>
                        <span className="stat-correct">✓ {paper.correct}</span>
                        <span className="stat-wrong">✗ {paper.wrong}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'wrong' && (
            <div className="wrong-items animate-fade-in">
              {wrongItems.length === 0 && <div className="empty-state">暂无错题</div>}
              {wrongItems.map((wrong) => (
                <div key={`${wrong.paperId}-${wrong.id}`} className={`wrong-item ${selectedWrongItem?.id === wrong.id ? 'wrong-item-selected' : ''}`}
                  onClick={() => setSelectedWrongItem(selectedWrongItem?.id === wrong.id ? null : wrong)}>
                  <div className="wrong-item-header">
                    <span className="wrong-item-source">
                      {wrong.paperId}
                    </span>
                    <span className="wrong-item-type">
                      {wrong.type === 'single' ? '单选' : '多选'}
                    </span>
                  </div>
                  <p className="wrong-item-question">{wrong.question}</p>
                  <div className="wrong-item-answers">
                    <div className="answer-item">
                      <span className="answer-label">你的答案: </span>
                      <span className="answer-value wrong">{wrong.userAnswer.join(', ')}</span>
                    </div>
                    <div className="answer-item">
                      <span className="answer-label">正确答案: </span>
                      <span className="answer-value correct">{wrong.answer.join(', ')}</span>
                    </div>
                  
                  {selectedWrongItem?.id === wrong.id && (
                    <div className="wrong-detail animate-fade-in">
                      <div className="wrong-detail-options">
                        <div className="detail-section-title">所有选项</div>
                        {wrong.options?.map((opt) => {
                          const isUserAnswer = wrong.userAnswer.includes(opt.key);
                          const isCorrect = wrong.answer.includes(opt.key);
                          let optClass = 'option-item';
                          if (isUserAnswer && isCorrect) optClass += ' option-correct-user';
                          else if (isUserAnswer) optClass += ' option-wrong-user';
                          else if (isCorrect) optClass += ' option-correct';
                          return (
                            <div key={opt.key} className={optClass}>
                              <span className="option-key">{opt.key}. </span>
                              <span className="option-text">{opt.text}</span>
                              {isUserAnswer && <span className="option-badge badge-user">你的选择</span>}
                              {isCorrect && <span className="option-badge badge-correct">正确</span>}
                            </div>
                          );
                        })}
                      </div>
                      {wrong.answerText && (
                        <div className="wrong-detail-analysis">
                          <div className="detail-section-title">解析</div>
                          <p className="analysis-text">{wrong.answerText}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {activeTab === 'history' && (
            <div className="history-items animate-fade-in">
              {histories.length === 0 && <div className="empty-state">暂无记录</div>}
              {histories.map((history) => (
                <div key={history.id} className="history-item">
                  <div className="history-item-left">
                    <p className="history-item-title">{history.paperId}</p>
                    <p className="history-item-date">
                      {new Date(history.scoredAt * 1000).toLocaleDateString('zh-CN')}
                    </p>
                  </div>
                  <div className="history-item-right">
                    <p className="history-item-score">{history.score}</p>
                    <p className="history-item-stats">
                      {history.correct}/{history.total}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default MainPage;
