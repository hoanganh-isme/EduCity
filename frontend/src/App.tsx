import { useCallback, useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { LoginForm } from './components/auth/LoginForm';
import { RegisterForm } from './components/auth/RegisterForm';
import { TeacherLoginForm } from './components/auth/TeacherLoginForm';
import { DiceBoardModal } from './components/DiceBoardModal';
import { IslandMap } from './components/IslandMap';
import { LeaderboardModal } from './components/LeaderboardModal';
import { QuizModal } from './components/QuizModal';
import { TeacherDashboard } from './components/TeacherDashboard';
import { TopHud } from './components/TopHud';
import { CHANCE_CARDS, GAME_RULES, ISLAND_ZONES, IslandZoneMeta } from './constants/gameConfig';
import { useAuth } from './contexts/AuthContext';
import { auth } from './lib/firebase';
import { buildPatch, heartPatch, rollPatch, upgradePatch, type BoardRoll } from './services/cityActions';
import { runCityAction, timedQuizApi } from './services/gameplayApi';
import { quizStudentPatch } from './services/quizOutcome';
import { fetchTopLeaderboard } from './services/leaderboardService';
import { buildDefaultStudent, getOrCreateStudentByUid, getStudentByIdOrDemo, updateStudentIdentity } from './services/studentService';
import type { LeaderboardEntry, QuizOutcome, StudentProfile } from './types/game';
import type { TimedQuiz } from './types/timedQuiz';
import { setSoundEnabled } from './utils/soundEffects';

export default function App() {
  const { user, loading: authLoading, logout } = useAuth();
  const [authMode, setAuthMode] = useState<'login' | 'register' | 'teacher-login'>('login');

  const [student, setStudent] = useState<StudentProfile | null>(null);
  const [loadingStudent, setLoadingStudent] = useState(false);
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

  useEffect(() => {
    if (!user) {
      setStudent(null);
      setIsTeacherPreview(false);
      setPreviewStudent(null);
      setActiveZone(null);
      setResumedQuiz(null);
      setShowDiceModal(false);
      setShowLeaderboardModal(false);
      setVisitingTarget(null);
      return;
    }

    if (user.role !== 'student') return;

    let active = true;
    setLoadingStudent(true);
    getOrCreateStudentByUid(user.uid, user.displayName)
      .then((profile) => {
        if (active) setStudent(profile);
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
  }, [user, refreshLeaderboard]);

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
    setShowLeaderboardModal(false);
    setVisitingTarget(null);
  }, [logout]);

  const handleLaunchStudentPreview = useCallback(() => {
    const demo = buildDefaultStudent('teacher-preview', 'Giáo viên (Làm thử)', 'Preview');
    demo.coins = 220;
    demo.diamonds = 7;
    demo.diceTurns = 3;
    setPreviewStudent(demo);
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

  const handleBuildStructure = useCallback(async (plotId: string, buildingType: string) => {
    if (!activeStudent) return;
    if (isTeacherPreview) {
      setPreviewStudent({ ...activeStudent, ...buildPatch(activeStudent, plotId, buildingType, Date.now()) });
      return;
    }
    const result = await runCityAction({ kind: 'build', plotId, buildingType });
    setStudent(result.student);
    void refreshLeaderboard();
  }, [activeStudent, isTeacherPreview, refreshLeaderboard]);

  const handleUpgradeStructure = useCallback(async (plotId: string, useDiamonds = false) => {
    if (!activeStudent) return;
    if (isTeacherPreview) {
      setPreviewStudent({ ...activeStudent, ...upgradePatch(activeStudent, plotId, useDiamonds) });
      return;
    }
    const expectedLevel = activeStudent.buildings.find((item) => item.plotId === plotId)?.level;
    if (expectedLevel === undefined) throw new Error('Không tìm thấy công trình.');
    const result = await runCityAction({ kind: 'upgrade', plotId, useDiamonds, expectedLevel });
    setStudent(result.student);
    void refreshLeaderboard();
  }, [activeStudent, isTeacherPreview, refreshLeaderboard]);

  const handleBoardRoll = useCallback(async (requestId: string): Promise<BoardRoll> => {
    if (!activeStudent) throw new Error('Không tìm thấy thành phố.');
    if (isTeacherPreview) {
      const { result, patch } = rollPatch(activeStudent, Math.floor(Math.random() * 6) + 1, Math.floor(Math.random() * CHANCE_CARDS.length));
      setPreviewStudent({ ...activeStudent, ...patch });
      return result;
    }
    const result = await runCityAction({ kind: 'roll' }, requestId);
    if (!result.roll) throw new Error('Không tìm thấy kết quả tung xúc xắc.');
    setStudent(result.student);
    void refreshLeaderboard();
    return result.roll;
  }, [activeStudent, isTeacherPreview, refreshLeaderboard]);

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
    setStudent(result.student);
    void refreshLeaderboard();
  }, [activeStudent, visitingTarget, isTeacherPreview, refreshLeaderboard]);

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
      <TeacherDashboard
        onLaunchStudentPreview={handleLaunchStudentPreview}
        onExitToRoleSelect={handleLogout}
      />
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
        onBuildStructure={handleBuildStructure}
        onUpgradeStructure={handleUpgradeStructure}
        onOpenLeaderboard={() => setShowLeaderboardModal(true)}
        onRefresh={refreshLeaderboard}
      />

      {activeZone && (
        <QuizModal
          zoneMeta={activeZone}
          initialQuiz={resumedQuiz}
          previewGreenIndex={isTeacherPreview ? activeStudent.greenIndex : undefined}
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

      {showDiceModal && (
        <DiceBoardModal
          coins={activeStudent.coins}
          diamonds={activeStudent.diamonds ?? GAME_RULES.INITIAL_DIAMONDS}
          diceTurns={activeStudent.diceTurns}
          onClose={() => setShowDiceModal(false)}
          initialPosition={activeStudent.boardPosition ?? 0}
          initialMultiplier={activeStudent.boardMultiplier ?? 1}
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
