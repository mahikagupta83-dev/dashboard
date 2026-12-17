export function NotReady({ what = "the database" }: { what?: string }) {
  return (
    <div className="card">
      <h2>Almost ready</h2>
      <p className="muted">This page needs {what}, which isn’t connected yet. The setup steps in the README say how.</p>
    </div>
  );
}
