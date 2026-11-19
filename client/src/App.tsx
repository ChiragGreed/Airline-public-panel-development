import { Moon, Sun } from 'lucide-react';
import { useTheme } from './hooks/useTheme';
import { useEffect } from 'react';
import { AuthPanel } from './components/AuthPanel';
import { appPath, appRoute, legacyInlineCallId, legacyInlineClientAddress } from './services/appPath';

export default function App() {
  const route = appRoute();
  const adminLogin = route === '/admin';
  const standaloneReceiver = route === '/receiver';
  const inlineReceiver = route === '/inline' || new URLSearchParams(window.location.search).get('mode') === 'inline';
  const receiverPanel = standaloneReceiver || inlineReceiver;
  const legacyCallId = legacyInlineCallId();
  const legacyClientAddress = legacyInlineClientAddress();
  useEffect(() => { if (adminLogin) window.location.replace(appPath('/')); }, [adminLogin]);
  const { theme, toggleTheme } = useTheme();
  if (adminLogin) return null;
  return (
    <div className={'app-shell airport-shell airline-portal min-h-screen' + (receiverPanel ? ' inline-receiver-shell' : adminLogin ? ' airline-admin-page' : ' airline-login-page')} style={!adminLogin && !receiverPanel ? { backgroundImage: `url("${appPath('/airline/airtransport.png')}")` } : undefined}>
      <header className={'airline-header' + (adminLogin ? ' airline-header-admin' : ' airline-header-login')}>
        <a className="airline-logo" href={appPath('/')} aria-label="Calling App home">
          <img src={appPath('/airline/dial-logo.png')} alt="Delhi International Airport" />
        </a>
        <h1>{inlineReceiver ? 'Inline Receiver Desk' : standaloneReceiver ? 'Calling App Receiver' : 'In-Line Baggage Screening Portal'}</h1>
        <button type="button" onClick={toggleTheme} className="theme-toggle airline-theme-toggle" aria-label={'Switch to ' + (theme === 'dark' ? 'light' : 'dark') + ' theme'}>
          {theme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
        </button>
      </header>
      <main className={receiverPanel ? 'inline-receiver-main' : 'airline-main airline-main-login'}>
        <AuthPanel receiverOnly={receiverPanel} inlineCallId={legacyCallId} inlineClientAddress={legacyClientAddress} />
      </main>
      {!receiverPanel && <footer className="airline-footer">
        <p>In case of operational issues, please contact your operations helpdesk. For technical issues, contact your system administrator.</p>
        <div><span>Calling App · Secure baggage assistance</span><span>Best viewed in Google Chrome</span></div>
      </footer>}
    </div>
  );
}
