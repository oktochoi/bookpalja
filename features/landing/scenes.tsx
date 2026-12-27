// Drawn stand-ins until photos of real printed samples exist. Never shown as real customer photos.
import type { ReactNode } from "react";

const Scene = ({ label, children }: { label: string; children: ReactNode }) => (
  <svg role="img" aria-label={label} viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="block h-full w-full">{children}</svg>
);

/** A person seen from behind, feet at the origin. */
const Person = ({ x, y, s = 1, coat, hair = "#22241F", armUp }: { x: number; y: number; s?: number; coat: string; hair?: string; armUp?: boolean }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-9 0V-30H-1V0ZM1 0V-30H9V0Z" fill="#22241F" />
    {armUp && <path d="M10 -62Q22 -76 25 -98" stroke={coat} strokeWidth="9" strokeLinecap="round" fill="none" />}
    <path d="M-15 -26V-56Q-15 -70 0 -70T15 -56V-26Z" fill={coat} />
    <circle cy="-80" r="10.5" fill={hair} />
  </g>
);

export const NightField = () => (
  <Scene label="밤 운동장에서 휴대폰 불빛을 든 친구들 그림">
    <path fill="#1D2447" d="M0 0H400V300H0Z" />
    <path fill="#2B3568" d="M0 130Q90 95 190 125T400 105V220H0Z" />
    <path fill="#33513F" d="M0 205H400V300H0Z" />
    <path fill="#3F6350" d="M0 240Q200 220 400 240V300H0Z" />
    <path d="M345 205V48" stroke="#11152B" strokeWidth="5" />
    <path d="M328 40H364V54H328Z" fill="#F7F5EF" />
    <path d="M330 54L215 215H400V120L362 54Z" fill="#F4C86B" opacity=".14" />
    {[[40, 40], [92, 72], [150, 30], [210, 62], [262, 26], [20, 96], [296, 84]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.7" fill="#F7F5EF" />)}
    {([[92, 262, "#EBA89C"], [134, 254, "#F7F5EF"], [178, 264, "#3248BE"], [222, 255, "#F4C86B"], [266, 263, "#9CAB91"]] as const).map(([x, y, coat]) => (
      <g key={x}>
        <Person x={x} y={y} s={1.05} coat={coat} armUp />
        <circle cx={x + 26} cy={y - 105} r="13" fill="#FFF3CF" opacity=".28" />
        <circle cx={x + 26} cy={y - 105} r="4" fill="#FFF9E6" />
      </g>
    ))}
  </Scene>
);

export const WinterDusk = () => (
  <Scene label="해 질 녘 바닷가를 걷는 두 사람 그림">
    <path fill="#EBA89C" d="M0 0H400V300H0Z" />
    <path fill="#F2C09A" d="M0 70H400V170H0Z" />
    <circle cx="265" cy="150" r="42" fill="#FBE6B2" />
    <path fill="#4A5FC4" d="M0 150H400V225H0Z" />
    <path d="M232 163H298M222 176H308M240 189H290M228 202H302" stroke="#FBE6B2" strokeWidth="4" strokeLinecap="round" />
    <path fill="#EADFC8" d="M0 214Q130 196 250 218T400 210V300H0Z" />
    <path d="M0 214Q130 196 250 218T400 210" stroke="#F7F5EF" strokeWidth="6" fill="none" />
    <Person x={122} y={266} s={1.15} coat="#3248BE" />
    <Person x={160} y={270} s={1.05} coat="#F7F5EF" hair="#6B4A35" />
  </Scene>
);

export const LunchTable = () => (
  <Scene label="여럿이 둘러앉은 점심 식탁 그림">
    <path fill="#D9B88C" d="M0 0H400V300H0Z" />
    <path d="M0 74H400M0 150H400M0 226H400" stroke="#C9A577" strokeWidth="3" />
    <circle cx="120" cy="108" r="58" fill="#F7F5EF" />
    <circle cx="120" cy="108" r="42" fill="#C94F3D" />
    {[[104, 96], [132, 92], [116, 122], [142, 118]].map(([x, y]) => <rect key={x} x={x - 13} y={y - 6} width="26" height="12" rx="6" fill="#F3D9B0" transform={`rotate(${x % 60} ${x} ${y})`} />)}
    <circle cx="292" cy="92" r="42" fill="#3248BE" />
    <circle cx="292" cy="92" r="31" fill="#FFFDF6" />
    <circle cx="282" cy="86" r="11" fill="#F4C86B" />
    <circle cx="302" cy="100" r="11" fill="#F4C86B" />
    <circle cx="252" cy="218" r="54" fill="#F7F5EF" />
    <path d="M214 218A38 38 0 0 1 290 218Z" fill="#9CAB91" />
    <path d="M214 218A38 38 0 0 0 290 218Z" fill="#F0E2C2" />
    <circle cx="84" cy="232" r="27" fill="#EBA89C" />
    <circle cx="84" cy="232" r="19" fill="#7A3E2D" />
    <path d="M344 178L372 286M356 174L386 282" stroke="#5C4330" strokeWidth="5" strokeLinecap="round" />
  </Scene>
);

export const Picnic = () => (
  <Scene label="잔디밭 돗자리에 앉은 친구들 그림">
    <path fill="#CFE0EA" d="M0 0H400V300H0Z" />
    <path fill="#F7F5EF" d="M52 62Q62 40 86 48Q104 32 122 50Q144 50 140 68H54Q44 68 52 62ZM262 40Q276 22 296 32Q318 26 322 46H262Z" />
    <path fill="#7F9A78" d="M0 138Q110 96 230 132T400 118V300H0Z" />
    <path fill="#9CAB91" d="M0 176Q200 146 400 180V300H0Z" />
    <path d="M330 172V104" stroke="#6B4A35" strokeWidth="9" />
    <circle cx="330" cy="84" r="40" fill="#4F7355" />
    <circle cx="302" cy="104" r="24" fill="#5B8061" />
    <path d="M92 214L284 204L330 270L62 282Z" fill="#F7F5EF" />
    <path d="M140 212L122 279M190 209L186 276M238 206L254 273M80 246L308 236" stroke="#3248BE" strokeWidth="6" opacity=".75" />
    {([[128, 236, "#EBA89C"], [190, 226, "#3248BE"], [250, 232, "#F4C86B"]] as const).map(([x, y, coat]) => (
      <g key={x} transform={`translate(${x} ${y})`}>
        <path d="M-26 10Q0 -8 26 10Q0 22 -26 10Z" fill="#22241F" />
        <path d="M-15 6V-22Q-15 -37 0 -37T15 -22V6Z" fill={coat} />
        <circle cy="-48" r="11" fill="#22241F" />
      </g>
    ))}
  </Scene>
);
