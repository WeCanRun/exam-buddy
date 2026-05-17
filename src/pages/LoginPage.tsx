import React, { useState } from 'react';
import { authApi } from '../services/api';

const LoginPage: React.FC = () => {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [error, setError] = useState('');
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

    try {
      if (mode === 'login') {
        await authApi.login(phone, password);
      } else {
        await authApi.register(phone, password);
      }
      window.location.href = '/';
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-content">
        <div className="login-header animate-fade-in">
          <div className="login-icon">
            <span>📚</span>
          </div>
          <h1 className="login-title">刷题助手</h1>
          <p className="login-subtitle">大模型ACP认证备考</p>
        </div>
        
        <div className="login-card animate-slide-up">
          {error && (
            <div className="error-message">
              {error}
            </div>
          )}
          
          <div className="auth-switch" role="tablist" aria-label="登录方式">
            <button
              type="button"
              className={mode === 'login' ? 'active' : ''}
              onClick={() => setMode('login')}
            >
              登录
            </button>
            <button
              type="button"
              className={mode === 'register' ? 'active' : ''}
              onClick={() => setMode('register')}
            >
              注册
            </button>
          </div>

          <form onSubmit={handleSubmit} className="login-form">
            <div className="form-group">
              <label htmlFor="phone" className="form-label">
                手机号
              </label>
              <input 
                id="phone" 
                type="tel" 
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="form-input"
                placeholder="请输入手机号"
              />
            </div>
            
            <div className="form-group">
              <label htmlFor="password" className="form-label">
                密码
              </label>
              <input 
                id="password" 
                type="password" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="form-input"
                placeholder="请输入密码"
              />
            </div>
            
            <button 
              type="submit"
              disabled={loading}
              className="login-button"
            >
              {loading ? '处理中...' : mode === 'login' ? '登录' : '注册并登录'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
