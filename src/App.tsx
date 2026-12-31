/**
 * PlagiCheck - Main Application Component & Router
 *
 * Implements complete workflow:
 * Register → Login → Dashboard → Plagiarism Checker → Paste text → Check Plagiarism
 * → Analysis screen → Similarity calculation → Results → Matched content
 * → Reference source → Detailed report → Download report → History
 */

import React, { useState } from 'react';
import { AppLayout } from './components/layout/AppLayout';
import { AuthProvider, useAuth } from './context/AuthContext';
import { AboutPage } from './pages/public/AboutPage';
import { FeaturesPage } from './pages/public/FeaturesPage';
import { HomePage } from './pages/public/HomePage';
import { LoginPage } from './pages/public/LoginPage';
import { PricingPage } from './pages/public/PricingPage';
import { RegisterPage } from './pages/public/RegisterPage';
import { ForgotPasswordPage } from './pages/public/ForgotPasswordPage';
import { AccountSecurityPage } from './pages/app/AccountSecurityPage';
import { BatchCheckPage } from './pages/app/BatchCheckPage';
import { CertificateVerifyPage } from './pages/app/CertificateVerifyPage';
import { CheckerPage } from './pages/app/CheckerPage';
import { DashboardPage } from './pages/app/DashboardPage';
import { DetailedReportPage } from './pages/app/DetailedReportPage';
import { HistoryPage } from './pages/app/HistoryPage';
import { ProfilePage } from './pages/app/ProfilePage';
import { ReportsPage } from './pages/app/ReportsPage';
import { ResearchLibraryPage } from './pages/app/ResearchLibraryPage';
import { ResultPage } from './pages/app/ResultPage';
import { SubscriptionPage } from './pages/app/SubscriptionPage';
import { TeacherReviewPage } from './pages/app/TeacherReviewPage';
import { PageRoute } from './types';

const MainApp: React.FC = () => {
  const [currentPage, setCurrentPage] = useState<PageRoute>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('verify')) return 'verify-certificate';
    }
    return 'home';
  });
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<number | undefined>(undefined);
  const { isAuthenticated } = useAuth();

  const handleNavigate = (page: PageRoute, analysisId?: number) => {
    if (analysisId !== undefined) {
      setSelectedAnalysisId(analysisId);
    }
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const renderPage = () => {
    if (currentPage === 'home') return <HomePage onNavigate={handleNavigate} />;
    if (currentPage === 'features') return <FeaturesPage onNavigate={handleNavigate} />;
    if (currentPage === 'pricing') return <PricingPage onNavigate={handleNavigate} />;
    if (currentPage === 'about') return <AboutPage onNavigate={handleNavigate} />;
    if (currentPage === 'login') return <LoginPage onNavigate={handleNavigate} />;
    if (currentPage === 'register') return <RegisterPage onNavigate={handleNavigate} />;
    if (currentPage === 'forgot-password') return <ForgotPasswordPage onNavigate={handleNavigate} />;
    const hasVerifyParam =
      typeof window !== 'undefined' && Boolean(new URLSearchParams(window.location.search).get('verify'));
    if (currentPage === 'verify-certificate' && (!isAuthenticated || hasVerifyParam)) {
      return <CertificateVerifyPage publicView onBackHome={() => handleNavigate('home')} />;
    }

    return (
      <AppLayout currentPage={currentPage} onNavigate={handleNavigate}>
        {currentPage === 'dashboard' && <DashboardPage onNavigate={handleNavigate} />}
        {currentPage === 'checker' && <CheckerPage onNavigate={handleNavigate} />}
        {currentPage === 'result' && (
          <ResultPage analysisId={selectedAnalysisId} onNavigate={handleNavigate} />
        )}
        {currentPage === 'detailed-report' && (
          <DetailedReportPage analysisId={selectedAnalysisId} onNavigate={handleNavigate} />
        )}
        {currentPage === 'reports' && <ReportsPage onNavigate={handleNavigate} />}
        {currentPage === 'history' && <HistoryPage onNavigate={handleNavigate} />}
        {currentPage === 'profile' && <ProfilePage onNavigate={handleNavigate} />}
        {currentPage === 'account-security' && <AccountSecurityPage onNavigate={handleNavigate} />}
        {currentPage === 'subscription' && <SubscriptionPage onNavigate={handleNavigate} />}
        {currentPage === 'research-library' && <ResearchLibraryPage />}
        {currentPage === 'batch-check' && <BatchCheckPage onNavigate={handleNavigate} />}
        {currentPage === 'teacher-review' && <TeacherReviewPage />}
        {currentPage === 'verify-certificate' && <CertificateVerifyPage />}
      </AppLayout>
    );
  };

  return <div className="min-h-screen bg-[#F8FAFC]">{renderPage()}</div>;
};

export default function App() {
  return (
    <AuthProvider>
      <MainApp />
    </AuthProvider>
  );
}
