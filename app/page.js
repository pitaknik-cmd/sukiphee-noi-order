import Link from "next/link";

export default function Home() {
  return (
    <main
      style={{
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 24,
        padding: 24,
        textAlign: "center",
      }}
    >
      <img
        src="/cover.jpg"
        alt="สุกี้ผีน้อย บุฟเฟต์สุกี้ 289 บาท"
        style={{ width: "100%", maxWidth: 720, borderRadius: 16 }}
      />
      <h1 style={{ fontSize: 48, margin: 0 }}>🍲 สุกี้ผีน้อย</h1>
      <p style={{ fontSize: 20, margin: 0 }}>
        บุฟเฟต์สุกี้ ผู้ใหญ่ 289 บาท · เด็ก 145 บาท
      </p>
      <nav style={{ display: "flex", gap: 16, flexWrap: "wrap", justifyContent: "center" }}>
        <Link href="/generate-qr" style={linkStyle}>
          สร้าง QR (พนักงาน)
        </Link>
        <Link href="/kitchen" style={linkStyle}>
          จอครัว
        </Link>
      </nav>
    </main>
  );
}

const linkStyle = {
  padding: "14px 24px",
  background: "#d9381e",
  color: "#fff",
  borderRadius: 12,
  fontSize: 18,
  textDecoration: "none",
};
