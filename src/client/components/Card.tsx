import type { ReactNode } from "react";
import { CARD } from "../styles";

/** A bordered card with the "DOMAIN · TITLE" heading. The domain colour says which area it belongs to. */
export function Card({
  id,
  domain,
  title,
  domainClass,
  className = "",
  children,
}: {
  id: string;
  domain: string;
  title: string;
  domainClass: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className={`${CARD} ${className}`}>
      <h2 id={id} className="text-sm font-bold tracking-wide uppercase">
        <span className={domainClass}>{domain}</span> · {title}
      </h2>
      {children}
    </section>
  );
}
