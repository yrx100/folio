// SPDX-License-Identifier: MPL-2.0
import { useEffect, useRef, useState } from 'react';
import { ArrowsInSimple, ArrowsOutSimple, Pause, Play, ArrowCounterClockwise } from '@phosphor-icons/react';

function clock(seconds: number) {
  return Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
}

export function DemoPlayer() {
  const media = useRef<HTMLVideoElement>(null);
  const [paused, setPaused] = useState(true);
  const [time, setTime] = useState(0);
  const [length, setLength] = useState(0);
  const [full, setFull] = useState(false);
  const [failed, setFailed] = useState(false);
  const ended = length > 0 && time >= length;
  const Icon = ended ? ArrowCounterClockwise : paused ? Play : Pause;
  const toggle = () => {
    const video = media.current!;
    if (video.paused) void video.play().catch(() => setPaused(true));
    else video.pause();
  };
  useEffect(() => {
    const update = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);

  return (
    <div className="player">
      <video
        src="preview.mp4"
        ref={media}
        autoPlay
        muted
        playsInline
        aria-label="Folio 昼夜切换、编辑照片备注和搜索演示"
        onClick={toggle}
        onPlay={() => setPaused(false)}
        onPause={() => setPaused(true)}
        onLoadedMetadata={(e) => setLength(e.currentTarget.duration)}
        onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
        onError={() => setFailed(true)}
      />
      {failed ? (
        <a href="preview.mp4" download>
          无法播放，下载演示视频
        </a>
      ) : (
        <div className="transport">
          <button aria-label={ended ? '重新播放' : paused ? '播放' : '暂停'} onClick={toggle}>
            <Icon size={20} weight={ended ? 'bold' : 'fill'} />
          </button>
          <span>
            {clock(time)} / {clock(length)}
          </span>
          <input
            type="range"
            aria-label="播放进度"
            aria-valuetext={clock(time)}
            min="0"
            max={length}
            step="any"
            value={time}
            onChange={(e) => {
              media.current!.currentTime = e.target.valueAsNumber;
              setTime(e.target.valueAsNumber);
            }}
          />
          {document.fullscreenEnabled && (
            <button
              aria-label={full ? '退出全屏' : '全屏播放'}
              onClick={(e) => {
                const player = e.currentTarget.closest<HTMLElement>('.player')!;
                const request = document.fullscreenElement
                  ? document.exitFullscreen()
                  : player.requestFullscreen();
                void request.catch(() => {
                  media.current!.controls = true;
                });
              }}
            >
              {full ? <ArrowsInSimple size={21} /> : <ArrowsOutSimple size={21} />}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
