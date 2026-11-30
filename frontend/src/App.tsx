import { useCallback, useEffect, useMemo, useState } from 'react';
import { BoardRewardPayload, DiceBoardModal } from './components/DiceBoardModal';
import { IslandMap } from './components/IslandMap';
import { LeaderboardModal } from './components/LeaderboardModal';
import { QuizModal } from './components/QuizModal';
import { StudentOnboardingModal } from './components/StudentOnboardingModal';
import { TeacherDashboard } from './components/TeacherDashboard';
import { TopHud } from './components/TopHud';
import { BUILDING_CATALOG, GAME_RULES, IslandZoneMeta } from './constants/gameConfig';
import { recordQuizAttempt } from './services/attemptService';
import { fetchTopLeaderboard } from './services/leaderboardService';
import {
  applyBoardGameReward,
  applyQuizOutcome,
  buildDefaultStudent,
  buildStructureOnPlot,
  clearCachedLocalStudent,
  computeQuizOutcome,
  createOrInitStudent,
  getCachedLocalStudent,
  getStudentByIdOrDemo,
  getStudentProfile,
  restoreStudentEnergy,
  sendHeartToClassmate,
  updateStudentIdentity,
  upgradeStructureOnPlot,
} from './services/studentService';
import {
  LeaderboardEntry,
  QuizAnswerDetail,
  QuizOutcome,
  StudentProfile,
  UserRole,
} from './types/game';
import { setSoundEnabled } from './utils/soundEffects';

const ROLE_STORAGE_KEY = 'educity_active_role_v1';

function getInitialRole(): UserRole | null {
  try {
    const raw = localStorage.getItem(ROLE_STORAGE_KEY);
    if (raw === 'student' || raw === 'teacher') return raw;
    return null;
  } catch {
    return null;
  }
}

export default function App() {
  const [role, setRole] = useState<UserRole | null>(() => getInitialRole());
  const [student, setStudent] = useState<StudentProfile | null>(() => getCachedLocalStudent());
  const [isTeacherPreview, setIsTeacherPreview] = useState(false);
  const [previewStudent, setPreviewStudent] = useState<StudentProfile | null>(null);

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(false);
  const [soundOn, setSoundOn] = useState(true);

  const [activeZone, setActiveZone] = useState<IslandZoneMeta | null>(null);
  const [showDiceModal, setShowDiceModal] = useState(false);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [visitingTarget, setVisitingTarget] = useState<StudentProfile | null>(null);

  const activeStudent = isTeacherPreview ? previewStudent : student;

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
    if (role !== 'student' || !student) return;
    let active = true;

    getStudentProfile(student.id).then((remote) => {
      if (active && remote) setStudent(remote);
    });
    refreshLeaderboard();

    return () => {
      active = false;
    };
  }, [role, student?.id, refreshLeaderboard]);

  const handleToggleSound = useCallback(() => {
    setSoundOn((prev) => {
      const next = !prev;
      setSoundEnabled(next);
      return next;
    });
  }, []);

  const handleSelectStudentRole = useCallback(
    async (name: string, className: string) => {
      const profile = await createOrInitStudent(name, className);
      localStorage.setItem(ROLE_STORAGE_KEY, 'student');
      setRole('student');
      setIsTeacherPreview(false);
      setStudent(profile);
      await refreshLeaderboard();
    },
    [refreshLeaderboard]
  );

  const handleSelectTeacherRole = useCallback(() => {
    localStorage.setItem(ROLE_STORAGE_KEY, 'teacher');
    setRole('teacher');
    setIsTeacherPreview(false);
  }, []);

  const handleExitToRoleSelect = useCallback(() => {
    localStorage.removeItem(ROLE_STORAGE_KEY);
    clearCachedLocalStudent();
    setRole(null);
    setStudent(null);
    setIsTeacherPreview(false);
    setPreviewStudent(null);
    setActiveZone(null);
    setShowDiceModal(false);
    setShowLeaderboardModal(false);
    setVisitingTarget(null);
  }, []);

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

  const handleRestEnergy = useCallback(async () => {
    if (!activeStudent) return;
    if (isTeacherPreview) {
      setPreviewStudent((prev) => (prev ? { ...prev, energy: prev.maxEnergy } : prev));
      return;
    }
    const updated = await restoreStudentEnergy(activeStudent);
    setStudent(updated);
  }, [activeStudent, isTeacherPreview]);

  const handleCompleteQuiz = useCallback(
    async (
      correctCount: number,
      totalQuestions: number,
      answers: QuizAnswerDetail[]
    ): Promise<QuizOutcome> => {
      if (!activeStudent || !activeZone) {
        throw new Error('Không tìm thấy hồ sơ học sinh hoặc khu vực bài học.');
      }

      if (isTeacherPreview) {
        const outcome = computeQuizOutcome(
          correctCount,
          totalQuestions,
          activeStudent.greenIndex,
          activeStudent.energy
        );
        const passed = totalQuestions > 0 && correctCount / totalQuestions > 0.5;
        setPreviewStudent((prev) => {
          if (!prev) return prev;
          const prevCompleted = prev.completedZoneIds ?? [];
          return {
            ...prev,
            coins: Math.max(0, prev.coins + outcome.coinsEarned - outcome.environmentPenaltyCoins),
            greenIndex: Math.max(0, Math.min(100, prev.greenIndex + outcome.greenDelta)),
            energy: Math.max(0, prev.energy - outcome.energySpent),
            diceTurns: prev.diceTurns + outcome.diceTurnsEarned,
            competitionScore: prev.competitionScore + outcome.scoreEarned,
            completedZoneIds:
              passed && !prevCompleted.includes(activeZone.id)
                ? [...prevCompleted, activeZone.id]
                : prevCompleted,
          };
        });
        return outcome;
      }

      const { student: updated, outcome } = await applyQuizOutcome(
        activeStudent,
        correctCount,
        totalQuestions,
        activeZone.id
      );
      setStudent(updated);

      await recordQuizAttempt({
        studentId: updated.id,
        studentName: updated.name,
        className: updated.className,
        zoneId: activeZone.id,
        zoneTitle: activeZone.title,
        zone: activeZone.zone,
        topic: activeZone.topic,
        totalQuestions: outcome.totalQuestions,
        correctCount: outcome.correctCount,
        coinsEarned: outcome.coinsEarned,
        scoreEarned: outcome.scoreEarned,
        diceTurnsEarned: outcome.diceTurnsEarned,
        answers,
        completedAt: Date.now(),
      });

      refreshLeaderboard();
      return outcome;
    },
    [activeStudent, activeZone, isTeacherPreview, refreshLeaderboard]
  );

  const handleBuildStructure = useCallback(
    async (plotId: string, buildingType: string) => {
      if (!activeStudent) return;
      if (isTeacherPreview) {
        const blueprint = BUILDING_CATALOG.find((b) => b.type === buildingType);
        if (!blueprint) throw new Error('Công trình không tồn tại.');
        if (activeStudent.coins < blueprint.cost) {
          throw new Error(`Bạn cần ${blueprint.cost} xu để xây ${blueprint.name}.`);
        }
        setPreviewStudent((prev) =>
          prev
            ? {
                ...prev,
                coins: prev.coins - blueprint.cost,
                greenIndex: Math.min(100, prev.greenIndex + blueprint.greenBonus),
                competitionScore: prev.competitionScore + blueprint.scoreBonus,
                buildings: [
                  ...prev.buildings,
                  {
                    plotId,
                    buildingType: blueprint.type,
                    name: blueprint.name,
                    level: 1,
                    builtAt: Date.now(),
                  },
                ],
              }
            : prev
        );
        return;
      }

      const updated = await buildStructureOnPlot(activeStudent, plotId, buildingType);
      setStudent(updated);
      refreshLeaderboard();
    },
    [activeStudent, isTeacherPreview, refreshLeaderboard]
  );

  const handleUpgradeStructure = useCallback(
    async (plotId: string, useDiamonds = false) => {
      if (!activeStudent) return;
      if (isTeacherPreview) {
        const target = activeStudent.buildings.find((b) => b.plotId === plotId);
        if (!target) throw new Error('Không tìm thấy công trình.');
        if (target.level >= GAME_RULES.MAX_BUILDING_LEVEL) {
          throw new Error(`Công trình đã đạt cấp tối đa Lv.${GAME_RULES.MAX_BUILDING_LEVEL}.`);
        }

        if (useDiamonds) {
          const diamondCost = target.level + 1;
          const currentDiamonds = activeStudent.diamonds ?? GAME_RULES.INITIAL_DIAMONDS;
          if (currentDiamonds < diamondCost) {
            throw new Error(`Bạn cần ${diamondCost} Kim cương để nâng cấp.`);
          }
          setPreviewStudent((prev) =>
            prev
              ? {
                  ...prev,
                  diamonds: (prev.diamonds ?? GAME_RULES.INITIAL_DIAMONDS) - diamondCost,
                  greenIndex: Math.min(100, prev.greenIndex + 10),
                  competitionScore: prev.competitionScore + 35,
                  buildings: prev.buildings.map((b) =>
                    b.plotId === plotId ? { ...b, level: b.level + 1 } : b
                  ),
                }
              : prev
          );
          return;
        }

        const cost = GAME_RULES.UPGRADE_BASE_COST * target.level;
        if (activeStudent.coins < cost) {
          throw new Error(`Bạn cần ${cost} xu để nâng cấp.`);
        }
        setPreviewStudent((prev) =>
          prev
            ? {
                ...prev,
                coins: prev.coins - cost,
                greenIndex: Math.min(100, prev.greenIndex + 10),
                competitionScore: prev.competitionScore + 35,
                buildings: prev.buildings.map((b) =>
                  b.plotId === plotId ? { ...b, level: b.level + 1 } : b
                ),
              }
            : prev
        );
        return;
      }

      const updated = await upgradeStructureOnPlot(activeStudent, plotId, useDiamonds);
      setStudent(updated);
      refreshLeaderboard();
    },
    [activeStudent, isTeacherPreview, refreshLeaderboard]
  );

  const handleApplyBoardReward = useCallback(
    async (reward: BoardRewardPayload) => {
      if (!activeStudent) return;
      if (isTeacherPreview) {
        setPreviewStudent((prev) => {
          if (!prev || prev.diceTurns <= 0) return prev;
          return {
            ...prev,
            diceTurns: Math.max(0, prev.diceTurns - 1 + (reward.extraTurns ?? 0)),
            coins: Math.max(0, prev.coins + (reward.coinsDelta ?? 0)),
            diamonds: Math.max(
              0,
              (prev.diamonds ?? GAME_RULES.INITIAL_DIAMONDS) + (reward.diamondsDelta ?? 0)
            ),
            greenIndex: Math.max(0, Math.min(100, prev.greenIndex + (reward.greenDelta ?? 0))),
          };
        });
        return;
      }

      const updated = await applyBoardGameReward(activeStudent, reward);
      setStudent(updated);
      refreshLeaderboard();
    },
    [activeStudent, isTeacherPreview, refreshLeaderboard]
  );

  const handleVisitStudent = useCallback(async (studentId: string) => {
    const target = await getStudentByIdOrDemo(studentId);
    if (!target) return;
    setShowLeaderboardModal(false);
    setVisitingTarget(target);
  }, []);

  const handleSendHeart = useCallback(async () => {
    if (!activeStudent || !visitingTarget) return;
    if (isTeacherPreview) {
      const liked = activeStudent.likedStudentIds ?? [];
      if (liked.includes(visitingTarget.id)) {
        throw new Error('Bạn đã thả tim thành phố này rồi!');
      }
      if (liked.length >= GAME_RULES.MAX_HEARTS_PER_DAY) {
        throw new Error(`Bạn đã dùng hết ${GAME_RULES.MAX_HEARTS_PER_DAY} lượt thả tim hôm nay!`);
      }
      setPreviewStudent((prev) =>
        prev
          ? {
              ...prev,
              coins: prev.coins + GAME_RULES.HEART_REWARD_COINS,
              likedStudentIds: [...(prev.likedStudentIds ?? []), visitingTarget.id],
            }
          : prev
      );
      return;
    }

    const updated = await sendHeartToClassmate(activeStudent, visitingTarget.id);
    setStudent(updated);
    refreshLeaderboard();
  }, [activeStudent, visitingTarget, isTeacherPreview, refreshLeaderboard]);

  const myRank = useMemo(() => {
    if (!activeStudent || leaderboard.length === 0) return null;
    const idx = leaderboard.findIndex((e) => e.id === activeStudent.id);
    return idx >= 0 ? idx + 1 : leaderboard.length + 1;
  }, [activeStudent, leaderboard]);

  // 1. Màn hình chọn vai trò (nếu chưa chọn hoặc học sinh chưa có hồ sơ)
  if (!role || (role === 'student' && !student && !isTeacherPreview)) {
    return (
      <StudentOnboardingModal
        onSelectStudent={handleSelectStudentRole}
        onSelectTeacher={handleSelectTeacherRole}
      />
    );
  }

  // 2. Màn hình Giáo viên riêng biệt
  if (role === 'teacher' && !isTeacherPreview) {
    return (
      <TeacherDashboard
        onLaunchStudentPreview={handleLaunchStudentPreview}
        onExitToRoleSelect={handleExitToRoleSelect}
      />
    );
  }

  if (!activeStudent) {
    return null;
  }

  // 3. Màn hình Học sinh (hoặc Chế độ Giáo viên làm thử như Học sinh)
  return (
    <div className="min-h-screen bg-[#9c79c8] text-slate-800">
      <TopHud
        student={activeStudent}
        myRank={myRank}
        soundOn={soundOn}
        isTeacherPreview={isTeacherPreview}
        onToggleSound={handleToggleSound}
        onRestEnergy={handleRestEnergy}
        onOpenDiceGame={() => setShowDiceModal(true)}
        onOpenLeaderboard={() => setShowLeaderboardModal(true)}
        onUpdateIdentity={handleUpdateIdentity}
        onExitToRoleSelect={handleExitToRoleSelect}
        onReturnToTeacher={handleReturnToTeacher}
      />

      <IslandMap
        studentName={activeStudent.name}
        buildings={activeStudent.buildings}
        completedZoneIds={activeStudent.completedZoneIds ?? []}
        coins={activeStudent.coins}
        diamonds={activeStudent.diamonds ?? GAME_RULES.INITIAL_DIAMONDS}
        energy={activeStudent.energy}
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
        onSelectZone={(zone) => setActiveZone(zone)}
        onBuildStructure={handleBuildStructure}
        onUpgradeStructure={handleUpgradeStructure}
        onOpenLeaderboard={() => setShowLeaderboardModal(true)}
        onRefresh={refreshLeaderboard}
      />

      {activeZone && (
        <QuizModal
          zoneMeta={activeZone}
          availableEnergy={activeStudent.energy}
          isTeacherPreview={isTeacherPreview}
          onClose={() => setActiveZone(null)}
          onCompleteQuiz={handleCompleteQuiz}
        />
      )}

      {showDiceModal && (
        <DiceBoardModal
          coins={activeStudent.coins}
          diamonds={activeStudent.diamonds ?? GAME_RULES.INITIAL_DIAMONDS}
          diceTurns={activeStudent.diceTurns}
          onClose={() => setShowDiceModal(false)}
          onApplyBoardReward={handleApplyBoardReward}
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
