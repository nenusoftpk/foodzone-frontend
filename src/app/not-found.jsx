import Link from "next/link";
export default function NotFound() { return <div className="grid min-h-screen place-items-center p-6"><div className="card max-w-md p-6 text-center"><h2 className="text-xl font-bold">Page not found</h2><Link href="/dashboard" className="btn btn-primary mt-4">Go to Dashboard</Link></div></div>; }
