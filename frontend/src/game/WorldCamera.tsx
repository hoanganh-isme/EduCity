import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { LocateFixed, Minus, Pause, Play, Plus } from 'lucide-react';
import { WORLD_HEIGHT, WORLD_WIDTH } from './worldLayout';

const initial = { x: 0, y: 0, zoom: 1 };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
type Point = { x: number; y: number };

export function WorldCamera({ children, motionPaused, onToggleMotion }: {
  children: ReactNode;
  motionPaused: boolean;
  onToggleMotion: () => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: WORLD_WIDTH, height: WORLD_HEIGHT });
  const [pose, setPose] = useState(initial);
  const [dragging, setDragging] = useState(false);
  const fingers = useRef(new Map<number, Point>());
  const origin = useRef<Point | null>(null);
  const blockClick = useRef(false);
  const fit = Math.min(size.width / WORLD_WIDTH, size.height / WORLD_HEIGHT);
  const motionAction = motionPaused ? 'Bật chuyển động trên đảo' : 'Tạm dừng chuyển động trên đảo';

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setSize({
      width: entry.contentRect.width, height: entry.contentRect.height,
    }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  function adjust(delta: { x?: number; y?: number; scale?: number }, focus?: Point) {
    setPose((current) => {
      const zoom = Math.max(1, Math.min(2.5, current.zoom * (delta.scale ?? 1)));
      const ratio = zoom / current.zoom;
      const x = (focus ? focus.x + (current.x - focus.x) * ratio : current.x) + (delta.x ?? 0);
      const y = (focus ? focus.y + (current.y - focus.y) * ratio : current.y) + (delta.y ?? 0);
      const limitX = Math.max(0, (WORLD_WIDTH * fit * zoom - size.width) / 2);
      const limitY = Math.max(0, (WORLD_HEIGHT * fit * zoom - size.height) / 2);
      return { zoom, x: Math.max(-limitX, Math.min(limitX, x)), y: Math.max(-limitY, Math.min(limitY, y)) };
    });
  }

  function down(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || (event.target as Element).closest('[data-camera-control]')) return;
    if (!fingers.current.size) {
      blockClick.current = false;
      origin.current = { x: event.clientX, y: event.clientY };
    }
    fingers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const previous = fingers.current.get(event.pointerId);
    if (!previous) return;
    const next = { x: event.clientX, y: event.clientY };
    const other = [...fingers.current].find(([id]) => id !== event.pointerId)?.[1];
    if (!blockClick.current && !other && origin.current && distance(next, origin.current) < 7) return;
    blockClick.current = true;
    setDragging(true);
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.setPointerCapture(event.pointerId);
    fingers.current.set(event.pointerId, next);
    if (other) {
      const rect = event.currentTarget.getBoundingClientRect();
      adjust({ scale: distance(next, other) / Math.max(1, distance(previous, other)),
        x: (next.x - previous.x) / 2, y: (next.y - previous.y) / 2 },
      { x: (next.x + other.x) / 2 - rect.left - rect.width / 2,
        y: (next.y + other.y) / 2 - rect.top - rect.height / 2 });
    } else {
      adjust({ x: next.x - previous.x, y: next.y - previous.y });
    }
  }

  function end(event: PointerEvent<HTMLDivElement>) {
    if (!fingers.current.delete(event.pointerId)) return;
    if (fingers.current.size === 0) {
      setDragging(false);
      origin.current = null;
    }
  }

  return <div aria-label="Bản đồ tương tác" className={`edu25d-camera ${dragging ? 'is-dragging' : ''} ${motionPaused ? 'is-motion-paused' : ''}`}
    ref={frame} onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
    onLostPointerCapture={end} onPointerLeave={(event) => { if (!event.currentTarget.hasPointerCapture(event.pointerId)) end(event); }}
    onClickCapture={(event) => {
      if (blockClick.current && event.detail > 0 && !(event.target as Element).closest('[data-camera-control]')) {
        event.preventDefault();
        event.stopPropagation();
        blockClick.current = false;
      }
    }}>
    <div className="edu25d-camera-world" data-zoom={pose.zoom.toFixed(2)}
      style={{ width: WORLD_WIDTH, height: WORLD_HEIGHT, transform:
        `translate(calc(-50% + ${pose.x}px), calc(-50% + ${pose.y}px)) scale(${fit * pose.zoom})` }}>
      {children}
    </div>
    <button type="button" className="edu25d-motion-toggle" data-camera-control
      aria-label={motionAction} title={motionAction} onClick={onToggleMotion}>{motionPaused ? <Play /> : <Pause />}</button>
    <div className="edu25d-camera-tools" data-camera-control>
      <button type="button" aria-label="Thu nhỏ" title="Thu nhỏ" disabled={pose.zoom <= 1} onClick={() => adjust({ scale: 1 / 1.25 })}><Minus /></button>
      <button type="button" aria-label="Đặt lại bản đồ" title="Đặt lại bản đồ" onClick={() => setPose(initial)}><LocateFixed /></button>
      <button type="button" aria-label="Phóng to" title="Phóng to" disabled={pose.zoom >= 2.5} onClick={() => adjust({ scale: 1.25 })}><Plus /></button>
    </div>
  </div>;
}
