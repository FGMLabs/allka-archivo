import Link from "next/link";

export default function NotFound() {
  return (
    <section className="section" style={{ display: "flex", flexDirection: "column", gap: 14, minHeight: "50vh" }}>
      <h1 className="display" style={{ margin: 0, fontSize: 32, lineHeight: 1 }}>
        404
      </h1>
      <p className="soft" style={{ margin: 0 }}>
        Esta pieza no está en el archivo. · This piece is not in the archive.
      </p>
      <Link href="/" className="small">
        ← ALLKA ARCHIVO
      </Link>
    </section>
  );
}
