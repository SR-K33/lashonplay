import { useEffect } from 'react';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { MotionConfig } from 'motion/react';
import { useProgress } from '@/store/useProgress';
import { AppLayout } from './AppLayout';
import { HomePage } from '@/features/home/HomePage';
import { PracticeHub } from '@/features/practice/PracticeHub';
import { TopicPage } from '@/features/practice/TopicPage';
import { SessionPage } from '@/features/session/SessionPage';
import { SimPage } from '@/features/sim/SimPage';
import { ReviewPage } from '@/features/review/ReviewPage';
import { IdiomsHub } from '@/features/idioms/IdiomsHub';
import { Flashcards } from '@/features/idioms/Flashcards';
import { MatchGame } from '@/features/idioms/MatchGame';
import { MistakesPage } from '@/features/mistakes/MistakesPage';
import { EssayHub } from '@/features/essay/EssayHub';
import { TaskWordsGame } from '@/features/essay/TaskWordsGame';
import { OutlineBuilder } from '@/features/essay/OutlineBuilder';
import { WritingPad } from '@/features/essay/WritingPad';
import { EssayLessonPage } from '@/features/essay/EssayLessons';
import { ModelPairPage } from '@/features/essay/ModelPairPage';
import { ProgressPage } from '@/features/progress/ProgressPage';
import { AboutPage } from '@/features/about/AboutPage';
import { Onboarding } from '@/features/onboarding/Onboarding';
import { FriendsPage } from '@/features/social/FriendsPage';
import { CreateRoomPage } from '@/features/social/CreateRoomPage';
import { RoomPage } from '@/features/social/RoomPage';
import { GroupPage } from '@/features/social/GroupPage';
import { DailyPage } from '@/features/social/DailyPage';
import { DuelPage } from '@/features/social/DuelPage';
import { EssayReviewPage } from '@/features/social/EssayReviewPage';
import { AccountPage } from '@/features/social/AccountPage';
import { JoinGroupPage } from '@/features/social/JoinGroupPage';
import { useProgressReporter, useProgressSync } from '@/social/useSocial';
import { useOfficialPackSync } from '@/social/useOfficialSync';

function Gate({ children }: { children: React.ReactNode }) {
  const onboarded = useProgress((s) => s.profile.onboarded);
  return onboarded ? <>{children}</> : <Navigate to="/welcome" replace />;
}

const router = createBrowserRouter([
  { path: '/welcome', element: <Onboarding /> },
  // מסכי משחק במסך מלא (בלי ניווט)
  { path: '/session', element: <Gate><SessionPage /></Gate> },
  { path: '/sim', element: <Gate><SimPage /></Gate> },
  { path: '/review', element: <Gate><ReviewPage /></Gate> },
  { path: '/idioms/cards', element: <Gate><Flashcards /></Gate> },
  { path: '/idioms/match', element: <Gate><MatchGame /></Gate> },
  { path: '/essay/task-words', element: <Gate><TaskWordsGame /></Gate> },
  { path: '/essay/outline', element: <Gate><OutlineBuilder /></Gate> },
  { path: '/essay/write', element: <Gate><WritingPad /></Gate> },
  { path: '/essay/learn/:id', element: <Gate><EssayLessonPage /></Gate> },
  { path: '/essay/model/:id', element: <Gate><ModelPairPage /></Gate> },
  { path: '/play/new', element: <Gate><CreateRoomPage /></Gate> },
  { path: '/room/:id', element: <Gate><RoomPage /></Gate> },
  { path: '/group/:id', element: <Gate><GroupPage /></Gate> },
  { path: '/daily/:groupId', element: <Gate><DailyPage /></Gate> },
  { path: '/duel/:id', element: <Gate><DuelPage /></Gate> },
  { path: '/essay-review/:id', element: <Gate><EssayReviewPage /></Gate> },
  { path: '/account', element: <AccountPage /> },
  // קישור הזמנה — בלי Gate: הדף עצמו שולח למסך הפתיחה ושומר את הקוד לחזרה
  { path: '/join/:code', element: <JoinGroupPage /> },
  {
    path: '/',
    element: <Gate><AppLayout /></Gate>,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'practice', element: <PracticeHub /> },
      { path: 'practice/:topic', element: <TopicPage /> },
      { path: 'idioms', element: <IdiomsHub /> },
      { path: 'mistakes', element: <MistakesPage /> },
      { path: 'essay', element: <EssayHub /> },
      { path: 'progress', element: <ProgressPage /> },
      { path: 'friends', element: <FriendsPage /> },
      { path: 'about', element: <AboutPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

function ThemeSync() {
  const theme = useProgress((s) => s.settings.theme);
  const textSize = useProgress((s) => s.settings.textSize);
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
  useEffect(() => {
    document.documentElement.dataset.textSize = textSize;
  }, [textSize]);
  return null;
}

function Reporter() {
  useProgressReporter();
  useProgressSync();
  useOfficialPackSync();
  return null;
}

export function App() {
  return (
    <MotionConfig reducedMotion="user">
      <ThemeSync />
      <Reporter />
      <RouterProvider router={router} />
    </MotionConfig>
  );
}
