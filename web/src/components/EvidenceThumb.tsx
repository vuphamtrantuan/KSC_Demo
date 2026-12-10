/**
 * Compact evidence thumbnail — src already resolved (images_ref /evidence / external).
 */
export function EvidenceThumb({
  src,
  alt = "Minh chứng",
  href,
}: {
  src: string;
  alt?: string;
  /** Optional open-full link (defaults to src). */
  href?: string | null;
}) {
  const link = href ?? src;
  return (
    <a
      className="rec-thumb-link"
      href={link}
      target="_blank"
      rel="noreferrer"
      title="Mở ảnh minh chứng"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="rec-thumb" src={src} alt={alt} loading="lazy" />
    </a>
  );
}
