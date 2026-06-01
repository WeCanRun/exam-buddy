import React, { useContext, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { authApi, examsApi, historyApi, wrongApi } from '../services/api';
import type { Exam, History, Paper, WrongItem } from '../types';
import { ThemeContext } from '../App';
import AdminPanel from '../components/AdminPanel';

const DEFAULT_EXAM_ID = 'llm-acp';

type ActiveTab = 'papers' | 'wrong' | 'history';
type SectionFilter = 'all' | Paper['section'];
type StatusFilter = 'all' | Paper['status'];

const tabItems: Array<{ id: ActiveTab; icon: string; label: string }> = [
  { id: 'papers', icon: '📋', label: '套卷' },
  { id: 'wrong', icon: '📝', label: '错题本' },
  { id: 'history', icon: '📊', label: '记录' }
];

function displayPaperName(paperId: string, index?: number) {
  if (paperId.startsWith('专项训练_')) return paperId.replace('专项训练_', '');
  if (typeof index === 'number') return `大模型ACP认证模拟题${String(index + 1).padStart(2, '0')}`;
  return paperId;
}

function formatPaperName(paper: Paper, mockIndex?: number) {
  return displayPaperName(paper.id || paper.name, paper.section === 'mock' ? mockIndex : undefined);
}

function formatDate(timestamp: number) {
  return new Date(timestamp * 1000).toLocaleString('zh-CN', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

function downloadText(filename: string, content: string, type: string) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const MainPage: React.FC = () => {
  const { isDarkMode, toggleTheme } = useContext(ThemeContext);
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<ActiveTab>('papers');
  const [sectionFilter, setSectionFilter] = useState<SectionFilter>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [exam, setExam] = useState<Exam | null>(null);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [wrongItems, setWrongItems] = useState<WrongItem[]>([]);
  const [histories, setHistories] = useState<History[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [userPhone, setUserPhone] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [adminOpen, setAdminOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    void loadData();
    // Fetch user info for menu
    authApi.me().then((user) => {
      setUserPhone(user.nickname || user.phone);
      setIsAdmin(user.role === 'admin');
    }).catch(() => {});
    // Read activeTab from navigation state (e.g. from result page "查看错题本")
    const navState = location.state as { activeTab?: ActiveTab } | null;
    if (navState?.activeTab) {
      setActiveTab(navState.activeTab);
      window.history.replaceState({}, '');
    }
  }, []);

  // Click outside to close user dropdown
  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.user-menu-wrap')) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, [menuOpen]);

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const [examsData, papersData, wrongData, historyData] = await Promise.all([
        examsApi.getAll(),
        examsApi.getPapers(DEFAULT_EXAM_ID),
        wrongApi.getAll(DEFAULT_EXAM_ID),
        historyApi.getAll()
      ]);
      setExam(examsData.find((item) => item.examId === DEFAULT_EXAM_ID) || examsData[0] || null);
      setPapers(papersData);
      setWrongItems(wrongData);
      setHistories(historyData);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : '加载数据失败');
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    await authApi.logout();
    window.location.href = '/login';
  }

  function handleStartQuiz(paperId: string) {
    navigate(`/quiz/${encodeURIComponent(paperId)}`);
  }

  async function handleRemoveWrong(wrong: WrongItem) {
    try {
      await wrongApi.remove(DEFAULT_EXAM_ID, wrong.paperId, wrong.id);
      setWrongItems((items) => items.filter((item) => !(item.paperId === wrong.paperId && item.id === wrong.id)));
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : '移除错题失败');
    }
  }

  function exportWrongJson() {
    downloadText(
      `错题本-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(wrongItems, null, 2),
      'application/json;charset=utf-8'
    );
  }

  function exportWrongHtml() {
    const cards = wrongItems.map((item, index) => `
      <article class="card">
        <h2>第 ${index + 1} 题 <span>${item.type === 'single' ? '单选' : '多选'}</span></h2>
        <p>${item.question}</p>
        <ol>${item.options.map((option) => `<li><b>${option.key}</b> ${option.text}</li>`).join('')}</ol>
        <p class="wrong">你的答案：${item.userAnswer.join(', ') || '未作答'}</p>
        <p class="correct">正确答案：${item.answer.join(', ')}</p>
        <div>${item.answerText || ''}</div>
      </article>
    `).join('');

    downloadText(
      `错题本-${new Date().toISOString().slice(0, 10)}.html`,
      `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>错题本</title><style>
        body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;background:#f5f6fa;color:#171717;padding:32px}
        main{max-width:900px;margin:auto}.card{background:#fff;border-radius:14px;padding:24px;margin:18px 0;box-shadow:0 2px 10px rgba(20,25,40,.08)}
        h1{font-size:32px}.card h2{font-size:18px}.card span{color:#0b72d9}.wrong{color:#ef4444}.correct{color:#16a66a}li{margin:8px 0}
      </style></head><body><main><h1>刷题助手错题本</h1>${cards || '<p>暂无错题</p>'}</main></body></html>`,
      'text/html;charset=utf-8'
    );
  }

  const mockPapers = useMemo(() => papers.filter((paper) => paper.section === 'mock'), [papers]);
  const continuePaper = useMemo(() => (
    papers.find((paper) => paper.status === 'in_progress') || papers.find((paper) => paper.answered > 0)
  ), [papers]);

  const filteredPapers = useMemo(() => papers.filter((paper) => {
    const sectionMatch = sectionFilter === 'all' || paper.section === sectionFilter;
    const statusMatch = statusFilter === 'all' || paper.status === statusFilter;
    return sectionMatch && statusMatch;
  }), [papers, sectionFilter, statusFilter]);

  const recordsAverage = histories.length
    ? Math.round(histories.reduce((sum, item) => sum + item.score, 0) / histories.length)
    : 0;
  const recentHistories = histories.slice(0, 10);
  const recentRate = recentHistories.length
    ? Math.round(recentHistories.reduce((sum, item) => sum + item.score, 0) / recentHistories.length)
    : recordsAverage;
  const bestScore = histories.length ? Math.max(...histories.map((item) => item.score)) : 0;
  const totalAnswered = histories.reduce((sum, item) => sum + Number(item.correct) + Number(item.wrong), 0);
  const totalCorrect = histories.reduce((sum, item) => sum + Number(item.correct), 0);

  if (loading) {
    return <div className="app-shell"><div className="loading-card">加载中...</div></div>;
  }

  return (
    <div className="app-shell">
      <div className="screen-wrap">
        <header className="top-hero">
          <button
            type="button"
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={isDarkMode ? '切换到浅色模式' : '切换到深色模式'}
            title={isDarkMode ? '切换到浅色模式' : '切换到深色模式'}
          >
            {isDarkMode ? '☀️' : '🌙'}
          </button>

          <div className="user-menu-wrap">
            <button
              type="button"
              className="user-menu-btn"
              onClick={() => setMenuOpen((v) => !v)}
              aria-label="用户菜单"
              title="用户菜单"
            >
              👤
            </button>
            {menuOpen && (
              <div className="user-dropdown" onMouseLeave={() => setMenuOpen(false)}>
                <div className="user-dropdown-phone">{userPhone || '用户'}</div>
                <div className="user-dropdown-role">{isAdmin ? '管理员' : '普通用户'}</div>
                {isAdmin && (
                  <button type="button" className="user-dropdown-admin-btn"
                    onClick={() => { setMenuOpen(false); setAdminOpen(true); }}>
                    ⚙️ 用户管理
                  </button>
                )}
                <button type="button" className="user-dropdown-logout"
                  onClick={() => { setMenuOpen(false); void handleLogout(); }}>
                  退出登录
                </button>
              </div>
            )}
          </div>

          <div className="brand-line">
            <span className="brand-icon">📚</span>
            <h1>{exam?.title || '刷题助手'}</h1>
          </div>
          <p>{exam?.subtitle || '大模型ACP认证备考'}</p>
        </header>

        <nav className="seg-tabs" aria-label="主导航">
          {tabItems.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`seg-tab ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              <span>{tab.icon}</span>
              {tab.label}
              {tab.id === 'wrong' && wrongItems.length > 0 && <b>{wrongItems.length}</b>}
            </button>
          ))}
        </nav>

        {activeTab === 'papers' && (
          <section className="tab-panel">
            <div className="filters-row">
              <select value={sectionFilter} onChange={(event) => setSectionFilter(event.target.value as SectionFilter)}>
                <option value="all">全部试卷</option>
                <option value="mock">模拟题</option>
                <option value="special">专项训练</option>
              </select>
              <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}>
                <option value="all">全部状态</option>
                <option value="not_started">未开始</option>
                <option value="in_progress">进行中</option>
                <option value="completed">已完成</option>
              </select>
            </div>

            {error && <div className="error-message">{error}</div>}

            {continuePaper && (
              <div className="section-block">
                <h2>继续上次</h2>
                <button className="continue-card" type="button" onClick={() => handleStartQuiz(continuePaper.id)}>
                  <div>
                    <h3><span>📌</span>{formatPaperName(continuePaper, mockPapers.findIndex((paper) => paper.id === continuePaper.id))}</h3>
                    <p>{continuePaper.total}题</p>
                  </div>
                  <span className={`pill ${continuePaper.status === 'in_progress' ? 'warning' : 'primary'}`}>
                    {continuePaper.status === 'in_progress' ? '继续' : '开始'}
                  </span>
                </button>
              </div>
            )}

            {(sectionFilter === 'all' || sectionFilter === 'mock') && (
              <div className="section-block">
                <h2>模拟题</h2>
                <div className="paper-list">
                  {filteredPapers.filter((p) => p.section === 'mock').map((paper) => {
                    const mockIndex = mockPapers.findIndex((item) => item.id === paper.id);
                    const isContinue = paper.status === 'in_progress';
                    return (
                      <article key={paper.id} className="paper-card">
                        <div className="paper-main">
                          <h3>{formatPaperName(paper, mockIndex)}</h3>
                          <p>
                            <span>{paper.total}题</span>
                            <span>单{paper.single} 多{paper.multiple}</span>
                            <span className="correct-mark">✓{paper.correct}</span>
                            <span className="wrong-mark">×{paper.wrong}</span>
                          </p>
                        </div>
                        <button
                          type="button"
                          className={`pill ${isContinue ? 'warning' : 'primary'}`}
                          onClick={() => handleStartQuiz(paper.id)}
                        >
                          {isContinue ? '继续' : paper.status === 'completed' ? '重刷' : '开始'}
                        </button>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}

            {(sectionFilter === 'all' || sectionFilter === 'special') && (
              <div className="section-block">
                <h2>专项训练</h2>
                <div className="paper-list">
                  {filteredPapers.filter((p) => p.section === 'special').map((paper) => {
                    const isContinue = paper.status === 'in_progress';
                    return (
                      <article key={paper.id} className="paper-card">
                        <div className="paper-main">
                          <h3>{formatPaperName(paper)}</h3>
                          <p>
                            <span>{paper.total}题</span>
                            <span>单{paper.single} 多{paper.multiple}</span>
                            <span className="correct-mark">✓{paper.correct}</span>
                            <span className="wrong-mark">×{paper.wrong}</span>
                          </p>
                        </div>
                        <button
                          type="button"
                          className={`pill ${isContinue ? 'warning' : 'primary'}`}
                          onClick={() => handleStartQuiz(paper.id)}
                        >
                          {isContinue ? '继续' : paper.status === 'completed' ? '重刷' : '开始'}
                        </button>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        )}

        {activeTab === 'wrong' && (
          <section className="tab-panel">
            <div className="wrong-toolbar">
              <h2>{wrongItems.length} 道错题</h2>
              <div>
                <button type="button" onClick={exportWrongJson}>📥 JSON</button>
                <button type="button" onClick={exportWrongHtml}>📥 HTML</button>
              </div>
            </div>
            {error && <div className="error-message">{error}</div>}
            {wrongItems.length === 0 && <div className="empty-state">暂无错题</div>}
            {wrongItems.map((wrong, index) => (
              <article key={`${wrong.paperId}-${wrong.id}`} className="wrong-card">
                <div className="wrong-card-head">
                  <span>第 {index + 1} 题</span>
                  <b>{wrong.type === 'single' ? '单选' : '多选'}</b>
                </div>
                <h3>{wrong.question}</h3>
                <div className="wrong-options">
                  {wrong.options.map((option) => {
                    const isUser = wrong.userAnswer.includes(option.key);
                    const isAnswer = wrong.answer.includes(option.key);
                    return (
                      <div
                        key={option.key}
                        className={`wrong-option ${isAnswer ? 'is-answer' : ''} ${isUser && !isAnswer ? 'is-user-wrong' : ''}`}
                      >
                        <span>{option.key}</span>
                        <p>{option.text}</p>
                      </div>
                    );
                  })}
                </div>
                <div className="answer-strip wrong">× 你的答案: {wrong.userAnswer.join(', ') || '未作答'}</div>
                <div className="answer-strip correct">✓ 正确答案: {wrong.answer.join(', ')}</div>
                {wrong.answerText && <div className="analysis-box">📖 {wrong.answerText}</div>}
                <button type="button" className="remove-wrong" onClick={() => void handleRemoveWrong(wrong)}>
                  移出错题本
                </button>
              </article>
            ))}
          </section>
        )}

        {activeTab === 'history' && (
          <section className="tab-panel">
            <div className="history-kpis">
              <article>
                <span>累计刷题</span>
                <strong>{totalAnswered}</strong>
                <p>答对 {totalCorrect} 题</p>
              </article>
              <article>
                <span>平均正确率</span>
                <strong>{recordsAverage}%</strong>
                <p>全部记录</p>
              </article>
              <article>
                <span>最高正确率</span>
                <strong>{bestScore}%</strong>
                <p>单次最好</p>
              </article>
              <article>
                <span>当前错题</span>
                <strong>{wrongItems.length}</strong>
                <p>道</p>
              </article>
            </div>
            <div className="rate-card">
              <div className="rate-card-head">
                <h3>最近10次正确率</h3>
                <span>{recentHistories.length} 次记录</span>
              </div>
              <div className="rate-line">
                <span style={{ width: `${Math.max(recentRate, 3)}%` }} />
              </div>
              <p>{recentRate}%</p>
              <div className="mini-bars" aria-label="最近10次记录">
                {(recentHistories.length ? recentHistories : histories.slice(0, 1)).map((history) => (
                  <i key={history.id} style={{ height: `${Math.max(history.score, 6)}%` }} title={`${history.score}%`} />
                ))}
              </div>
            </div>
            <div className="section-block">
              <h2>刷题记录</h2>
              {histories.length === 0 && <div className="empty-state">暂无记录</div>}
              <div className="history-list">
                {histories.map((history) => (
                  <article
                    key={history.id}
                    className="history-card"
                    onClick={() => navigate(`/result/${encodeURIComponent(history.paperId)}`, { state: { history } })}
                    style={{ cursor: 'pointer' }}
                    title="点击查看答题详情"
                  >
                    <div>
                      <h3>{displayPaperName(history.paperId)}</h3>
                      <p>{formatDate(history.scoredAt)}</p>
                      <div className="history-meta">
                        <span>{history.total}题</span>
                        <span className="correct-mark">✓ {history.correct}</span>
                        <span className="wrong-mark">× {history.wrong}</span>
                        <span>○ {history.unanswered}</span>
                      </div>
                    </div>
                    <div>
                      <strong>{history.score}%</strong>
                      <p>{history.correct}/{history.total} 正确</p>
                      <div className="history-scorebar"><span style={{ width: `${history.score}%` }} /></div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* ── Admin User Management Modal ── */}
        {adminOpen && (
          <div className="admin-overlay" onClick={() => setAdminOpen(false)}>
            <div className="admin-modal" onClick={(e) => e.stopPropagation()}>
              <div className="admin-modal-head">
                <h2>👥 用户管理</h2>
                <button type="button" onClick={() => setAdminOpen(false)}>✕</button>
              </div>
              <AdminPanel />
            </div>
          </div>
        )}

      </div>
    </div>
  );
};

export default MainPage;
