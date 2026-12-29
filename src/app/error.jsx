"use client";
export default function Error({ error, reset }) {
  return <div className="grid min-h-screen place-items-center p-6"><div className="card max-w-md p-6 text-center"><h2 className="text-lg font-bold">Something went wrong</h2><p className="mt-2 text-muted">{error?.message}</p><button className="btn btn-primary mt-4" onClick={reset}>Try again</button></div></div>;
}
