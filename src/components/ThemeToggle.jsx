// src/components/ThemeToggle.jsx
import { Sun, Moon } from "lucide-react";
import { useTheme } from "../context/ThemeContext";

export default function ThemeToggle({ showLabel = true, style = {} }) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      className="hover-lift"
      title={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      aria-label={isDark ? "Switch to Light Mode" : "Switch to Dark Mode"}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "0.45rem",
        padding: showLabel ? "0.38rem 0.75rem" : "0.45rem",
        borderRadius: "var(--radius-full)",
        border: "1px solid var(--border-subtle)",
        background: "var(--bg-surface-raised)",
        color: "var(--text-main)",
        fontSize: "0.8rem",
        fontWeight: 600,
        cursor: "pointer",
        transition: "all 0.2s var(--ease)",
        boxShadow: "var(--shadow-xs)",
        ...style,
      }}
    >
      {isDark ? (
        <Sun size={15} color="#fbbf24" style={{ transition: "transform 0.3s ease", transform: "rotate(0deg)" }} />
      ) : (
        <Moon size={15} color="#6366f1" style={{ transition: "transform 0.3s ease", transform: "rotate(0deg)" }} />
      )}
      {showLabel && (
        <span style={{ fontSize: "0.78rem", fontWeight: 600 }}>
          {isDark ? "Light Mode" : "Dark Mode"}
        </span>
      )}
    </button>
  );
}
