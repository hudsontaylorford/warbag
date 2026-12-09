/** Every Twang page wears Twang's own day and night colours (the .twang tokens in globals.css). */
export default function TwangLayout({ children }: { children: React.ReactNode }) {
  return <div className="twang min-h-dvh">{children}</div>;
}
