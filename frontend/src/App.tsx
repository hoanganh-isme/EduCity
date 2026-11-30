import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { LoginForm } from './components/auth/LoginForm';
import { RegisterForm } from './components/auth/RegisterForm';
import { TeacherLoginForm } from './components/auth/TeacherLoginForm';
import { DiceBoardModal } from './components/DiceBoardModal';
import { IslandMap } from './components/IslandMap';
import { LeaderboardModal } from './components/LeaderboardModal';
import { CityShopModal, type ShopAction } from './components/CityShopModal';
import { QuizModal } from './components/QuizModal';
import { TopHud } from './components/TopHud';
import { GAME_RULES, ISLAND_ZONES, IslandZoneMeta } from './constants/gameConfig';
import { useAuth } from './contexts/AuthContext';
import { auth } from './lib/firebase';
import { heartPatch } from './services/cityActions';
import { answerBoard, rollBoard } from './services/boardPlay';
import { defaultBoardTiles, type BoardRoll, type BoardSettings, type ChallengeSetting } from './types/board';
import { boardApi, environmentApi, runCityAction, timedQuizApi } from './services/gameplayApi';
import { accelerateConstruction, orderConstruction, settleConstruction } from './services/construction';
import { defaultConstruction, type Currency } from './types/cityWorld';
import { defaultEnvironment, defaultShop } from './types/environment';
import { buyShopItem, useShopItem } from './services/environment';
import { quizStudentPatch } from './services/quizOutcome';
import { fetchTopLeaderboard } from './services/leaderboardService';
import { buildDefaultStudent, getOrCreateStudentByUid, getStudentByIdOrDemo, updateStudentIdentity } from './services/studentService';
import type { LeaderboardEntry, QuizOutcome, StudentProfile } from './types/game';
import type { TimedQuiz } from './types/timedQuiz';
import { setSoundEnabled } from './utils/soundEffects';

const TeacherDashboard = lazy(() => import('./components/TeacherDashboard')
  .then(({ TeacherDashboard }) => ({ default: TeacherDashboard })));

export default function App() {
  const { user, loading: authLoading, logout } = useAuth();
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'teacher-login'>('login');

  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [loadingStudent, setLoadingStudent] = useState(false);
  const [construction, setConstruction] = useState(defaultConstruction);
  const [environment, setEnvironment] = useState(defaultEnvironment);
  const [shop, setShop] = useState(defaultShop);
  const [boardTiles, setBoardTiles] = useState(defaultBoardTiles);
  const [previewBoard, setPreviewBoard] = useState<BoardSettings | null>(null);
  const [previewChallenge, setPreviewChallenge] = useState<ChallengeSetting | null>(null);
  const [shopTab, setShopTab] = useState<'shop' | 'bag' | null>(null);
  const [cityClockOffset, setCityClockOffset] = useState(0);
  const [isTeacherPreview, setIsTeacherPreview] = useState(false);
  const [previewStudent, setPreviewStudent] = useState<StudentProfile | null>(null);

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

  const [activeZone, setActiveZone] = useState<IslandZoneMeta | null>(null);
  const [quizVisible, setQuizVisible] = useState(false);
  const [resumedQuiz, setResumedQuiz] = useState<TimedQuiz | null>(null);
  const [showDiceModal, setShowDiceModal] = useState(false);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [visitingTarget, setVisitingTarget] = useState<StudentProfile | null>(null);

  const activeStudent = isTeacherPreview ? previewStudent : student;
  const isStaff = user?.role === 'teacher' || user?.role === 'admin';

  const refreshLeaderboard = useCallback(async () => {
    setLoadingBoard(true);
    try {
      const top = await fetchTopLeaderboard(10);
      setLeaderboard(top);
    } finally {
      setLoadingBoard(false);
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
  const nextCityUpdateAt = Math.min(nextJobAt, nextPollutionAt);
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
      setIsTeacherPreview(false);
      setPreviewStudent(null);
      setActiveZone(null);
      setResumedQuiz(null);
      setShowDiceModal(false);
      setShopTab(null);
      setShowLeaderboardModal(false);
      setVisitingTarget(null);
      return;
    }

    if (user.role !== 'student') return;

    let active = true;
    setLoadingStudent(true);
    getOrCreateStudentByUid(user.uid, user.displayName)
      .then((profile) => {
        if (!active) return null;
        setStudent(profile);
        void refreshCity().catch(console.error);
        return timedQuizApi.resume();
      })
      .then((quiz) => {
        if (!active || !quiz) return;
        const zone = ISLAND_ZONES.find(({ id }) => id === quiz.lessonId);
        if (!zone) return;
        setResumedQuiz(quiz);
        setActiveZone(zone);
        setQuizVisible(true);
        if (quiz.status === 'completed') {
          getOrCreateStudentByUid(user.uid, user.displayName).then((updated) => {
            if (active) setStudent(updated);
          }).catch(console.error);
          void refreshLeaderboard();
        }
      })
      .catch(console.error)
      .finally(() => {
        if (active) setLoadingStudent(false);
      });
    refreshLeaderboard();

    return () => {
      active = false;
    };
  }, [user, refreshLeaderboard, refreshCity]);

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
    setShopTab(null);
    setShowLeaderboardModal(false);
    setVisitingTarget(null);
  }, [logout]);

  const handleLaunchStudentPreview = useCallback(() => {
    const demo = buildDefaultStudent('teacher-preview', 'Giáo viên (Làm thử)', 'Preview');
    demo.coins = 220;
    demo.diamonds = 7;
    demo.diceTurns = 3;
    setPreviewStudent(demo);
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
    setShopTab(null);
    setShowLeaderboardModal(false);
    setVisitingTarget(null);
  }, []);

  const handleUpdateIdentity = useCallback(
    async (name: string, className: string) => {
      if (!student || isTeacherPreview) return;
      const updated = await updateStudentIdentity(student, name, className);
      setStudent(updated);
      refreshLeaderboard();
    },
    [student, isTeacherPreview, refreshLeaderboard]
  );

  const handleQuizFinished = useCallback((outcome: QuizOutcome, lessonId: string) => {
    if (isTeacherPreview) {
      setPreviewStudent((prev) => prev ? { ...prev, ...quizStudentPatch(prev, outcome, lessonId) } : prev);
      return;
    }
    if (user?.role === 'student') {
      getOrCreateStudentByUid(user.uid, user.displayName).then((profile) => {
        if (auth?.currentUser?.uid === user.uid) setStudent(profile);
      }).catch(console.error);
      void refreshLeaderboard();
    }
  }, [isTeacherPreview, user, refreshLeaderboard]);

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

  const handleBoardRoll = useCallback(async (requestId: string): Promise<BoardRoll> => {
    if (!activeStudent) throw new Error('Không tìm thấy thành phố.');
    if (isTeacherPreview) {
      if (!previewBoard) throw new Error('Chưa tải được cấu hình Board Game.');
      const { result, student: next, challenge } = rollBoard(activeStudent, previewBoard, environment, requestId,
        (size) => Math.floor(Math.random() * size));
      setPreviewStudent(next);
      setPreviewChallenge(challenge);
      return result;
    }
    const result = await runCityAction({ kind: 'roll', expectedBoardVersion: activeStudent.boardVersion ?? 0 }, requestId);
    if (!result.roll) throw new Error('Không tìm thấy kết quả tung xúc xắc.');
    applyCitySnapshot(result);
    void refreshLeaderboard();
    return result.roll;
  }, [activeStudent, isTeacherPreview, previewBoard, environment, applyCitySnapshot, refreshLeaderboard]);

  const handleBoardAnswer = useCallback(async (challengeId: string, choice: number | null, requestId: string) => {
    if (!activeStudent) throw new Error('Không tìm thấy thành phố.');
    if (isTeacherPreview) {
      if (!previewChallenge || previewChallenge.id !== challengeId) throw new Error('Thử thách đã kết thúc.');
      const result = answerBoard(activeStudent, previewChallenge, choice, environment);
      setPreviewStudent(result.student);
      setPreviewChallenge(null);
      return result;
    }
    const result = await runCityAction({ kind: 'board-answer', challengeId, choice }, requestId);
    if (!result.boardAnswer) throw new Error('Không tìm thấy kết quả thử thách.');
    applyCitySnapshot(result);
    void refreshLeaderboard();
    return result.boardAnswer;
  }, [activeStudent, isTeacherPreview, previewChallenge, environment, applyCitySnapshot, refreshLeaderboard]);

  const handleShopAction = useCallback(async (action: ShopAction, requestId: string) => {
    if (!activeStudent) throw new Error('Không tìm thấy thành phố.');
    if (isTeacherPreview) {
      const item = shop.find(({ id }) => id === action.itemId);
      if (!item) throw new Error('Không tìm thấy vật phẩm.');
      setPreviewStudent(action.kind === 'buy' ? buyShopItem(activeStudent, item, action.currency)
        : useShopItem(activeStudent, item, action.zoneId));
      return;
    }
    applyCitySnapshot(await runCityAction(action, requestId));
    void refreshLeaderboard();
  }, [activeStudent, isTeacherPreview, shop, applyCitySnapshot, refreshLeaderboard]);

  const handleVisitStudent = useCallback(async (studentId: string) => {
    const target = await getStudentByIdOrDemo(studentId);
    if (!target) return;
    setShowLeaderboardModal(false);
    setVisitingTarget(target);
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

  const myRank = useMemo(() => {
    if (!activeStudent || leaderboard.length === 0) return null;
    const idx = leaderboard.findIndex((e) => e.id === activeStudent.id);
    return idx >= 0 ? idx + 1 : leaderboard.length + 1;
  }, [activeStudent, leaderboard]);

  // 1. Đang kiểm tra phiên đăng nhập Firebase Auth
  if (authLoading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-[#8c68bd] via-[#9c78cc] to-[#7451a8] text-white">
        <Loader2 className="h-9 w-9 animate-spin" />
        <p className="mt-3 text-sm font-bold">Đang khôi phục phiên đăng nhập EduCity...</p>
      </div>
    );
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

  // 4. Đang tải hồ sơ học sinh theo UID
  if (loadingStudent || !activeStudent) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-[#8c68bd] via-[#9c78cc] to-[#7451a8] text-white">
        <Loader2 className="h-9 w-9 animate-spin" />
        <p className="mt-3 text-sm font-bold">Đang tải Thành phố Đảo Xanh của {user.displayName}...</p>
      </div>
    );
  }

  // 5. Màn hình Học sinh (hoặc Chế độ Giáo viên làm thử như Học sinh)
  return (
    <div className="min-h-screen bg-[#9c79c8] text-slate-800">
      <TopHud
        student={activeStudent}
        myRank={myRank}
        soundOn={soundOn}
        isTeacherPreview={isTeacherPreview}
        onToggleSound={handleToggleSound}
        onOpenDiceGame={() => setShowDiceModal(true)}
        onOpenShop={() => setShopTab('shop')}
        environment={environment}
        onOpenLeaderboard={() => setShowLeaderboardModal(true)}
        onUpdateIdentity={handleUpdateIdentity}
        onExitToRoleSelect={handleLogout}
        onReturnToTeacher={handleReturnToTeacher}
      />

      <IslandMap
        studentName={activeStudent.name}
        buildings={activeStudent.buildings}
        completedZoneIds={activeStudent.completedZoneIds ?? []}
        coins={activeStudent.coins}
        diamonds={activeStudent.diamonds ?? GAME_RULES.INITIAL_DIAMONDS}
        competitionScore={activeStudent.competitionScore}
        visitMode={
          visitingTarget
            ? {
                target: visitingTarget,
                hasLiked: (activeStudent.likedStudentIds ?? []).includes(visitingTarget.id),
                heartsUsed: (activeStudent.likedStudentIds ?? []).length,
                maxHearts: GAME_RULES.MAX_HEARTS_PER_DAY,
                onSendHeart: handleSendHeart,
                onExitVisit: () => setVisitingTarget(null),
              }
            : null
        }
        onSelectZone={(zone) => {
          if (!activeZone) {
            setResumedQuiz(null);
            setActiveZone(zone);
          }
          setQuizVisible(true);
        }}
        jobs={activeStudent.buildingJobs ?? []}
        construction={construction}
        cityClockOffset={isTeacherPreview ? 0 : cityClockOffset}
        litter={activeStudent.litter ?? {}}
        plantedTrees={activeStudent.plantedTrees ?? {}}
        needsCleanup={activeStudent.greenIndex < environment.severeThreshold}
        onOpenCleanup={() => setShopTab('bag')}
        onConstruction={handleConstruction}
        onAccelerate={handleAccelerate}
        onOpenLeaderboard={() => setShowLeaderboardModal(true)}
        onRefresh={() => { void refreshCity().catch(console.error); void refreshLeaderboard(); }}
      />

      {activeZone && (
        <QuizModal
          zoneMeta={activeZone}
          initialQuiz={resumedQuiz}
          previewGreenIndex={isTeacherPreview ? activeStudent.greenIndex : undefined}
          previewCoins={activeStudent.coins}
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
      )}

      {shopTab && <CityShopModal student={activeStudent} items={shop} initialTab={shopTab}
        onAction={handleShopAction} loadHistory={isTeacherPreview ? undefined : environmentApi.history}
        onClose={() => setShopTab(null)} />}

      {showDiceModal && (
        <DiceBoardModal
          coins={activeStudent.coins}
          diamonds={activeStudent.diamonds ?? GAME_RULES.INITIAL_DIAMONDS}
          diceTurns={activeStudent.diceTurns}
          onClose={() => setShowDiceModal(false)}
          initialPosition={activeStudent.boardPosition ?? 0}
          tiles={isTeacherPreview ? previewBoard?.tiles ?? defaultBoardTiles : boardTiles}
          challenge={activeStudent.boardChallenge}
          onAnswer={handleBoardAnswer}
          onRoll={handleBoardRoll}
        />
      )}

      {showLeaderboardModal && (
        <LeaderboardModal
          entries={leaderboard}
          currentStudentId={activeStudent.id}
          likedStudentIds={activeStudent.likedStudentIds ?? []}
          loading={loadingBoard}
          onRefresh={refreshLeaderboard}
          onVisitStudent={handleVisitStudent}
          onClose={() => setShowLeaderboardModal(false)}
        />
      )}
    </div>
  );
}
