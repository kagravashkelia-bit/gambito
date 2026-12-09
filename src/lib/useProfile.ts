import { useMemo, useState } from 'react';
import type { Progress, StyleProfile } from './types';
import { clearProfile, loadProfile, loadProgress, saveProfile } from './storage';

export function useProfileState() {
  const [profile, setProfile] = useState<StyleProfile | null>(() => loadProfile());
  const [progress, setProgress] = useState<Progress>(() => loadProgress());

  const api = useMemo(
    () => ({
      setProfile(next: StyleProfile | null) {
        setProfile(next);
        if (next) saveProfile(next);
        else clearProfile();
      },
      refreshProgress() {
        setProgress(loadProgress());
      },
    }),
    [],
  );

  return { profile, progress, setProgress, ...api };
}
