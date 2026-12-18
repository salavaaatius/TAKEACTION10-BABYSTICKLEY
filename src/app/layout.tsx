import "@fontsource-variable/manrope";
import "@fontsource-variable/golos-text";
import "./styles.css";
export const metadata = {
  title: "Goal Ladder — цели и прогресс",
  description:
    "Ставьте цели на свой срок, отмечайте ежедневные шаги и обсуждайте их с другими участниками.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body>{children}</body>
    </html>
  );
}
