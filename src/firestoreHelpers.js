// src/firestoreHelpers.js
import { doc, setDoc, getDoc, serverTimestamp, collection, query, where, getDocs } from "firebase/firestore";
import { db } from "./firebase";
import { SECTIONS } from "./data/sections";
import { SECTION_PINS } from "./data/sectionPins";

// One attendance record per section + date + session (morning/afternoon).
// This lets a CR post attendance twice a day without overwriting.
export function attendanceDocId(sectionId, dateStr, session) {
  return `${sectionId}_${dateStr}_${session}`;
}

export async function saveAttendance(sectionId, dateStr, session, records, teacherUid) {
  const id = attendanceDocId(sectionId, dateStr, session);
  await setDoc(doc(db, "attendance", id), {
    sectionId,
    date: dateStr,
    session,
    records, // { rollNumber: "present" | "absent", ... }
    teacherUid,
    updatedAt: serverTimestamp(),
  });
}

export async function getAttendance(sectionId, dateStr, session) {
  const id = attendanceDocId(sectionId, dateStr, session);
  const snap = await getDoc(doc(db, "attendance", id));
  return snap.exists() ? snap.data() : null;
}

// Default to Morning before noon, Afternoon after — CR can still switch manually.
export function defaultSession() {
  return new Date().getHours() < 12 ? "morning" : "afternoon";
}

// Fetch every attendance record ever posted for a section (all dates, both sessions).
// Used for computing per-student attendance percentages.
export async function getAllAttendanceForSection(sectionId) {
  const q = query(collection(db, "attendance"), where("sectionId", "==", sectionId));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data());
}

// --- Custom sections: lets CRs register a brand new section (year/dept/division) ---
// straight from the login page, without any code changes or redeploy.

export async function getCustomSections() {
  const snap = await getDocs(collection(db, "customSections"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function registerCustomSection(sectionId, label, pin) {
  const ref = doc(db, "customSections", sectionId);
  const existing = await getDoc(ref);
  if (existing.exists()) {
    throw new Error("A section with that ID already exists.");
  }
  await setDoc(ref, { label, pin });
}

// Checks a PIN against a manually-changed override first (if any), then
// falls back to the built-in static PIN or the registered custom section.
export async function checkSectionPin(sectionId, pin) {
  const overrideSnap = await getDoc(doc(db, "sectionPinOverrides", sectionId));
  if (overrideSnap.exists()) {
    return overrideSnap.data().pin === pin;
  }
  if (SECTION_PINS[sectionId]) {
    return SECTION_PINS[sectionId] === pin;
  }
  const snap = await getDoc(doc(db, "customSections", sectionId));
  if (!snap.exists()) return false;
  return snap.data().pin === pin;
}

// Lets a CR change their own section's login PIN (built-in or custom),
// as long as they can prove they know the current one. The new PIN is
// stored as an override, which checkSectionPin always checks first —
// this works uniformly whether the section was hardcoded in code or
// self-registered later.
export async function changeSectionPin(sectionId, currentPin, newPin) {
  const ok = await checkSectionPin(sectionId, currentPin);
  if (!ok) {
    throw new Error("Current PIN is incorrect.");
  }
  if (!/^\d{4,6}$/.test(newPin)) {
    throw new Error("New PIN should be 4–6 digits.");
  }
  await setDoc(doc(db, "sectionPinOverrides", sectionId), { pin: newPin });
}
// Stored separately from the base roster JSON files so we never lose the
// original data; this doc just tracks what's been added or removed on top.
export async function getRosterOverrides(sectionId) {
  const snap = await getDoc(doc(db, "rosterOverrides", sectionId));
  return snap.exists() ? snap.data() : { added: [], removedRollNumbers: [] };
}

export async function addStudentToRoster(sectionId, student) {
  const current = await getRosterOverrides(sectionId);
  const added = [
    ...current.added.filter((s) => s.rollNumber !== student.rollNumber),
    student,
  ];
  const removedRollNumbers = current.removedRollNumbers.filter(
    (r) => r !== student.rollNumber
  );
  await setDoc(doc(db, "rosterOverrides", sectionId), { added, removedRollNumbers });
}

export async function removeStudentFromRoster(sectionId, rollNumber) {
  const current = await getRosterOverrides(sectionId);
  const added = current.added.filter((s) => s.rollNumber !== rollNumber);
  const removedRollNumbers = current.removedRollNumbers.includes(rollNumber)
    ? current.removedRollNumbers
    : [...current.removedRollNumbers, rollNumber];
  await setDoc(doc(db, "rosterOverrides", sectionId), { added, removedRollNumbers });
}

// Combines the base roster (from the JSON files) with whatever has been
// added/removed since, giving the real current class list for a section.
// Always returned sorted by roll number so new additions land in the
// right place everywhere (CR page, Faculty view, Analytics), not just
// tacked on at the end.
export async function getEffectiveRoster(sectionId) {
  const base = SECTIONS[sectionId]?.roster || [];
  const overrides = await getRosterOverrides(sectionId);
  const removedSet = new Set(overrides.removedRollNumbers);
  const filteredBase = base.filter((s) => !removedSet.has(s.rollNumber));
  const combined = [...filteredBase, ...overrides.added];
  return combined.sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));
}

export function todayStr() {
  const d = new Date();
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

// --- Promoting a section to the next academic year ---
// "Year" is baked into the sectionId (YEAR-DEPT-SECTION), so moving from
// III to IV year means creating a brand-new section rather than editing
// the old one. This copies the CURRENT roster across so nobody has to
// retype 60+ names — but deliberately does NOT copy attendance history,
// since a new academic year should start with a clean slate.

const YEAR_SEQUENCE = ["I", "II", "III", "IV"];

export function nextYearFor(year) {
  const idx = YEAR_SEQUENCE.indexOf(year);
  if (idx === -1 || idx === YEAR_SEQUENCE.length - 1) return null;
  return YEAR_SEQUENCE[idx + 1];
}

export async function sectionExists(sectionId) {
  if (SECTIONS[sectionId]) return true;
  const snap = await getDoc(doc(db, "customSections", sectionId));
  return snap.exists();
}

export async function promoteToNextYear(sectionId, currentPin, newPin) {
  const ok = await checkSectionPin(sectionId, currentPin);
  if (!ok) {
    throw new Error("Current PIN is incorrect.");
  }
  if (!/^\d{4,6}$/.test(newPin)) {
    throw new Error("New PIN should be 4–6 digits.");
  }

  const [year, dept, section] = sectionId.split("-");
  const nextYear = nextYearFor(year);
  if (!nextYear) {
    throw new Error(`"${year}" has no next year to promote to.`);
  }

  const newSectionId = `${nextYear}-${dept}-${section}`;
  if (await sectionExists(newSectionId)) {
    throw new Error(`${newSectionId} already exists — nothing to do.`);
  }

  const roster = await getEffectiveRoster(sectionId);
  const label = `${nextYear} ${dept} ${section}`;

  await registerCustomSection(newSectionId, label, newPin);
  await setDoc(doc(db, "rosterOverrides", newSectionId), {
    added: roster,
    removedRollNumbers: [],
  });

  return newSectionId;
}

// --- Department-level access control for Faculty View ---
// One PIN per Year+Department (e.g. "III-CSE"), independent of any CR's
// section PIN. First person to pick a Year+Dept with no PIN yet sets one;
// after that, everyone must enter it to view that department's data.

function departmentKey(year, dept) {
  return `${year}-${dept}`;
}

export async function getDepartmentPin(year, dept) {
  const snap = await getDoc(doc(db, "departmentAccess", departmentKey(year, dept)));
  return snap.exists() ? snap.data().pin : null;
}

export async function setDepartmentPin(year, dept, pin) {
  const ref = doc(db, "departmentAccess", departmentKey(year, dept));
  const existing = await getDoc(ref);
  if (existing.exists()) {
    throw new Error("A PIN has already been set for this department.");
  }
  await setDoc(ref, { pin });
}

export async function checkDepartmentPin(year, dept, pin) {
  const stored = await getDepartmentPin(year, dept);
  return stored !== null && stored === pin;
}

// Lets anyone who knows the current department PIN change it to a new one.
export async function changeDepartmentPin(year, dept, currentPin, newPin) {
  const ok = await checkDepartmentPin(year, dept, currentPin);
  if (!ok) {
    throw new Error("Current PIN is incorrect.");
  }
  if (!/^\d{4,6}$/.test(newPin)) {
    throw new Error("New PIN should be 4–6 digits.");
  }
  await setDoc(doc(db, "departmentAccess", departmentKey(year, dept)), { pin: newPin });
}
