import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/LoginPage';
import MainPage from './pages/MainPage';
import QuizPage from './pages/QuizPage';
import ResultPage from './pages/ResultPage';
import { getAuthToken } from './services/api';

// 深色模式上下文
export const ThemeContext = React.createContext<{
  isDarkMode: boolean;
  toggleTheme: () => void;
}>({
  isDarkMode: false,
  toggleTheme: () => { }
});

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(false);

  useEffect(() => {
    console.log('App useEffect started');

    const checkAuth = () => {
      try {
        console.log('Checking auth...');
        const token = getAuthToken();
        console.log('Auth token:', token);
        setIsAuthenticated(!!token);
      } catch (error) {
        console.error('Error in checkAuth:', error);
        setIsAuthenticated(false);
      } finally {
        setIsLoading(false);
        console.log('checkAuth completed');
      }
    };

    const checkTheme = () => {
      try {
        console.log('Checking theme...');
        const savedTheme = localStorage.getItem('theme');
        console.log('Saved theme:', savedTheme);
        const isDark = savedTheme === 'dark';
        setIsDarkMode(isDark);
        document.documentElement.classList.toggle('dark', isDark);
        console.log('Theme set to:', isDark ? 'dark' : 'light');
      } catch (error) {
        console.error('Error in checkTheme:', error);
      }
    };

    checkAuth();
    checkTheme();
    console.log('App useEffect completed');
  }, []);

  const toggleTheme = () => {
    const newTheme = !isDarkMode;
    setIsDarkMode(newTheme);
    document.documentElement.classList.toggle('dark', newTheme);
    localStorage.setItem('theme', newTheme ? 'dark' : 'light');
  };

  if (isLoading) {
    return <div className="flex items-center justify-center min-h-screen">加载中...</div>;
  }

  console.log('App isAuthenticated:', isAuthenticated);

  return (
    <ThemeContext.Provider value={{ isDarkMode, toggleTheme }}>
      <Router>
        <Routes>
          <Route
            path="/"
            element={isAuthenticated ? <MainPage /> : <LoginPage />}
          />
          <Route
            path="/login"
            element={isAuthenticated ? <Navigate to="/" /> : <LoginPage />}
          />
          <Route
            path="/quiz/:paperName"
            element={isAuthenticated ? <QuizPage /> : <Navigate to="/login" />}
          />
          <Route
            path="/result/:paperName"
            element={isAuthenticated ? <ResultPage /> : <Navigate to="/login" />}
          />
          <Route
            path="*"
            element={<Navigate to="/" />}
          />
        </Routes>
      </Router>
    </ThemeContext.Provider>
  );
}

export default App;