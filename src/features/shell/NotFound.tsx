import { Link } from "@tanstack/react-router";

export function NotFound() {
  return (
    <div className="grid min-h-[60dvh] place-items-center p-6 text-center">
      <div>
        <p className="text-sm font-medium text-muted">404</p>
        <h1 className="mt-1 text-2xl font-semibold text-ink">This page doesn't exist</h1>
        <Link to="/" className="mt-4 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline">
          Go to My day
        </Link>
      </div>
    </div>
  );
}
