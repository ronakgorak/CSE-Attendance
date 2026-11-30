// src/pages/CalendarView.jsx
import { useEffect, useMemo, useState } from "react";
import {
  Calendar as CalendarIcon,
  Clock,
  ChevronLeft,
  ChevronRight,
  Users,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Share2,
  ArrowLeft,
  BookOpen,
  Sparkles,
} from "lucide-react";
import { useSession } from "../context/SessionContext";
import { getAllAttendanceForSection, getHolidays, todayStr, getEffectiveRoster } from "../firestoreHelpers";
import { SECTIONS } from "../data/sections";
import ThemeToggle from "../components/ThemeToggle";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const WEEKDAY_HEADERS = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

const getStatus = (v) => (typeof v === "string" ? v : v?.status);

export default function CalendarView() {
  const { sectionId } = useSession();
  const [records, setRecords] = useState(null);
  const [holidays, setHolidays] = useState([]);
  const [roster, setRoster] = useState([]);
  const [viewYear, setViewYear] = useState(new Date().getFullYear());
  const [viewMonth, setViewMonth] = useState(new Date().getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr());
  const [expandedSession, setExpandedSession] = useState(null);
  const [copiedMsg, setCopiedMsg] = useState("");

  useEffect(() => {
    if (!sectionId) return;
    getAllAttendanceForSection(sectionId).then(setRecords);
    getHolidays(sectionId).then((h) => setHolidays(h || []));
    getEffectiveRoster(sectionId).then(setRoster).catch(() => {
      setRoster(SECTIONS[sectionId]?.roster || []);
    });
  }, [sectionId]);

  const holidayMap = useMemo(() => {
    const map = {};
    (holidays || []).forEach((h) => {
      map[h.date] = h;
    });
    return map;
  }, [holidays]);

  // Group records by date -> array of session records
  const byDate = useMemo(() => {
    const map = {};
    (records || []).forEach((rec) => {
      if (!map[rec.date]) map[rec.date] = [];
      map[rec.date].push(rec);
    });
    return map;
  }, [records]);

  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const firstWeekday = new Date(viewYear, viewMonth, 1).getDay(); // 0 = Sun

  const goToMonth = (delta) => {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 0) {
      m = 11;
      y -= 1;
    }
    if (m > 11) {
      m = 0;
      y += 1;
    }
    setViewMonth(m);
    setViewYear(y);
  };

  const dateStr = (day) =>
    `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  const selectedDayRecords = byDate[selectedDate] || [];
  const selectedDayIsSunday = selectedDate ? new Date(selectedDate + "T00:00:00").getDay() === 0 : false;
  const selectedDayHoliday = holidayMap[selectedDate];

  const cells = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const handleCopySummary = (rec) => {
    const details = rec.classDetails;
    const recs = rec.records || {};
    const presentRolls = [];
    const absentRolls = [];
    Object.entries(recs).forEach(([roll, v]) => {
      if (getStatus(v) === "present") presentRolls.push(roll.slice(-2));
      else absentRolls.push(roll.slice(-2));
    });
    const total = presentRolls.length + absentRolls.length;
    const pct = total === 0 ? "0" : ((presentRolls.length / total) * 100).toFixed(1);
    const label = details ? `${details.subject} (${details.time || ""})` : rec.session;
    const text = `${sectionId} Attendance ${selectedDate} · ${label}\nPresent (${presentRolls.length}/${total}) - ${pct}%:\n${presentRolls.join(", ")}\n\nAbsent (${absentRolls.length}):\n${absentRolls.join(", ")}`;
    navigator.clipboard.writeText(text);
    setCopiedMsg("Copied summary to clipboard!");
    setTimeout(() => setCopiedMsg(""), 2500);
  };

  return (
    <div style={styles.page}>
      {/* ── Top Navigation Bar ────────────────────────────────────────── */}
      <header style={styles.header} className="glass-panel fade-in-up">
        <div style={styles.headerContent}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.8rem" }}>
            <div style={styles.headerIcon}>
              <CalendarIcon size={22} color="var(--primary)" />
            </div>
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <h1 style={styles.title}>{sectionId} Attendance History</h1>
                <span style={styles.sectionBadge}>History Archive</span>
              </div>
              <p style={styles.subtitle}>
                Browse historical roll call records, subject sessions, and holiday records by date
              </p>
            </div>
          </div>

          <div style={styles.headerActions}>
            <ThemeToggle />
            <a href="/dashboard" style={styles.btnNavOutline}>
              <ArrowLeft size={15} style={{ marginRight: "4px" }} />
              Section Roll Call
            </a>
            <a href="/analytics" style={styles.btnNavOutline}>
              📊 Analytics
            </a>
          </div>
        </div>
      </header>

      {/* ── Main 2-Column Layout ────────────────────────────────────────── */}
      <div style={styles.twoColLayout} className="two-col-mobile-stack">
        {/* Left Column: Interactive Month Calendar */}
        <div style={styles.calendarCard} className="glass-panel fade-in-up fade-in-up-delay-1">
          {/* Month Navigation */}
          <div style={styles.monthNav}>
            <button
              type="button"
              style={styles.navBtn}
              className="hover-lift"
              onClick={() => goToMonth(-1)}
              title="Previous Month"
            >
              <ChevronLeft size={18} />
            </button>
            <div style={styles.monthLabel}>
              {MONTH_NAMES[viewMonth]} <span style={{ color: "var(--primary)" }}>{viewYear}</span>
            </div>
            <button
              type="button"
              style={styles.navBtn}
              className="hover-lift"
              onClick={() => goToMonth(1)}
              title="Next Month"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          {/* Weekday headers */}
          <div style={styles.weekHeadersRow}>
            {WEEKDAY_HEADERS.map((d, i) => (
              <span
                key={d}
                style={{
                  ...styles.weekHeaderCell,
                  color: i === 0 ? "var(--danger)" : "var(--text-muted)",
                }}
              >
                {d}
              </span>
            ))}
          </div>

          {/* Calendar Grid */}
          <div style={styles.calendarGrid}>
            {cells.map((day, idx) => {
              if (day === null) return <div key={idx} style={styles.emptyDayCell} />;
              const ds = dateStr(day);
              const dayRecs = byDate[ds] || [];
              const hasClasses = dayRecs.length > 0;
              const isSelected = ds === selectedDate;
              const isToday = ds === todayStr();
              const isSun = new Date(ds + "T00:00:00").getDay() === 0;
              const isHol = !!holidayMap[ds] || isSun;

              return (
                <button
                  key={`${viewYear}-${viewMonth}-${day}`}
                  type="button"
                  className="hover-lift"
                  onClick={() => setSelectedDate(ds)}
                  style={{
                    ...styles.dayButton,
                    ...(isSelected ? styles.dayButtonSelected : {}),
                    ...(isToday && !isSelected ? styles.dayButtonToday : {}),
                    ...(isHol && !isSelected ? styles.dayButtonHoliday : {}),
                  }}
                >
                  <span
                    style={{
                      fontWeight: isSelected || isToday ? 700 : 500,
                      color: isSelected
                        ? "#ffffff"
                        : isToday
                        ? "var(--primary)"
                        : isSun
                        ? "#b45309"
                        : "var(--text-main)",
                    }}
                  >
                    {day}
                  </span>

                  {/* Badges / Dots */}
                  <div style={styles.dayDotsRow}>
                    {hasClasses && (
                      <span
                        style={{
                          ...styles.dot,
                          background: isSelected ? "#ffffff" : "var(--primary)",
                        }}
                        title={`${dayRecs.length} classes posted`}
                      />
                    )}
                    {isHol && (
                      <span
                        style={{
                          ...styles.dot,
                          background: isSelected ? "#fef08a" : "#f59e0b",
                        }}
                        title={isSun ? "Sunday Weekend" : "Holiday"}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Legend */}
          <div style={styles.legendRow}>
            <div style={styles.legendItem}>
              <span style={{ ...styles.legendDot, background: "var(--primary)" }} />
              <span>Classes Posted</span>
            </div>
            <div style={styles.legendItem}>
              <span style={{ ...styles.legendDot, background: "#f59e0b" }} />
              <span>Sunday / Holiday</span>
            </div>
            <div style={styles.legendItem}>
              <span style={{ ...styles.legendRing, borderColor: "var(--primary)" }} />
              <span>Today</span>
            </div>
          </div>
        </div>

        {/* Right Column: Selected Date Sessions & Detail Breakdown */}
        <div style={styles.detailsCard} className="glass-panel fade-in-up fade-in-up-delay-2">
          {/* Header of Detail Panel */}
          <div style={styles.detailHeader}>
            <div>
              <div style={styles.dateBadge}>
                {new Date(selectedDate + "T00:00:00").toLocaleDateString(undefined, {
                  weekday: "long",
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
              </div>
              <h3 style={styles.detailTitle}>
                {selectedDayRecords.length > 0
                  ? `${selectedDayRecords.length} Class Period${selectedDayRecords.length === 1 ? "" : "s"} Held`
                  : selectedDayIsSunday
                  ? "Sunday — College Holiday"
                  : selectedDayHoliday
                  ? "Marked College Holiday"
                  : "No Attendance Recorded"}
              </h3>
            </div>

            {selectedDayRecords.length > 0 && (
              <span style={styles.classesBadge}>
                {selectedDayRecords.length} Session{selectedDayRecords.length === 1 ? "" : "s"}
              </span>
            )}
          </div>

          {copiedMsg && (
            <div style={styles.toastNotice} className="fade-in-up">
              <CheckCircle2 size={16} color="var(--primary)" />
              <span>{copiedMsg}</span>
            </div>
          )}

          {/* Holiday or Sunday Notification */}
          {(selectedDayHoliday || selectedDayIsSunday) && (
            <div style={styles.holidayNoticeBox}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <span style={{ fontSize: "1.2rem" }}>☕</span>
                <div>
                  <strong>{selectedDayIsSunday ? "Sunday (Weekly Off)" : selectedDayHoliday.reason || "College Holiday"}</strong>
                  <div style={{ fontSize: "0.78rem", color: "#92400e", marginTop: "2px" }}>
                    Marked day off · Excluded from student cumulative shortage calculations
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Empty state if no records and not holiday */}
          {selectedDayRecords.length === 0 && !selectedDayHoliday && !selectedDayIsSunday && (
            <div style={styles.emptyDetailState}>
              <Clock size={36} color="var(--text-muted)" style={{ margin: "0 auto 0.8rem", opacity: 0.6 }} />
              <h4 style={{ margin: "0 0 0.3rem", fontSize: "1rem" }}>No attendance posted</h4>
              <p style={{ margin: 0, fontSize: "0.85rem", color: "var(--text-muted)", maxWidth: "340px" }}>
                No roll call was recorded for {sectionId} on this date.
              </p>
            </div>
          )}

          {/* List of class sessions held on this date */}
          {selectedDayRecords.length > 0 && (
            <div style={styles.sessionList}>
              {selectedDayRecords.map((rec, idx) => {
                const details = rec.classDetails;
                const recs = rec.records || {};
                const presentCount = Object.values(recs).filter((v) => getStatus(v) === "present").length;
                const totalCount = Object.keys(recs).length;
                const pct = totalCount === 0 ? 0 : ((presentCount / totalCount) * 100).toFixed(1);
                const isGood = Number(pct) >= 75;
                const isExpanded = expandedSession === idx;

                const absentStudents = Object.entries(recs)
                  .filter(([_, v]) => getStatus(v) === "absent")
                  .map(([roll]) => {
                    const student = roster.find((s) => s.rollNumber === roll);
                    return { rollNumber: roll, name: student?.name || "" };
                  });

                return (
                  <div key={idx} style={styles.sessionCard} className="hover-lift">
                    {/* Top Row: Subject Title, Type Badge, Hours */}
                    <div style={styles.sessionCardTop}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap", marginBottom: "0.3rem" }}>
                          <span style={styles.sessionTypeBadge(details?.type)}>
                            {details?.type === "lab" ? "🔬 LAB (3H)" : "CLASS"}
                          </span>
                          {details?.time && (
                            <span style={styles.sessionTimeBadge}>
                              <Clock size={12} style={{ marginRight: "3px" }} />
                              {details.time}
                            </span>
                          )}
                          {rec.semester && (
                            <span style={styles.sessionSemBadge}>{rec.semester}</span>
                          )}
                        </div>
                        <h4 style={styles.sessionSubject}>
                          {details?.subject || (rec.session === "morning" ? "Morning Session" : "Afternoon Session")}
                          {details?.subjectFull && (
                            <span style={styles.sessionSubjectFull}> — {details.subjectFull}</span>
                          )}
                        </h4>
                        {details?.faculty && (
                          <div style={styles.sessionFaculty}>
                            <Users size={13} color="var(--text-muted)" style={{ marginRight: "4px" }} />
                            <span>Faculty In-Charge: <strong>{details.faculty}</strong></span>
                            {details?.subjectCode && (
                              <span style={styles.subCodePill}>{details.subjectCode}</span>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Percentage & Count Badge */}
                      <div style={{ textAlign: "right" }}>
                        <span style={{ fontSize: "1.25rem", fontWeight: 800, color: isGood ? "var(--primary)" : "var(--danger)", fontFamily: "var(--mono)" }}>
                          {pct}%
                        </span>
                        <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                          <strong style={{ color: "var(--primary)" }}>{presentCount}</strong> / {totalCount} Present
                        </div>
                      </div>
                    </div>

                    {/* Progress Bar */}
                    <div style={styles.progressBarTrack}>
                      <div
                        style={{
                          ...styles.progressBarFill,
                          width: `${pct}%`,
                          background: isGood
                            ? "linear-gradient(90deg, #10b981, #059669)"
                            : "linear-gradient(90deg, #f43f5e, #e11d48)",
                        }}
                      />
                    </div>

                    {/* Actions Row */}
                    <div style={styles.sessionCardBottom}>
                      <button
                        type="button"
                        style={styles.btnSmallAction}
                        onClick={() => setExpandedSession(isExpanded ? null : idx)}
                      >
                        {isExpanded ? "Hide Absent Students" : `View Absentees (${absentStudents.length})`}
                      </button>

                      <button
                        type="button"
                        style={styles.btnSmallAction}
                        onClick={() => handleCopySummary(rec)}
                      >
                        <Share2 size={13} style={{ marginRight: "4px" }} />
                        Copy WhatsApp Summary
                      </button>
                    </div>

                    {/* Expandable Absent List */}
                    {isExpanded && (
                      <div style={styles.absentDrawer} className="fade-in-up">
                        <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "var(--danger)", marginBottom: "0.4rem" }}>
                          Absent Students ({absentStudents.length}):
                        </div>
                        {absentStudents.length === 0 ? (
                          <p style={{ margin: 0, fontSize: "0.8rem", color: "var(--primary)", fontWeight: 600 }}>
                            🎉 100% Attendance! No students absent.
                          </p>
                        ) : (
                          <div style={styles.absentPillGrid}>
                            {absentStudents.map((s) => (
                              <div key={s.rollNumber} style={styles.absentPill}>
                                <span style={styles.absentPillRoll}>{s.rollNumber.slice(-2)}</span>
                                <span style={styles.absentPillText}>{s.name || s.rollNumber}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    padding: "1.5rem",
    maxWidth: "1140px",
    margin: "0 auto",
    display: "flex",
    flexDirection: "column",
    gap: "1.2rem",
  },
  header: {
    borderRadius: "var(--radius-lg)",
    padding: "1.2rem 1.6rem",
  },
  headerContent: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "1rem",
  },
  headerIcon: {
    width: "44px",
    height: "44px",
    borderRadius: "var(--radius-md)",
    background: "var(--primary-light)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    border: "1px solid var(--primary-border)",
  },
  title: {
    margin: 0,
    fontSize: "1.35rem",
    fontWeight: 800,
    color: "var(--text-main)",
    letterSpacing: "-0.02em",
  },
  sectionBadge: {
    background: "rgba(15, 23, 42, 0.06)",
    color: "var(--text-muted)",
    padding: "0.2rem 0.55rem",
    borderRadius: "var(--radius-full)",
    fontSize: "0.74rem",
    fontWeight: 700,
  },
  subtitle: {
    margin: "0.2rem 0 0",
    color: "var(--text-muted)",
    fontSize: "0.85rem",
  },
  headerActions: {
    display: "flex",
    gap: "0.5rem",
    flexWrap: "wrap",
  },
  btnNavOutline: {
    display: "inline-flex",
    alignItems: "center",
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    color: "var(--text-main)",
    padding: "0.45rem 0.85rem",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.82rem",
    fontWeight: 600,
    textDecoration: "none",
    transition: "all 0.15s ease",
  },
  twoColLayout: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(360px, 1fr))",
    gap: "1.2rem",
    alignItems: "start",
  },
  calendarCard: {
    borderRadius: "var(--radius-lg)",
    padding: "1.4rem",
    display: "flex",
    flexDirection: "column",
  },
  monthNav: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "1.2rem",
  },
  monthLabel: {
    fontWeight: 800,
    fontSize: "1.15rem",
    fontFamily: "var(--font-heading)",
    letterSpacing: "-0.01em",
  },
  navBtn: {
    width: "36px",
    height: "36px",
    borderRadius: "var(--radius-md)",
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    color: "var(--text-main)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    cursor: "pointer",
  },
  weekHeadersRow: {
    display: "grid",
    gridTemplateColumns: "repeat(7, 1fr)",
    textAlign: "center",
    marginBottom: "0.5rem",
  },
  weekHeaderCell: {
    fontSize: "0.72rem",
    fontWeight: 700,
    letterSpacing: "0.04em",
    padding: "0.3rem 0",
  },
  calendarGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(7, 1fr)",
    gap: "6px",
    marginBottom: "1.2rem",
  },
  emptyDayCell: {
    aspectRatio: "1",
  },
  dayButton: {
    aspectRatio: "1",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-md)",
    cursor: "pointer",
    padding: "4px",
    position: "relative",
    transition: "all 0.15s ease",
    fontSize: "0.9rem",
  },
  dayButtonSelected: {
    background: "var(--primary) !important",
    borderColor: "var(--primary) !important",
    boxShadow: "0 4px 12px var(--primary-glow)",
  },
  dayButtonToday: {
    borderColor: "var(--primary)",
    borderWidth: "2px",
  },
  dayButtonHoliday: {
    background: "rgba(245, 158, 11, 0.08)",
    borderColor: "rgba(245, 158, 11, 0.25)",
  },
  dayDotsRow: {
    display: "flex",
    gap: "3px",
    marginTop: "3px",
    height: "5px",
    alignItems: "center",
  },
  dot: {
    width: "5px",
    height: "5px",
    borderRadius: "50%",
  },
  legendRow: {
    display: "flex",
    gap: "1.2rem",
    fontSize: "0.78rem",
    color: "var(--text-muted)",
    paddingTop: "0.8rem",
    borderTop: "1px solid var(--border-subtle)",
    flexWrap: "wrap",
  },
  legendItem: {
    display: "flex",
    alignItems: "center",
    gap: "0.4rem",
  },
  legendDot: {
    width: "7px",
    height: "7px",
    borderRadius: "50%",
  },
  legendRing: {
    width: "7px",
    height: "7px",
    borderRadius: "50%",
    border: "2px solid",
  },
  detailsCard: {
    borderRadius: "var(--radius-lg)",
    padding: "1.4rem",
    minHeight: "440px",
  },
  detailHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: "1rem",
    paddingBottom: "0.8rem",
    borderBottom: "1px solid var(--border-subtle)",
    flexWrap: "wrap",
    gap: "0.6rem",
  },
  dateBadge: {
    fontSize: "0.8rem",
    fontWeight: 700,
    color: "var(--primary)",
    textTransform: "uppercase",
    letterSpacing: "0.04em",
    marginBottom: "0.2rem",
  },
  detailTitle: {
    margin: 0,
    fontSize: "1.2rem",
    fontWeight: 800,
    letterSpacing: "-0.01em",
  },
  classesBadge: {
    background: "var(--primary-light)",
    color: "var(--primary)",
    padding: "0.25rem 0.65rem",
    borderRadius: "var(--radius-full)",
    fontSize: "0.78rem",
    fontWeight: 700,
    border: "1px solid var(--primary-border)",
  },
  toastNotice: {
    display: "flex",
    alignItems: "center",
    gap: "0.5rem",
    padding: "0.6rem 0.9rem",
    background: "var(--primary-light)",
    borderRadius: "var(--radius-sm)",
    border: "1px solid var(--primary-border)",
    fontSize: "0.84rem",
    color: "var(--primary)",
    fontWeight: 600,
    marginBottom: "1rem",
  },
  holidayNoticeBox: {
    background: "rgba(254, 243, 199, 0.6)",
    border: "1px solid rgba(245, 158, 11, 0.4)",
    padding: "0.85rem 1rem",
    borderRadius: "var(--radius-md)",
    marginBottom: "1rem",
  },
  emptyDetailState: {
    textAlign: "center",
    padding: "3.5rem 1rem",
  },
  sessionList: {
    display: "flex",
    flexDirection: "column",
    gap: "0.9rem",
  },
  sessionCard: {
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-md)",
    padding: "1rem 1.2rem",
    boxShadow: "var(--shadow-xs)",
  },
  sessionCardTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    gap: "1rem",
    marginBottom: "0.6rem",
  },
  sessionTypeBadge: (type) => ({
    background: type === "lab" ? "rgba(139, 92, 246, 0.12)" : "rgba(16, 185, 129, 0.12)",
    color: type === "lab" ? "#7c3aed" : "var(--primary)",
    fontSize: "0.7rem",
    fontWeight: 800,
    padding: "0.15rem 0.5rem",
    borderRadius: "var(--radius-full)",
    letterSpacing: "0.04em",
  }),
  sessionTimeBadge: {
    display: "inline-flex",
    alignItems: "center",
    fontSize: "0.72rem",
    color: "var(--text-muted)",
    fontWeight: 600,
  },
  sessionSemBadge: {
    fontSize: "0.72rem",
    color: "var(--text-muted)",
    background: "rgba(15, 23, 42, 0.05)",
    padding: "0.15rem 0.4rem",
    borderRadius: "4px",
    fontWeight: 600,
  },
  sessionSubject: {
    margin: "0 0 0.3rem",
    fontSize: "1.05rem",
    fontWeight: 700,
  },
  sessionSubjectFull: {
    fontWeight: 400,
    color: "var(--text-muted)",
    fontSize: "0.88rem",
  },
  sessionFaculty: {
    display: "flex",
    alignItems: "center",
    fontSize: "0.8rem",
    color: "var(--text-muted)",
    gap: "4px",
  },
  subCodePill: {
    marginLeft: "0.4rem",
    background: "rgba(15, 23, 42, 0.06)",
    color: "var(--text-muted)",
    padding: "0.1rem 0.4rem",
    borderRadius: "4px",
    fontSize: "0.7rem",
    fontFamily: "var(--mono)",
    fontWeight: 700,
  },
  progressBarTrack: {
    height: "5px",
    borderRadius: "var(--radius-full)",
    background: "#e2e8f0",
    overflow: "hidden",
    marginBottom: "0.7rem",
  },
  progressBarFill: {
    height: "100%",
    borderRadius: "var(--radius-full)",
    transition: "width 0.4s ease",
  },
  sessionCardBottom: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "0.5rem",
  },
  btnSmallAction: {
    background: "var(--bg-surface-raised)",
    border: "1px solid var(--border-subtle)",
    color: "var(--text-muted)",
    padding: "0.3rem 0.65rem",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.78rem",
    fontWeight: 600,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
  },
  absentDrawer: {
    marginTop: "0.8rem",
    padding: "0.8rem",
    background: "rgba(225, 29, 72, 0.04)",
    borderRadius: "var(--radius-sm)",
    border: "1px solid rgba(225, 29, 72, 0.15)",
  },
  absentPillGrid: {
    display: "flex",
    flexWrap: "wrap",
    gap: "0.4rem",
  },
  absentPill: {
    display: "inline-flex",
    alignItems: "center",
    gap: "0.35rem",
    padding: "0.2rem 0.55rem",
    background: "var(--bg-surface)",
    border: "1px solid rgba(225, 29, 72, 0.25)",
    borderRadius: "var(--radius-full)",
    fontSize: "0.75rem",
  },
  absentPillRoll: {
    background: "var(--danger)",
    color: "#ffffff",
    fontWeight: 800,
    width: "18px",
    height: "18px",
    borderRadius: "50%",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "0.68rem",
  },
  absentPillText: {
    fontWeight: 600,
    color: "var(--text-main)",
  },
};
