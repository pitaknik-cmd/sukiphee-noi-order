export const metadata = {
  title: "สุกี้ผีน้อย",
  description: "ระบบสั่งอาหารบุฟเฟต์ด้วย QR Code",
};

export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif" }}>
        {children}
      </body>
    </html>
  );
}
