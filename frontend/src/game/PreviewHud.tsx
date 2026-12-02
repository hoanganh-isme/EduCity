import { useState, type FormEvent } from 'react';
import { ArrowLeft, ClipboardList, Dices, Leaf, LogOut, Pencil, ShoppingBag, Volume2, VolumeX, Zap } from 'lucide-react';
import type { EnergySettings } from '../types/energy';
import type { StudentProfile } from '../types/game';
import { Sprite } from './sprites';
import './scene.css';

interface Props {
  student: StudentProfile;
  energySettings: EnergySettings;
  soundOn: boolean;
  onSound: () => void;
  onBoard: () => void;
  onShop: () => void;
  onHistory?: () => void;
  onLogout: () => void;
  onUpdateIdentity: (name: string, className: string) => Promise<void>;
  onReturnToTeacher?: () => void;
}

export function PreviewHud({ student, energySettings, soundOn, onSound, onBoard, onShop, onHistory, onLogout, onUpdateIdentity, onReturnToTeacher }: Props) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const { capacity, recoveryAmount, recoveryMinutes } = energySettings;
  const energy = student.energy ?? capacity;
  const energyLabel = `Năng lượng ${energy}/${capacity}`;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const fields = new FormData(event.currentTarget);
    setSaving(true);
    setError('');
    try {
      await onUpdateIdentity(String(fields.get('name') ?? ''), String(fields.get('className') ?? ''));
      setEditing(false);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Không thể lưu hồ sơ.');
    } finally {
      setSaving(false);
    }
  }

  return <header className="edu25d-hud">
    <div className="edu25d-hud-inner">
      <div className="edu25d-brand">
        <span className="edu25d-brand-icon"><Sprite asset="seedling" /></span>
        <div><strong>MATHZONE</strong><span className="edu25d-preview-badge">{student.name} · {student.className}</span></div>
      </div>
      <div className="edu25d-wallet" aria-label="Tài nguyên">
        <span className="edu25d-resource edu25d-resource--coin"><Sprite asset="coin" /><b>{student.coins}</b><span>xu</span></span>
        <span className="edu25d-resource edu25d-resource--gem"><Sprite asset="gem" /><b>{student.diamonds ?? 5}</b></span>
        <span role="group" aria-label={energyLabel} title={`${energyLabel}. Hồi ${recoveryAmount} điểm mỗi ${recoveryMinutes} phút.`}
          className={`edu25d-resource edu25d-resource--energy${energy === 0 ? ' is-empty' : ''}`}>
          <Zap aria-hidden="true" /><b>{energy}/{capacity}</b>
        </span>
        <span className="edu25d-resource edu25d-resource--leaf"><Leaf /><b>{student.greenIndex}%</b><span>Xanh</span></span>
      </div>
      <nav aria-label="Điều khiển MATHZONE" className="edu25d-hud-actions">
        <button type="button" className="edu25d-action edu25d-action--quiet" aria-label="Cửa hàng" onClick={onShop}><ShoppingBag size={18} /><span>Cửa hàng</span></button>
        <button type="button" className="edu25d-action edu25d-action--gold" onClick={onBoard}><Dices size={20} /><span>Board Game</span><b>{student.diceTurns}</b></button>
        {onHistory && <button type="button" className="edu25d-icon-button" aria-label="Lịch sử làm bài" title="Lịch sử làm bài" onClick={onHistory}><ClipboardList size={19} /></button>}
        <button type="button" className="edu25d-icon-button" aria-label={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'} title={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'} onClick={onSound}>
          {soundOn ? <Volume2 size={19} /> : <VolumeX size={19} />}
        </button>
        <details className="edu25d-account">
          <summary aria-label="Tài khoản" title="Tài khoản">{student.name.trim().charAt(0).toLocaleUpperCase('vi-VN')}</summary>
          <div className="edu25d-account-popover">
            <b>{student.name} · {student.className}</b>
            {onReturnToTeacher ? <button type="button" onClick={onReturnToTeacher}><ArrowLeft size={16} /> Màn hình giáo viên</button>
              : <button type="button" onClick={() => setEditing((open) => !open)}><Pencil size={16} /> Sửa tên và lớp</button>}
            {editing && <form onSubmit={save}>
              <label>Tên<input name="name" required defaultValue={student.name} /></label>
              <label>Lớp<input name="className" required defaultValue={student.className} /></label>
              {error && <p role="alert">{error}</p>}
              <button type="submit" className="edu25d-action" disabled={saving}>Lưu hồ sơ</button>
            </form>}
            <button type="button" onClick={onLogout}><LogOut size={16} /> Đăng xuất</button>
          </div>
        </details>
      </nav>
    </div>
  </header>;
}
