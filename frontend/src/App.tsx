import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { LoginForm } from './components/auth/LoginForm';
import { RegisterForm } from './components/auth/RegisterForm';
import { TeacherLoginForm } from './components/auth/TeacherLoginForm';
import { DiceBoardModal } from './components/DiceBoardModal';
import { IslandMap } from './components/IslandMap';
import { LeaderboardModal } from './components/LeaderboardModal';
import type { ShopAction } from './components/CityShopModal';
import { TopHud } from './components/TopHud';
import { GAME_RULES, ISLAND_ZONES, IslandZoneMeta } from './constants/gameConfig';
import { useAuth } from './contexts/AuthContext';
import { auth } from './lib/firebase';
import { heartPatch, nextHeartResetAt } from './services/cityActions';
import { answerBoard, rollBoard } from './services/boardPlay';
import { defaultBoardTiles, type BoardRoll, type BoardSettings, type ChallengeSetting } from './types/board';
import { boardApi, communityApi, environmentApi, lessonCatalogApi, runCityAction, timedQuizApi } from './services/gameplayApi';
import { accelerateConstruction, orderConstruction, settleConstruction } from './services/construction';
import { defaultConstruction, type Currency } from './types/cityWorld';
import { defaultEnvironment, defaultShop, visibleLitter } from './types/environment';
import { buyShopItem, useShopItem } from './services/environment';
import { quizStudentPatch } from './services/quizOutcome';
import { buildDefaultStudent, getOrCreateStudentByUid, updateStudentIdentity } from './services/studentService';
import type { LeaderboardEntry, QuizOutcome, StudentProfile, VisitCity } from './types/game';
import type { TimedQuiz } from './types/timedQuiz';
import type { AnimationReward } from './game/BoardScene';
import { setSoundEnabled } from './utils/soundEffects';
import { Sprite } from './game/sprites';

const TeacherDashboard = lazy(() => import('./components/TeacherDashboard')
  .then(({ TeacherDashboard }) => ({ default: TeacherDashboard })));
const LearningScene = lazy(() => import('./game/LearningScene').then(({ LearningScene }) => ({ default: LearningScene })));
const PreviewHud = lazy(() => import('./game/PreviewHud').then(({ PreviewHud }) => ({ default: PreviewHud })));
const BoardScene = lazy(() => import('./game/BoardScene').then(({ BoardScene }) => ({ default: BoardScene })));
const QuizModal = lazy(() => import('./components/QuizModal').then(({ QuizModal }) => ({ default: QuizModal })));
const CityShopModal = lazy(() => import('./components/CityShopModal').then(({ CityShopModal }) => ({ default: CityShopModal })));
const QuizHistoryDialog = lazy(() => import('./game/QuizHistoryDialog').then(({ QuizHistoryDialog }) => ({ default: QuizHistoryDialog })));

const modernGraphics = new URLSearchParams(window.location.search).get('graphics') !== 'classic';
const sceneLoading = <p className="mx-auto max-w-4xl p-6 text-sm font-bold text-emerald-900" role="status">Đang tải cảnh 2.5D…</p>;
function AppLoading({ message }: { message: string }) {
  return <div role="status" className={`flex min-h-screen flex-col items-center justify-center gap-3 px-5 text-center ${modernGraphics
    ? 'bg-gradient-to-b from-emerald-100 to-[#f1f9df] text-emerald-950'
    : 'bg-gradient-to-br from-[#8c68bd] via-[#9c78cc] to-[#7451a8] text-white'}`}>
    {modernGraphics ? <Sprite asset="seedling" style={{ width: 68, height: 68, objectFit: 'contain' }} />
      : <Loader2 className="h-9 w-9 animate-spin" aria-hidden="true" />}
    <p className="text-sm font-bold">{message}</p>
  </div>;
}
function animationReward(before: StudentProfile, after: StudentProfile): AnimationReward {
  return {
    coinsGained: after.coins - before.coins,
    diamondsGained: (after.diamonds ?? GAME_RULES.INITIAL_DIAMONDS) - (before.diamonds ?? GAME_RULES.INITIAL_DIAMONDS),
  };
}

export default function App() {
  const { user, loading: authLoading, logout } = useAuth();
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'teacher-login'>('login');

  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [loadingStudent, setLoadingStudent] = useState(false);
  const [studentError, setStudentError] = useState('');
  const [gameplayError, setGameplayError] = useState('');
  const [reloadStudent, setReloadStudent] = useState(0);
  const [construction, setConstruction] = useState(defaultConstruction);
  const [environment, setEnvironment] = useState(defaultEnvironment);
  const [shop, setShop] = useState(defaultShop);
  const [boardTiles, setBoardTiles] = useState(defaultBoardTiles);
  const [previewBoard, setPreviewBoard] = useState<BoardSettings | null>(null);
  const [previewChallenge, setPreviewChallenge] = useState<ChallengeSetting | null>(null);
  const [shopView, setShopView] = useState<{ tab: 'shop' | 'bag'; zoneId?: string } | null>(null);
  const [lessons, setLessons] = useState<IslandZoneMeta[]>(ISLAND_ZONES);
  const [showQuizHistory, setShowQuizHistory] = useState(false);
  const [pageHidden, setPageHidden] = useState(document.hidden);
  const [cityClockOffset, setCityClockOffset] = useState(0);
  const [isTeacherPreview, setIsTeacherPreview] = useState(false);
  const [previewStudent, setPreviewStudent] = useState<StudentProfile | null>(null);

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myRank, setMyRank] = useState<number | null>(null);
  const [leaderboardError, setLeaderboardError] = useState('');
  const leaderboardRequest = useRef(0);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

  const [activeZone, setActiveZone] = useState<IslandZoneMeta | null>(null);
  const [quizVisible, setQuizVisible] = useState(false);
  const [resumedQuiz, setResumedQuiz] = useState<TimedQuiz | null>(null);
  const [showDiceModal, setShowDiceModal] = useState(false);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [visitingTarget, setVisitingTarget] = useState<VisitCity | null>(null);

  const activeStudent = isTeacherPreview ? previewStudent : student?.id === user?.uid ? student : null;
  const isStaff = user?.role === 'teacher' || user?.role === 'admin';

  useEffect(() => {
    if (!modernGraphics) return;
    const sync = () => setPageHidden(document.hidden);
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, []);

  const refreshLeaderboard = useCallback(async () => {
    const uid = auth?.currentUser?.uid;
    if (!uid) return;
    const sequence = ++leaderboardRequest.current;
    const relevant = () => sequence === leaderboardRequest.current && auth?.currentUser?.uid === uid;
    setLoadingBoard(true);
    setLeaderboardError('');
    try {
      const result = await communityApi.leaderboard();
      if (relevant()) {
        setLeaderboard(result.entries);
        setMyRank(result.rank);
      }
    } catch (error) {
      if (relevant()) {
        setLeaderboardError(error instanceof Error ? error.message : 'Không tải được bảng xếp hạng.');
        setMyRank(null);
      }
    } finally {
      if (relevant()) setLoadingBoard(false);
    }
  }, []);

  const applyCitySnapshot = useCallback((result: Awaited<ReturnType<typeof runCityAction>>) => {
    if (auth?.currentUser?.uid !== result.student.id) return;
    setConstruction(result.construction);
    setEnvironment(result.environment);
    setShop(result.shop);
    setBoardTiles(result.boardTiles);
    setCityClockOffset(result.serverNow - Date.now());
    setStudent((prev) => prev?.id === result.student.id && prev.updatedAt > result.student.updatedAt ? prev : result.student);
  }, []);

  const refreshCity = useCallback(async () => {
    if (user?.role !== 'student') return;
    applyCitySnapshot(await runCityAction({ kind: 'progress' }));
  }, [user?.role, applyCitySnapshot]);

  const nextJobAt = (activeStudent?.buildingJobs ?? []).reduce((time, job) => Math.min(time, job.finishesAt), Infinity);
  const nextPollutionAt = !isTeacherPreview && activeStudent?.lastEnvironmentUpdateAt !== undefined
    ? activeStudent.lastEnvironmentUpdateAt + environment.cycleMinutes * 60_000 : Infinity;
  const heartResetAt = isTeacherPreview ? Infinity : nextHeartResetAt(activeStudent?.heartDay);
  const nextCityUpdateAt = Math.min(nextJobAt, nextPollutionAt, heartResetAt);
  useEffect(() => {
    if (!Number.isFinite(nextCityUpdateAt)) return;
    let active = true;
    let timer: number;
    const complete = () => {
      if (document.hidden && !isTeacherPreview) return;
      if (isTeacherPreview) {
        setPreviewStudent((prev) => prev ? settleConstruction(prev, Date.now()) : prev);
      } else {
        refreshCity().then(() => { if (active) void refreshLeaderboard(); }).catch(() => {
          if (active) timer = window.setTimeout(complete, 5000);
        });
      }
    };
    timer = window.setTimeout(complete, Math.max(200, nextCityUpdateAt - Date.now() - (isTeacherPreview ? 0 : cityClockOffset) + 150));
    return () => { active = false; window.clearTimeout(timer); };
  }, [nextCityUpdateAt, cityClockOffset, isTeacherPreview, refreshCity, refreshLeaderboard]);

  useEffect(() => {
    if (user?.role !== 'student') return;
    const sync = () => { if (!document.hidden) void refreshCity().catch(console.error); };
    document.addEventListener('visibilitychange', sync);
    return () => document.removeEventListener('visibilitychange', sync);
  }, [user?.role, refreshCity]);

  useEffect(() => {
    if (!user) {
      setStudent(null);
      setStudentError('');
      setGameplayError('');
      setLoadingStudent(false);
      leaderboardRequest.current += 1;
      setLeaderboard([]);
      setMyRank(null);
      setLeaderboardError('');
      setLoadingBoard(false);
      setIsTeacherPreview(false);
      setPreviewStudent(null);
      setActiveZone(null);
      setResumedQuiz(null);
      setShowDiceModal(false);
      setShopView(null);
      setLessons(ISLAND_ZONES);
      setShowQuizHistory(false);
      setShowLeaderboardModal(false);
      setVisitingTarget(null);
      return;
    }

    if (user.role !== 'student') return;

    let active = true;
    setLoadingStudent(true);
    setStudentError('');
    setGameplayError('');
    async function initialize(uid: string, displayName: string) {
      let profile: StudentProfile;
      try {
        profile = await getOrCreateStudentByUid(uid, displayName);
      } catch (error) {
        if (active) setStudentError(error instanceof Error ? error.message : 'Không tải được hồ sơ học sinh.');
        return;
      }
      if (!active) return;
      setStudent(profile);

      const [city, resumed, catalog] = await Promise.allSettled([refreshCity(), timedQuizApi.resume(), lessonCatalogApi.load()]);
      if (!active) return;
      const available = catalog.status === 'fulfilled' ? catalog.value : ISLAND_ZONES;
      setLessons(available);
      if (city.status === 'rejected' || resumed.status === 'rejected') {
        const error = city.status === 'rejected' ? city.reason : resumed.status === 'rejected' ? resumed.reason : null;
        setGameplayError(error instanceof Error ? error.message : 'Không thể kết nối tới máy chủ EduCity.');
      }
      if (catalog.status === 'rejected') setGameplayError('Chưa tải được danh mục bài học. Hãy thử lại.');
      if (resumed.status === 'fulfilled' && resumed.value) {
        const quiz = resumed.value;
        const zone = available.find(({ id }) => id === quiz.lessonId) ?? {
          ...ISLAND_ZONES[0], id: quiz.lessonId, title: quiz.title, shortLabel: quiz.title, badge: 'Bài học',
        };
        setResumedQuiz(quiz);
        setActiveZone(zone);
        setQuizVisible(true);
        if (quiz.status === 'completed') void refreshCity().catch(console.error);
      }
      void refreshLeaderboard();
    }
    void initialize(user.uid, user.displayName).finally(() => { if (active) setLoadingStudent(false); });
    return () => { active = false; };
  }, [user, refreshLeaderboard, refreshCity, reloadStudent]);

  const handleToggleSound = useCallback(() => {
    setSoundOn((prev) => {
      const next = !prev;
      setSoundEnabled(next);
      return next;
    });
  }, []);

  const handleLogout = useCallback(async () => {
    await logout();
    setAuthMode('login');
    setStudent(null);
    setIsTeacherPreview(false);
    setPreviewStudent(null);
    setActiveZone(null);
    setResumedQuiz(null);
    setShowDiceModal(false);
    setShopView(null);
    setShowQuizHistory(false);
    setShowLeaderboardModal(false);
    setVisitingTarget(null);
  }, [logout]);

  const handleLaunchStudentPreview = useCallback(() => {
    const demo = buildDefaultStudent('teacher-preview', 'Giáo viên (Làm thử)', 'Preview');
    demo.coins = 220;
    demo.diamonds = 7;
    demo.diceTurns = 3;
    setPreviewStudent(demo);
    void lessonCatalogApi.load().then((entries) => setLessons(entries.filter(({ active }) => active))).catch(console.error);
    setPreviewChallenge(null);
    void boardApi.settings().then(setPreviewBoard).catch(console.error);
    setIsTeacherPreview(true);
    setVisitingTarget(null);
    refreshLeaderboard();
  }, [refreshLeaderboard]);

  const handleReturnToTeacher = useCallback(() => {
    setIsTeacherPreview(false);
    setPreviewStudent(null);
    setActiveZone(null);
    setResumedQuiz(null);
    setShowDiceModal(false);
    setShopView(null);
    setShowLeaderboardModal(false);
    setVisitingTarget(null);
  }, []);

  const handleUpdateIdentity = useCallback(
    async (name: string, className: string) => {
      if (!student || isTeacherPreview) return;
      const updated = await updateStudentIdentity(student, name, className);
      if (auth?.currentUser?.uid !== updated.id) return;
      setStudent((current) => current?.id === updated.id && current.updatedAt > updated.updatedAt ? current : updated);
      void refreshLeaderboard();
    },
    [student, isTeacherPreview, refreshLeaderboard]
  );

  const handleQuizFinished = useCallback((outcome: QuizOutcome, lessonId: string) => {
    if (isTeacherPreview) {
      setPreviewStudent((prev) => prev ? { ...prev, ...quizStudentPatch(prev, outcome, lessonId, Date.now()) } : prev);
      return;
    }
    void refreshCity().catch(console.error);
    void refreshLeaderboard();
  }, [isTeacherPreview, refreshCity, refreshLeaderboard]);

  const handleConstruction = useCallback(async (order: { plotId: string; buildingType: string; expectedLevel: number; currency: Currency }) => {
    if (!activeStudent) throw new Error('Không tìm thấy thành phố.');
    if (isTeacherPreview) {
      const now = Date.now();
      const result = orderConstruction(settleConstruction(activeStudent, now), construction, { ...order, id: crypto.randomUUID() }, now);
      setPreviewStudent(result.student);
      return result.queued;
    }
    const result = await (order.expectedLevel === 0
      ? runCityAction({ kind: 'build', ...order })
      : runCityAction({ kind: 'upgrade', ...order }));
    applyCitySnapshot(result);
    void refreshLeaderboard();
    return result.queued;
  }, [activeStudent, isTeacherPreview, construction, applyCitySnapshot, refreshLeaderboard]);

  const handleAccelerate = useCallback(async (jobId: string) => {
    if (!activeStudent) return;
    if (isTeacherPreview) {
      const now = Date.now();
      setPreviewStudent(accelerateConstruction(settleConstruction(activeStudent, now), construction, jobId, now));
      return;
    }
    applyCitySnapshot(await runCityAction({ kind: 'accelerate', jobId }));
    void refreshLeaderboard();
  }, [activeStudent, isTeacherPreview, construction, applyCitySnapshot, refreshLeaderboard]);

  const handleBoardRoll = useCallback(async (requestId: string, expectedVersion?: number): Promise<BoardRoll & AnimationReward> => {
    if (!activeStudent) throw new Error('Không tìm thấy thành phố.');
    if (isTeacherPreview) {
      if (!previewBoard) throw new Error('Chưa tải được cấu hình Board Game.');
      const { result, student: next, challenge } = rollBoard(activeStudent, previewBoard, environment, requestId,
        (size) => Math.floor(Math.random() * size), Date.now());
      setPreviewStudent(next);
      setPreviewChallenge(challenge);
      return { ...result, ...animationReward(activeStudent, next) };
    }
    const result = await runCityAction({ kind: 'roll', expectedBoardVersion: expectedVersion ?? activeStudent.boardVersion ?? 0 }, requestId);
    if (!result.roll) throw new Error('Không tìm thấy kết quả tung xúc xắc.');
    applyCitySnapshot(result);
    void refreshLeaderboard();
    return { ...result.roll, ...animationReward(activeStudent, result.student) };
  }, [activeStudent, isTeacherPreview, previewBoard, environment, applyCitySnapshot, refreshLeaderboard]);

  const handleBoardAnswer = useCallback(async (challengeId: string, choice: number | null, requestId: string) => {
    if (!activeStudent) throw new Error('Không tìm thấy thành phố.');
    if (isTeacherPreview) {
      if (!previewChallenge || previewChallenge.id !== challengeId) throw new Error('Thử thách đã kết thúc.');
      const result = answerBoard(activeStudent, previewChallenge, choice, environment, Date.now());
      setPreviewStudent(result.student);
      setPreviewChallenge(null);
      return { correct: result.correct, answer: result.answer, ...animationReward(activeStudent, result.student) };
    }
    const result = await runCityAction({ kind: 'board-answer', challengeId, choice }, requestId);
    if (!result.boardAnswer) throw new Error('Không tìm thấy kết quả thử thách.');
    applyCitySnapshot(result);
    void refreshLeaderboard();
    return { ...result.boardAnswer, ...animationReward(activeStudent, result.student) };
  }, [activeStudent, isTeacherPreview, previewChallenge, environment, applyCitySnapshot, refreshLeaderboard]);

  const handleShopAction = useCallback(async (action: ShopAction, requestId: string) => {
    if (!activeStudent) throw new Error('Không tìm thấy thành phố.');
    if (isTeacherPreview) {
      const item = shop.find(({ id }) => id === action.itemId);
      if (!item) throw new Error('Không tìm thấy vật phẩm.');
      setPreviewStudent(action.kind === 'buy' ? buyShopItem(activeStudent, item, action.currency)
        : useShopItem(activeStudent, item, action.zoneId, shop, Date.now(), lessons.some(({ id }) => id === action.zoneId)));
      if (modernGraphics && action.kind === 'use-item') setShopView(null);
      return;
    }
    applyCitySnapshot(await runCityAction(action, requestId));
    if (modernGraphics && action.kind === 'use-item') setShopView(null);
    void refreshLeaderboard();
  }, [activeStudent, isTeacherPreview, lessons, shop, applyCitySnapshot, refreshLeaderboard]);

  const handleVisitStudent = useCallback(async (studentId: string) => {
    const uid = auth?.currentUser?.uid;
    setLeaderboardError('');
    try {
      const target = await communityApi.visitCity(studentId);
      if (auth?.currentUser?.uid !== uid) return;
      setShowLeaderboardModal(false);
      setVisitingTarget(target);
    } catch (error) {
      if (auth?.currentUser?.uid === uid) setLeaderboardError(error instanceof Error ? error.message : 'Không thể thăm đảo.');
    }
  }, []);

  const handleSendHeart = useCallback(async () => {
    if (!activeStudent || !visitingTarget) return;
    if (isTeacherPreview) {
      setPreviewStudent({ ...activeStudent, ...heartPatch(activeStudent, visitingTarget.id) });
      return;
    }
    const result = await runCityAction({ kind: 'heart', targetId: visitingTarget.id });
    applyCitySnapshot(result);
    void refreshLeaderboard();
  }, [activeStudent, visitingTarget, isTeacherPreview, applyCitySnapshot, refreshLeaderboard]);

  // 1. Đang kiểm tra phiên đăng nhập Firebase Auth
  if (authLoading) {
    return <AppLoading message="Đang khôi phục phiên đăng nhập EduCity…" />;
  }

  // 2. Chưa đăng nhập -> Hiển thị màn hình Đăng nhập / Đăng ký / Đăng nhập Giáo viên
  if (!user) {
    if (authMode === 'register') {
      return <RegisterForm onSwitchToLogin={() => setAuthMode('login')} />;
    }
    if (authMode === 'teacher-login') {
      return <TeacherLoginForm onBackToStudentLogin={() => setAuthMode('login')} />;
    }
    return (
      <LoginForm
        onSwitchToRegister={() => setAuthMode('register')}
        onSwitchToTeacherLogin={() => setAuthMode('teacher-login')}
      />
    );
  }

  // 3. Màn hình Giáo viên / Quản trị viên
  if (isStaff && !isTeacherPreview) {
    return (
      <Suspense fallback={<p role="status" className="p-6 text-sm font-bold">Đang tải bảng điều khiển…</p>}>
        <TeacherDashboard onLaunchStudentPreview={handleLaunchStudentPreview} onExitToRoleSelect={handleLogout} />
      </Suspense>
    );
  }

  if (studentError) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-3 bg-violet-50 p-6 text-center">
        <h1 className="font-extrabold text-slate-900">Không tải được thành phố</h1>
        <p role="alert" className="text-sm text-rose-800">{studentError}</p>
        <button type="button" onClick={() => { setStudentError(''); setReloadStudent((count) => count + 1); }}
          className="rounded-xl bg-violet-700 px-4 py-2 font-bold text-white">Thử lại</button>
        <button type="button" onClick={handleLogout} className="text-sm font-semibold">Đăng xuất</button>
      </main>
    );
  }

  // 4. Đang tải hồ sơ học sinh theo UID
  if (loadingStudent || !activeStudent) {
    return <AppLoading message={`Đang tải thành phố của ${user.displayName}…`} />;
  }

  const selectZone = (zone: IslandZoneMeta) => {
    if (!activeZone) {
      setResumedQuiz(null);
      setActiveZone(zone);
    }
    setQuizVisible(true);
  };
  const openBoard = () => setShowDiceModal(true);
  const openShop = () => setShopView({ tab: 'shop' });
  const openLeaderboard = () => setShowLeaderboardModal(true);
  const openCleanup = (zoneId?: string) => setShopView({ tab: 'bag', zoneId });
  const visit = visitingTarget ? {
    target: visitingTarget,
    hasLiked: (activeStudent.likedStudentIds ?? []).includes(visitingTarget.id),
    heartsUsed: (activeStudent.likedStudentIds ?? []).length,
    maxHearts: GAME_RULES.MAX_HEARTS_PER_DAY,
    onSendHeart: handleSendHeart,
    onExitVisit: () => setVisitingTarget(null),
  } : null;
  const boardProps = {
    coins: activeStudent.coins,
    diamonds: activeStudent.diamonds ?? GAME_RULES.INITIAL_DIAMONDS,
    diceTurns: activeStudent.diceTurns,
    onClose: () => setShowDiceModal(false),
    initialPosition: activeStudent.boardPosition ?? 0,
    tiles: isTeacherPreview ? previewBoard?.tiles ?? defaultBoardTiles : boardTiles,
    challenge: activeStudent.boardChallenge,
    onAnswer: handleBoardAnswer,
    onRoll: handleBoardRoll,
  };

  // 5. Màn hình Học sinh (hoặc Chế độ Giáo viên làm thử như Học sinh)
  return (
    <div className={modernGraphics ? `edu25d-page ${pageHidden ? 'is-hidden' : ''}` : 'min-h-screen bg-[#9c79c8] text-slate-800'}>
      {modernGraphics ? <Suspense fallback={sceneLoading}>
        <PreviewHud student={activeStudent} soundOn={soundOn} onSound={handleToggleSound}
          onBoard={openBoard} onShop={openShop} onLogout={handleLogout} onUpdateIdentity={handleUpdateIdentity}
          onHistory={isTeacherPreview ? undefined : () => setShowQuizHistory(true)}
          onReturnToTeacher={isTeacherPreview ? handleReturnToTeacher : undefined} />
      </Suspense> : <TopHud
        student={activeStudent}
        myRank={myRank}
        soundOn={soundOn}
        isTeacherPreview={isTeacherPreview}
        onToggleSound={handleToggleSound}
        onOpenDiceGame={openBoard}
        onOpenShop={openShop}
        environment={environment}
        onOpenLeaderboard={openLeaderboard}
        onUpdateIdentity={handleUpdateIdentity}
        onExitToRoleSelect={handleLogout}
        onReturnToTeacher={handleReturnToTeacher}
      />}

      {gameplayError && <div role="alert" className="mx-auto mt-3 flex max-w-4xl items-center justify-between gap-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-950">
        <span>{gameplayError}</span>
        <button type="button" onClick={() => { setGameplayError(''); setReloadStudent((count) => count + 1); }} className="font-bold underline">Thử lại</button>
      </div>}

      <IslandMap
        studentName={activeStudent.name}
        buildings={activeStudent.buildings}
        completedZoneIds={activeStudent.completedZoneIds ?? []}
        coins={activeStudent.coins}
        diamonds={activeStudent.diamonds ?? GAME_RULES.INITIAL_DIAMONDS}
        competitionScore={activeStudent.competitionScore}
        visitMode={visit}
        onSelectZone={selectZone}
        jobs={activeStudent.buildingJobs ?? []}
        construction={construction}
        cityClockOffset={isTeacherPreview ? 0 : cityClockOffset}
        litter={visibleLitter(activeStudent)}
        plantedTrees={activeStudent.plantedTrees ?? {}}
        needsCleanup={activeStudent.greenIndex < environment.severeThreshold}
        onOpenCleanup={() => openCleanup()}
        onConstruction={handleConstruction}
        onAccelerate={handleAccelerate}
        onOpenLeaderboard={openLeaderboard}
        onRefresh={() => { void refreshCity().catch(console.error); void refreshLeaderboard(); }}
        renderScene={modernGraphics ? (onOpenPlot) => <Suspense fallback={sceneLoading}>
          <LearningScene key={visit?.target.id ?? activeStudent.id}
            student={visit ? { ...activeStudent, ...visit.target, buildingJobs: [] } : activeStudent} visit={visit}
            rank={myRank}
            activeLessonId={activeZone?.id} cityClockOffset={isTeacherPreview ? 0 : cityClockOffset}
            zones={lessons}
            warningThreshold={environment.warningThreshold} onSelectZone={selectZone} onOpenPlot={onOpenPlot}
            onLeaderboard={openLeaderboard} onCleanup={openCleanup} />
        </Suspense> : undefined}
      />

      {activeZone && <Suspense fallback={sceneLoading}>
        <QuizModal
          zoneMeta={activeZone}
          initialQuiz={resumedQuiz}
          previewGreenIndex={isTeacherPreview ? activeStudent.greenIndex : undefined}
          previewCoins={activeStudent.coins}
          modern={modernGraphics}
          onHintPurchased={(cost) => {
            if (isTeacherPreview) setPreviewStudent((prev) => prev ? { ...prev, coins: prev.coins - cost } : prev);
            else void refreshCity().catch(console.error);
          }}
          visible={quizVisible}
          onClose={(keepRunning) => {
            setQuizVisible(false);
            if (!keepRunning) {
              setActiveZone(null);
              setResumedQuiz(null);
            }
          }}
          onFinished={handleQuizFinished}
        />
      </Suspense>}

      {shopView && <Suspense fallback={sceneLoading}><CityShopModal student={activeStudent} items={shop} initialTab={shopView.tab}
        initialZoneId={shopView.zoneId} zones={lessons} modern={modernGraphics}
        onAction={handleShopAction} loadHistory={isTeacherPreview ? undefined : environmentApi.history}
        onClose={() => setShopView(null)} /></Suspense>}

      {showQuizHistory && <Suspense fallback={sceneLoading}><QuizHistoryDialog onClose={() => setShowQuizHistory(false)} /></Suspense>}
      {showDiceModal && (modernGraphics
        ? <Suspense fallback={sceneLoading}><BoardScene {...boardProps} playerId={isTeacherPreview ? undefined : activeStudent.id}
          boardVersion={activeStudent.boardVersion ?? 0} /></Suspense>
        : <DiceBoardModal {...boardProps} />)}

      {showLeaderboardModal && (
        <LeaderboardModal
          entries={leaderboard}
          currentStudentId={activeStudent.id}
          likedStudentIds={activeStudent.likedStudentIds ?? []}
          loading={loadingBoard}
          error={leaderboardError}
          onRefresh={refreshLeaderboard}
          onVisitStudent={handleVisitStudent}
          onClose={() => setShowLeaderboardModal(false)}
        />
      )}
    </div>
  );
}
