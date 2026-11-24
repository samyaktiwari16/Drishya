
import { useState, useEffect } from "react";

function TypingText() {
  const text = "Campus Excellence.";
  const [displayText, setDisplayText] = useState("");

  useEffect(() => {
    let index = 0;

    const interval = setInterval(() => {
      index++;
      setDisplayText(text.slice(0, index));

      if (index >= text.length) {
        clearInterval(interval);
      }
    }, 120);

    return () => clearInterval(interval);
  }, []);

  return (
    <span className="bg-linear-to-r from-emerald-300 to-teal-300 bg-clip-text text-transparent">
      {displayText}
      <span className="animate-pulse text-emerald-300">|</span>
    </span>
  );
}

export default TypingText;
