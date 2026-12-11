import type { CSSProperties } from "react";
import "./question-text.css";

// Keep all letters in the layout from the start so centered lines stay still.
export function QuestionText({
  text,
  duration = Math.min(1400, text.length * 22),
  waiting = false,
}: {
  text: string;
  duration?: number;
  waiting?: boolean;
}) {
  let offset = 0;
  return (
    <span className="hq-text" data-waiting={waiting || undefined} aria-hidden="true">
      {text.split(/(\s+)/).map((word, i) => {
        if (!word.trim()) {
          offset += word.length;
          return word;
        }
        const start = offset;
        offset += word.length;
        return (
          <span className="hq-word" key={i}>
            {Array.from(word, (letter, j) => (
              <span
                className="hq-letter"
                key={j}
                style={{ "--delay": ((duration * (start + j)) / text.length) + "ms" } as CSSProperties}
              >
                {letter}
              </span>
            ))}
          </span>
        );
      })}
    </span>
  );
}
