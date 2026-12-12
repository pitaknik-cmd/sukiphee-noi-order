"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../../lib/supabaseClient";

const ACTIVE = ["received", "cooking"];

function sortByCreated(list) {
  return [...list].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  );
}

function formatTime(iso) {
  const d = new Date(iso);
  return d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
}

function minutesAgo(iso, now) {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
}

export default function KitchenPage() {
  const [orders, setOrders] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [connected, setConnected] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());

  // โหลดออเดอร์ที่ยังไม่เสิร์ฟทั้งหมด (เก่า -> ใหม่)
  const fetchOrders = useCallback(async () => {
    const { data, error: fErr } = await supabase
      .from("orders")
      .select("id, session_id, table_number, items, status, created_at")
      .in("status", ACTIVE)
      .order("created_at", { ascending: true });
    if (fErr) {
      setError("โหลดออเดอร์ไม่สำเร็จ: " + fErr.message);
      return;
    }
    setError("");
    setOrders(data || []);
    setLoaded(true);
  }, []);

  // โหลดครั้งแรก + Realtime
  useEffect(() => {
    fetchOrders();

    const channel = supabase
      .channel("kitchen-orders")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "orders" },
        (payload) => {
          const row = payload.new;
          if (!ACTIVE.includes(row.status)) return;
          setOrders((prev) =>
            prev.some((o) => o.id === row.id) ? prev : sortByCreated([...prev, row])
          );
        }
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "orders" },
        (payload) => {
          const row = payload.new;
          setOrders((prev) => {
            if (!ACTIVE.includes(row.status)) {
              return prev.filter((o) => o.id !== row.id); // served แล้ว -> เอาออก
            }
            const exists = prev.some((o) => o.id === row.id);
            return exists
              ? prev.map((o) => (o.id === row.id ? { ...o, ...row } : o))
              : sortByCreated([...prev, row]);
          });
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setConnected(true);
          fetchOrders(); // ดึงซ้ำกันพลาดออเดอร์ช่วงที่ยังเชื่อมต่อไม่เสร็จ
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setConnected(false);
        }
      });

    // กันพลาดสำหรับจอที่เปิดทิ้งไว้ทั้งวัน: ดึงข้อมูลซ้ำทุก 30 วินาที
    const poll = setInterval(fetchOrders, 30000);
    // อัปเดต "N นาทีที่แล้ว"
    const tick = setInterval(() => setNow(Date.now()), 30000);

    return () => {
      clearInterval(poll);
      clearInterval(tick);
      supabase.removeChannel(channel);
    };
  }, [fetchOrders]);

  async function startCooking(order) {
    setOrders((prev) => prev.map((o) => (o.id === order.id ? { ...o, status: "cooking" } : o)));
    const { error: uErr } = await supabase
      .from("orders")
      .update({ status: "cooking" })
      .eq("id", order.id);
    if (uErr) {
      setError("อัปเดตสถานะไม่สำเร็จ: " + uErr.message);
      fetchOrders();
    }
  }

  async function markServed(order) {
    setOrders((prev) => prev.filter((o) => o.id !== order.id)); // เอาออกจากจอทันที
    const { error: uErr } = await supabase
      .from("orders")
      .update({ status: "served" })
      .eq("id", order.id);
    if (uErr) {
      setError("อัปเดตสถานะไม่สำเร็จ: " + uErr.message);
      fetchOrders();
    }
  }

  const waiting = orders.filter((o) => o.status === "received").length;
  const cooking = orders.filter((o) => o.status === "cooking").length;

  return (
    <main style={styles.page}>
      <header style={styles.header}>
        <h1 style={styles.title}>👨‍🍳 จอครัว · สุกี้ผีน้อย</h1>
        <div style={styles.stats}>
          <span style={styles.statWait}>รอทำ {waiting}</span>
          <span style={styles.statCook}>กำลังทำ {cooking}</span>
          <span style={connected ? styles.dotOn : styles.dotOff}>
            {connected ? "● เชื่อมต่อแล้ว" : "● ไม่ได้เชื่อมต่อ"}
          </span>
        </div>
      </header>

      {error && <div style={styles.errorBox}>{error}</div>}

      {!loaded ? (
        <p style={styles.empty}>กำลังโหลด...</p>
      ) : orders.length === 0 ? (
        <p style={styles.empty}>ยังไม่มีออเดอร์ค้าง 🎉</p>
      ) : (
        <div style={styles.grid}>
          {orders.map((o) => {
            const isCooking = o.status === "cooking";
            const list = Array.isArray(o.items) ? o.items : [];
            return (
              <section key={o.id} style={isCooking ? styles.cardCooking : styles.card}>
                <div style={styles.cardTop}>
                  <div style={styles.tableNo}>โต๊ะ {o.table_number}</div>
                  <div style={styles.timeBox}>
                    <div style={styles.time}>{formatTime(o.created_at)}</div>
                    <div style={styles.ago}>{minutesAgo(o.created_at, now)} นาทีที่แล้ว</div>
                  </div>
                </div>

                <div style={isCooking ? styles.badgeCooking : styles.badgeNew}>
                  {isCooking ? "กำลังทำ" : "ออเดอร์ใหม่"}
                </div>

                <ul style={styles.items}>
                  {list.map((it, i) => (
                    <li key={i} style={styles.item}>
                      <span>{it.name}</span>
                      <span style={styles.qty}>× {it.quantity}</span>
                    </li>
                  ))}
                </ul>

                <div style={styles.actions}>
                  {!isCooking && (
                    <button type="button" onClick={() => startCooking(o)} style={styles.startBtn}>
                      เริ่มทำ
                    </button>
                  )}
                  <button type="button" onClick={() => markServed(o)} style={styles.serveBtn}>
                    จัดเสิร์ฟแล้ว
                  </button>
                </div>
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}

const cardBase = {
  borderRadius: 16,
  padding: 18,
  display: "flex",
  flexDirection: "column",
  gap: 10,
  boxSizing: "border-box",
};

const styles = {
  page: { minHeight: "100vh", background: "#1f2430", color: "#fff", padding: 16, boxSizing: "border-box", fontFamily: "system-ui, sans-serif" },
  header: { display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, marginBottom: 16 },
  title: { fontSize: 32, margin: 0 },
  stats: { display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", fontSize: 22, fontWeight: 700 },
  statWait: { background: "#2f6fed", padding: "6px 14px", borderRadius: 999 },
  statCook: { background: "#f79009", padding: "6px 14px", borderRadius: 999 },
  dotOn: { color: "#4ade80", fontSize: 18 },
  dotOff: { color: "#f87171", fontSize: 18 },
  errorBox: { background: "#fdeceb", color: "#b42318", padding: 12, borderRadius: 10, fontSize: 18, marginBottom: 12 },
  empty: { fontSize: 32, textAlign: "center", marginTop: 80, color: "#9aa3b2" },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 16, alignItems: "start" },
  card: { ...cardBase, background: "#fff", color: "#111", border: "6px solid #2f6fed" },
  cardCooking: { ...cardBase, background: "#fff4cc", color: "#111", border: "6px solid #f79009" },
  cardTop: { display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 },
  tableNo: { fontSize: 44, fontWeight: 900, lineHeight: 1.1 },
  timeBox: { textAlign: "right" },
  time: { fontSize: 26, fontWeight: 700 },
  ago: { fontSize: 18, color: "#555" },
  badgeNew: { alignSelf: "flex-start", background: "#2f6fed", color: "#fff", padding: "4px 12px", borderRadius: 999, fontSize: 18, fontWeight: 700 },
  badgeCooking: { alignSelf: "flex-start", background: "#f79009", color: "#fff", padding: "4px 12px", borderRadius: 999, fontSize: 18, fontWeight: 700 },
  items: { listStyle: "none", margin: 0, padding: 0 },
  item: { display: "flex", justifyContent: "space-between", fontSize: 28, fontWeight: 600, padding: "6px 0", borderBottom: "1px dashed #bbb" },
  qty: { fontWeight: 900, marginLeft: 12, whiteSpace: "nowrap" },
  actions: { display: "flex", gap: 10, marginTop: 6 },
  startBtn: { flex: 1, fontSize: 24, fontWeight: 800, padding: "14px 8px", background: "#f79009", color: "#fff", border: "none", borderRadius: 12, cursor: "pointer" },
  serveBtn: { flex: 1, fontSize: 24, fontWeight: 800, padding: "14px 8px", background: "#16a34a", color: "#fff", border: "none", borderRadius: 12, cursor: "pointer" },
};
