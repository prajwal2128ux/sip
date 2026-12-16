import React, { useEffect, useState } from 'react';
import { ShieldCheck, Menu, X, ArrowRight, LayoutDashboard } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PageRoute } from '../../types';

interface PublicNavbarProps {
  currentPage: PageRoute;
  onNavigate: (page: PageRoute) => void;
}

export const PublicNavbar: React.FC<PublicNavbarProps> = ({ currentPage, onNavigate }) => {
  const { isAuthenticated } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isAtHomeTop, setIsAtHomeTop] = useState(true);

  useEffect(() => {
    const onScroll = () => {
      setIsAtHomeTop(window.scrollY < 450);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const navLinks: { key: string; label: string; route: PageRoute }[] = [
    { key: 'home-top', label: 'Home', route: 'home' },
    { key: 'overview', label: 'Overview', route: 'home' },
    { key: 'features', label: 'Capabilities', route: 'features' },
    { key: 'pricing', label: 'Academic Plans', route: 'pricing' },
    { key: 'about', label: 'About', route: 'about' }
  ];

  const isLinkActive = (key: string, route: PageRoute) => {
    if (key === 'home-top') return currentPage === 'home' && isAtHomeTop;
    if (key === 'overview') return currentPage === 'home' && !isAtHomeTop;
    return currentPage === route;
  };

  const handleNavClick = (key: string, route: PageRoute) => {
    if (key === 'home-top') {
      if (currentPage !== 'home') {
        onNavigate('home');
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (key === 'overview') {
      if (currentPage !== 'home') {
        onNavigate('home');
        setTimeout(() => {
          document.getElementById('overview')?.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      } else {
        document.getElementById('overview')?.scrollIntoView({ behavior: 'smooth' });
      }
      return;
    }
    onNavigate(route);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#F7F8F5]/90 backdrop-blur-md border-b border-[#DCE4DD]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2.5 text-left group cursor-pointer"
          >
            <div className="w-9 h-9 rounded-lg bg-[#4A6B57] text-white flex items-center justify-center shadow-xs group-hover:bg-[#385343] transition-colors">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight text-[#18201B]">
                  PlagiCheck
                </span>
                <span className="text-[10px] uppercase font-semibold tracking-wider text-[#385343] bg-[#EBF1EC] px-1.5 py-0.5 rounded border border-[#D4E0D6]">
                  Academic
                </span>
              </div>
              <p className="text-[11px] text-[#5B6860] -mt-0.5">
                Research Integrity Platform
              </p>
            </div>
          </button>

          <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
            {navLinks.map((link) => {
              const isActive = isLinkActive(link.key, link.route);
              return (
                <button
                  key={link.key}
                  type="button"
                  onClick={() => handleNavClick(link.key, link.route)}
                  className={`text-sm font-medium transition-colors cursor-pointer ${
                    isActive ? 'text-[#385343] font-semibold' : 'text-[#5B6860] hover:text-[#18201B]'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-2.5">
            {isAuthenticated ? (
              <button
                type="button"
                onClick={() => onNavigate('dashboard')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#4A6B57] hover:bg-[#385343] rounded-lg shadow-xs transition-colors cursor-pointer"
              >
                <LayoutDashboard className="w-3.5 h-3.5" />
                <span>Open Workspace</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="px-3.5 py-2 text-xs font-semibold text-[#3C4941] hover:text-[#18201B] hover:bg-[#EBF1EC] rounded-lg transition-colors cursor-pointer"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('register')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#4A6B57] hover:bg-[#385343] rounded-lg shadow-xs transition-colors cursor-pointer"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            className="md:hidden p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="md:hidden py-3 border-t border-slate-200 space-y-1">
            {navLinks.map((link) => {
              const isActive = isLinkActive(link.key, link.route);
              return (
                <button
                  key={link.key}
                  type="button"
                  onClick={() => {
                    handleNavClick(link.key, link.route);
                    setMobileMenuOpen(false);
                  }}
                  className={`block w-full text-left px-3 py-2 text-sm font-medium rounded-lg ${
                    isActive
                      ? 'bg-[#EBF1EC] text-[#385343] font-semibold'
                      : 'text-[#3C4941] hover:bg-[#EBF1EC]/60'
                  }`}
                >
                  {link.label}
                </button>
              );
            })}
            <div className="pt-2 mt-2 border-t border-slate-100 flex gap-2">
              {isAuthenticated ? (
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('dashboard');
                    setMobileMenuOpen(false);
                  }}
                  className="w-full py-2 text-xs font-semibold text-white bg-[#4A6B57] rounded-lg"
                >
                  Open Workspace
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('login');
                      setMobileMenuOpen(false);
                    }}
                    className="flex-1 py-2 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg"
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onNavigate('register');
                      setMobileMenuOpen(false);
                    }}
                    className="flex-1 py-2 text-xs font-semibold text-white bg-[#4A6B57] rounded-lg"
                  >
                    Get Started
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
