"use client";

/** Asks once before an account that waits for approval is deleted. */
export function DeclineButton({ email }: { email: string }) {
  return (
    <button className="pill-btn" onClick={(e) => !confirm(`Konto ${email} ablehnen und löschen?`) && e.preventDefault()}>
      Ablehnen und löschen
    </button>
  );
}
