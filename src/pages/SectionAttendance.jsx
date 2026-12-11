// src/pages/SectionAttendance.jsx
import { useEffect, useMemo, useRef, useState } from "react";
import * as XLSX from "xlsx";
import {
  Calendar,
  Clock,
  CheckCircle2,
  XCircle,
  Search,
  Share2,
  Users,
  BookOpen,
  GraduationCap,
  LogOut,
  Settings,
  Key,
  AlertTriangle,
  FileSpreadsheet,
  Image as ImageIcon,
  Check,
  X,
  ExternalLink,
  ChevronRight,
  Sparkles,
  MoreVertical,
  Eye,
  Menu,
  BarChart3,
  Sun,
  Moon,
} from "lucide-react";

import { useSession } from "../context/SessionContext";
import { useTheme } from "../context/ThemeContext";
import useCountUp from "../useCountUp";
import {
  saveAttendance,
  getAttendance,
  todayStr,
  defaultSession,
  getEffectiveRoster,
  addStudentToRoster,
  removeStudentFromRoster,
  changeSectionPin,
  promoteToNextYear,
  nextYearFor,
  getHolidayDoc,
  isHoliday,
  importRosterBatch,
  getSemestersForSection,
  defaultSemesterForSection,
  getTimetable,
} from "../firestoreHelpers";
import TimetableManager from "../components/TimetableManager";
import { getTodayWeekdayCode, WEEKDAYS, DAY_FULL_NAMES } from "../timetableHelpers";

const getStatus = (v) => (typeof v === "string" ? v : v?.status);
const getUpdatedAt = (v) => (typeof v === "string" ? null : v?.updatedAt);
const getHalfDayLeave = (v) => (typeof v === "object" && v !== null ? !!v.halfDayLeave : false);
const getHalfDayReason = (v) => (typeof v === "object" && v !== null ? v.halfDayReason || "" : "");
const getOnDuty = (v) => (typeof v === "object" && v !== null ? !!v.onDuty : false);

const formatTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
};

export default function SectionAttendance() {
  const { sectionId, logout } = useSession();
  const { isDark, toggleTheme } = useTheme();
  const currentYear = sectionId ? sectionId.split("-")[0] : null;
  const upcomingYear = currentYear ? nextYearFor(currentYear) : null;
  const availableSemesters = getSemestersForSection(sectionId);
  const [semester, setSemester] = useState(() => {
    try {
      const saved = localStorage.getItem(`selected_semester_${sectionId}`);
      if (saved && availableSemesters.includes(saved)) return saved;
    } catch (e) {}
    return defaultSemesterForSection(sectionId);
  });

  const handleSelectSemester = (newSem) => {
    setSemester(newSem);
    try {
      localStorage.setItem(`selected_semester_${sectionId}`, newSem);
    } catch (e) {}
  };
  const [roster, setRoster] = useState(null); // null while loading
  const [status, setStatus] = useState({}); // rollNumber -> "present"|"absent"
  const [halfDayLeaves, setHalfDayLeaves] = useState({}); // rollNumber -> boolean
  const [originalHalfDayLeaves, setOriginalHalfDayLeaves] = useState({});
  const [halfDayReasons, setHalfDayReasons] = useState({}); // rollNumber -> string
  const [originalHalfDayReasons, setOriginalHalfDayReasons] = useState({});
  const [onDutyMap, setOnDutyMap] = useState({}); // rollNumber -> boolean
  const [originalOnDutyMap, setOriginalOnDutyMap] = useState({});
  const [timestamps, setTimestamps] = useState({}); // rollNumber -> ISO string
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState("");
  const [loadError, setLoadError] = useState("");
  const [date] = useState(todayStr());
  const [session, setSession] = useState(defaultSession());
  const [posted, setPosted] = useState(false);
  const [editing, setEditing] = useState(false);
  const [originalStatus, setOriginalStatus] = useState({});
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [bouncingRoll, setBouncingRoll] = useState(null);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [filterTab, setFilterTab] = useState("all"); // "all" | "present" | "absent"

  // Management drawers state
  const [managing, setManaging] = useState(false);
  const [newRoll, setNewRoll] = useState("");
  const [newName, setNewName] = useState("");
  const [manageMsg, setManageMsg] = useState("");
  const [changingPin, setChangingPin] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState("");
  const [newPinInput, setNewPinInput] = useState("");
  const [confirmPinInput, setConfirmPinInput] = useState("");
  const [pinChangeMsg, setPinChangeMsg] = useState("");
  const [pinChangeBusy, setPinChangeBusy] = useState(false);
  const [promoting, setPromoting] = useState(false);
  const [promoteCurrentPin, setPromoteCurrentPin] = useState("");
  const [promoteNewPin, setPromoteNewPin] = useState("");
  const [promoteConfirmPin, setPromoteConfirmPin] = useState("");
  const [promoteMsg, setPromoteMsg] = useState("");
  const [promoteBusy, setPromoteBusy] = useState(false);
  const [promotedTo, setPromotedTo] = useState(null);

  // Bulk upload state
  const fileInputRef = useRef(null);
  const [uploadPreview, setUploadPreview] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState("");

  // Holiday state (Read-only on student dashboard; managed by faculty)
  const [todayIsHoliday, setTodayIsHoliday] = useState(false);
  const [holidayReason, setHolidayReason] = useState("");

  // Timetable State
  const [timetable, setTimetable] = useState(null);
  const [showTimetableManager, setShowTimetableManager] = useState(false);
  const [showMediaModal, setShowMediaModal] = useState(false);
  const [selectedWeekday, setSelectedWeekday] = useState(() => getTodayWeekdayCode());
  const [activeSlotId, setActiveSlotId] = useState(null);
  const [daySlotStatuses, setDaySlotStatuses] = useState({});
  const [useTimetableMode, setUseTimetableMode] = useState(true);

  // Three-dots Section Actions Menu
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const moreMenuRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target)) {
        setShowMoreMenu(false);
      }
    };
    if (showMoreMenu) {
      document.addEventListener("mousedown", handleOutsideClick);
      document.addEventListener("touchstart", handleOutsideClick);
    }
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      document.removeEventListener("touchstart", handleOutsideClick);
    };
  }, [showMoreMenu]);

  const isSunday = useMemo(() => {
    if (!date) return false;
    return new Date(date + "T00:00:00").getDay() === 0;
  }, [date]);

  const currentDaySlots = selectedWeekday ? timetable?.schedule?.[selectedWeekday] || [] : [];
  const effectiveSession = useTimetableMode && activeSlotId ? activeSlotId : session;
  const activeSlotObj = currentDaySlots.find((s) => s.id === activeSlotId);

  const loadTimetable = () => {
    if (!sectionId || !semester) return;
    getTimetable(sectionId, semester).then((data) => {
      setTimetable(data);
      if (selectedWeekday) {
        const slots = data?.schedule?.[selectedWeekday] || [];
        if (slots.length > 0) {
          setActiveSlotId((prev) => (slots.some((s) => s.id === prev) ? prev : slots[0].id));
        } else {
          setActiveSlotId(null);
        }
      } else {
        setActiveSlotId(null);
      }
    });
  };

  useEffect(() => {
    loadTimetable();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId, semester]);

  // When selectedWeekday changes, update active slot
  useEffect(() => {
    if (!selectedWeekday) {
      setActiveSlotId(null);
      return;
    }
    const slots = timetable?.schedule?.[selectedWeekday] || [];
    if (slots.length > 0) {
      setActiveSlotId(slots[0].id);
    } else {
      setActiveSlotId(null);
    }
  }, [selectedWeekday, timetable]);

  // Check which slots today have attendance posted
  useEffect(() => {
    const slots = timetable?.schedule?.[selectedWeekday] || [];
    if (!sectionId || slots.length === 0) return;
    Promise.all(
      slots.map((s) => getAttendance(sectionId, date, s.id).then((rec) => [s.id, rec]))
    ).then((pairs) => {
      const map = {};
      pairs.forEach(([id, rec]) => {
        if (rec) map[id] = rec;
      });
      setDaySlotStatuses(map);
    });
  }, [sectionId, date, selectedWeekday, timetable, posted]);

  const loadRoster = () => {
    if (!sectionId) return;
    setLoadError("");
    getEffectiveRoster(sectionId)
      .then((r) => {
        const sorted = [...r].sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));
        setRoster(sorted);
      })
      .catch((err) => {
        console.error(err);
        setLoadError("Couldn't load the roster. Please verify connection.");
        setRoster([]);
      });
  };

  useEffect(() => {
    loadRoster();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId]);

  useEffect(() => {
    if (!sectionId || roster === null) return;
    if (isSunday && !selectedWeekday) {
      setPosted(false);
      setEditing(false);
      setHasUnsavedChanges(false);
      return;
    }
    if (!effectiveSession) return;
    const defaults = {};
    roster.forEach((s) => (defaults[s.rollNumber] = "present"));
    setStatus(defaults);
    setHalfDayLeaves({});
    setOriginalHalfDayLeaves({});
    setHalfDayReasons({});
    setOriginalHalfDayReasons({});
    setOnDutyMap({});
    setOriginalOnDutyMap({});
    setTimestamps({});
    setEditing(false);
    setHasUnsavedChanges(false);
    setSavedMsg("");

    getAttendance(sectionId, date, effectiveSession).then(async (existing) => {
      if (existing) {
        const st = {};
        const ts = {};
        const hd = {};
        const hdr = {};
        const od = {};
        Object.entries(existing.records).forEach(([roll, v]) => {
          st[roll] = getStatus(v);
          ts[roll] = getUpdatedAt(v);
          if (getHalfDayLeave(v)) {
            hd[roll] = true;
            const r = getHalfDayReason(v);
            if (r) hdr[roll] = r;
          }
          if (getOnDuty(v)) od[roll] = true;
        });
        const loadedStatus = { ...defaults, ...st };
        setStatus(loadedStatus);
        setOriginalStatus(loadedStatus);
        setHalfDayLeaves(hd);
        setOriginalHalfDayLeaves(hd);
        setHalfDayReasons(hdr);
        setOriginalHalfDayReasons(hdr);
        setOnDutyMap(od);
        setOriginalOnDutyMap(od);
        setTimestamps(ts);
        setPosted(true);
        setHasUnsavedChanges(false);
      } else {
        setPosted(false);
        setOriginalStatus(defaults);

        // Auto-carry forward from previous posted class/session today
        let sourceRec = null;
        let sourceLabel = "";
        if (useTimetableMode) {
          const slots = timetable?.schedule?.[selectedWeekday] || [];
          const activeIdx = slots.findIndex((s) => s.id === activeSlotId);
          const candidates = activeIdx > 0 ? slots.slice(0, activeIdx).reverse() : [...slots].reverse();
          for (const cand of candidates) {
            if (cand.id === activeSlotId) continue;
            const rec = daySlotStatuses[cand.id] || (await getAttendance(sectionId, date, cand.id));
            if (rec && rec.records) {
              sourceRec = rec;
              sourceLabel = cand.subject || cand.time || "previous class";
              break;
            }
          }
        }
        if (!sourceRec && (session === "afternoon" || effectiveSession === "afternoon")) {
          const rec = await getAttendance(sectionId, date, "morning");
          if (rec && rec.records) {
            sourceRec = rec;
            sourceLabel = "Morning Session";
          }
        }

        if (sourceRec) {
          const nextStatus = { ...defaults };
          const nextHd = {};
          const nextHdr = {};
          const nextOd = {};
          roster.forEach((s) => {
            const v = sourceRec.records[s.rollNumber];
            if (v) {
              nextStatus[s.rollNumber] = getStatus(v) || "present";
              if (getHalfDayLeave(v)) {
                nextHd[s.rollNumber] = true;
                const r = getHalfDayReason(v);
                if (r) nextHdr[s.rollNumber] = r;
              }
              if (getOnDuty(v)) nextOd[s.rollNumber] = true;
            }
          });
          setStatus(nextStatus);
          setHalfDayLeaves(nextHd);
          setHalfDayReasons(nextHdr);
          setOnDutyMap(nextOd);
          setSavedMsg(`Auto-carried forward from ${sourceLabel}. Review and click Post!`);
        }
        setHasUnsavedChanges(false);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId, date, effectiveSession, roster, isSunday, selectedWeekday]);

  useEffect(() => {
    if (!sectionId) return;
    if (isSunday) {
      setTodayIsHoliday(true);
      setHolidayReason("Sunday (Weekly Off / Holiday)");
    } else {
      getHolidayDoc(sectionId, date).then((docData) => {
        if (docData) {
          setTodayIsHoliday(true);
          setHolidayReason(docData.reason || "Holiday");
        } else {
          isHoliday(sectionId, date).then((h) => setTodayIsHoliday(h));
          setHolidayReason("");
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionId, date, isSunday]);

  const markTimestamp = (rollNumbers) => {
    const now = new Date().toISOString();
    setTimestamps((prev) => {
      const next = { ...prev };
      rollNumbers.forEach((r) => (next[r] = now));
      return next;
    });
  };

  const isLocked = posted && !editing;

  const handleCancelEdit = () => {
    setStatus(originalStatus);
    setHalfDayLeaves(originalHalfDayLeaves);
    setHalfDayReasons(originalHalfDayReasons);
    setOnDutyMap(originalOnDutyMap);
    setHasUnsavedChanges(false);
    setEditing(false);
    setSavedMsg("Edit cancelled. Restored saved attendance.");
  };

  useEffect(() => {
    if (todayIsHoliday) {
      setEditing(false);
      setHasUnsavedChanges(false);
    }
  }, [todayIsHoliday]);

  const toggleStudent = (rollNumber) => {
    if (todayIsHoliday) {
      setSavedMsg(`Today is marked as a holiday (${holidayReason || "Holiday"}). Attendance is disabled.`);
      return;
    }
    if (isLocked) {
      setSavedMsg("Attendance is locked. Click 'Edit Record' to modify.");
      return;
    }
    if (managing) return;
    setStatus((prev) => {
      const nextStatus = prev[rollNumber] === "present" ? "absent" : "present";
      if (nextStatus === "present") {
        setHalfDayLeaves((hd) => {
          if (!hd[rollNumber]) return hd;
          const copy = { ...hd };
          delete copy[rollNumber];
          return copy;
        });
        setHalfDayReasons((hdr) => {
          if (!hdr[rollNumber]) return hdr;
          const copy = { ...hdr };
          delete copy[rollNumber];
          return copy;
        });
        setOnDutyMap((od) => {
          if (!od[rollNumber]) return od;
          const copy = { ...od };
          delete copy[rollNumber];
          return copy;
        });
      }
      return {
        ...prev,
        [rollNumber]: nextStatus,
      };
    });
    markTimestamp([rollNumber]);
    setHasUnsavedChanges(true);
    setBouncingRoll(rollNumber);
    setTimeout(() => setBouncingRoll((r) => (r === rollNumber ? null : r)), 280);
  };

  const toggleHalfDayLeave = (e, rollNumber) => {
    e.stopPropagation();
    if (todayIsHoliday || isLocked || managing) return;
    const isCurrentlyHalfDay = !!halfDayLeaves[rollNumber];
    if (!isCurrentlyHalfDay) {
      const reason = window.prompt(
        "Optional Half-Day Leave reason (e.g. Medical, Family Emergency):",
        halfDayReasons[rollNumber] || ""
      );
      if (reason === null) return;
      setStatus((prev) => ({ ...prev, [rollNumber]: "absent" }));
      setHalfDayLeaves((prev) => ({ ...prev, [rollNumber]: true }));
      setHalfDayReasons((prev) => ({ ...prev, [rollNumber]: reason.trim() }));
      setOnDutyMap((prev) => {
        if (!prev[rollNumber]) return prev;
        const copy = { ...prev };
        delete copy[rollNumber];
        return copy;
      });
    } else {
      setHalfDayLeaves((prev) => {
        const copy = { ...prev };
        delete copy[rollNumber];
        return copy;
      });
      setHalfDayReasons((prev) => {
        const copy = { ...prev };
        delete copy[rollNumber];
        return copy;
      });
    }
    markTimestamp([rollNumber]);
    setHasUnsavedChanges(true);
  };

  const toggleOnDuty = (e, rollNumber) => {
    e.stopPropagation();
    if (todayIsHoliday || isLocked || managing) return;
    const isCurrentlyOD = !!onDutyMap[rollNumber];
    setStatus((prev) => ({ ...prev, [rollNumber]: "absent" }));
    setOnDutyMap((prev) => ({ ...prev, [rollNumber]: !isCurrentlyOD }));
    if (!isCurrentlyOD) {
      setHalfDayLeaves((prev) => {
        if (!prev[rollNumber]) return prev;
        const copy = { ...prev };
        delete copy[rollNumber];
        return copy;
      });
      setHalfDayReasons((prev) => {
        if (!prev[rollNumber]) return prev;
        const copy = { ...prev };
        delete copy[rollNumber];
        return copy;
      });
    }
    markTimestamp([rollNumber]);
    setHasUnsavedChanges(true);
  };

  const handleCarryForward = async () => {
    if (todayIsHoliday || isLocked || managing) return;
    let sourceRec = null;
    let sourceLabel = "";

    if (useTimetableMode) {
      const slots = timetable?.schedule?.[selectedWeekday] || [];
      const activeIdx = slots.findIndex((s) => s.id === activeSlotId);
      // Prefer the most recent posted slot before the active slot, otherwise any posted slot today
      const candidates = activeIdx > 0 ? slots.slice(0, activeIdx).reverse() : [...slots].reverse();
      const found = candidates.find((s) => s.id !== activeSlotId && daySlotStatuses[s.id]);
      if (found) {
        sourceRec = daySlotStatuses[found.id];
        sourceLabel = found.subject || found.time || "previous class";
      }
    }
    if (!sourceRec && (session === "afternoon" || effectiveSession === "afternoon")) {
      sourceRec = await getAttendance(sectionId, date, "morning");
      sourceLabel = "Morning Session";
    }

    if (!sourceRec || !sourceRec.records) {
      setSavedMsg("No posted attendance found from an earlier class/session today to carry forward.");
      return;
    }

    const nextStatus = { ...status };
    const nextHd = {};
    const nextHdr = {};
    const nextOd = {};
    roster.forEach((s) => {
      const v = sourceRec.records[s.rollNumber];
      if (v) {
        nextStatus[s.rollNumber] = getStatus(v) || "present";
        if (getHalfDayLeave(v)) {
          nextHd[s.rollNumber] = true;
          const r = getHalfDayReason(v);
          if (r) nextHdr[s.rollNumber] = r;
        }
        if (getOnDuty(v)) nextOd[s.rollNumber] = true;
      }
    });

    setStatus(nextStatus);
    setHalfDayLeaves(nextHd);
    setHalfDayReasons(nextHdr);
    setOnDutyMap(nextOd);
    markTimestamp(roster.map((s) => s.rollNumber));
    setHasUnsavedChanges(true);
    setSavedMsg(`Carried forward attendance from ${sourceLabel}. Review and click Post!`);
  };

  const selectAll = () => {
    if (todayIsHoliday || isLocked || managing) return;
    const all = {};
    roster.forEach((s) => (all[s.rollNumber] = "present"));
    setStatus(all);
    markTimestamp(roster.map((s) => s.rollNumber));
    setHasUnsavedChanges(true);
  };

  const removeAll = () => {
    if (todayIsHoliday || isLocked || managing) return;
    const all = {};
    roster.forEach((s) => (all[s.rollNumber] = "absent"));
    setStatus(all);
    markTimestamp(roster.map((s) => s.rollNumber));
    setHasUnsavedChanges(true);
  };

  const totalCount = roster ? roster.length : 0;
  const presentCount = roster
    ? roster.filter((s) => status[s.rollNumber] === "present").length
    : 0;
  const absentCount = totalCount - presentCount;
  const animatedPresent = useCountUp(presentCount);
  const percentage = totalCount === 0 ? 0 : ((presentCount / totalCount) * 100).toFixed(1);

  const handleSave = async () => {
    if (todayIsHoliday) {
      setSavedMsg(`Cannot post or edit attendance on a marked holiday (${holidayReason || "Holiday"}).`);
      return;
    }
    setSaving(true);
    setSavedMsg("");
    try {
      const now = new Date().toISOString();
      const records = {};
      roster.forEach((s) => {
        records[s.rollNumber] = {
          status: status[s.rollNumber],
          updatedAt: timestamps[s.rollNumber] || now,
          ...(status[s.rollNumber] === "absent" && halfDayLeaves[s.rollNumber]
            ? {
                halfDayLeave: true,
                ...(halfDayReasons[s.rollNumber] ? { halfDayReason: halfDayReasons[s.rollNumber] } : {}),
              }
            : {}),
          ...(status[s.rollNumber] === "absent" && onDutyMap[s.rollNumber] ? { onDuty: true } : {}),
        };
      });
      await saveAttendance(
        sectionId,
        date,
        effectiveSession,
        records,
        sectionId,
        semester,
        useTimetableMode && activeSlotObj
          ? {
              subject: activeSlotObj.subject,
              subjectFull: activeSlotObj.subjectFull,
              subjectCode: activeSlotObj.subjectCode,
              faculty: activeSlotObj.faculty,
              type: activeSlotObj.type,
              hours: activeSlotObj.hours,
              time: activeSlotObj.time,
            }
          : null
      );
      setTimestamps((prev) => {
        const next = { ...prev };
        roster.forEach((s) => {
          if (!next[s.rollNumber]) next[s.rollNumber] = now;
        });
        return next;
      });
      setOriginalStatus({ ...status });
      setOriginalHalfDayLeaves({ ...halfDayLeaves });
      setOriginalHalfDayReasons({ ...halfDayReasons });
      setOriginalOnDutyMap({ ...onDutyMap });
      setPosted(true);
      setEditing(false);
      setHasUnsavedChanges(false);
      setSavedMsg(posted ? "Attendance updated on portal!" : "Attendance posted to portal!");
    } catch (err) {
      console.error(err);
      setSavedMsg("Failed to save. Check your connection and try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleCopy = () => {
    const present = roster.filter((s) => status[s.rollNumber] === "present");
    const absent = roster.filter((s) => status[s.rollNumber] === "absent");
    const pct = totalCount === 0 ? 0 : ((present.length / totalCount) * 100).toFixed(2);
    const [y, m, d] = date.split("-");
    const sessionLabel =
      useTimetableMode && activeSlotObj
        ? `${activeSlotObj.subject} (${activeSlotObj.type === "lab" ? "Lab" : "Class"} · ${activeSlotObj.faculty})`
        : session === "morning"
        ? "Morning"
        : "Afternoon";
    const text = `${sectionId.replace(/-/g, " ")} Attendance ${d}/${m}/${y} (${sessionLabel} · ${semester})\nPresent (${present.length}/${totalCount}) - ${pct}%:\n${present.map((s) => s.rollNumber.slice(-2)).join(", ")}\n\nAbsent (${absent.length}):\n${absent.map((s) => s.rollNumber.slice(-2)).join(", ")}`;
    navigator.clipboard.writeText(text);
    setSavedMsg("Copied to clipboard!");
  };

  const handleAddStudent = async () => {
    setManageMsg("");
    const roll = newRoll.trim().toUpperCase();
    const name = newName.trim();
    if (!roll || !name) {
      setManageMsg("Enter both roll number and name.");
      return;
    }
    if (roster.some((s) => s.rollNumber === roll)) {
      setManageMsg("A student with that roll number already exists.");
      return;
    }
    await addStudentToRoster(sectionId, { rollNumber: roll, name });
    setNewRoll("");
    setNewName("");
    setManageMsg(`Added ${name}.`);
    loadRoster();
  };

  const handleRemoveStudent = async (rollNumber, name) => {
    if (!window.confirm(`Remove ${name} (${rollNumber}) from this section's roster?`)) {
      return;
    }
    await removeStudentFromRoster(sectionId, rollNumber);
    loadRoster();
  };

  const handleChangePin = async (e) => {
    e.preventDefault();
    setPinChangeMsg("");
    if (newPinInput !== confirmPinInput) {
      setPinChangeMsg("New PIN and confirmation don't match.");
      return;
    }
    setPinChangeBusy(true);
    try {
      await changeSectionPin(sectionId, currentPinInput, newPinInput);
      setPinChangeMsg("PIN updated. Use the new PIN next time you log in.");
      setCurrentPinInput("");
      setNewPinInput("");
      setConfirmPinInput("");
    } catch (err) {
      setPinChangeMsg(err.message || "Could not change PIN.");
    } finally {
      setPinChangeBusy(false);
    }
  };

  const handlePromote = async (e) => {
    e.preventDefault();
    setPromoteMsg("");
    if (promoteNewPin !== promoteConfirmPin) {
      setPromoteMsg("New PIN and confirmation don't match.");
      return;
    }
    setPromoteBusy(true);
    try {
      const newSectionId = await promoteToNextYear(sectionId, promoteCurrentPin, promoteNewPin);
      setPromotedTo(newSectionId);
      setPromoteMsg(
        `${newSectionId} created with your current roster (${roster.length} students). Log in as ${newSectionId} to start using it.`
      );
      setPromoteCurrentPin("");
      setPromoteNewPin("");
      setPromoteConfirmPin("");
    } catch (err) {
      setPromoteMsg(err.message || "Could not promote this section.");
    } finally {
      setPromoteBusy(false);
    }
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadMsg("");
    setUploadPreview(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const wb = XLSX.read(evt.target.result, { type: "binary" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
        const firstCell = String(rows[0]?.[0] ?? "").trim();
        const dataRows = /^[a-z]/i.test(firstCell) ? rows.slice(1) : rows;

        const students = [];
        const errors = [];
        dataRows.forEach((row, i) => {
          const roll = String(row[0] ?? "").trim().toUpperCase();
          const name = String(row[1] ?? "").trim();
          if (!roll && !name) return;
          if (!roll) { errors.push(`Row ${i + 2}: missing roll number`); return; }
          if (!name) { errors.push(`Row ${i + 2}: missing name for ${roll}`); return; }
          students.push({ rollNumber: roll, name });
        });

        setUploadPreview({ students, errors });
      } catch (err) {
        console.error(err);
        setUploadMsg("Couldn't read file. Please use .csv or .xlsx");
      }
    };
    reader.readAsBinaryString(file);
    e.target.value = "";
  };

  const handleImportConfirm = async () => {
    if (!uploadPreview?.students?.length) return;
    setUploading(true);
    setUploadMsg("");
    try {
      const { imported, skipped } = await importRosterBatch(sectionId, uploadPreview.students);
      setUploadPreview(null);
      setUploadMsg(`Imported ${imported} student(s)${skipped ? ` (${skipped} already present)` : ""}.`);
      loadRoster();
    } catch (err) {
      console.error(err);
      setUploadMsg("Import failed.");
    } finally {
      setUploading(false);
    }
  };

  // Filtered & Searched roster list
  const filteredRoster = useMemo(() => {
    if (!roster) return [];
    return roster.filter((s) => {
      const matchesSearch =
        searchQuery === "" ||
        s.rollNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.name.toLowerCase().includes(searchQuery.toLowerCase());
      if (!matchesSearch) return false;

      const isPresent = status[s.rollNumber] === "present";
      if (filterTab === "present") return isPresent;
      if (filterTab === "absent") return !isPresent;
      return true;
    });
  }, [roster, searchQuery, filterTab, status]);

  if (roster === null) {
    return (
      <div style={styles.loadingContainer}>
        <div className="pulse-once" style={styles.loadingSpinner}></div>
        <p style={{ color: "var(--text-muted)", fontSize: "0.95rem", fontWeight: 500 }}>
          Loading {sectionId} Roster...
        </p>
      </div>
    );
  }

  if (loadError) {
    return (
      <div style={{ ...styles.page, textAlign: "center", paddingTop: "5rem" }}>
        <AlertTriangle size={48} color="var(--danger)" style={{ margin: "0 auto 1rem" }} />
        <h2 style={{ margin: "0 0 0.5rem" }}>{sectionId}</h2>
        <p style={{ color: "var(--danger)", maxWidth: "450px", margin: "0 auto 1.5rem" }}>{loadError}</p>
        <button style={styles.btnSecondary} onClick={logout}>Log out</button>
      </div>
    );
  }

  const showEditableTable = !posted || editing;
  const isGoodAttendance = Number(percentage) >= 75;

  return (
    <div style={styles.page}>
      {/* ── Top Navigation Bar ────────────────────────────────────────── */}
      <nav style={styles.navbar} className="glass-nav navbar-mobile">
        <div style={styles.navLeft}>
          {/* Top-left 3-line Hamburger Menu */}
          <div style={{ position: "relative" }} ref={moreMenuRef}>
            <button
              type="button"
              style={{
                ...styles.moreMenuBtn,
                ...(showMoreMenu ? styles.moreMenuBtnActive : {}),
              }}
              onClick={() => setShowMoreMenu((v) => !v)}
              title="Open Menu"
              aria-label="Open Menu"
            >
              {showMoreMenu ? <X size={20} /> : <Menu size={20} />}
            </button>

            {showMoreMenu && (
              <div style={styles.moreMenuDropdown} className="glass-panel scale-in">
                {/* Navigation Links */}
                <a
                  href="/analytics"
                  className="more-menu-item"
                  style={{ ...styles.moreMenuItem, textDecoration: "none", color: "var(--text-main)" }}
                  onClick={() => setShowMoreMenu(false)}
                >
                  <BarChart3 size={15} color="var(--primary)" />
                  <span>Analytics</span>
                </a>

                <a
                  href="/calendar"
                  className="more-menu-item"
                  style={{ ...styles.moreMenuItem, textDecoration: "none", color: "var(--text-main)" }}
                  onClick={() => setShowMoreMenu(false)}
                >
                  <Clock size={15} color="var(--accent-blue)" />
                  <span>History</span>
                </a>

                <div style={{ borderTop: "1px solid var(--border-subtle)", margin: "0.2rem 0" }} />

                {/* Section Tools */}
                <button
                  type="button"
                  className="more-menu-item"
                  style={styles.moreMenuItem}
                  onClick={() => {
                    setShowTimetableManager(true);
                    setShowMoreMenu(false);
                  }}
                >
                  <Calendar size={15} color="var(--primary)" />
                  <span>View Section Timetable</span>
                </button>

                <button
                  type="button"
                  className="more-menu-item"
                  style={styles.moreMenuItem}
                  onClick={() => {
                    setManaging((m) => !m);
                    setChangingPin(false);
                    setPromoting(false);
                    setShowMoreMenu(false);
                  }}
                >
                  <Users size={15} color="var(--accent-blue)" />
                  <span>{managing ? "Close Roster Manager" : "Manage Student Roster"}</span>
                </button>

                <button
                  type="button"
                  className="more-menu-item"
                  style={styles.moreMenuItem}
                  onClick={() => {
                    setChangingPin((p) => !p);
                    setManaging(false);
                    setPromoting(false);
                    setShowMoreMenu(false);
                  }}
                >
                  <Key size={15} color="var(--accent-amber)" />
                  <span>Change Section PIN</span>
                </button>

                {upcomingYear && (
                  <button
                    type="button"
                    className="more-menu-item"
                    style={styles.moreMenuItem}
                    onClick={() => {
                      setPromoting((pr) => !pr);
                      setManaging(false);
                      setChangingPin(false);
                      setShowMoreMenu(false);
                    }}
                  >
                    <GraduationCap size={15} color="var(--accent-purple)" />
                    <span>Promote to {upcomingYear}</span>
                  </button>
                )}

                <div style={{ borderTop: "1px solid var(--border-subtle)", margin: "0.2rem 0" }} />

                {/* Theme Toggle */}
                <button
                  type="button"
                  className="more-menu-item"
                  style={styles.moreMenuItem}
                  onClick={() => {
                    toggleTheme();
                  }}
                >
                  {isDark ? <Sun size={15} color="#f59e0b" /> : <Moon size={15} color="#6366f1" />}
                  <span>{isDark ? "Light Mode" : "Dark Mode"}</span>
                </button>

                {/* Log Out */}
                <button
                  type="button"
                  className="more-menu-item"
                  style={{
                    ...styles.moreMenuItem,
                    color: "var(--danger)",
                  }}
                  onClick={() => {
                    setShowMoreMenu(false);
                    logout();
                  }}
                >
                  <LogOut size={15} color="var(--danger)" />
                  <span>Log out</span>
                </button>
              </div>
            )}
          </div>

          <div style={styles.brandIcon}>
            <span style={{ fontSize: "1.1rem" }}>🎓</span>
          </div>
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
              <span style={styles.sectionTitle}>{sectionId}</span>
              <span style={styles.pulseDot} title="System Live"></span>
            </div>
            <span style={styles.navSubText}>{date} · Semester {semester}</span>
          </div>
        </div>

        {/* Semester selector on top */}
        <div style={styles.navRight}>
          <div style={styles.segmentedSem}>
            {availableSemesters.map((s) => (
              <button
                key={s}
                type="button"
                style={{
                  ...styles.semBtn,
                  ...(semester === s ? styles.semBtnActive : {}),
                }}
                onClick={() => handleSelectSemester(s)}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </nav>

      <main style={styles.mainContent} className="main-content-mobile">
        {/* ── Active Class Banner & Stats Hero ────────────────────────── */}
        <div style={styles.heroCard} className="glass-panel fade-in-up">
          <div style={styles.heroGrid}>
            {/* Left: Class details */}
            <div style={styles.heroLeft}>
              {isSunday && !selectedWeekday ? (
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap", marginBottom: "0.4rem" }}>
                    <span style={{
                      background: "rgba(245, 158, 11, 0.15)",
                      color: "#b45309",
                      padding: "0.25rem 0.65rem",
                      borderRadius: "var(--radius-full)",
                      fontSize: "0.78rem",
                      fontWeight: 700,
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                    }}>
                      🏖️ SUNDAY · DAY OFF
                    </span>
                    {timetable?.metadata?.attachment && (
                      <button
                        type="button"
                        style={styles.viewDocBadge}
                        onClick={() => setShowMediaModal(true)}
                      >
                        <ImageIcon size={13} style={{ marginRight: "4px" }} />
                        {timetable.metadata.attachment.type === "pdf" ? "PDF Timetable" : "Photo Timetable"}
                      </button>
                    )}
                  </div>

                  <h2 style={styles.heroSubject}>
                    Sunday — College Holiday
                  </h2>

                  <div style={styles.heroFacultyRow}>
                    <span>No regular classes scheduled today. Select Monday–Saturday below to preview or manage schedules.</span>
                  </div>
                </div>
              ) : timetable && useTimetableMode && activeSlotObj ? (
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap", marginBottom: "0.4rem" }}>
                    <span style={styles.subjectBadge(activeSlotObj.type)}>
                      {activeSlotObj.type === "lab" ? "🔬 LAB (3 HOURS)" : "LECTURE CLASS"}
                    </span>
                    <span style={styles.timeBadge}>
                      <Clock size={13} style={{ marginRight: "4px" }} />
                      {activeSlotObj.time || activeSlotObj.periodLabel}
                    </span>
                    {timetable?.metadata?.attachment && (
                      <button
                        type="button"
                        style={styles.viewDocBadge}
                        onClick={() => setShowMediaModal(true)}
                      >
                        <ImageIcon size={13} style={{ marginRight: "4px" }} />
                        {timetable.metadata.attachment.type === "pdf" ? "PDF Timetable" : "Photo Timetable"}
                      </button>
                    )}
                  </div>

                  <h2 style={styles.heroSubject}>
                    {activeSlotObj.subject}
                    <span style={styles.heroSubjectFull}> — {activeSlotObj.subjectFull}</span>
                  </h2>

                  <div style={styles.heroFacultyRow}>
                    <Users size={15} color="var(--text-muted)" />
                    <span>Faculty In-Charge: <strong>{activeSlotObj.faculty || "Faculty"}</strong></span>
                    {activeSlotObj.subjectCode && (
                      <span style={styles.codePill}>{activeSlotObj.subjectCode}</span>
                    )}
                  </div>
                </div>
              ) : (
                <div>
                  <span style={styles.timeBadge}>
                    <Clock size={13} style={{ marginRight: "4px" }} />
                    {session === "morning" ? "Morning Session" : "Afternoon Session"}
                  </span>
                  <h2 style={styles.heroSubject}>
                    {sectionId} Attendance
                  </h2>
                  <p style={{ margin: "0.2rem 0 0", color: "var(--text-muted)", fontSize: "0.88rem" }}>
                    {session === "morning" ? "Morning General Session" : "Afternoon General Session"}
                  </p>
                </div>
              )}
            </div>

            {/* Right: Metrics & Progress Ring */}
            <div style={styles.heroRight}>
              {isSunday && !selectedWeekday ? (
                <div style={styles.statBox}>
                  <div style={{ textAlign: "right" }}>
                    <div style={{ fontSize: "2rem", lineHeight: 1 }}>☕</div>
                    <div style={{ fontSize: "0.95rem", fontWeight: 700, color: "var(--text-main)", marginTop: "0.25rem" }}>
                      Weekly Off
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                      No classes today
                    </div>
                  </div>
                </div>
              ) : (
                <div style={styles.statBox}>
                  <div style={styles.statNumberRow}>
                    <span style={{ ...styles.statPct, color: isGoodAttendance ? "var(--primary)" : "var(--danger)" }}>
                      {percentage}%
                    </span>
                    <span style={styles.statLabel}>Present</span>
                  </div>

                  <div style={styles.progressBarTrack}>
                    <div
                      style={{
                        ...styles.progressBarFill,
                        width: `${percentage}%`,
                        background: isGoodAttendance
                          ? "linear-gradient(90deg, #10b981, #059669)"
                          : "linear-gradient(90deg, #f43f5e, #e11d48)",
                      }}
                    />
                    <div style={styles.thresholdMarker} title="75% Attendance Requirement" />
                  </div>

                  <div style={styles.statCountsRow}>
                    <span style={{ color: "var(--primary)", fontWeight: 600 }}>
                      ✓ {animatedPresent} Present
                    </span>
                    <span style={{ color: "var(--text-subtle)" }}>·</span>
                    <span style={{ color: "var(--danger)", fontWeight: 600 }}>
                      ✕ {absentCount} Absent
                    </span>
                    <span style={{ color: "var(--text-subtle)" }}>·</span>
                    <span style={{ color: "var(--text-muted)" }}>
                      {totalCount} Total
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Holiday Active notification banner */}
          {todayIsHoliday ? (
            <div
              style={{
                marginTop: "1.2rem",
                padding: "0.85rem 1.1rem",
                borderRadius: "var(--radius-md)",
                background: "rgba(244, 63, 94, 0.09)",
                border: "1px solid rgba(244, 63, 94, 0.28)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "0.8rem",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", minWidth: 0, flex: "1 1 280px" }}>
                <div style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "var(--radius-full)",
                  background: "rgba(244, 63, 94, 0.16)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "1.15rem",
                  flexShrink: 0,
                }}>
                  🏖️
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: "0.92rem", color: "var(--danger)", fontWeight: 700, letterSpacing: "-0.01em" }}>
                    Today ({date}) is marked as a Holiday: {holidayReason || "College Holiday"}
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "2px" }}>
                    Attendance posting and editing are disabled for this date · Excluded from student analytics
                  </div>
                </div>
              </div>
            </div>
          ) : posted && !editing ? (
            <div
              style={{
                marginTop: "1.2rem",
                padding: "0.85rem 1.1rem",
                borderRadius: "var(--radius-md)",
                background: "rgba(16, 185, 129, 0.08)",
                border: "1px solid rgba(16, 185, 129, 0.25)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "0.8rem",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", minWidth: 0, flex: "1 1 280px" }}>
                <div style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "var(--radius-full)",
                  background: "rgba(16, 185, 129, 0.16)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}>
                  <CheckCircle2 size={18} color="var(--primary)" />
                </div>
                <div>
                  <div style={{ fontSize: "0.92rem", color: "var(--primary)", fontWeight: 700 }}>
                    Attendance is locked & posted for {useTimetableMode && activeSlotObj ? activeSlotObj.subject : session}
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "2px" }}>
                    Records saved to Firebase. Click Edit Record to make changes.
                  </div>
                </div>
              </div>
              <button
                type="button"
                style={styles.btnSmallOutline}
                onClick={() => setEditing(true)}
              >
                ✏️ Edit Record
              </button>
            </div>
          ) : null}

          {/* Editing Mode banner */}
          {posted && editing && (
            <div
              style={{
                marginTop: "1.2rem",
                padding: "0.85rem 1.1rem",
                borderRadius: "var(--radius-md)",
                background: "rgba(245, 158, 11, 0.09)",
                border: "1px solid rgba(245, 158, 11, 0.3)",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "0.8rem",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", minWidth: 0, flex: "1 1 280px" }}>
                <div style={{
                  width: "36px",
                  height: "36px",
                  borderRadius: "var(--radius-full)",
                  background: "rgba(245, 158, 11, 0.16)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  flexShrink: 0,
                }}>
                  <AlertTriangle size={18} color="#d97706" />
                </div>
                <div>
                  <div style={{ fontSize: "0.92rem", color: "#d97706", fontWeight: 700 }}>
                    Editing mode active for {useTimetableMode && activeSlotObj ? activeSlotObj.subject : session}
                  </div>
                  <div style={{ fontSize: "0.8rem", color: "var(--text-muted)", marginTop: "2px" }}>
                    Tap students to modify, then click Update below.
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: "0.4rem" }}>
                <button
                  type="button"
                  style={styles.btnSmallOutline}
                  onClick={handleCancelEdit}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  style={styles.btnSmallPrimary}
                  onClick={handleSave}
                  disabled={saving}
                >
                  {saving ? "Saving..." : "Save Now"}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* ── Timetable Weekly Schedule Cards ──────────────────────────── */}
        {timetable && useTimetableMode ? (
          <div style={styles.timetableSection} className="fade-in-up fade-in-up-delay-1">
            <div style={styles.timetableHeaderRow}>
              {/* Day Segmented Tabs */}
              <div style={styles.weekdayTabs}>
                {isSunday && (
                  <button
                    type="button"
                    style={{
                      ...styles.weekdayTabBtn,
                      ...(selectedWeekday === null ? styles.weekdayTabBtnActive : {}),
                      background: selectedWeekday === null ? "rgba(245, 158, 11, 0.15)" : "transparent",
                      color: selectedWeekday === null ? "#b45309" : "var(--text-muted)",
                      borderColor: selectedWeekday === null ? "rgba(245, 158, 11, 0.4)" : "transparent",
                    }}
                    onClick={() => setSelectedWeekday(null)}
                  >
                    <span>SUN</span>
                    <span style={{
                      ...styles.countBadge,
                      background: selectedWeekday === null ? "rgba(180, 83, 9, 0.15)" : "rgba(15,23,42,0.06)",
                      color: selectedWeekday === null ? "#b45309" : "var(--text-muted)",
                      fontWeight: 700,
                    }}>
                      Off
                    </span>
                  </button>
                )}
                {WEEKDAYS.map((day) => {
                  const count = timetable.schedule?.[day]?.length || 0;
                  const isSelected = selectedWeekday === day;
                  return (
                    <button
                      key={day}
                      type="button"
                      style={{
                        ...styles.weekdayTabBtn,
                        ...(isSelected ? styles.weekdayTabBtnActive : {}),
                      }}
                      onClick={() => setSelectedWeekday(day)}
                    >
                      <span>{day}</span>
                      <span style={{ ...styles.countBadge, background: isSelected ? "rgba(255,255,255,0.25)" : "rgba(15,23,42,0.06)" }}>
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                <button
                  type="button"
                  style={styles.textActionBtn}
                  onClick={() => setShowTimetableManager(true)}
                  title="View official section schedule published by faculty"
                >
                  <Eye size={14} style={{ marginRight: "4px" }} />
                  View Schedule
                </button>
                <button
                  type="button"
                  style={styles.textActionBtn}
                  onClick={() => setUseTimetableMode(false)}
                >
                  Switch to AM/PM
                </button>
              </div>
            </div>

            {/* Period Cards Grid */}
            <div style={styles.periodCardsScroll}>
              {selectedWeekday === null ? (
                <div style={styles.emptyDayBox}>
                  <div style={{ fontSize: "2rem", marginBottom: "0.4rem" }}>☕</div>
                  <h4 style={{ margin: "0 0 0.4rem", fontSize: "1.05rem", color: "var(--text-main)" }}>
                    Sunday — Weekly Off / Holiday
                  </h4>
                  <p style={{ margin: "0 0 1rem", color: "var(--text-muted)", fontSize: "0.9rem", maxWidth: "480px" }}>
                    No classes or attendance required today. You can select Monday–Saturday above to review class schedules or manage the timetable.
                  </p>
                  <button
                    type="button"
                    style={styles.btnSecondary}
                    onClick={() => setSelectedWeekday("MON")}
                  >
                    View Monday's Classes →
                  </button>
                </div>
              ) : currentDaySlots.length === 0 ? (
                <div style={styles.emptyDayBox}>
                  <p style={{ margin: "0 0 0.4rem", color: "var(--text-muted)", fontSize: "0.9rem" }}>
                    No classes scheduled for {DAY_FULL_NAMES[selectedWeekday]} in the timetable.
                  </p>
                  <p style={{ margin: 0, color: "var(--text-muted)", fontSize: "0.8rem", fontStyle: "italic" }}>
                    Official section timetables are configured and published by Department Faculty.
                  </p>
                </div>
              ) : (
                <div style={styles.periodGrid}>
                  {currentDaySlots.map((slot) => {
                    const isSelected = activeSlotId === slot.id;
                    const isPosted = !!daySlotStatuses[slot.id];
                    const slotData = daySlotStatuses[slot.id];
                    const slotPresent = slotData
                      ? Object.values(slotData.records || {}).filter((v) => getStatus(v) === "present").length
                      : null;

                    return (
                      <div
                        key={slot.id}
                        className="hover-lift"
                        style={{
                          ...styles.periodCard,
                          ...(isSelected ? styles.periodCardActive : {}),
                        }}
                        onClick={() => setActiveSlotId(slot.id)}
                      >
                        <div style={styles.periodCardTop}>
                          <span style={styles.periodTimeText}>{slot.time || slot.periodLabel}</span>
                          <span style={styles.periodTypePill(slot.type)}>
                            {slot.type === "lab" ? "🔬 LAB (3h)" : "CLASS"}
                          </span>
                        </div>

                        <div style={styles.periodSubjectText}>{slot.subject}</div>
                        <div style={styles.periodFacultyText}>{slot.faculty}</div>

                        <div style={styles.periodCardBottom}>
                          {isPosted ? (
                            <span style={styles.postedBadge}>
                              ✓ Done ({slotPresent}/{totalCount})
                            </span>
                          ) : (
                            <span style={styles.pendingBadge}>
                              Pending
                            </span>
                          )}
                          {isSelected && <span style={styles.activePill}>Selected</span>}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Classic AM/PM toggle or prompt to upload timetable */
          <div style={styles.classicContainer} className="fade-in-up">
            <div style={styles.classicPrompt}>
              <div>
                <strong style={{ fontSize: "0.95rem", color: "var(--primary)" }}>
                  {timetable ? "📅 Class-by-Class Timetable Mode" : "📅 Morning / Afternoon Session Mode"}
                </strong>
                <p style={{ margin: "0.2rem 0 0", fontSize: "0.85rem", color: "var(--text-muted)" }}>
                  {timetable
                    ? "Taking attendance in Morning / Afternoon session mode."
                    : "No official timetable published by department faculty for this semester yet. Taking attendance in Morning / Afternoon session mode."}
                </p>
              </div>
              <div style={{ display: "flex", gap: "0.6rem" }}>
                {timetable ? (
                  <>
                    <button
                      type="button"
                      style={styles.btnSecondary}
                      onClick={() => setShowTimetableManager(true)}
                    >
                      <Eye size={14} style={{ marginRight: "4px" }} />
                      View Schedule
                    </button>
                    <button
                      type="button"
                      style={styles.btnPrimary}
                      onClick={() => setUseTimetableMode(true)}
                    >
                      Back to Timetable Mode
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    style={styles.btnSecondary}
                    onClick={() => setShowTimetableManager(true)}
                  >
                    <Eye size={14} style={{ marginRight: "4px" }} />
                    View Schedule Info
                  </button>
                )}
              </div>
            </div>

            <div style={styles.sessionToggleRow}>
              <div style={styles.sessionToggleTrack}>
                <button
                  style={{
                    ...styles.sessionToggleBtn,
                    ...(session === "morning" ? styles.sessionToggleBtnActive : {}),
                  }}
                  onClick={() => setSession("morning")}
                >
                  ☀️ Morning
                </button>
                <button
                  style={{
                    ...styles.sessionToggleBtn,
                    ...(session === "afternoon" ? styles.sessionToggleBtnActive : {}),
                  }}
                  onClick={() => setSession("afternoon")}
                >
                  🌇 Afternoon
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── Toolbar: Search, Filters & Bulk Actions ──────────────────── */}
        <div style={styles.toolbarRow} className="toolbar-row-mobile fade-in-up fade-in-up-delay-2">
          {/* Search Input */}
          <div style={styles.searchWrapper} className="search-wrapper-mobile">
            <Search size={16} color="var(--text-subtle)" style={{ marginLeft: "0.8rem" }} />
            <input
              style={styles.searchInput}
              placeholder="Search by roll number or name..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button
                style={styles.searchClearBtn}
                onClick={() => setSearchQuery("")}
              >
                ✕
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div style={styles.filterPills} className="filter-pills-mobile">
            <button
              style={{
                ...styles.filterPill,
                ...(filterTab === "all" ? styles.filterPillActive : {}),
              }}
              onClick={() => setFilterTab("all")}
            >
              All ({totalCount})
            </button>
            <button
              style={{
                ...styles.filterPill,
                ...(filterTab === "present" ? styles.filterPillActive : {}),
              }}
              onClick={() => setFilterTab("present")}
            >
              Present ({presentCount})
            </button>
            <button
              style={{
                ...styles.filterPill,
                ...(filterTab === "absent" ? styles.filterPillActive : {}),
              }}
              onClick={() => setFilterTab("absent")}
            >
              Absent ({absentCount})
            </button>
          </div>

          {/* Quick Actions */}
          <div style={styles.quickActionBtns} className="quick-actions-mobile momentum-scroll">
            {(!posted || editing) && !managing && (
              <>
                {!isLocked && !todayIsHoliday && (
                  <button
                    type="button"
                    style={{
                      ...styles.btnSmallOutline,
                      borderColor: "var(--primary)",
                      color: "var(--primary)",
                    }}
                    onClick={handleCarryForward}
                  >
                    {useTimetableMode ? "Copy Previous Class" : "Copy from Morning"}
                  </button>
                )}
                <button style={styles.btnSmallOutline} onClick={selectAll}>
                  Mark All Present
                </button>
                <button style={styles.btnSmallOutline} onClick={removeAll}>
                  Mark All Absent
                </button>
              </>
            )}
            <button style={styles.btnSmallOutline} onClick={handleCopy}>
              <Share2 size={13} style={{ marginRight: "4px" }} />
              WhatsApp Summary
            </button>
          </div>
        </div>

        {/* ── Drawers: Manage Roster, PIN, Holiday, Promotion ──────────── */}
        {managing && (
          <div style={styles.drawerCard} className="fade-in-up">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.8rem" }}>
              <h4 style={{ margin: 0, fontSize: "1rem" }}>⚙️ Manage Students in {sectionId}</h4>
              <button
                type="button"
                style={styles.closeDrawerBtn}
                onClick={() => setManaging(false)}
              >
                <X size={15} style={{ marginRight: "4px" }} /> Close
              </button>
            </div>
            <div style={styles.addRow}>
              <input
                style={{ ...styles.inputField, width: "160px" }}
                placeholder="Roll Number"
                value={newRoll}
                onChange={(e) => setNewRoll(e.target.value)}
              />
              <input
                style={{ ...styles.inputField, flex: 1 }}
                placeholder="Full Name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <button style={styles.btnPrimary} onClick={handleAddStudent}>
                + Add Student
              </button>
            </div>
            {manageMsg && <p style={styles.msgAlert}>{manageMsg}</p>}

            <div style={{ marginTop: "1rem", paddingTop: "0.8rem", borderTop: "1px solid var(--border-subtle)" }}>
              <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--text-main)" }}>
                Bulk Import from Excel / CSV
              </span>
              <div style={{ display: "flex", gap: "0.6rem", marginTop: "0.5rem" }}>
                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".csv, .xlsx, .xls"
                  style={{ display: "none" }}
                  onChange={handleFileChange}
                />
                <button style={styles.btnSecondary} onClick={() => fileInputRef.current?.click()}>
                  <FileSpreadsheet size={15} style={{ marginRight: "6px" }} />
                  Choose Roster File
                </button>
                {uploadPreview && (
                  <button
                    style={styles.btnPrimary}
                    onClick={handleImportConfirm}
                    disabled={uploading}
                  >
                    {uploading ? "Importing…" : `Confirm & Add ${uploadPreview.students.length} Students`}
                  </button>
                )}
              </div>
              {uploadMsg && <p style={styles.msgAlert}>{uploadMsg}</p>}
            </div>
          </div>
        )}

        {changingPin && (
          <form style={styles.drawerCard} className="fade-in-up" onSubmit={handleChangePin}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.8rem" }}>
              <h4 style={{ margin: 0, fontSize: "1rem" }}>🔑 Change Section PIN</h4>
              <button
                type="button"
                style={styles.closeDrawerBtn}
                onClick={() => setChangingPin(false)}
              >
                <X size={15} style={{ marginRight: "4px" }} /> Close
              </button>
            </div>
            <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
              <input
                type="password"
                style={styles.inputField}
                placeholder="Current PIN"
                value={currentPinInput}
                onChange={(e) => setCurrentPinInput(e.target.value)}
              />
              <input
                type="password"
                style={styles.inputField}
                placeholder="New PIN (4–6 digits)"
                value={newPinInput}
                onChange={(e) => setNewPinInput(e.target.value)}
              />
              <input
                type="password"
                style={styles.inputField}
                placeholder="Confirm New PIN"
                value={confirmPinInput}
                onChange={(e) => setConfirmPinInput(e.target.value)}
              />
              <button type="submit" style={styles.btnPrimary} disabled={pinChangeBusy}>
                {pinChangeBusy ? "Updating…" : "Update PIN"}
              </button>
            </div>
            {pinChangeMsg && <p style={styles.msgAlert}>{pinChangeMsg}</p>}
          </form>
        )}

        {promoting && upcomingYear && (
          <form style={styles.drawerCard} className="fade-in-up" onSubmit={handlePromote}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.4rem" }}>
              <h4 style={{ margin: 0, fontSize: "1rem" }}>🎓 Promote Section to {upcomingYear} Year</h4>
              <button
                type="button"
                style={styles.closeDrawerBtn}
                onClick={() => setPromoting(false)}
              >
                <X size={15} style={{ marginRight: "4px" }} /> Close
              </button>
            </div>
            <p style={{ margin: "0 0 0.8rem", fontSize: "0.85rem", color: "var(--text-muted)" }}>
              Transfers the current student roster to {upcomingYear}-{sectionId.split("-").slice(1).join("-")} with a fresh attendance record.
            </p>
            <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap" }}>
              <input
                type="password"
                style={styles.inputField}
                placeholder="Current PIN"
                value={promoteCurrentPin}
                onChange={(e) => setPromoteCurrentPin(e.target.value)}
              />
              <input
                type="password"
                style={styles.inputField}
                placeholder={`New PIN for ${upcomingYear}`}
                value={promoteNewPin}
                onChange={(e) => setPromoteNewPin(e.target.value)}
              />
              <input
                type="password"
                style={styles.inputField}
                placeholder="Confirm PIN"
                value={promoteConfirmPin}
                onChange={(e) => setPromoteConfirmPin(e.target.value)}
              />
              <button type="submit" style={styles.btnPrimary} disabled={promoteBusy}>
                {promoteBusy ? "Promoting…" : "Confirm Promotion"}
              </button>
            </div>
            {promoteMsg && <p style={styles.msgAlert}>{promoteMsg}</p>}
          </form>
        )}

        {/* ── Student Roll Call Grid / Card List ────────────────────────── */}
        <div style={styles.rosterSection} className="fade-in-up fade-in-up-delay-3">
          <div style={styles.rosterHeader}>
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
              <h3 style={{ margin: 0, fontSize: "1rem", fontWeight: 700, color: "var(--text-main)" }}>
                Student Roll Call
              </h3>
              <span style={{
                fontSize: "0.76rem",
                fontFamily: "var(--mono)",
                background: "var(--bg-surface-raised)",
                border: "1px solid var(--border-subtle)",
                padding: "0.15rem 0.55rem",
                borderRadius: "var(--radius-full)",
                color: "var(--text-muted)",
                fontWeight: 600,
              }}>
                {filteredRoster.length} of {totalCount}
              </span>
            </div>

            {isSunday && !selectedWeekday ? (
              <span style={{
                fontSize: "0.78rem",
                fontWeight: 600,
                color: "#d97706",
                background: "rgba(245, 158, 11, 0.12)",
                border: "1px solid rgba(245, 158, 11, 0.25)",
                padding: "0.22rem 0.65rem",
                borderRadius: "var(--radius-full)",
                display: "inline-flex",
                alignItems: "center",
                gap: "0.35rem",
              }}>
                🏖️ Sunday Holiday · Day Off
              </span>
            ) : todayIsHoliday ? (
              <span style={{
                fontSize: "0.78rem",
                fontWeight: 600,
                color: "var(--danger)",
                background: "var(--danger-light)",
                border: "1px solid var(--danger-border)",
                padding: "0.22rem 0.65rem",
                borderRadius: "var(--radius-full)",
                display: "inline-flex",
                alignItems: "center",
                gap: "0.35rem",
              }}>
                🏖️ Holiday Active · Roll Call Disabled
              </span>
            ) : isLocked ? (
              <span style={{
                fontSize: "0.78rem",
                fontWeight: 600,
                color: "#d97706",
                background: "rgba(245, 158, 11, 0.12)",
                border: "1px solid rgba(245, 158, 11, 0.25)",
                padding: "0.22rem 0.65rem",
                borderRadius: "var(--radius-full)",
                display: "inline-flex",
                alignItems: "center",
                gap: "0.35rem",
              }}>
                🔒 Locked · Click 'Edit Record'
              </span>
            ) : !managing ? (
              <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                Tap any student to toggle Present / Absent
              </span>
            ) : null}
          </div>

          <div style={styles.studentGrid} className="student-grid-mobile">
            {filteredRoster.length === 0 ? (
              <div style={styles.emptySearchBox}>
                <p style={{ margin: 0, color: "var(--text-muted)" }}>
                  No students match "{searchQuery}" in this view.
                </p>
              </div>
            ) : (
              filteredRoster.map((s, idx) => {
                const isPresent = status[s.rollNumber] === "present";
                const isBouncing = bouncingRoll === s.rollNumber;
                const rollSuffix = s.rollNumber.slice(-2);

                return (
                  <div
                    key={s.rollNumber}
                    className={`row-transition row-stagger student-card-mobile${isBouncing ? " tap-bounce" : ""}`}
                    style={{
                      ...styles.studentCard,
                      "--i": idx % 20,
                      background: isPresent ? "var(--primary-light)" : "var(--danger-light)",
                      borderColor: isPresent ? "var(--primary-border)" : "var(--danger-border)",
                      cursor: (isSunday && !selectedWeekday) || todayIsHoliday || isLocked || managing ? "default" : "pointer",
                      opacity: (isSunday && !selectedWeekday) || todayIsHoliday || isLocked ? 0.95 : 1,
                    }}
                    onClick={(isSunday && !selectedWeekday) || todayIsHoliday || isLocked || managing ? undefined : () => toggleStudent(s.rollNumber)}
                  >
                    {/* Left: Avatar & Roll Call info */}
                    <div style={styles.cardLeft}>
                      <div
                        style={{
                          ...styles.studentAvatar,
                          background: isPresent ? "var(--primary)" : "var(--danger)",
                          color: "#ffffff",
                        }}
                      >
                        {rollSuffix}
                      </div>

                      <div style={styles.studentInfo}>
                        <div style={styles.rollNumber}>{s.rollNumber}</div>
                        <div style={styles.studentName}>{s.name}</div>
                        {timestamps[s.rollNumber] && (
                          <div style={styles.timeRecord}>
                            <Clock size={11} style={{ marginRight: "3px" }} />
                            {formatTime(timestamps[s.rollNumber])}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Right: Presence Button / Remove control */}
                    <div style={styles.cardRight}>
                      {managing ? (
                        <button
                          type="button"
                          style={styles.deleteStudentBtn}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleRemoveStudent(s.rollNumber, s.name);
                          }}
                        >
                          ✕ Remove
                        </button>
                      ) : (
                        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap", justifyContent: "flex-end" }}>
                          {!isPresent && (!isLocked || halfDayLeaves[s.rollNumber]) && (
                            <button
                              type="button"
                              onClick={(e) => toggleHalfDayLeave(e, s.rollNumber)}
                              disabled={isLocked || todayIsHoliday}
                              title={
                                halfDayLeaves[s.rollNumber]
                                  ? `Half-Day Leave${halfDayReasons[s.rollNumber] ? `: ${halfDayReasons[s.rollNumber]}` : ""} (click to remove)`
                                  : "Mark as Half-Day Leave"
                              }
                              style={{
                                padding: "4px 9px",
                                borderRadius: "999px",
                                fontSize: "11px",
                                fontWeight: 700,
                                border: halfDayLeaves[s.rollNumber]
                                  ? "1px solid #d97706"
                                  : "1px solid var(--danger-border)",
                                background: halfDayLeaves[s.rollNumber]
                                  ? "#f59e0b"
                                  : "transparent",
                                color: halfDayLeaves[s.rollNumber]
                                  ? "#ffffff"
                                  : "var(--danger)",
                                cursor: isLocked || todayIsHoliday ? "default" : "pointer",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {halfDayLeaves[s.rollNumber]
                                ? `Half-Day${halfDayReasons[s.rollNumber] ? ` (${halfDayReasons[s.rollNumber]})` : " Leave"}`
                                : "+ Half-Day"}
                            </button>
                          )}
                          {!isPresent && (!isLocked || onDutyMap[s.rollNumber]) && (
                            <button
                              type="button"
                              onClick={(e) => toggleOnDuty(e, s.rollNumber)}
                              disabled={isLocked || todayIsHoliday}
                              title={
                                onDutyMap[s.rollNumber]
                                  ? "Marked as On-Duty (OD) (click to remove)"
                                  : "Mark as On-Duty (OD)"
                              }
                              style={{
                                padding: "4px 9px",
                                borderRadius: "999px",
                                fontSize: "11px",
                                fontWeight: 700,
                                border: onDutyMap[s.rollNumber]
                                  ? "1px solid #4f46e5"
                                  : "1px solid var(--danger-border)",
                                background: onDutyMap[s.rollNumber]
                                  ? "#6366f1"
                                  : "transparent",
                                color: onDutyMap[s.rollNumber]
                                  ? "#ffffff"
                                  : "var(--danger)",
                                cursor: isLocked || todayIsHoliday ? "default" : "pointer",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {onDutyMap[s.rollNumber] ? "OD" : "+ OD"}
                            </button>
                          )}
                          <div
                            style={{
                              ...styles.presencePill,
                              background: isPresent ? "var(--primary)" : "var(--danger)",
                              color: "#ffffff",
                            }}
                          >
                            {isPresent ? (
                              <>
                                <Check size={14} style={{ marginRight: "4px" }} />
                                <span>Present</span>
                              </>
                            ) : (
                              <>
                                <X size={14} style={{ marginRight: "4px" }} />
                                <span>Absent</span>
                              </>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Saved status toast */}
        {savedMsg && (
          <div style={styles.toastMsg} className="fade-in-up">
            <CheckCircle2 size={18} color="var(--primary)" />
            <span>{savedMsg}</span>
          </div>
        )}
      </main>

      {/* ── Sticky Bottom Floating Action Bar ─────────────────────────── */}
      <footer style={styles.stickyFooter} className="glass-nav sticky-footer-safe">
        <div style={styles.footerContainer} className="app-footer-container">
          <div style={styles.footerStats} className="app-footer-stats">
            <div style={{ display: "flex", alignItems: "center", gap: "0.8rem", flexWrap: "wrap", justifyContent: "center" }}>
              <span style={{ fontSize: "1.1rem", fontWeight: 700, color: isGoodAttendance ? "var(--primary)" : "var(--danger)", fontFamily: "var(--mono)" }}>
                {percentage}%
              </span>
              <div style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                <strong style={{ color: "var(--primary)" }}>{presentCount} Present</strong> ·{" "}
                <strong style={{ color: "var(--danger)" }}>{absentCount} Absent</strong> (of {totalCount})
              </div>
              {isSunday && !selectedWeekday ? (
                <span style={{
                  ...styles.lockedBadge,
                  background: "rgba(245, 158, 11, 0.15)",
                  color: "#b45309",
                  border: "1px solid rgba(245, 158, 11, 0.3)",
                }}>
                  🏖️ Sunday Off
                </span>
              ) : isLocked ? (
                <span style={styles.lockedBadge}>
                  🔒 Locked
                </span>
              ) : null}
              {editing && hasUnsavedChanges && (
                <span style={styles.unsavedBadge}>
                  ● Unsaved Changes
                </span>
              )}
            </div>
          </div>

          <div style={styles.footerButtons} className="app-footer-buttons">
            <button
              type="button"
              style={styles.btnSecondary}
              onClick={handleCopy}
            >
              <Share2 size={16} style={{ marginRight: "6px" }} />
              Copy WhatsApp
            </button>

            {isSunday && !selectedWeekday ? (
              <button
                type="button"
                style={{
                  ...styles.btnSecondary,
                  cursor: "default",
                  opacity: 0.85,
                  color: "var(--text-muted)",
                }}
                disabled
              >
                ☕ Sunday Holiday
              </button>
            ) : todayIsHoliday ? (
              <button
                type="button"
                style={{
                  ...styles.btnSecondary,
                  cursor: "not-allowed",
                  opacity: 0.9,
                  color: "var(--danger)",
                  borderColor: "var(--danger-border)",
                  background: "var(--danger-light)",
                  fontWeight: 700,
                }}
                disabled
                title={`Marked as holiday: ${holidayReason || "College Holiday"}`}
              >
                🏖️ Holiday Active · Roll Call Disabled
              </button>
            ) : isLocked ? (
              <button
                type="button"
                style={styles.btnPrimaryLg}
                onClick={() => setEditing(true)}
              >
                ✏️ Edit Record
              </button>
            ) : editing ? (
              <div style={{ display: "flex", gap: "0.5rem" }}>
                <button
                  type="button"
                  style={styles.btnSecondary}
                  onClick={handleCancelEdit}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  style={{
                    ...styles.btnPrimaryLg,
                    ...styles.btnSaveHighlight,
                  }}
                  onClick={handleSave}
                  disabled={saving}
                >
                  {saving ? (
                    "Saving to Portal..."
                  ) : (
                    <>
                      <CheckCircle2 size={18} style={{ marginRight: "6px" }} />
                      Update Attendance
                    </>
                  )}
                </button>
              </div>
            ) : (
              <button
                type="button"
                style={styles.btnPrimaryLg}
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? (
                  "Posting to Portal..."
                ) : (
                  <>
                    <CheckCircle2 size={18} style={{ marginRight: "6px" }} />
                    Post Attendance
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* ── Timetable Schedule Modal (Read-Only for Student CRs) ─────── */}
      {showTimetableManager && (
        <TimetableManager
          sectionId={sectionId}
          semester={semester}
          currentTimetable={timetable}
          readOnly={true}
          onSave={(updated) => {
            setTimetable(updated);
            if (updated?.schedule?.[selectedWeekday]?.length > 0) {
              setActiveSlotId(updated.schedule[selectedWeekday][0].id);
            }
          }}
          onClose={() => setShowTimetableManager(false)}
        />
      )}

      {/* ── Timetable Document / Photo Viewer Modal ─────────────────────── */}
      {showMediaModal && timetable?.metadata?.attachment && (
        <div style={styles.mediaModalOverlay} onClick={() => setShowMediaModal(false)}>
          <div style={styles.mediaModalBox} onClick={(e) => e.stopPropagation()}>
            <div style={styles.mediaModalHeader}>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <span style={{ fontSize: "1.1rem" }}>📎</span>
                <strong>{timetable.metadata.attachment.name || `${sectionId} Official Timetable`}</strong>
                <span style={styles.codePill}>{semester}</span>
              </div>
              <button style={styles.modalCloseBtn} onClick={() => setShowMediaModal(false)}>✕</button>
            </div>
            <div style={styles.mediaModalBody}>
              {timetable.metadata.attachment.type === "pdf" ? (
                <embed
                  src={timetable.metadata.attachment.dataUrl}
                  type="application/pdf"
                  width="100%"
                  height="100%"
                  style={{ minHeight: "550px", borderRadius: "8px" }}
                />
              ) : (
                <img
                  src={timetable.metadata.attachment.dataUrl}
                  alt={`${sectionId} timetable`}
                  style={{ maxWidth: "100%", maxHeight: "80vh", objectFit: "contain", borderRadius: "8px" }}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "var(--bg-page)",
    color: "var(--text-main)",
    display: "flex",
    flexDirection: "column",
    paddingBottom: "6rem",
  },
  loadingContainer: {
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    gap: "1rem",
  },
  loadingSpinner: {
    width: "48px",
    height: "48px",
    borderRadius: "50%",
    border: "3px solid var(--primary-border)",
    borderTopColor: "var(--primary)",
  },
  navbar: {
    position: "sticky",
    top: 0,
    zIndex: 100,
    padding: "0.75rem 1.5rem",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "1rem",
    flexWrap: "wrap",
  },
  navLeft: {
    display: "flex",
    alignItems: "center",
    gap: "0.8rem",
  },
  brandIcon: {
    width: "36px",
    height: "36px",
    borderRadius: "10px",
    background: "var(--primary-light)",
    border: "1px solid var(--primary-border)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  sectionTitle: {
    fontSize: "1.15rem",
    fontWeight: 800,
    letterSpacing: "-0.02em",
  },
  pulseDot: {
    width: "8px",
    height: "8px",
    borderRadius: "50%",
    background: "var(--primary)",
    boxShadow: "0 0 0 3px rgba(5, 150, 105, 0.2)",
  },
  navSubText: {
    fontSize: "0.75rem",
    color: "var(--text-muted)",
    display: "block",
  },
  navCenter: {
    display: "flex",
    alignItems: "center",
    gap: "1rem",
  },
  segmentedSem: {
    display: "flex",
    background: "var(--bg-surface-raised)",
    padding: "3px",
    borderRadius: "var(--radius-full)",
    border: "1px solid var(--border-subtle)",
  },
  semBtn: {
    border: "none",
    background: "transparent",
    color: "var(--text-muted)",
    fontSize: "0.78rem",
    padding: "0.3rem 0.75rem",
    borderRadius: "var(--radius-full)",
    cursor: "pointer",
    transition: "all 0.15s ease",
  },
  semBtnActive: {
    background: "var(--bg-surface)",
    color: "var(--text-main)",
    fontWeight: 700,
    boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
  },
  quickLinks: {
    display: "flex",
    alignItems: "center",
    gap: "0.8rem",
  },
  navLink: {
    fontSize: "0.82rem",
    fontWeight: 600,
    color: "var(--text-muted)",
    padding: "0.35rem 0.65rem",
    borderRadius: "var(--radius-sm)",
  },
  navRight: {
    display: "flex",
    alignItems: "center",
  },
  logoutBtn: {
    display: "flex",
    alignItems: "center",
    gap: "0.4rem",
    background: "transparent",
    border: "1px solid var(--border-subtle)",
    color: "var(--text-muted)",
    padding: "0.4rem 0.8rem",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.82rem",
    cursor: "pointer",
    transition: "all 0.15s ease",
  },
  mainContent: {
    maxWidth: "1080px",
    width: "100%",
    margin: "0 auto",
    padding: "1.2rem 1.2rem",
    display: "flex",
    flexDirection: "column",
    gap: "1.2rem",
  },
  heroCard: {
    borderRadius: "var(--radius-lg)",
    padding: "1.4rem",
    border: "1px solid var(--border-subtle)",
    boxShadow: "var(--shadow-md)",
  },
  heroGrid: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "1.5rem",
  },
  heroLeft: {
    flex: "1 1 320px",
  },
  subjectBadge: (type) => ({
    background: type === "lab" ? "var(--accent-amber-light)" : "var(--primary-light)",
    color: type === "lab" ? "var(--accent-amber)" : "var(--primary)",
    border: `1px solid ${type === "lab" ? "#fde68a" : "var(--primary-border)"}`,
    fontSize: "0.72rem",
    fontWeight: 800,
    letterSpacing: "0.03em",
    padding: "0.2rem 0.55rem",
    borderRadius: "var(--radius-full)",
  }),
  timeBadge: {
    display: "inline-flex",
    alignItems: "center",
    fontSize: "0.75rem",
    fontWeight: 600,
    color: "var(--text-muted)",
    background: "var(--bg-surface-raised)",
    border: "1px solid var(--border-subtle)",
    padding: "0.2rem 0.55rem",
    borderRadius: "var(--radius-full)",
    fontFamily: "var(--mono)",
  },
  viewDocBadge: {
    display: "inline-flex",
    alignItems: "center",
    fontSize: "0.72rem",
    fontWeight: 600,
    color: "var(--accent-blue)",
    background: "var(--accent-blue-light)",
    border: "1px solid #bfdbfe",
    padding: "0.2rem 0.55rem",
    borderRadius: "var(--radius-full)",
    cursor: "pointer",
  },
  heroSubject: {
    margin: "0.4rem 0 0.3rem",
    fontSize: "1.5rem",
    fontWeight: 800,
    letterSpacing: "-0.02em",
  },
  heroSubjectFull: {
    fontSize: "1.1rem",
    fontWeight: 500,
    color: "var(--text-muted)",
  },
  heroFacultyRow: {
    display: "flex",
    alignItems: "center",
    gap: "0.5rem",
    fontSize: "0.85rem",
    color: "var(--text-main)",
  },
  codePill: {
    background: "var(--bg-surface-raised)",
    padding: "0.15rem 0.45rem",
    borderRadius: "4px",
    fontFamily: "var(--mono)",
    fontSize: "0.75rem",
    color: "var(--text-muted)",
  },
  heroRight: {
    flex: "0 0 280px",
  },
  statBox: {
    background: "var(--bg-surface-raised)",
    borderRadius: "var(--radius-md)",
    padding: "1rem",
    border: "1px solid var(--border-subtle)",
  },
  statNumberRow: {
    display: "flex",
    alignItems: "baseline",
    gap: "0.4rem",
    marginBottom: "0.5rem",
  },
  statPct: {
    fontSize: "2rem",
    fontWeight: 800,
    fontFamily: "var(--mono)",
    letterSpacing: "-0.03em",
  },
  statLabel: {
    fontSize: "0.85rem",
    color: "var(--text-muted)",
    fontWeight: 600,
  },
  progressBarTrack: {
    position: "relative",
    height: "8px",
    background: "#e2e8f0",
    borderRadius: "var(--radius-full)",
    overflow: "visible",
    marginBottom: "0.6rem",
  },
  progressBarFill: {
    height: "100%",
    borderRadius: "var(--radius-full)",
    transition: "width 0.4s var(--ease)",
  },
  thresholdMarker: {
    position: "absolute",
    left: "75%",
    top: "-3px",
    bottom: "-3px",
    width: "2px",
    background: "#94a3b8",
    zIndex: 2,
  },
  statCountsRow: {
    display: "flex",
    justifyContent: "space-between",
    fontSize: "0.78rem",
    fontFamily: "var(--mono)",
  },
  postedBanner: {
    marginTop: "1rem",
    paddingTop: "0.8rem",
    borderTop: "1px solid var(--border-subtle)",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "0.6rem",
  },
  timetableSection: {
    background: "var(--bg-surface)",
    borderRadius: "var(--radius-lg)",
    padding: "1.2rem",
    border: "1px solid var(--border-subtle)",
    boxShadow: "var(--shadow-sm)",
  },
  timetableHeaderRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "0.8rem",
    marginBottom: "1rem",
  },
  weekdayTabs: {
    display: "flex",
    gap: "0.3rem",
    overflowX: "auto",
  },
  weekdayTabBtn: {
    display: "flex",
    alignItems: "center",
    gap: "0.35rem",
    background: "var(--bg-surface-raised)",
    border: "1px solid var(--border-subtle)",
    color: "var(--text-main)",
    padding: "0.4rem 0.75rem",
    borderRadius: "var(--radius-full)",
    fontSize: "0.8rem",
    fontWeight: 700,
    cursor: "pointer",
    transition: "all 0.15s ease",
  },
  weekdayTabBtnActive: {
    background: "var(--primary)",
    color: "#ffffff",
    borderColor: "var(--primary)",
  },
  countBadge: {
    padding: "0.1rem 0.4rem",
    borderRadius: "var(--radius-full)",
    fontSize: "0.7rem",
  },
  textActionBtn: {
    background: "transparent",
    border: "none",
    color: "var(--text-muted)",
    fontSize: "0.8rem",
    fontWeight: 600,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
  },
  periodCardsScroll: {
    overflowX: "auto",
    paddingBottom: "0.3rem",
  },
  periodGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))",
    gap: "0.8rem",
  },
  periodCard: {
    background: "var(--bg-surface-raised)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-md)",
    padding: "0.9rem",
    cursor: "pointer",
    display: "flex",
    flexDirection: "column",
    gap: "0.3rem",
    transition: "all 0.18s ease",
  },
  periodCardActive: {
    background: "var(--bg-surface)",
    borderColor: "var(--primary)",
    boxShadow: "0 0 0 2px var(--primary-glow), var(--shadow-md)",
  },
  periodCardTop: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  periodTimeText: {
    fontSize: "0.72rem",
    fontWeight: 600,
    color: "var(--text-muted)",
    fontFamily: "var(--mono)",
  },
  periodTypePill: (type) => ({
    fontSize: "0.65rem",
    fontWeight: 700,
    color: type === "lab" ? "var(--accent-amber)" : "var(--primary)",
    background: type === "lab" ? "var(--accent-amber-light)" : "var(--primary-light)",
    padding: "0.1rem 0.4rem",
    borderRadius: "4px",
  }),
  periodSubjectText: {
    fontSize: "1.05rem",
    fontWeight: 800,
    letterSpacing: "-0.01em",
    color: "var(--text-main)",
  },
  periodFacultyText: {
    fontSize: "0.78rem",
    color: "var(--text-muted)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  periodCardBottom: {
    marginTop: "0.4rem",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    fontSize: "0.72rem",
  },
  postedBadge: {
    color: "var(--primary)",
    fontWeight: 700,
  },
  pendingBadge: {
    color: "var(--text-subtle)",
  },
  activePill: {
    background: "var(--primary)",
    color: "#ffffff",
    fontSize: "0.65rem",
    fontWeight: 700,
    padding: "0.1rem 0.4rem",
    borderRadius: "4px",
  },
  emptyDayBox: {
    padding: "2rem",
    textAlign: "center",
    background: "var(--bg-surface-raised)",
    borderRadius: "var(--radius-md)",
    border: "1px dashed var(--border-subtle)",
  },
  classicContainer: {
    background: "var(--bg-surface)",
    borderRadius: "var(--radius-lg)",
    padding: "1.2rem",
    border: "1px solid var(--border-subtle)",
  },
  classicPrompt: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "0.8rem",
    marginBottom: "1rem",
  },
  sessionToggleRow: {
    display: "flex",
    justifyContent: "center",
  },
  sessionToggleTrack: {
    display: "flex",
    background: "var(--bg-surface-raised)",
    padding: "4px",
    borderRadius: "var(--radius-full)",
    border: "1px solid var(--border-subtle)",
  },
  sessionToggleBtn: {
    padding: "0.5rem 1.4rem",
    border: "none",
    background: "transparent",
    color: "var(--text-muted)",
    fontSize: "0.85rem",
    fontWeight: 600,
    borderRadius: "var(--radius-full)",
    cursor: "pointer",
  },
  sessionToggleBtnActive: {
    background: "var(--bg-surface)",
    color: "var(--text-main)",
    fontWeight: 700,
    boxShadow: "var(--shadow-sm)",
  },
  toolbarRow: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "0.8rem",
  },
  searchWrapper: {
    display: "flex",
    alignItems: "center",
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-full)",
    flex: "1 1 260px",
    boxShadow: "var(--shadow-xs)",
  },
  searchInput: {
    width: "100%",
    padding: "0.5rem 0.8rem",
    border: "none",
    background: "transparent",
    fontSize: "0.85rem",
    outline: "none",
  },
  searchClearBtn: {
    border: "none",
    background: "transparent",
    color: "var(--text-subtle)",
    cursor: "pointer",
    paddingRight: "0.8rem",
  },
  filterPills: {
    display: "flex",
    gap: "0.3rem",
    background: "var(--bg-surface-raised)",
    padding: "3px",
    borderRadius: "var(--radius-full)",
    border: "1px solid var(--border-subtle)",
  },
  filterPill: {
    border: "none",
    background: "transparent",
    color: "var(--text-muted)",
    fontSize: "0.78rem",
    fontWeight: 600,
    padding: "0.35rem 0.75rem",
    borderRadius: "var(--radius-full)",
    cursor: "pointer",
  },
  filterPillActive: {
    background: "var(--bg-surface)",
    color: "var(--text-main)",
    fontWeight: 700,
    boxShadow: "var(--shadow-xs)",
  },
  quickActionBtns: {
    display: "flex",
    gap: "0.4rem",
  },
  moreMenuBtn: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    color: "var(--text-main)",
    width: "36px",
    height: "36px",
    borderRadius: "var(--radius-sm)",
    cursor: "pointer",
    marginRight: 0,
    transition: "all 0.15s ease",
  },
  moreMenuBtnActive: {
    background: "var(--primary-light)",
    color: "var(--primary)",
    borderColor: "var(--primary-border)",
  },
  moreMenuDropdown: {
    position: "absolute",
    top: "calc(100% + 10px)",
    left: 0,
    width: "260px",
    maxWidth: "calc(100vw - 2rem)",
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-md)",
    boxShadow: "var(--shadow-xl)",
    padding: "0.45rem",
    zIndex: 1000,
    display: "flex",
    flexDirection: "column",
    gap: "0.2rem",
  },
  moreMenuItem: {
    display: "flex",
    alignItems: "center",
    gap: "0.65rem",
    width: "100%",
    padding: "0.65rem 0.85rem",
    borderRadius: "var(--radius-sm)",
    border: "none",
    background: "transparent",
    color: "var(--text-main)",
    fontSize: "0.85rem",
    fontWeight: 600,
    cursor: "pointer",
    textAlign: "left",
    transition: "background 0.12s ease",
  },
  closeDrawerBtn: {
    display: "inline-flex",
    alignItems: "center",
    background: "transparent",
    border: "1px solid var(--border-subtle)",
    color: "var(--text-muted)",
    padding: "0.25rem 0.6rem",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.78rem",
    fontWeight: 600,
    cursor: "pointer",
  },
  drawerCard: {
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-md)",
    padding: "1.2rem",
    boxShadow: "var(--shadow-sm)",
  },
  addRow: {
    display: "flex",
    gap: "0.6rem",
    flexWrap: "wrap",
  },
  inputField: {
    padding: "0.5rem 0.8rem",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.85rem",
    background: "var(--bg-surface-raised)",
    outline: "none",
  },
  msgAlert: {
    margin: "0.6rem 0 0",
    fontSize: "0.82rem",
    fontWeight: 600,
    color: "var(--primary)",
  },
  rosterSection: {
    display: "flex",
    flexDirection: "column",
    gap: "0.6rem",
  },
  rosterHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "0.5rem 1rem",
    marginBottom: "0.2rem",
  },
  studentGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
    gap: "0.6rem",
  },
  studentCard: {
    borderRadius: "var(--radius-md)",
    border: "1px solid",
    padding: "0.75rem 0.9rem",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    transition: "all 0.15s ease",
  },
  cardLeft: {
    display: "flex",
    alignItems: "center",
    gap: "0.75rem",
    minWidth: 0,
  },
  studentAvatar: {
    width: "36px",
    height: "36px",
    borderRadius: "var(--radius-full)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontWeight: 800,
    fontFamily: "var(--mono)",
    fontSize: "0.85rem",
    flexShrink: 0,
  },
  studentInfo: {
    minWidth: 0,
  },
  rollNumber: {
    fontFamily: "var(--mono)",
    fontSize: "0.85rem",
    fontWeight: 700,
    color: "var(--text-main)",
  },
  studentName: {
    fontSize: "0.82rem",
    color: "var(--text-muted)",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
  },
  timeRecord: {
    fontSize: "0.7rem",
    color: "var(--text-subtle)",
    display: "inline-flex",
    alignItems: "center",
    marginTop: "0.15rem",
    fontFamily: "var(--mono)",
  },
  cardRight: {
    flexShrink: 0,
    marginLeft: "0.5rem",
  },
  presencePill: {
    display: "inline-flex",
    alignItems: "center",
    padding: "0.35rem 0.75rem",
    borderRadius: "var(--radius-full)",
    fontSize: "0.78rem",
    fontWeight: 700,
    letterSpacing: "0.02em",
  },
  deleteStudentBtn: {
    background: "transparent",
    border: "1px solid var(--danger-border)",
    color: "var(--danger)",
    fontSize: "0.75rem",
    fontWeight: 600,
    padding: "0.25rem 0.5rem",
    borderRadius: "4px",
    cursor: "pointer",
  },
  emptySearchBox: {
    gridColumn: "1 / -1",
    padding: "2.5rem",
    textAlign: "center",
    background: "var(--bg-surface)",
    borderRadius: "var(--radius-md)",
    border: "1px dashed var(--border-subtle)",
  },
  toastMsg: {
    position: "fixed",
    bottom: "5.5rem",
    right: "1.5rem",
    background: "var(--bg-surface)",
    border: "1px solid var(--primary-border)",
    borderRadius: "var(--radius-md)",
    padding: "0.75rem 1.2rem",
    boxShadow: "var(--shadow-lg)",
    display: "flex",
    alignItems: "center",
    gap: "0.5rem",
    fontSize: "0.85rem",
    fontWeight: 600,
    color: "var(--text-main)",
    zIndex: 1000,
  },
  stickyFooter: {
    position: "fixed",
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 90,
    padding: "0.8rem 1.5rem",
    boxShadow: "0 -4px 16px rgba(15, 23, 42, 0.05)",
  },
  footerContainer: {
    maxWidth: "1080px",
    margin: "0 auto",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "0.8rem",
  },
  footerStats: {
    display: "flex",
    alignItems: "center",
  },
  footerButtons: {
    display: "flex",
    alignItems: "center",
    gap: "0.6rem",
  },
  btnPrimary: {
    background: "var(--primary)",
    color: "#ffffff",
    border: "none",
    padding: "0.5rem 1rem",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.85rem",
    fontWeight: 600,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    transition: "background 0.15s ease",
  },
  btnPrimaryLg: {
    background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
    color: "#ffffff",
    border: "none",
    padding: "0.6rem 1.3rem",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.9rem",
    fontWeight: 700,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    boxShadow: "0 4px 12px var(--primary-glow)",
  },
  btnSecondary: {
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    color: "var(--text-main)",
    padding: "0.5rem 1rem",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.85rem",
    fontWeight: 600,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
  },
  btnSmallOutline: {
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    color: "var(--text-muted)",
    padding: "0.35rem 0.7rem",
    borderRadius: "var(--radius-full)",
    fontSize: "0.78rem",
    fontWeight: 600,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
  },
  btnSmallPrimary: {
    background: "var(--primary)",
    border: "none",
    color: "#ffffff",
    padding: "0.35rem 0.75rem",
    borderRadius: "var(--radius-full)",
    fontSize: "0.78rem",
    fontWeight: 700,
    cursor: "pointer",
    display: "inline-flex",
    alignItems: "center",
    boxShadow: "0 2px 6px var(--primary-glow)",
  },
  unsavedBadge: {
    display: "inline-flex",
    alignItems: "center",
    padding: "0.2rem 0.55rem",
    borderRadius: "var(--radius-full)",
    background: "rgba(245, 158, 11, 0.15)",
    color: "#b45309",
    fontSize: "0.74rem",
    fontWeight: 700,
    border: "1px solid rgba(245, 158, 11, 0.3)",
    letterSpacing: "0.02em",
  },
  lockedBadge: {
    display: "inline-flex",
    alignItems: "center",
    padding: "0.2rem 0.55rem",
    borderRadius: "var(--radius-full)",
    background: "rgba(100, 116, 139, 0.12)",
    color: "var(--text-muted)",
    fontSize: "0.74rem",
    fontWeight: 700,
    border: "1px solid rgba(100, 116, 139, 0.25)",
    letterSpacing: "0.02em",
  },
  btnSaveHighlight: {
    background: "linear-gradient(135deg, #10b981 0%, #059669 100%)",
    boxShadow: "0 0 0 3px rgba(16, 185, 129, 0.25), 0 4px 16px rgba(5, 150, 105, 0.45)",
    transform: "translateY(-1px)",
    color: "#ffffff",
  },
  btnPostedSubtle: {
    background: "var(--bg-surface)",
    color: "var(--primary)",
    border: "1.5px solid var(--primary-border)",
    boxShadow: "none",
  },
  mediaModalOverlay: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(15, 23, 42, 0.75)",
    backdropFilter: "blur(6px)",
    zIndex: 10000,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "1rem",
  },
  mediaModalBox: {
    background: "var(--bg-surface)",
    borderRadius: "var(--radius-lg)",
    width: "90%",
    maxWidth: "960px",
    maxHeight: "92vh",
    display: "flex",
    flexDirection: "column",
    overflow: "hidden",
    boxShadow: "var(--shadow-xl)",
  },
  mediaModalHeader: {
    padding: "1rem 1.4rem",
    borderBottom: "1px solid var(--border-subtle)",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
  },
  modalCloseBtn: {
    background: "transparent",
    border: "none",
    fontSize: "1.2rem",
    cursor: "pointer",
    color: "var(--text-muted)",
  },
  mediaModalBody: {
    padding: "1rem",
    overflow: "auto",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    background: "#f1f5f9",
    minHeight: "480px",
  },
};
