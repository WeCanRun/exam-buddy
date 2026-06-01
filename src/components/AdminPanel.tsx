import React, { useEffect, useState } from 'react';
import { adminApi } from '../services/api';
import type { AdminUser } from '../services/api';

const AdminPanel: React.FC = () => {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newNickname, setNewNickname] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [adding, setAdding] = useState(false);
  const [resetTarget, setResetTarget] = useState<string | null>(null);
  const [resetPwd, setResetPwd] = useState('');

  async function loadUsers() {
    setLoading(true);
    try {
      setUsers(await adminApi.listUsers());
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载用户失败');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadUsers(); }, []);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!/^1[3-9]\d{9}$/.test(newPhone)) {
      setError('请输入有效手机号');
      return;
    }
    setAdding(true);
    setError('');
    try {
      await adminApi.createUser(newPhone, newPassword || '123456', newNickname);
      setNewPhone('');
      setNewNickname('');
      setNewPassword('');
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : '添加失败');
    } finally {
      setAdding(false);
    }
  }

  async function handleToggle(phone: string) {
    setError('');
    try {
      await adminApi.toggleUser(phone);
      await loadUsers();
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失败');
    }
  }

  async function handleResetPwd(phone: string) {
    const finalPwd = resetPwd || '123456';
    setError('');
    try {
      await adminApi.resetPassword(phone, finalPwd);
      setResetTarget(null);
      setResetPwd('');
    } catch (err) {
      setError(err instanceof Error ? err.message : '重置密码失败');
    }
  }

  return (
    <div className="admin-panel">
      {error && <div className="error-message">{error}</div>}

      <form className="admin-add-form" onSubmit={handleAdd}>
        <input type="tel" value={newPhone} placeholder="手机号"
          onChange={(e) => setNewPhone(e.target.value)} className="admin-input" />
        <input type="text" value={newNickname} placeholder="昵称（选填）"
          onChange={(e) => setNewNickname(e.target.value)} className="admin-input" />
        <input type="text" value={newPassword} placeholder="密码（默认123456）"
          onChange={(e) => setNewPassword(e.target.value)} className="admin-input" />
        <button type="submit" disabled={adding} className="admin-add-btn">
          {adding ? '添加中...' : '+ 添加'}
        </button>
      </form>

      {loading ? (
        <div className="admin-loading">加载中...</div>
      ) : (
        <div className="admin-user-list">
          {users.map((u) => (
            <div key={u.id} className={`admin-user-row ${!u.active ? 'disabled' : ''}`}>
              <div className="admin-user-info">
                <span className="admin-user-phone">{u.nickname || u.phone}</span>
                {u.nickname && <span className="admin-user-phone-sub">{u.phone}</span>}
                <span className="admin-user-role">{u.role === 'admin' ? '管理员' : u.active ? '用户' : '已停用'}</span>
              </div>
              <div className="admin-user-actions">
                {u.role !== 'admin' && (
                  <>
                    {resetTarget === u.phone ? (
                      <span className="admin-reset-row">
                        <input type="text" value={resetPwd} placeholder="新密码（默认123456）"
                          onChange={(e) => setResetPwd(e.target.value)}
                          className="admin-input-sm" autoFocus />
                        <button type="button" className="admin-toggle-btn"
                          onClick={() => void handleResetPwd(u.phone)}>确认</button>
                        <button type="button" className="admin-toggle-btn"
                          onClick={() => { setResetTarget(null); setResetPwd(''); }}>取消</button>
                      </span>
                    ) : (
                      <button type="button" className="admin-toggle-btn"
                        onClick={() => setResetTarget(u.phone)}>重置密码</button>
                    )}
                    <button type="button"
                      className={`admin-toggle-btn ${u.active ? 'danger' : ''}`}
                      onClick={() => void handleToggle(u.phone)}>
                      {u.active ? '停用' : '启用'}
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminPanel;
