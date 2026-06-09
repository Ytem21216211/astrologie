export function StarsBackground() {
  return (
    <>
      <div className="pointer-events-none fixed inset-0 -z-10 stars-bg opacity-80" aria-hidden />
      <div
        className="pointer-events-none fixed inset-0 -z-10 opacity-60"
        aria-hidden
        style={{
          background:
            "radial-gradient(800px circle at 15% 10%, oklch(0.82 0.10 320 / 0.18), transparent 50%), radial-gradient(700px circle at 85% 90%, oklch(0.86 0.12 88 / 0.10), transparent 55%)",
        }}
      />
    </>
  );
}
