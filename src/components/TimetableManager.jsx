// src/components/TimetableManager.jsx
import { useRef, useState } from "react";
import {
  WEEKDAYS,
  DAY_FULL_NAMES,
  downloadTimetableTemplate,
  parseTimetableFile,
  compressImageFile,
  readPdfFile,
  getMRCESampleTimetable,
  extractTimetableWithGemini,
} from "../timetableHelpers";
import { saveTimetable, deleteTimetable } from "../firestoreHelpers";

export default function TimetableManager({
  sectionId,
  semester,
  currentTimetable,
  onSave,
  onClose,
  readOnly = false,
  extraHeader = null,
}) {
  const [activeTab, setActiveTab] = useState(() => (readOnly || currentTimetable?.schedule ? "view" : "media")); // "view" | "media" | "excel"
  const [selectedDay, setSelectedDay] = useState("MON");
  const [schedule, setSchedule] = useState(() => currentTimetable?.schedule || null);
  const [classIncharge, setClassIncharge] = useState(() => currentTimetable?.metadata?.classIncharge || "");
  const [roomNo, setRoomNo] = useState(() => currentTimetable?.metadata?.roomNo || "");
  const [attachment, setAttachment] = useState(() => currentTimetable?.metadata?.attachment || null);

  // File upload state for Excel/CSV
  const fileInputRef = useRef(null);
  const mediaInputRef = useRef(null);
  const [uploadPreview, setUploadPreview] = useState(null);
  const [uploadError, setUploadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");

  // Media (Photo / PDF) state
  const [mediaFile, setMediaFile] = useState(null);
  const [mediaProcessing, setMediaProcessing] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [showFullMedia, setShowFullMedia] = useState(false);
  const [aiExtracting, setAiExtracting] = useState(false);
  const [showApiKeyInput, setShowApiKeyInput] = useState(false);
  const [apiKey, setApiKey] = useState(() => {
    return (
      import.meta.env.VITE_GEMINI_API_KEY ||
      localStorage.getItem("GEMINI_API_KEY") ||
      ""
    );
  });

  // Handle Photo or PDF Selection
  const handleMediaChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadError("");
    setStatusMsg("");
    setMediaProcessing(true);

    try {
      if (file.type.startsWith("image/")) {
        const compressed = await compressImageFile(file);
        setMediaFile(compressed);
        setAttachment({
          type: "image",
          name: file.name,
          dataUrl: compressed.dataUrl,
          uploadedAt: new Date().toISOString(),
        });
        setStatusMsg(`Photo loaded (${(compressed.size / 1024).toFixed(0)} KB)! Choose an extraction option below.`);
      } else if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
        const pdfData = await readPdfFile(file);
        if (pdfData.size > 950 * 1024) {
          throw new Error("PDF file is larger than 950 KB. Please upload an image or a smaller PDF file.");
        }
        setMediaFile(pdfData);
        setAttachment({
          type: "pdf",
          name: file.name,
          dataUrl: pdfData.dataUrl,
          uploadedAt: new Date().toISOString(),
        });
        setStatusMsg(`PDF loaded (${(pdfData.size / 1024).toFixed(0)} KB)! Choose an extraction option below.`);
      } else {
        throw new Error("Please upload an image (JPG, PNG, WebP) or a PDF file.");
      }
    } catch (err) {
      console.error(err);
      setUploadError(err.message || "Failed to process photo/pdf file.");
    } finally {
      setMediaProcessing(false);
      e.target.value = "";
    }
  };

  // Run Gemini Vision extraction
  const handleAiExtract = async () => {
    if (!mediaFile?.base64) {
      setUploadError("Please upload a photo or PDF first.");
      return;
    }
    const keyToUse = apiKey.trim();
    if (!keyToUse) {
      setShowApiKeyInput(true);
      setUploadError("Enter a Gemini API key to enable AI scanning, or use the 1-click College Template below.");
      return;
    }

    setAiExtracting(true);
    setUploadError("");
    setStatusMsg("Analyzing timetable photo with AI vision... This takes 2-4 seconds.");

    try {
      localStorage.setItem("GEMINI_API_KEY", keyToUse);
      const extracted = await extractTimetableWithGemini({
        base64: mediaFile.base64,
        mimeType: mediaFile.mimeType,
        apiKey: keyToUse,
      });

      setSchedule(extracted.schedule);
      if (extracted.classIncharge) setClassIncharge(extracted.classIncharge);
      if (extracted.roomNo) setRoomNo(extracted.roomNo);

      setUploadPreview({
        schedule: extracted.schedule,
        subjects: extracted.subjects,
        totalSlots: extracted.totalSlots,
        errors: [],
      });

      setStatusMsg(`AI Vision successfully extracted ${extracted.totalSlots} classes across ${extracted.subjects.length} subjects!`);
    } catch (err) {
      console.error(err);
      setUploadError(`AI Scanning error: ${err.message || "Could not read timetable."}`);
    } finally {
      setAiExtracting(false);
    }
  };

  // 1-Click Load MRCE Format (Matches the user's uploaded college timetable)
  const handleLoadMRCESample = () => {
    const sample = getMRCESampleTimetable();
    setSchedule(sample.schedule);
    setClassIncharge(sample.metadata.classIncharge);
    setRoomNo(sample.metadata.roomNo);

    const subjectSet = new Map();
    WEEKDAYS.forEach((day) => {
      (sample.schedule[day] || []).forEach((slot) => {
        if (!subjectSet.has(slot.subject)) {
          subjectSet.set(slot.subject, {
            subject: slot.subject,
            subjectFull: slot.subjectFull,
            subjectCode: slot.subjectCode,
            faculty: slot.faculty,
            type: slot.type,
          });
        }
      });
    });

    setUploadPreview({
      schedule: sample.schedule,
      subjects: Array.from(subjectSet.values()),
      totalSlots: Object.values(sample.schedule).reduce((acc, l) => acc + l.length, 0),
      errors: [],
    });

    setStatusMsg("Loaded MRCE College Timetable template! Review and click 'Confirm & Save' below.");
  };

  // Handle Excel / CSV Selection
  const handleFileChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setUploadError("");
    setUploadPreview(null);
    setStatusMsg("");

    try {
      const parsed = await parseTimetableFile(file);
      setUploadPreview(parsed);
      setSchedule(parsed.schedule);
    } catch (err) {
      console.error(err);
      setUploadError(err.message || "Failed to parse timetable file. Check format.");
    } finally {
      e.target.value = "";
    }
  };

  // Save Uploaded Schedule to Firestore
  const handleConfirmUpload = async () => {
    const scheduleToSave = uploadPreview?.schedule || schedule;
    if (!scheduleToSave) return;
    setSaving(true);
    setStatusMsg("");
    try {
      const meta = {
        classIncharge,
        roomNo,
        attachment: attachment || currentTimetable?.metadata?.attachment || null,
        uploadedAt: new Date().toISOString(),
      };
      await saveTimetable(sectionId, semester, scheduleToSave, meta);
      setSchedule(scheduleToSave);
      onSave({ sectionId, semester, schedule: scheduleToSave, metadata: meta });
      setUploadPreview(null);
      setStatusMsg("Timetable and document saved successfully!");
      setActiveTab("view");
    } catch (err) {
      console.error(err);
      setUploadError("Could not save timetable to server. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  // Save Schedule Edits
  const handleSaveEdits = async () => {
    if (!schedule) return;
    setSaving(true);
    setStatusMsg("");
    try {
      const meta = {
        classIncharge,
        roomNo,
        attachment: attachment || currentTimetable?.metadata?.attachment || null,
        updatedAt: new Date().toISOString(),
      };
      await saveTimetable(sectionId, semester, schedule, meta);
      onSave({ sectionId, semester, schedule, metadata: meta });
      setStatusMsg("Schedule updates saved successfully!");
    } catch (err) {
      console.error(err);
      setStatusMsg("Failed to save changes.");
    } finally {
      setSaving(false);
    }
  };

  // Delete / Reset Timetable
  const handleDelete = async () => {
    if (
      !window.confirm(
        `Are you sure you want to remove the ${semester} timetable for ${sectionId}? You can upload a new one at any time.`
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      await deleteTimetable(sectionId, semester);
      setSchedule(null);
      setAttachment(null);
      onSave(null);
      setStatusMsg("Timetable removed.");
      setActiveTab("media");
    } catch (err) {
      console.error(err);
      setStatusMsg("Failed to remove timetable.");
    } finally {
      setSaving(false);
    }
  };

  const updateSlotField = (day, index, field, value) => {
    setSchedule((prev) => {
      const nextDayList = [...(prev[day] || [])];
      nextDayList[index] = { ...nextDayList[index], [field]: value };
      return { ...prev, [day]: nextDayList };
    });
  };

  const handleAddSlot = (day) => {
    setSchedule((prev) => {
      const currentList = prev?.[day] || [];
      const newPeriodNum = currentList.length + 1;
      const newSlot = {
        id: `${day}_P${newPeriodNum}_NEW`,
        day,
        period: String(newPeriodNum),
        periodLabel: `Period ${newPeriodNum}`,
        time: "",
        subjectCode: "",
        subject: "New Subject",
        subjectFull: "Subject Full Name",
        faculty: "Faculty Name",
        type: "theory",
        hours: 1,
      };
      return {
        ...(prev || {}),
        [day]: [...currentList, newSlot],
      };
    });
  };

  const handleRemoveSlot = (day, index) => {
    setSchedule((prev) => {
      const nextDayList = [...(prev[day] || [])];
      nextDayList.splice(index, 1);
      return { ...prev, [day]: nextDayList };
    });
  };

  const currentDaySlots = schedule?.[selectedDay] || [];
  const activeAttachment = attachment || currentTimetable?.metadata?.attachment;

  return (
    <div style={styles.overlay}>
      <div style={styles.modal} className="fade-in-up">
        {/* Header */}
        <div style={styles.modalHeader}>
          <div>
            <h2 style={styles.modalTitle}>
              {readOnly ? "📅 Section Timetable" : "📅 Timetable Manager (Faculty)"}
            </h2>
            <p style={styles.modalSub}>
              {sectionId} · {semester} {readOnly ? "· Official Faculty Schedule" : "Schedule"}
              {activeAttachment && (
                <span style={{ marginLeft: "0.6rem", color: "var(--forest)", fontWeight: 600 }}>
                  (📎 {activeAttachment.type === "pdf" ? "PDF Document" : "Photo"} Attached)
                </span>
              )}
            </p>
          </div>
          <button style={styles.closeBtn} onClick={onClose}>
            ✕
          </button>
        </div>

        {readOnly && (
          <div style={{
            background: "rgba(15, 118, 110, 0.08)",
            border: "1px solid rgba(15, 118, 110, 0.25)",
            borderRadius: "var(--radius-sm)",
            padding: "0.55rem 0.85rem",
            marginBottom: "0.9rem",
            display: "flex",
            alignItems: "center",
            gap: "0.5rem",
            fontSize: "0.82rem",
            color: "var(--primary)",
            fontWeight: 600,
          }}>
            <span>🛡️</span>
            <span>Official Section Timetable — Authorized and managed by Department Faculty (Read-Only)</span>
          </div>
        )}

        {extraHeader && (
          <div style={{ marginBottom: "1rem" }}>
            {extraHeader}
          </div>
        )}

        {/* Tab Toggle */}
        {!readOnly ? (
          <div style={styles.tabRow}>
            <button
              style={{
                ...styles.tabBtn,
                ...(activeTab === "media" ? styles.tabBtnActive : {}),
              }}
              onClick={() => setActiveTab("media")}
            >
              📷 Photo / PDF Upload
            </button>
            <button
              style={{
                ...styles.tabBtn,
                ...(activeTab === "excel" ? styles.tabBtnActive : {}),
              }}
              onClick={() => setActiveTab("excel")}
            >
              📊 Excel / CSV
            </button>
            <button
              style={{
                ...styles.tabBtn,
                ...(activeTab === "view" ? styles.tabBtnActive : {}),
              }}
              onClick={() => setActiveTab("view")}
            >
              ✏️ Schedule Editor ({schedule ? "Active" : "Empty"})
            </button>
          </div>
        ) : activeAttachment ? (
          <div style={styles.tabRow}>
            <button
              style={{
                ...styles.tabBtn,
                ...(activeTab === "view" ? styles.tabBtnActive : {}),
              }}
              onClick={() => setActiveTab("view")}
            >
              📅 Weekly Schedule
            </button>
            <button
              style={{
                ...styles.tabBtn,
                ...(activeTab === "media" ? styles.tabBtnActive : {}),
              }}
              onClick={() => setActiveTab("media")}
            >
              📎 View Official Document ({activeAttachment.type === "pdf" ? "PDF" : "Photo"})
            </button>
          </div>
        ) : null}

        {statusMsg && <div style={styles.statusSuccess}>{statusMsg}</div>}
        {uploadError && <div style={styles.statusError}>{uploadError}</div>}

        {/* ─── TAB 1: PHOTO / PDF UPLOAD ─────────────────────────────────── */}
        {activeTab === "media" && (
          <div>
            {readOnly ? (
              activeAttachment ? (
                <div style={styles.uploadCard}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.8rem", flexWrap: "wrap", gap: "0.5rem" }}>
                    <span style={{ fontSize: "0.95rem", fontWeight: 700, color: "var(--ink)" }}>
                      📎 Official Timetable Document ({activeAttachment.name || (activeAttachment.type === "pdf" ? "PDF" : "Photo")})
                    </span>
                    <button
                      type="button"
                      style={styles.primaryBtn}
                      onClick={() => setShowFullMedia(true)}
                    >
                      🔍 Fullscreen View
                    </button>
                  </div>
                  {activeAttachment.type === "pdf" ? (
                    <iframe
                      src={activeAttachment.dataUrl}
                      title="Timetable PDF"
                      style={{ width: "100%", height: "450px", border: "1px solid var(--line)", borderRadius: "8px" }}
                    />
                  ) : (
                    <div style={{ textAlign: "center", background: "var(--paper-raised)", padding: "0.8rem", borderRadius: "8px" }}>
                      <img
                        src={activeAttachment.dataUrl}
                        alt="Official Timetable"
                        style={{ maxWidth: "100%", maxHeight: "420px", objectFit: "contain", borderRadius: "6px" }}
                      />
                    </div>
                  )}
                </div>
              ) : (
                <div style={styles.emptyPrompt}>
                  <p style={{ margin: 0, color: "var(--ink-soft)" }}>No document attached to this timetable.</p>
                </div>
              )
            ) : (
            <div style={styles.uploadCard}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "0.6rem" }}>
                <div>
                  <h3 style={{ margin: "0 0 0.3rem", fontSize: "1.1rem" }}>
                    Upload Timetable Photo or PDF
                  </h3>
                  <p style={{ margin: "0 0 1rem", fontSize: "0.85rem", color: "var(--ink-soft)" }}>
                    Upload a phone picture, camera scan, or PDF circular of your college timetable.
                  </p>
                </div>
                {activeAttachment && (
                  <button
                    type="button"
                    style={{ ...styles.outlineBtn, fontSize: "0.8rem", padding: "0.3rem 0.7rem" }}
                    onClick={() => setShowFullMedia(true)}
                  >
                    👁️ View Saved {activeAttachment.type === "pdf" ? "PDF" : "Photo"}
                  </button>
                )}
              </div>

              {/* Upload Drop Zone / Button */}
              <input
                type="file"
                ref={mediaInputRef}
                accept="image/*, application/pdf"
                style={{ display: "none" }}
                onChange={handleMediaChange}
              />

              <div
                style={styles.dropZone}
                onClick={() => mediaInputRef.current?.click()}
              >
                <div style={{ fontSize: "2rem", marginBottom: "0.4rem" }}>📸</div>
                <strong style={{ fontSize: "0.95rem", color: "var(--forest)" }}>
                  {mediaProcessing ? "Processing file..." : "Click or Drag & Drop Photo / PDF here"}
                </strong>
                <p style={{ margin: "0.3rem 0 0", fontSize: "0.8rem", color: "var(--ink-soft)" }}>
                  Supports JPG, PNG, WebP screenshots & PDF timetable circulars
                </p>
              </div>

              {/* Media Preview Box (If a file is selected) */}
              {mediaFile && (
                <div style={styles.mediaPreviewContainer}>
                  <div style={styles.mediaControlBar}>
                    <span style={{ fontSize: "0.82rem", fontWeight: 600, color: "var(--ink)" }}>
                      📎 {mediaFile.name} ({(mediaFile.size / 1024).toFixed(0)} KB)
                    </span>
                    <div style={{ display: "flex", gap: "0.4rem", alignItems: "center" }}>
                      {mediaFile.type === "image" && (
                        <>
                          <button
                            type="button"
                            style={styles.smallCtrlBtn}
                            onClick={() => setZoomLevel((z) => Math.max(0.6, z - 0.2))}
                            title="Zoom Out"
                          >
                            −
                          </button>
                          <span style={{ fontSize: "0.75rem", fontFamily: "var(--mono)" }}>
                            {Math.round(zoomLevel * 100)}%
                          </span>
                          <button
                            type="button"
                            style={styles.smallCtrlBtn}
                            onClick={() => setZoomLevel((z) => Math.min(2.5, z + 0.2))}
                            title="Zoom In"
                          >
                            +
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        style={styles.smallCtrlBtn}
                        onClick={() => setShowFullMedia(true)}
                      >
                        ⛶ Expand
                      </button>
                    </div>
                  </div>

                  <div style={styles.mediaScrollBox}>
                    {mediaFile.type === "image" ? (
                      <img
                        src={mediaFile.dataUrl}
                        alt="Timetable upload preview"
                        style={{
                          transform: `scale(${zoomLevel})`,
                          transformOrigin: "top center",
                          transition: "transform 0.15s ease",
                          maxWidth: "100%",
                          borderRadius: "4px",
                        }}
                      />
                    ) : (
                      <embed
                        src={mediaFile.dataUrl}
                        type="application/pdf"
                        width="100%"
                        height="380px"
                        style={{ borderRadius: "4px" }}
                      />
                    )}
                  </div>

                  {/* Extraction Choice Cards */}
                  <div style={{ marginTop: "1.2rem", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "0.8rem" }}>
                    {/* Option 1: AI Scan */}
                    <div style={styles.choiceCard}>
                      <strong style={{ fontSize: "0.9rem", color: "var(--forest)", display: "block", marginBottom: "0.3rem" }}>
                        ✨ Scan with AI Vision
                      </strong>
                      <p style={{ margin: "0 0 0.8rem", fontSize: "0.78rem", color: "var(--ink-soft)", lineHeight: 1.4 }}>
                        Automatically reads periods, 3h labs, subjects & faculty from the photo.
                      </p>
                      <button
                        type="button"
                        style={styles.primaryBtn}
                        onClick={handleAiExtract}
                        disabled={aiExtracting}
                      >
                        {aiExtracting ? "Scanning Photo…" : "✨ Auto-Extract Schedule"}
                      </button>
                      <button
                        type="button"
                        style={{ background: "transparent", border: "none", color: "var(--ink-soft)", fontSize: "0.72rem", cursor: "pointer", textDecoration: "underline", marginTop: "0.4rem", display: "block" }}
                        onClick={() => setShowApiKeyInput((s) => !s)}
                      >
                        {apiKey ? "🔑 Gemini Key Configured" : "🔑 Add Free Gemini API Key"}
                      </button>
                    </div>

                    {/* Option 2: Preloaded MRCE College Template */}
                    <div style={styles.choiceCard}>
                      <strong style={{ fontSize: "0.9rem", color: "var(--forest)", display: "block", marginBottom: "0.3rem" }}>
                        ⚡ Load MRCE Template
                      </strong>
                      <p style={{ margin: "0 0 0.8rem", fontSize: "0.78rem", color: "var(--ink-soft)", lineHeight: 1.4 }}>
                        Matches Malla Reddy College 6-period + 3h lab format shown in photo.
                      </p>
                      <button
                        type="button"
                        style={styles.outlineBtn}
                        onClick={handleLoadMRCESample}
                      >
                        ⚡ 1-Click Load MRCE
                      </button>
                    </div>

                    {/* Option 3: Manual Entry with Photo Reference */}
                    <div style={styles.choiceCard}>
                      <strong style={{ fontSize: "0.9rem", color: "var(--ink)", display: "block", marginBottom: "0.3rem" }}>
                        ✏️ Split View Editor
                      </strong>
                      <p style={{ margin: "0 0 0.8rem", fontSize: "0.78rem", color: "var(--ink-soft)", lineHeight: 1.4 }}>
                        Keep photo attached and edit or enter periods manually in the editor.
                      </p>
                      <button
                        type="button"
                        style={styles.outlineBtn}
                        onClick={() => setActiveTab("view")}
                      >
                        Open Editor →
                      </button>
                    </div>
                  </div>

                  {/* API Key Drawer */}
                  {showApiKeyInput && (
                    <div style={{ marginTop: "0.8rem", padding: "0.8rem", background: "var(--paper-raised)", borderRadius: "8px", border: "1px solid var(--line)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.4rem" }}>
                        <span style={{ fontSize: "0.8rem", fontWeight: 600 }}>Gemini API Key (Vision OCR)</span>
                        <a
                          href="https://aistudio.google.com/app/apikey"
                          target="_blank"
                          rel="noreferrer"
                          style={{ fontSize: "0.75rem", color: "var(--forest)", textDecoration: "underline" }}
                        >
                          Get Free Key ↗
                        </a>
                      </div>
                      <div style={{ display: "flex", gap: "0.4rem" }}>
                        <input
                          type="password"
                          style={{ ...styles.inlineInput, flex: 1 }}
                          placeholder="Paste your Google AI Studio key..."
                          value={apiKey}
                          onChange={(e) => setApiKey(e.target.value)}
                        />
                        <button
                          type="button"
                          style={{ ...styles.primaryBtn, padding: "0.3rem 0.8rem", fontSize: "0.8rem" }}
                          onClick={() => {
                            localStorage.setItem("GEMINI_API_KEY", apiKey.trim());
                            setShowApiKeyInput(false);
                            setStatusMsg("API key saved in browser storage!");
                          }}
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Confirm & Save Button */}
                  {(uploadPreview?.schedule || schedule) && (
                    <div style={{ marginTop: "1.2rem", padding: "1rem", background: "rgba(47,110,82,0.06)", borderRadius: "8px", border: "1px solid var(--forest)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.8rem" }}>
                        <div>
                          <strong style={{ color: "var(--forest)", fontSize: "0.95rem" }}>
                            ✓ Schedule Ready ({Object.values(schedule || {}).reduce((a, b) => a + b.length, 0)} periods configured)
                          </strong>
                          <p style={{ margin: "0.2rem 0 0", fontSize: "0.8rem", color: "var(--ink-soft)" }}>
                            This will activate period-by-period attendance and attach the photo for reference.
                          </p>
                        </div>
                        <button
                          type="button"
                          style={styles.primaryBtn}
                          onClick={handleConfirmUpload}
                          disabled={saving}
                        >
                          {saving ? "Saving to Server…" : "Confirm & Save Timetable"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
            )}
          </div>
        )}

        {/* ─── TAB 2: UPLOAD EXCEL / CSV ──────────────────────────────────── */}
        {activeTab === "excel" && (
          <div>
            <div style={styles.uploadCard}>
              <h3 style={{ margin: "0 0 0.5rem", fontSize: "1.1rem" }}>
                Upload Section Timetable (.xlsx, .xls, .csv)
              </h3>
              <p style={{ margin: "0 0 1.2rem", fontSize: "0.85rem", color: "var(--ink-soft)", lineHeight: 1.5 }}>
                Download our formatted template, fill in your classes & faculty in-charge for Monday–Saturday, and upload it here.
              </p>

              <div style={{ display: "flex", gap: "0.8rem", flexWrap: "wrap", marginBottom: "1.2rem" }}>
                <button
                  style={styles.outlineBtn}
                  onClick={() => downloadTimetableTemplate(sectionId, semester)}
                >
                  📥 Download Excel Template
                </button>

                <input
                  type="file"
                  ref={fileInputRef}
                  accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel"
                  style={{ display: "none" }}
                  onChange={handleFileChange}
                />

                <button
                  style={styles.primaryBtn}
                  onClick={() => fileInputRef.current?.click()}
                >
                  📁 Select Timetable File
                </button>
              </div>

              {/* Upload preview */}
              {uploadPreview && (
                <div style={styles.previewBox}>
                  <h4 style={{ margin: "0 0 0.4rem", color: "var(--forest)" }}>
                    ✓ File Parsed: {uploadPreview.totalSlots} classes found across {uploadPreview.subjects.length} subjects!
                  </h4>

                  {uploadPreview.errors?.length > 0 && (
                    <div style={{ color: "var(--brick)", fontSize: "0.8rem", marginBottom: "0.6rem" }}>
                      <strong>Warnings:</strong>
                      <ul style={{ margin: "0.2rem 0 0 1.2rem", padding: 0 }}>
                        {uploadPreview.errors.slice(0, 3).map((e, i) => (
                          <li key={i}>{e}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <p style={{ fontSize: "0.8rem", color: "var(--ink-soft)", margin: "0.4rem 0" }}>
                    <strong>Subjects Detected:</strong>
                  </p>
                  <div style={{ display: "flex", gap: "0.3rem", flexWrap: "wrap", marginBottom: "1rem" }}>
                    {uploadPreview.subjects.map((sub, i) => (
                      <span key={i} style={styles.subjectChip}>
                        {sub.subject} ({sub.type === "lab" ? "Lab" : "Class"})
                      </span>
                    ))}
                  </div>

                  <div style={{ display: "flex", gap: "0.6rem" }}>
                    <button
                      style={styles.primaryBtn}
                      onClick={handleConfirmUpload}
                      disabled={saving}
                    >
                      {saving ? "Saving Timetable…" : "Confirm & Save Timetable"}
                    </button>
                    <button
                      style={styles.outlineBtn}
                      onClick={() => setUploadPreview(null)}
                      disabled={saving}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ─── TAB 3: SCHEDULE EDITOR ────────────────────────────────────── */}
        {activeTab === "view" && (
          <div>
            {!schedule ? (
              <div style={styles.emptyPrompt}>
                <div style={{ fontSize: "2rem", marginBottom: "0.5rem" }}>📅</div>
                <p style={{ margin: "0 0 0.4rem", fontSize: "1rem", color: "var(--ink)", fontWeight: 700 }}>
                  No timetable has been published for <strong>{semester}</strong> yet.
                </p>
                {readOnly ? (
                  <p style={{ fontSize: "0.85rem", color: "var(--ink-soft)", margin: 0 }}>
                    Official section timetables are configured and published by department faculty.
                  </p>
                ) : (
                  <>
                    <p style={{ fontSize: "0.85rem", color: "var(--ink-soft)", margin: "0 0 1.2rem" }}>
                      Upload a photo/PDF of your timetable or load the college template to get started!
                    </p>
                    <div style={{ display: "flex", gap: "0.8rem", justifyContent: "center", flexWrap: "wrap" }}>
                      <button
                        style={styles.primaryBtn}
                        onClick={() => setActiveTab("media")}
                      >
                        📷 Upload Photo or PDF
                      </button>
                      <button
                        style={styles.outlineBtn}
                        onClick={handleLoadMRCESample}
                      >
                        ⚡ Load MRCE College Template
                      </button>
                      <button
                        style={styles.outlineBtn}
                        onClick={() => downloadTimetableTemplate(sectionId, semester)}
                      >
                        📥 Download Excel Template
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <div>
                {/* Collapsible Photo/PDF Reference Viewer in Editor */}
                {activeAttachment && (
                  <div style={{ marginBottom: "1rem", padding: "0.6rem 0.9rem", background: "rgba(47,110,82,0.06)", borderRadius: "8px", border: "1px solid rgba(47,110,82,0.2)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: "0.82rem", color: "var(--forest)", fontWeight: 600 }}>
                      📎 Attached: {activeAttachment.name || (activeAttachment.type === "pdf" ? "Timetable PDF" : "Timetable Photo")}
                    </span>
                    <button
                      type="button"
                      style={{ ...styles.outlineBtn, padding: "0.25rem 0.6rem", fontSize: "0.78rem" }}
                      onClick={() => setShowFullMedia(true)}
                    >
                      👁️ View Document
                    </button>
                  </div>
                )}

                {/* Meta info (Incharge / Room) */}
                {readOnly ? (
                  (classIncharge || roomNo) && (
                    <div style={{ display: "flex", gap: "1.2rem", marginBottom: "1rem", flexWrap: "wrap", alignItems: "center", background: "var(--paper-raised)", padding: "0.6rem 0.9rem", borderRadius: "8px" }}>
                      {classIncharge && (
                        <span style={{ fontSize: "0.84rem", color: "var(--ink)" }}>
                          <strong>Class In-Charge:</strong> {classIncharge}
                        </span>
                      )}
                      {roomNo && (
                        <span style={{ fontSize: "0.84rem", color: "var(--ink)" }}>
                          <strong>Lecture Hall / Room:</strong> {roomNo}
                        </span>
                      )}
                      <span style={{ fontSize: "0.78rem", color: "var(--forest)", background: "rgba(47,110,82,0.1)", padding: "0.2rem 0.5rem", borderRadius: "4px", fontWeight: 600 }}>
                        ✓ Faculty Timetable
                      </span>
                    </div>
                  )
                ) : (
                  <div style={styles.metaRow}>
                    <div style={{ flex: 1, minWidth: "160px" }}>
                      <label style={styles.label}>Class In-Charge</label>
                      <input
                        style={styles.metaInput}
                        placeholder="e.g. Mr. S. Madhu Kumar"
                        value={classIncharge}
                        onChange={(e) => setClassIncharge(e.target.value)}
                      />
                    </div>
                    <div style={{ width: "140px" }}>
                      <label style={styles.label}>Lecture Hall / Room</label>
                      <input
                        style={styles.metaInput}
                        placeholder="e.g. LH 202"
                        value={roomNo}
                        onChange={(e) => setRoomNo(e.target.value)}
                      />
                    </div>
                    <button
                      style={{ ...styles.outlineBtn, alignSelf: "flex-end" }}
                      onClick={handleSaveEdits}
                      disabled={saving}
                    >
                      {saving ? "Saving…" : "Save Header Info"}
                    </button>
                  </div>
                )}

                {/* Day selector pills */}
                <div style={styles.dayTabs}>
                  {WEEKDAYS.map((day) => {
                    const count = schedule[day]?.length || 0;
                    return (
                      <button
                        key={day}
                        style={{
                          ...styles.dayTabBtn,
                          ...(selectedDay === day ? styles.dayTabBtnActive : {}),
                        }}
                        onClick={() => setSelectedDay(day)}
                      >
                        {day}
                        <span style={styles.badge}>{count}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Slots for selected day */}
                <div style={styles.slotsCard}>
                  <div style={styles.slotsHeader}>
                    <h3 style={{ margin: 0, fontSize: "1.05rem" }}>
                      {DAY_FULL_NAMES[selectedDay]} Classes ({currentDaySlots.length})
                    </h3>
                    {!readOnly && (
                      <button
                        style={styles.addSlotBtn}
                        onClick={() => handleAddSlot(selectedDay)}
                      >
                        + Add Period
                      </button>
                    )}
                  </div>

                  {currentDaySlots.length === 0 ? (
                    <p style={{ color: "var(--ink-soft)", fontSize: "0.85rem", padding: "1rem" }}>
                      No classes scheduled on {DAY_FULL_NAMES[selectedDay]}.
                    </p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                      {currentDaySlots.map((slot, idx) => (
                        <div
                          key={slot.id || idx}
                          style={{
                            background: "var(--paper)",
                            border: slot.type === "lab" ? "1px solid rgba(162, 62, 50, 0.35)" : "1px solid var(--line)",
                            borderRadius: "10px",
                            padding: "0.8rem 1rem",
                            display: "flex",
                            flexDirection: "column",
                            gap: "0.55rem",
                            boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
                          }}
                        >
                          {/* Top Row: Lab/Class badge, Period timing, Duration & Delete */}
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.4rem" }}>
                            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
                              {readOnly ? (
                                <span
                                  style={{
                                    ...styles.slotTypeBadge(slot.type),
                                    margin: 0,
                                  }}
                                >
                                  {slot.type === "lab" ? "🔬 LAB (3h)" : "CLASS (1h)"}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  style={{
                                    ...styles.slotTypeBadge(slot.type),
                                    cursor: "pointer",
                                    border: "none",
                                    margin: 0,
                                  }}
                                  onClick={() => {
                                    const nextType = slot.type === "lab" ? "theory" : "lab";
                                    updateSlotField(selectedDay, idx, "type", nextType);
                                    updateSlotField(selectedDay, idx, "hours", nextType === "lab" ? 3 : 1);
                                  }}
                                  title="Click to toggle Lab (3h) or Class (1h)"
                                >
                                  {slot.type === "lab" ? "🔬 LAB (3h)" : "CLASS (1h)"}
                                </button>
                              )}

                              <div style={{ display: "flex", alignItems: "center", gap: "0.3rem" }}>
                                <span style={{ fontSize: "0.75rem", color: "var(--ink-soft)" }}>⏰</span>
                                {readOnly ? (
                                  <span style={{ fontFamily: "var(--mono)", fontSize: "0.85rem", fontWeight: 700, color: "var(--ink)" }}>
                                    {slot.time || "Time not specified"}
                                  </span>
                                ) : (
                                  <input
                                    style={{
                                      ...styles.inlineInput,
                                      width: "190px",
                                      fontFamily: "var(--mono)",
                                      fontSize: "0.82rem",
                                      fontWeight: 600,
                                    }}
                                    value={slot.time || ""}
                                    placeholder="e.g. 09:30 AM - 10:30 AM"
                                    onChange={(e) => updateSlotField(selectedDay, idx, "time", e.target.value)}
                                  />
                                )}
                              </div>
                            </div>

                            <div style={{ display: "flex", alignItems: "center", gap: "0.8rem" }}>
                              <span style={{ fontSize: "0.8rem", color: "var(--ink-soft)", fontFamily: "var(--mono)", fontWeight: 600 }}>
                                {slot.hours || 1} hr{slot.hours > 1 ? "s" : ""}
                              </span>
                              {!readOnly && (
                                <button
                                  style={styles.slotDeleteBtn}
                                  title="Delete period"
                                  onClick={() => handleRemoveSlot(selectedDay, idx)}
                                >
                                  ✕ Remove
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Middle Row: Subject Short Code & Full Subject Name */}
                          {readOnly ? (
                            <div style={{ display: "flex", gap: "0.6rem", alignItems: "baseline" }}>
                              <span style={{ fontSize: "1rem", fontWeight: 800, color: "var(--ink)" }}>
                                {slot.subject || "Subject"}
                              </span>
                              {slot.subjectFull && (
                                <span style={{ fontSize: "0.85rem", color: "var(--ink-soft)" }}>
                                  · {slot.subjectFull}
                                </span>
                              )}
                            </div>
                          ) : (
                            <div style={{ display: "flex", gap: "0.6rem", alignItems: "center" }}>
                              <input
                                style={{
                                  ...styles.inlineInput,
                                  fontWeight: 700,
                                  width: "110px",
                                  background: "var(--paper-raised)",
                                }}
                                value={slot.subject || ""}
                                placeholder="Code (e.g. CG)"
                                onChange={(e) => updateSlotField(selectedDay, idx, "subject", e.target.value)}
                              />
                              <input
                                style={{
                                  ...styles.inlineInput,
                                  flex: 1,
                                  background: "var(--paper-raised)",
                                }}
                                value={slot.subjectFull || ""}
                                placeholder="Full Subject Name (e.g. Computer Graphics)"
                                onChange={(e) => updateSlotField(selectedDay, idx, "subjectFull", e.target.value)}
                              />
                            </div>
                          )}

                          {/* Bottom Row: Faculty In-Charge */}
                          {readOnly ? (
                            slot.faculty && (
                              <div style={{ fontSize: "0.82rem", color: "var(--ink-soft)" }}>
                                <strong>Faculty:</strong> {slot.faculty}
                              </div>
                            )
                          ) : (
                            <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                              <span style={{ fontSize: "0.78rem", color: "var(--ink-soft)", fontWeight: 600, width: "60px" }}>
                                Faculty:
                              </span>
                              <input
                                style={{
                                  ...styles.inlineInput,
                                  flex: 1,
                                  color: "var(--ink)",
                                  background: "var(--paper-raised)",
                                }}
                                value={slot.faculty || ""}
                                placeholder="Faculty In-Charge Name (e.g. Mr. S. Madhu Kumar)"
                                onChange={(e) => updateSlotField(selectedDay, idx, "faculty", e.target.value)}
                              />
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Footer Actions */}
                {readOnly ? (
                  <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "1.2rem" }}>
                    <button
                      type="button"
                      style={styles.primaryBtn}
                      onClick={onClose}
                    >
                      Close Schedule View
                    </button>
                  </div>
                ) : (
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: "1.2rem", flexWrap: "wrap", gap: "0.6rem" }}>
                    <button
                      style={styles.primaryBtn}
                      onClick={handleSaveEdits}
                      disabled={saving}
                    >
                      {saving ? "Saving Changes…" : "💾 Save Timetable Changes"}
                    </button>

                    <button
                      style={{ ...styles.outlineBtn, color: "var(--brick)", borderColor: "rgba(162,62,50,0.3)" }}
                      onClick={handleDelete}
                      disabled={saving}
                    >
                      Clear / Reset Timetable
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* ─── FULL MEDIA MODAL VIEWER ───────────────────────────────────── */}
        {showFullMedia && activeAttachment && (
          <div style={styles.mediaModalOverlay} onClick={() => setShowFullMedia(false)}>
            <div style={styles.mediaModalBox} onClick={(e) => e.stopPropagation()}>
              <div style={styles.mediaModalHeader}>
                <strong>📎 {activeAttachment.name || "Timetable Document"}</strong>
                <button style={styles.closeBtn} onClick={() => setShowFullMedia(false)}>✕</button>
              </div>
              <div style={styles.mediaModalBody}>
                {activeAttachment.type === "pdf" ? (
                  <embed
                    src={activeAttachment.dataUrl}
                    type="application/pdf"
                    width="100%"
                    height="100%"
                    style={{ minHeight: "500px", borderRadius: "8px" }}
                  />
                ) : (
                  <img
                    src={activeAttachment.dataUrl}
                    alt="Full size timetable"
                    style={{ maxWidth: "100%", maxHeight: "80vh", objectFit: "contain", borderRadius: "8px" }}
                  />
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

const styles = {
  overlay: {
    position: "fixed",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "rgba(15, 23, 42, 0.65)",
    backdropFilter: "blur(8px)",
    zIndex: 9999,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    padding: "1rem",
  },
  modal: {
    background: "var(--bg-surface)",
    borderRadius: "var(--radius-lg)",
    width: "100%",
    maxWidth: "840px",
    maxHeight: "92vh",
    overflowY: "auto",
    padding: "1.8rem",
    boxShadow: "var(--shadow-xl)",
    border: "1px solid var(--border-subtle)",
  },
  modalHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "flex-start",
    marginBottom: "1.2rem",
    borderBottom: "1px solid var(--border-subtle)",
    paddingBottom: "0.8rem",
  },
  modalTitle: { margin: 0, fontSize: "1.4rem", color: "var(--text-main)", fontWeight: 800 },
  modalSub: { margin: "0.2rem 0 0", color: "var(--text-muted)", fontSize: "0.85rem", fontFamily: "var(--mono)" },
  closeBtn: {
    background: "transparent",
    border: "none",
    fontSize: "1.2rem",
    cursor: "pointer",
    color: "var(--text-muted)",
    padding: "0.2rem 0.5rem",
    borderRadius: "var(--radius-sm)",
  },
  tabRow: {
    display: "flex",
    gap: "0.4rem",
    background: "var(--bg-surface-raised)",
    padding: "4px",
    borderRadius: "var(--radius-full)",
    marginBottom: "1.2rem",
    border: "1px solid var(--border-subtle)",
    overflowX: "auto",
  },
  tabBtn: {
    background: "transparent",
    border: "none",
    padding: "0.45rem 1rem",
    fontSize: "0.82rem",
    fontWeight: 600,
    color: "var(--text-muted)",
    cursor: "pointer",
    whiteSpace: "nowrap",
    borderRadius: "var(--radius-full)",
    transition: "all 0.15s ease",
  },
  tabBtnActive: {
    background: "var(--bg-surface)",
    color: "var(--primary)",
    fontWeight: 700,
    boxShadow: "var(--shadow-xs)",
  },
  uploadCard: {
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-md)",
    padding: "1.4rem",
  },
  dropZone: {
    border: "2px dashed var(--primary-border)",
    borderRadius: "var(--radius-md)",
    padding: "2rem 1rem",
    textAlign: "center",
    background: "var(--primary-light)",
    cursor: "pointer",
    transition: "all 0.2s ease",
    marginBottom: "1rem",
  },
  mediaPreviewContainer: {
    marginTop: "1rem",
    background: "var(--bg-surface-raised)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-md)",
    padding: "1rem",
  },
  mediaControlBar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "0.6rem",
    paddingBottom: "0.4rem",
    borderBottom: "1px solid var(--border-subtle)",
  },
  smallCtrlBtn: {
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-sm)",
    padding: "0.25rem 0.55rem",
    fontSize: "0.75rem",
    cursor: "pointer",
    fontWeight: 600,
    color: "var(--text-main)",
  },
  mediaScrollBox: {
    maxHeight: "320px",
    overflow: "auto",
    textAlign: "center",
    background: "#0000000a",
    padding: "0.6rem",
    borderRadius: "var(--radius-sm)",
  },
  choiceCard: {
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-md)",
    padding: "1rem",
    display: "flex",
    flexDirection: "column",
    justifyContent: "space-between",
    boxShadow: "var(--shadow-xs)",
  },
  emptyPrompt: {
    textAlign: "center",
    padding: "2.5rem 1rem",
    background: "var(--bg-surface-raised)",
    borderRadius: "var(--radius-md)",
    border: "1px dashed var(--border-subtle)",
  },
  metaRow: {
    display: "flex",
    gap: "0.8rem",
    marginBottom: "1.2rem",
    background: "var(--bg-surface-raised)",
    padding: "0.9rem 1.1rem",
    borderRadius: "var(--radius-md)",
    border: "1px solid var(--border-subtle)",
    flexWrap: "wrap",
  },
  label: {
    display: "block",
    fontSize: "0.75rem",
    color: "var(--text-muted)",
    marginBottom: "0.25rem",
    fontWeight: 600,
  },
  metaInput: {
    width: "100%",
    padding: "0.45rem 0.7rem",
    borderRadius: "var(--radius-sm)",
    border: "1px solid var(--border-subtle)",
    fontSize: "0.85rem",
    background: "var(--bg-surface)",
    outline: "none",
    boxSizing: "border-box",
  },
  dayTabs: {
    display: "flex",
    gap: "0.35rem",
    marginBottom: "1rem",
    overflowX: "auto",
    paddingBottom: "0.4rem",
  },
  dayTabBtn: {
    padding: "0.45rem 0.85rem",
    borderRadius: "var(--radius-full)",
    border: "1px solid var(--border-subtle)",
    background: "var(--bg-surface-raised)",
    color: "var(--text-main)",
    fontSize: "0.82rem",
    fontWeight: 700,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    gap: "0.4rem",
  },
  dayTabBtnActive: {
    background: "var(--primary)",
    color: "#ffffff",
    borderColor: "var(--primary)",
  },
  badge: {
    background: "rgba(0,0,0,0.08)",
    borderRadius: "var(--radius-full)",
    padding: "0.1rem 0.4rem",
    fontSize: "0.72rem",
  },
  slotsCard: {
    background: "var(--bg-surface-raised)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-md)",
    padding: "1rem",
  },
  slotsHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "0.8rem",
    borderBottom: "1px solid var(--border-subtle)",
    paddingBottom: "0.6rem",
  },
  addSlotBtn: {
    background: "var(--primary-light)",
    border: "1px solid var(--primary-border)",
    color: "var(--primary)",
    borderRadius: "var(--radius-sm)",
    padding: "0.35rem 0.8rem",
    fontSize: "0.8rem",
    fontWeight: 700,
    cursor: "pointer",
  },
  slotRow: {
    display: "flex",
    gap: "0.6rem",
    alignItems: "center",
    padding: "0.6rem 0.8rem",
    borderRadius: "var(--radius-sm)",
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
  },
  slotTypeBadge: (type) => ({
    display: "inline-block",
    fontSize: "0.68rem",
    fontWeight: 700,
    padding: "0.18rem 0.45rem",
    borderRadius: "4px",
    background: type === "lab" ? "var(--accent-amber-light)" : "var(--primary-light)",
    color: type === "lab" ? "var(--accent-amber)" : "var(--primary)",
    border: `1px solid ${type === "lab" ? "#fde68a" : "var(--primary-border)"}`,
  }),
  inlineInput: {
    padding: "0.38rem 0.65rem",
    borderRadius: "var(--radius-sm)",
    border: "1px solid var(--border-subtle)",
    fontSize: "0.85rem",
    background: "var(--bg-surface)",
    color: "var(--text-main)",
    boxSizing: "border-box",
    outline: "none",
  },
  slotDeleteBtn: {
    background: "transparent",
    border: "1px solid var(--danger-border)",
    color: "var(--danger)",
    cursor: "pointer",
    fontSize: "0.75rem",
    fontWeight: 600,
    padding: "0.25rem 0.55rem",
    borderRadius: "var(--radius-sm)",
  },
  previewBox: {
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    borderRadius: "var(--radius-md)",
    padding: "1rem",
    marginTop: "1rem",
  },
  subjectChip: {
    background: "var(--primary-light)",
    color: "var(--primary)",
    border: "1px solid var(--primary-border)",
    padding: "0.2rem 0.55rem",
    borderRadius: "var(--radius-full)",
    fontSize: "0.75rem",
    fontWeight: 600,
  },
  primaryBtn: {
    background: "var(--primary)",
    color: "#ffffff",
    border: "none",
    padding: "0.55rem 1.1rem",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.85rem",
    fontWeight: 600,
    cursor: "pointer",
  },
  outlineBtn: {
    background: "var(--bg-surface)",
    border: "1px solid var(--border-subtle)",
    color: "var(--text-main)",
    padding: "0.55rem 1.1rem",
    borderRadius: "var(--radius-sm)",
    fontSize: "0.85rem",
    fontWeight: 600,
    cursor: "pointer",
  },
  statusSuccess: {
    background: "var(--primary-light)",
    color: "var(--primary)",
    border: "1px solid var(--primary-border)",
    padding: "0.6rem 0.9rem",
    borderRadius: "var(--radius-sm)",
    marginBottom: "1rem",
    fontSize: "0.85rem",
    fontWeight: 600,
  },
  statusError: {
    background: "var(--danger-light)",
    color: "var(--danger)",
    border: "1px solid var(--danger-border)",
    padding: "0.6rem 0.9rem",
    borderRadius: "var(--radius-sm)",
    marginBottom: "1rem",
    fontSize: "0.85rem",
    fontWeight: 600,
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
    maxWidth: "920px",
    maxHeight: "90vh",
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
  mediaModalBody: {
    padding: "1rem",
    overflow: "auto",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    background: "#f1f5f9",
    minHeight: "400px",
  },
};
