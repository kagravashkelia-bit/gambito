import { useEffect, useState } from 'react';
import { Connect } from './views/Connect';
import { Dashboard, type View } from './views/Dashboard';
import { CloneView } from './views/CloneView';
import { TacticsView } from './views/TacticsView';
import { LessonsView } from './views/LessonsView';
import { ProgressView } from './views/ProgressView';
import { useProfileState } from './lib/useProfile';

const NAV: Array<{ id: View; label: string; icon: string }> = [
  { id: 'dashboard', label: 'Mi perfil', icon: '♞' },
  { id: 'clone', label: 'Mi clon', icon: '♛' },
  { id: 'tactics', label: 'Táctica', icon: '⚔' },
  { id: 'lessons', label: 'Lecciones', icon: '♜' },
  { id: 'progress', label: 'Progreso', icon: '♟' },
];

export default function App() {
  const { profile, progress, setProfile, refreshProgress } = useProfileState();
  const [view, setView] = useState<View>('dashboard');
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [view, connecting]);

  if (!profile || connecting) {
    return (
      <Connect
        hasProfile={Boolean(profile)}
        onCancel={
          profile
            ? () => {
                setConnecting(false);
                setView('dashboard');
              }
            : undefined
        }
        onProfile={(p) => {
          setProfile(p);
          setConnecting(false);
          setView('dashboard');
        }}
      />
    );
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <a className="brand" href="#" onClick={(e) => { e.preventDefault(); setView('dashboard'); }}>
          <span className="brand-mark">♞</span>
          <span>
            Gambito<i>.</i>
          </span>
        </a>
        <nav className="side-nav">
          {NAV.map((item) => (
            <button
              key={item.id}
              className={view === item.id ? 'active' : ''}
              onClick={() => setView(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
              {item.id === 'tactics' && progress.streak > 1 && (
                <span className="nav-streak">🔥{progress.streak}</span>
              )}
            </button>
          ))}
        </nav>
        <div className="side-user">
          <span className="avatar">{profile.displayName.slice(0, 1).toUpperCase()}</span>
          <div>
            <strong>{profile.displayName}</strong>
            <span>{profile.rating} Elo · {profile.platform}</span>
          </div>
        </div>
        <button
          className="btn ghost small"
          onClick={() => setConnecting(true)}
        >
          Cambiar cuenta
        </button>
      </aside>

      <main className="main">
        {view === 'dashboard' && (
          <Dashboard
            profile={profile}
            progress={progress}
            onNavigate={setView}
            onChangeAccount={() => setConnecting(true)}
          />
        )}
        {view === 'clone' && <CloneView profile={profile} onProgress={refreshProgress} />}
        {view === 'tactics' && (
          <TacticsView
            profile={profile}
            solvedIds={progress.tacticsSolved}
            failedIds={progress.tacticsFailed}
            onProgress={refreshProgress}
          />
        )}
        {view === 'lessons' && (
          <LessonsView profile={profile} doneIds={progress.lessonsDone} onProgress={refreshProgress} />
        )}
        {view === 'progress' && <ProgressView profile={profile} progress={progress} />}
      </main>
    </div>
  );
}
