import React, { useState } from 'react';
import { authApi } from '../services/api';

const LoginPage: React.FC = () => {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!phone || !password) {
      setError('请输入手机号和密码');
      return;
    }

    if (!/^1[3-9]\d{9}$/.test(phone)) {
      setError('请输入有效的手机号');
      return;
    }

    if (password.length < 6) {
      setError('密码至少需要 6 位');
      return;
    }

    setLoading(true);
    setError('');
    setNotice('正在验证账号...');

    try {
      await authApi.login(phone, password);
      setNotice('登录成功，正在进入题库...');
      window.location.href = '/';
    } catch (err) {
      const message = err instanceof Error ? err.message : '操作失败，请重试';
      const friendlyMessage = /401|手机号或密码错误|Unauthorized/i.test(message)
        ? '手机号或密码错误，请检查后再试'
        : message;
      setError(friendlyMessage);
      setNotice('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-content">
        <div className="login-header animate-fade-in">
          <div className="login-icon"><span>📚</span></div>
          <h1 className="login-title">刷题助手</h1>
          <p className="login-subtitle">大模型ACP认证备考</p>
        </div>

        <div className="login-card animate-slide-up">
          {error && <div className="auth-message auth-error" role="alert">{error}</div>}
          {!error && notice && <div className="auth-message auth-notice" aria-live="polite">{notice}</div>}

          <form onSubmit={handleSubmit} className="login-form">
            <div className="form-group">
              <label htmlFor="phone" className="form-label">手机号</label>
              <input
                id="phone" type="tel" value={phone}
                onChange={(e) => { setPhone(e.target.value); setError(''); }}
                className="form-input" placeholder="请输入手机号" autoComplete="tel"
              />
            </div>

            <div className="form-group">
              <label htmlFor="password" className="form-label">密码</label>
              <input
                id="password" type="password" value={password}
                onChange={(e) => { setPassword(e.target.value); setError(''); }}
                className="form-input" placeholder="请输入密码" autoComplete="current-password"
              />
            </div>

            <button type="submit" disabled={loading} className="login-button">
              {loading ? '处理中...' : '登录'}
            </button>
          </form>

          <p className="login-hint">新用户请联系管理员添加账号</p>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
