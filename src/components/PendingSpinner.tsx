export default function PendingSpinner() {
  return (
    <main className="page-wrap flex justify-center px-4 pb-8 pt-24">
      <div
        className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--lagoon-deep)]"
        role="status"
        aria-label="Chargement"
      />
    </main>
  )
}
