import Link from "next/link";

export default function NotFound() {
  return <div className="empty"><h3>That page isn&rsquo;t on the menu</h3><Link href="/" className="btn">Go home</Link></div>;
}
