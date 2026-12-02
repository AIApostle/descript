import { ArrowUpRight, Fingerprint, Menu, Moon, Sun, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';

const links = [
  { label: 'Product', to: '/#product' },
  { label: 'How it works', to: '/#workflow' },
  { label: 'Developers', to: '/#developers' },
  { label: 'Documentation', to: '/docs' },
];

export default function Navigation() {
  const [menuOpen, setMenuOpen] = useState(false);
  const { isAuthenticated } = useAuth();
  const { isDarkMode, toggleTheme } = useTheme();
  const destination = isAuthenticated ? '/dashboard' : '/login';

  return (
    <header className="public-nav">
      <nav className="public-nav-inner" aria-label="Main navigation">
        <Link to="/" className="public-brand" aria-label="Descript home">
          <span className="public-brand-mark"><Fingerprint className="h-4 w-4" /></span>
          <span>Descript</span>
        </Link>

        <div className="public-nav-links">
          {links.map((link) => (
            <Link key={link.label} to={link.to}>{link.label}</Link>
          ))}
        </div>

        <div className="public-nav-actions">
          <button
            type="button"
            className="theme-toggle"
            onClick={toggleTheme}
            aria-label={`Switch to ${isDarkMode ? 'light' : 'dark'} theme`}
          >
            {isDarkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
          <Link className="public-primary-link" to={destination}>
            {isAuthenticated ? 'Open console' : 'Sign in'}
            <ArrowUpRight className="h-4 w-4" />
          </Link>
          <button
            type="button"
            className="mobile-menu-toggle"
            aria-label={menuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>
      {menuOpen && (
        <div className="mobile-nav-panel">
          {links.map((link) => (
            <Link key={link.label} to={link.to} onClick={() => setMenuOpen(false)}>{link.label}</Link>
          ))}
          <Link className="mobile-nav-cta" to={destination} onClick={() => setMenuOpen(false)}>
            {isAuthenticated ? 'Open console' : 'Sign in'}
          </Link>
        </div>
      )}
    </header>
  );
}
