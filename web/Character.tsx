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
        <g ref={mouth} className="hv-mouth">
          <path
            d="M260 241 Q274 249 289 241 C286 252 264 253 260 241Z"
            fill="#bdebf8"
          />
          <path
            d="M262 242 Q275 248 287 242 Q276 251 262 242Z"
            fill="#172836"
          />
        </g>
      </svg>
    </div>
  );
}
