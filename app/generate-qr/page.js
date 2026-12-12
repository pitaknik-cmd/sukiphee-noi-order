"use client";

import { useState } from "react";
import { supabase } from "../../lib/supabaseClient";

export default function GenerateQrPage() {
  const [tableNumber, setTableNumber] = useState("");
  const [adultCount, setAdultCount] = useState("");
  const [childCount, setChildCount] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // session เก่าที่ยังเปิดค้างอยู่ (ถ้ามี) -> แสดงกล่องเตือน
  const [existing, setExisting] = useState(null);
  const [showConfirm, setShowConfirm] = useState(false);
  const [closing, setClosing] = useState(false);

  // ผลลัพธ์เมื่อเปิดโต๊ะสำเร็จ
  const [result, setResult] = useState(null);
  const [copied, setCopied] = useState(false);

  function minutesSince(createdAt) {
    const diff = Date.now() - new Date(createdAt).getTime();
    return Math.max(0, Math.round(diff / 60000));
  }

  async function handleOpenTable(e) {
    if (e) e.preventDefault();
    setError("");

    const table = parseInt(tableNumber, 10);
    const adults = adultCount === "" ? 0 : parseInt(adultCount, 10);
    const children = childCount === "" ? 0 : parseInt(childCount, 10);

    if (!Number.isInteger(table) || table <= 0) {
      setError("กรุณากรอกเลขโต๊ะเป็นตัวเลข เช่น 7");
      return;
    }
    if (!Number.isInteger(adults) || adults < 0 || !Number.isInteger(children) || children < 0) {
      setError("จำนวนผู้ใหญ่/เด็ก ต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป");
      return;
    }
    if (adults + children === 0) {
      setError("กรุณากรอกจำนวนลูกค้าอย่างน้อย 1 คน");
      return;
    }

    setLoading(true);
    try {
      // 1) เช็คว่าโต๊ะนี้มี session ที่ยัง open อยู่หรือไม่
      const { data: openRows, error: checkError } = await supabase
        .from("sessions")
        .select("id, table_number, adult_count, child_count, created_at")
        .eq("table_number", table)
        .eq("status", "open")
        .order("created_at", { ascending: false })
        .limit(1);

      if (checkError) throw checkError;

      if (openRows && openRows.length > 0) {
        setExisting(openRows[0]);
        return;
      }

      // 2) ไม่มี -> สร้าง session ใหม่
      const { data: created, error: insertError } = await supabase
        .from("sessions")
        .insert({
          table_number: table,
          adult_count: adults,
          child_count: children,
          status: "open",
        })
        .select()
        .single();

      if (insertError) throw insertError;

      const url = `${window.location.origin}/order/${table}`;
      setResult({
        table,
        adults,
        children,
        url,
        sessionId: created.id,
      });
      setCopied(false);
    } catch (err) {
      setError("เกิดข้อผิดพลาด: " + (err?.message || "ไม่ทราบสาเหตุ"));
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirmClose() {
    if (!existing) return;
    setClosing(true);
    setError("");
    try {
      // กดซ้ำซ้อนได้ปลอดภัย: update เฉพาะแถวที่ยัง status = 'open'
      const { error: updateError } = await supabase
        .from("sessions")
        .update({ status: "closed" })
        .eq("id", existing.id)
        .eq("status", "open");

      if (updateError) throw updateError;

      // ปิดกล่องยืนยัน + เอากล่องเตือนออก กลับไปที่ฟอร์ม (ค่าที่กรอกยังอยู่)
      setShowConfirm(false);
      setExisting(null);
    } catch (err) {
      setError("ปิดโต๊ะเดิมไม่สำเร็จ: " + (err?.message || "ไม่ทราบสาเหตุ"));
      setShowConfirm(false);
    } finally {
      setClosing(false);
    }
  }

  async function handleCopy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      setError("คัดลอกไม่สำเร็จ กรุณาคัดลอกลิงก์ด้วยตนเอง");
    }
  }

  function handleReset() {
    setTableNumber("");
    setAdultCount("");
    setChildCount("");
    setResult(null);
    setExisting(null);
    setShowConfirm(false);
    setError("");
    setCopied(false);
  }

  // ---------- หน้าแสดง QR ----------
  if (result) {
    const qrSrc =
      "https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=" +
      encodeURIComponent(result.url);

    return (
      <main style={styles.page}>
        <div style={styles.card}>
          <h1 style={styles.title}>✅ เปิดโต๊ะสำเร็จ</h1>
          <img src={qrSrc} alt={`QR โต๊ะ ${result.table}`} width={300} height={300} style={styles.qr} />
          <p style={styles.summary}>
            โต๊ะ {result.table} · ผู้ใหญ่ {result.adults} · เด็ก {result.children}
          </p>
          <div style={styles.linkRow}>
            <span style={styles.linkText}>{result.url}</span>
            <button type="button" onClick={handleCopy} style={styles.smallBtn}>
              {copied ? "คัดลอกแล้ว ✓" : "คัดลอกลิงก์"}
            </button>
          </div>
          {error && <p style={styles.error}>{error}</p>}
          <button type="button" onClick={handleReset} style={styles.primaryBtn}>
            เปิดโต๊ะใหม่
          </button>
        </div>
      </main>
    );
  }

  // ---------- หน้าฟอร์ม ----------
  return (
    <main style={styles.page}>
      <div style={styles.card}>
        <h1 style={styles.title}>🍲 เปิดโต๊ะ · สุกี้ผีน้อย</h1>

        {existing && (
          <div style={styles.warnBox}>
            <p style={styles.warnText}>
              โต๊ะนี้มีลูกค้าอยู่ระหว่างทานอาหาร กรุณาปิดออเดอร์เดิมก่อน
            </p>
            <button type="button" onClick={() => setShowConfirm(true)} style={styles.dangerBtn}>
              ปิดออเดอร์เดิม
            </button>
          </div>
        )}

        <form onSubmit={handleOpenTable} style={{ width: "100%" }}>
          <label style={styles.label}>เลขโต๊ะ</label>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            value={tableNumber}
            onChange={(e) => {
              setTableNumber(e.target.value);
              setExisting(null);
            }}
            style={styles.input}
            placeholder="เช่น 7"
          />

          <label style={styles.label}>ผู้ใหญ่ (คน)</label>
          <input
            type="number"
            inputMode="numeric"
            min="0"
            value={adultCount}
            onChange={(e) => setAdultCount(e.target.value)}
            style={styles.input}
            placeholder="0"
          />

          <label style={styles.label}>เด็ก (คน)</label>
          <input
            type="number"
            inputMode="numeric"
            min="0"
            value={childCount}
            onChange={(e) => setChildCount(e.target.value)}
            style={styles.input}
            placeholder="0"
          />

          {error && <p style={styles.error}>{error}</p>}

          <button type="submit" disabled={loading} style={styles.primaryBtn}>
            {loading ? "กำลังตรวจสอบ..." : "เปิดโต๊ะ"}
          </button>
        </form>
      </div>

      {showConfirm && existing && (
        <div style={styles.overlay}>
          <div style={styles.dialog}>
            <h2 style={{ margin: "0 0 12px", color: "#b42318" }}>⚠️ ยืนยันปิดโต๊ะเดิม</h2>
            <p style={styles.dialogLine}>โต๊ะ {existing.table_number}</p>
            <p style={styles.dialogLine}>
              ผู้ใหญ่ {existing.adult_count} · เด็ก {existing.child_count}
            </p>
            <p style={styles.dialogLine}>เปิดมาแล้ว {minutesSince(existing.created_at)} นาที</p>
            <div style={styles.dialogActions}>
              <button
                type="button"
                onClick={() => setShowConfirm(false)}
                disabled={closing}
                style={styles.cancelBtn}
              >
                ยกเลิก
              </button>
              <button
                type="button"
                onClick={handleConfirmClose}
                disabled={closing}
                style={styles.dangerBtn}
              >
                {closing ? "กำลังปิด..." : "ยืนยันปิดโต๊ะเดิม"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    display: "flex",
    justifyContent: "center",
    alignItems: "flex-start",
    padding: 16,
    background: "#fafafa",
    boxSizing: "border-box",
  },
  card: {
    width: "100%",
    maxWidth: 480,
    background: "#fff",
    borderRadius: 16,
    padding: 24,
    boxShadow: "0 2px 12px rgba(0,0,0,0.08)",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    boxSizing: "border-box",
  },
  title: { fontSize: 28, margin: "0 0 20px", textAlign: "center" },
  label: { display: "block", fontSize: 20, fontWeight: 600, margin: "14px 0 6px" },
  input: {
    width: "100%",
    fontSize: 28,
    padding: "12px 14px",
    borderRadius: 10,
    border: "2px solid #ccc",
    boxSizing: "border-box",
  },
  primaryBtn: {
    width: "100%",
    marginTop: 22,
    fontSize: 24,
    fontWeight: 700,
    padding: "16px",
    background: "#d9381e",
    color: "#fff",
    border: "none",
    borderRadius: 12,
    cursor: "pointer",
  },
  smallBtn: {
    fontSize: 16,
    padding: "8px 12px",
    background: "#eee",
    border: "1px solid #bbb",
    borderRadius: 8,
    cursor: "pointer",
    whiteSpace: "nowrap",
  },
  error: { color: "#b42318", fontSize: 18, marginTop: 14 },
  warnBox: {
    width: "100%",
    background: "#fff4e5",
    border: "3px solid #f79009",
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    boxSizing: "border-box",
  },
  warnText: { fontSize: 22, fontWeight: 700, color: "#b54708", margin: "0 0 12px" },
  dangerBtn: {
    fontSize: 20,
    fontWeight: 700,
    padding: "12px 18px",
    background: "#d92d20",
    color: "#fff",
    border: "none",
    borderRadius: 10,
    cursor: "pointer",
  },
  cancelBtn: {
    fontSize: 20,
    fontWeight: 600,
    padding: "12px 18px",
    background: "#eee",
    color: "#333",
    border: "1px solid #bbb",
    borderRadius: 10,
    cursor: "pointer",
  },
  overlay: {
    position: "fixed",
    inset: 0,
    background: "rgba(0,0,0,0.55)",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
    zIndex: 1000,
  },
  dialog: {
    width: "100%",
    maxWidth: 420,
    background: "#fff",
    border: "4px solid #d92d20",
    borderRadius: 16,
    padding: 24,
    boxSizing: "border-box",
  },
  dialogLine: { fontSize: 22, margin: "6px 0" },
  dialogActions: { display: "flex", gap: 12, marginTop: 20, justifyContent: "flex-end", flexWrap: "wrap" },
  qr: { margin: "8px 0 16px", border: "1px solid #eee", borderRadius: 8 },
  summary: { fontSize: 26, fontWeight: 700, margin: "0 0 12px", textAlign: "center" },
  linkRow: {
    display: "flex",
    alignItems: "center",
    gap: 10,
    width: "100%",
    justifyContent: "space-between",
    background: "#f4f4f4",
    borderRadius: 10,
    padding: 10,
    boxSizing: "border-box",
  },
  linkText: { fontSize: 16, wordBreak: "break-all" },
};
