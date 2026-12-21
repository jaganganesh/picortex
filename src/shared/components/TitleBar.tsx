import React, { useEffect, useState } from 'react';
import { Copy, Minus, Square, X } from 'lucide-react';

interface TitleBarProps {
  title?: string;
}

export const TitleBar: React.FC<TitleBarProps> = ({ title = 'Picortex' }) => {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    let active = true;
    const api = window.picortex;

    if (api?.isWindowMaximized) {
      void api.isWindowMaximized().then((isMax) => {
        if (active) setMaximized(isMax);
      });
    }

    const onResize = () => {
      if (api?.isWindowMaximized) {
        void api.isWindowMaximized().then((isMax) => {
          if (active) setMaximized(isMax);
        });
      }
    };

    window.addEventListener('resize', onResize);
    return () => {
      active = false;
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const picortexApi = window.picortex;

  return (
    <header
      onDoubleClick={() => {
        picortexApi?.toggleMaximizeWindow?.();
        setMaximized((prev) => !prev);
      }}
      className="app-drag flex h-9 w-full shrink-0 items-center justify-between border-b border-outline-variant/40 bg-surface-container-low select-none"
    >
      <div className="flex items-center gap-2 px-3.5 text-xs font-medium text-on-surface">
        <span className="h-2 w-2 rounded-full bg-primary" />
        <span className="truncate">{title}</span>
      </div>

      <div className="app-no-drag flex h-full items-center">
        <button
          type="button"
          onClick={() => picortexApi?.minimizeWindow?.()}
          title="Minimize"
          aria-label="Minimize"
          className="flex h-full w-10 items-center justify-center text-on-surface-variant transition hover:bg-surface-container-highest hover:text-on-surface"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>

        <button
          type="button"
          onClick={() => {
            picortexApi?.toggleMaximizeWindow?.();
            setMaximized((prev) => !prev);
          }}
          title={maximized ? 'Restore' : 'Maximize'}
          aria-label={maximized ? 'Restore' : 'Maximize'}
          className="flex h-full w-10 items-center justify-center text-on-surface-variant transition hover:bg-surface-container-highest hover:text-on-surface"
        >
          {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
        </button>

        <button
          type="button"
          onClick={() => picortexApi?.closeWindow?.()}
          title="Close"
          aria-label="Close"
          className="flex h-full w-11 items-center justify-center text-on-surface-variant transition hover:bg-red-600 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
};
