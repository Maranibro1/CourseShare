import { useEffect } from 'react';
import { NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useApp, selectUnread, roleOf } from './lib/store';
import { IBolt, ICalendar, ICheck, IGrid, IHome, IPlay, ITrain, ITrophy, IUser, IVideo } from './components/Icons';
import type { Role } from './lib/types';
import { Confetti } from './components/Confetti';
import { Modal } from './components/ui';
import { Welcome } from './screens/Welcome';
import { Onboarding } from './screens/Onboarding';
import { Home } from './screens/Home';
import { Train } from './screens/Train';
import { DrillSession } from './screens/DrillSession';
import { Coach } from './screens/Coach';
import { Play } from './screens/Play';
import { OpportunityScreen, NewOpportunity } from './screens/Opportunity';
import { Rankings } from './screens/Rankings';
import { Me } from './screens/Me';
import { PlayerProfile } from './screens/PlayerProfile';
import { EditProfile } from './screens/EditProfile';
import { NewHighlight } from './screens/NewHighlight';
import { LogGame } from './screens/LogGame';
import { NewPost, PostScreen } from './screens/Posts';
import { Messages, Chat } from './screens/Messages';
import { Notifications } from './screens/Notifications';
import { Hub } from './screens/Hub';
import { Teams, TeamScreen, NewTeam } from './screens/Teams';
import { Leagues, LeagueScreen, NewLeague } from './screens/Leagues';
import { Scout } from './screens/Scout';
import { Tickets, GameScreen, NewGame } from './screens/Tickets';
import { StoreHome, StoreScreen, ProductScreen, Cart, MyStore } from './screens/Store';
import { Sponsors } from './screens/Sponsors';
import { Live, Watch, GoLive } from './screens/Live';
import { Referee, CourseScreen, Officiate } from './screens/Referee';
import { CustomGames } from './screens/CustomGames';
import { Settings } from './screens/Settings';
import { PlayerMode } from './screens/PlayerMode';
import { Assess } from './screens/Assess';
import { RatePlayers, RatePlayer } from './screens/RatePlayer';
import { CreateGame } from './screens/CreateGame';

type Tab = { to: string; label: string; icon: typeof IHome; end?: boolean };

const HOME: Tab = { to: '/', label: 'Home', icon: IHome, end: true };
const RANKS: Tab = { to: '/rankings', label: 'Ranks', icon: ITrophy };
const ME_TAB: Tab = { to: '/me', label: 'Me', icon: IUser };

/** One role per account, so each role gets the tabs it needs. */
export const TABS: Record<Role, Tab[]> = {
  athlete: [HOME, { to: '/train', label: 'Train', icon: ITrain }, { to: '/play', label: 'Play', icon: IPlay }, RANKS, ME_TAB],
  coach: [HOME, { to: '/teams', label: 'Teams', icon: IGrid }, { to: '/play', label: 'Play', icon: IPlay }, RANKS, ME_TAB],
  club: [HOME, { to: '/teams', label: 'Teams', icon: IGrid }, { to: '/play', label: 'Play', icon: IPlay }, RANKS, ME_TAB],
  league: [HOME, { to: '/leagues', label: 'Leagues', icon: ITrophy }, { to: '/tickets', label: 'Games', icon: ICalendar }, ME_TAB],
  referee: [HOME, { to: '/referee', label: 'Courses', icon: ICheck }, { to: '/rate', label: 'Rate', icon: IBolt }, RANKS, ME_TAB],
  fan: [HOME, { to: '/live', label: 'Live', icon: IVideo }, { to: '/tickets', label: 'Tickets', icon: ICalendar }, RANKS, ME_TAB],
};

const NAV_PATHS = [...new Set(Object.values(TABS).flatMap((list) => list.map((t) => t.to))), '/hub'];

function Nav() {
  const unread = useApp(selectUnread);
  const role = useApp((s) => roleOf(s.profile));
  const requests = useApp((s) => s.requests.filter((r) => r.direction === 'in' && r.status === 'pending').length);
  return (
    <nav className="nav" aria-label="Main">
      {TABS[role].map((t) => (
        <NavLink key={t.to} to={t.to} end={t.end} className={({ isActive }) => (isActive ? 'active' : '')}>
          <t.icon />
          {t.label}
          {t.to === '/play' && requests > 0 && <span className="dot">{requests}</span>}
          {t.to === '/' && unread > 0 && <span className="dot">{unread > 9 ? '9+' : unread}</span>}
        </NavLink>
      ))}
    </nav>
  );
}

function Celebration() {
  const c = useApp((s) => s.celebration);
  const clear = useApp((s) => s.clearCelebration);
  const nav = useNavigate();
  if (!c) return null;
  return (
    <>
      <Confetti />
      <Modal open onClose={clear}>
        <div style={{ fontSize: 64 }} className="floaty">
          {c.kind === 'tier' ? '🏅' : c.kind === 'cert' ? '🟨' : c.kind === 'rating' ? '📈' : '⬆️'}
        </div>
        <h1 style={{ marginTop: 6 }}>{c.title}</h1>
        <p className="muted" style={{ margin: '8px 0 18px' }}>
          {c.body}
        </p>
        <div className="btn-row">
          <button className="btn soft" onClick={clear}>
            Nice!
          </button>
          <button
            className="btn grad"
            onClick={() => {
              clear();
              nav(c.kind === 'cert' ? c.link ?? '/referee' : '/me');
            }}
          >
            {c.kind === 'cert' ? 'See certificate' : 'See my card'}
          </button>
        </div>
      </Modal>
    </>
  );
}

function Toast() {
  const toast = useApp((s) => s.toast);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => useApp.setState({ toast: null }), 2600);
    return () => clearTimeout(t);
  }, [toast]);
  if (!toast) return null;
  return (
    <div className="toast" role="status" key={toast.id}>
      {toast.text}
    </div>
  );
}

function useNative() {
  const nav = useNavigate();
  const loc = useLocation();
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    void StatusBar.setStyle({ style: Style.Light }).catch(() => undefined);
    void StatusBar.setBackgroundColor({ color: '#F4F2FF' }).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const sub = CapApp.addListener('backButton', () => {
      // Close an open sheet or dialog first.
      const backdrop = document.querySelector('.backdrop') as HTMLElement | null;
      if (backdrop) {
        backdrop.click();
        return;
      }
      if (loc.pathname === '/' || loc.pathname === '/welcome') void CapApp.minimizeApp();
      else if (NAV_PATHS.includes(loc.pathname)) nav('/');
      else nav(-1);
    });
    return () => {
      void sub.then((h) => h.remove());
    };
  }, [loc.pathname, nav]);
}

function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function App() {
  const hydrated = useApp((s) => s.hydrated);
  const hasProfile = useApp((s) => Boolean(s.profile));
  const loc = useLocation();
  useNative();

  if (!hydrated) {
    return (
      <div className="splash">
        <img className="logo" src="./icon.svg" alt="Sports App" />
      </div>
    );
  }

  if (!hasProfile) {
    return (
      <div className="app">
        <Routes>
          <Route path="/welcome" element={<Welcome />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="*" element={<Navigate to="/welcome" replace />} />
        </Routes>
      </div>
    );
  }

  const showNav = NAV_PATHS.includes(loc.pathname);

  return (
    <div className="app">
      <ScrollTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/train" element={<Train />} />
        <Route path="/drill/:id" element={<DrillSession />} />
        <Route path="/coach" element={<Coach />} />
        <Route path="/play" element={<Play />} />
        <Route path="/player-mode" element={<PlayerMode />} />
        <Route path="/opportunity/:id" element={<OpportunityScreen />} />
        <Route path="/opportunity-new" element={<NewOpportunity />} />
        <Route path="/rankings" element={<Rankings />} />
        <Route path="/me" element={<Me />} />
        <Route path="/player/:id" element={<PlayerProfile />} />
        <Route path="/edit-profile" element={<EditProfile />} />
        <Route path="/highlight-new" element={<NewHighlight />} />
        <Route path="/log-game" element={<LogGame />} />
        <Route path="/post-new" element={<NewPost />} />
        <Route path="/post/:id" element={<PostScreen />} />
        <Route path="/messages" element={<Messages />} />
        <Route path="/chat/:id" element={<Chat />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/hub" element={<Hub />} />
        <Route path="/teams" element={<Teams />} />
        <Route path="/team/:id" element={<TeamScreen />} />
        <Route path="/team-new" element={<NewTeam />} />
        <Route path="/leagues" element={<Leagues />} />
        <Route path="/league/:id" element={<LeagueScreen />} />
        <Route path="/league-new" element={<NewLeague />} />
        <Route path="/scout" element={<Scout />} />
        <Route path="/tickets" element={<Tickets />} />
        <Route path="/game/:id" element={<GameScreen />} />
        <Route path="/game-new" element={<NewGame />} />
        <Route path="/store" element={<StoreHome />} />
        <Route path="/store/:id" element={<StoreScreen />} />
        <Route path="/product/:id" element={<ProductScreen />} />
        <Route path="/cart" element={<Cart />} />
        <Route path="/my-store" element={<MyStore />} />
        <Route path="/sponsors" element={<Sponsors />} />
        <Route path="/live" element={<Live />} />
        <Route path="/watch/:id" element={<Watch />} />
        <Route path="/go-live" element={<GoLive />} />
        <Route path="/referee" element={<Referee />} />
        <Route path="/referee/:sport" element={<CourseScreen />} />
        <Route path="/officiate/:sport" element={<Officiate />} />
        <Route path="/custom-games" element={<CustomGames />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/assess" element={<Assess />} />
        <Route path="/rate" element={<RatePlayers />} />
        <Route path="/rate/:id" element={<RatePlayer />} />
        <Route path="/game-create" element={<CreateGame />} />
        <Route path="/welcome" element={<Navigate to="/" replace />} />
        <Route path="/onboarding" element={<Navigate to="/" replace />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {showNav && <Nav />}
      <Celebration />
      <Toast />
    </div>
  );
}
