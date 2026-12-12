import { useId, type RefObject } from "react";
import character from "./assets/hualy-personaje.png";

// All pivots and outlines use the 480 × 480 coordinates of the original artwork.
const leftArm =
  "M24 178 H116 Q124 184 126 205 Q133 227 117 246 L110 257 L145 430 H24 Z";
const rightArm = "M341 195 Q353 199 350 212 Q343 231 346 245 H473 V80 H341 Z";
export function Character({
  state = "idle",
  mouth,
}: {
  state?: string;
  mouth?: RefObject<SVGGElement | null>;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const art = "#" + id + "-art";
  return (
    <div className="hv-character" data-state={state} aria-hidden="true">
      <svg viewBox="0 0 480 480" focusable="false">
        <defs>
          <image id={id + "-art"} href={character} width="480" height="480" />
          <clipPath id={id + "-left"}>
            <path d={leftArm} />
          </clipPath>
          <clipPath id={id + "-right"}>
            <path d={rightArm} />
          </clipPath>
          <mask
            id={id + "-body"}
            maskUnits="userSpaceOnUse"
            x="0"
            y="0"
            width="480"
            height="480"
          >
            <rect width="480" height="480" fill="white" />
            <path d={leftArm} fill="black" />
            <path d={rightArm} fill="black" />
          </mask>
          <radialGradient id={id + "-glass"} cx=".56" cy=".6" r=".68">
            <stop stopColor="#200d20" />
            <stop offset=".64" stopColor="#090912" />
            <stop offset="1" stopColor="#242431" />
          </radialGradient>
          <linearGradient id={id + "-reflection"} x2=".1" y2="1">
            <stop stopColor="#d7e6ff" stopOpacity=".38" />
            <stop offset="1" stopColor="#dbecff" stopOpacity="0" />
          </linearGradient>
          <filter id={id + "-light"} x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="6" />
          </filter>
          <g id={id + "-leds"}>
            <rect x="225" y="194" width="19" height="40" rx="9.5" />
            <rect x="295" y="193" width="16" height="38" rx="8" />
          </g>
        </defs>
        <g className="hv-arm hv-raised">
          <g clipPath={"url(#" + id + "-right)"}>
            <use href={art} />
          </g>
        </g>
        <use href={art} mask={"url(#" + id + "-body)"} />
        <g className="hv-arm hv-lowered">
          <g clipPath={"url(#" + id + "-left)"}>
            <use href={art} />
          </g>
        </g>
        {/* Curved glass and independent lights keep the face legible at avatar size. */}
        <path fill={"url(#" + id + "-glass)"}
          d="M187 209 Q188 180 204 173 Q230 160 268 159 Q311 158 324 178 Q337 196 337 230 Q337 252 325 260 Q309 271 267 271 Q213 272 199 257 Q186 246 187 209Z" />
        <path fill={"url(#" + id + "-reflection)"}
          d="M196 184 Q213 163 259 161 Q288 159 307 167 Q242 166 200 217Z" />
        <path fill={"url(#" + id + "-reflection)"} opacity=".56"
          d="M307 172 Q331 182 333 224 L325 222 Q322 192 307 172Z" />
        <g className="hv-eyes">
          <use href={"#" + id + "-leds"} fill="#ff0088" stroke="#ff0088" strokeWidth="6"
            filter={"url(#" + id + "-light)"} />
          <use href={"#" + id + "-leds"} fill="#ff53b9" stroke="#ff1599" strokeWidth="2" />
        </g>
        <path d="M260 242 Q274 253 288 241" fill="none" stroke="#ff7fcd"
          strokeLinecap="round" strokeWidth="4" />
        <g ref={mouth} className="hv-mouth">
          <path d="M259 241 Q274 249 289 240 C286 254 264 255 259 241Z" fill="#ff76c8" />
        </g>
      </svg>
    </div>
  );
}
