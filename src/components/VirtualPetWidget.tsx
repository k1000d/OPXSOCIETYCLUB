import { useEffect, useRef, useState } from 'react';

const PET_IFRAME_URL =
  'https://gify.pet/pet/pet.html?name=node&dob=1797358546&gender=b&element=Water&pet=robot.gif&map=ozwomp.jpg&background=gify.jpg&tablecolor=black&textcolor=black';

const PET_NATIVE_WIDTH = 314;
const PET_NATIVE_HEIGHT = 321;

export function VirtualPetWidget() {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;

    const updateScale = () => {
      const availableWidth = el.clientWidth;
      if (availableWidth > 0 && availableWidth < PET_NATIVE_WIDTH) {
        setScale(availableWidth / PET_NATIVE_WIDTH);
      } else {
        setScale(1);
      }
    };

    updateScale();
    const observer = new ResizeObserver(updateScale);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scaledHeight = Math.round(PET_NATIVE_HEIGHT * scale);

  return (
    <aside
      aria-label="NODE_001:// VIRTUAL PET"
      className="w-full max-w-[316px] border border-[#262626] bg-black/80 font-mono-tech"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#262626] px-3 py-2 text-[11px]">
        <span className="font-semibold tracking-wider text-white">NODE_001:// VIRTUAL PET</span>
        <span className="text-[#737373]">[SANDBOXED]</span>
      </div>

      <div
        ref={viewportRef}
        className="w-full overflow-hidden bg-black"
        style={scale < 1 ? { height: `${scaledHeight}px` } : undefined}
      >
        <div
          className={scale < 1 ? 'origin-top-left' : 'mx-auto w-[314px] h-[321px]'}
          style={
            scale < 1
              ? {
                  width: `${PET_NATIVE_WIDTH}px`,
                  height: `${PET_NATIVE_HEIGHT}px`,
                  transform: `scale(${scale})`,
                }
              : undefined
          }
        >
          <iframe
            title="NODE_001:// VIRTUAL PET"
            src={PET_IFRAME_URL}
            width={PET_NATIVE_WIDTH}
            height={PET_NATIVE_HEIGHT}
            scrolling="no"
            frameBorder={0}
            sandbox="allow-scripts allow-same-origin"
            referrerPolicy="no-referrer"
            className="block h-[321px] w-[314px] border-0 bg-black"
          />
        </div>
      </div>
    </aside>
  );
}
