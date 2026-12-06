"use client";

import { useEffect, useMemo, useState } from "react";

import { dropTitleOf, resaleDesigns } from "@/catalog/resale";
import { previewBook, type PreviewRole } from "@/catalog/resalePreview";
import type { Design } from "@/catalog";
import { useLanguage } from "@/lib/i18n";

import { DesignResaleView } from "./DesignResale";
import { ResaleIndexView } from "./ResaleIndex";

const ROLE_KEY = "allka-archivo-preview-role";

/** The moment the page was opened in the browser; 0 on the server, so the page it builds shows no times. */
function useOpenedAt(): number {
  const [openedAt, setOpenedAt] = useState(0);
  useEffect(() => setOpenedAt(Math.floor(Date.now() / 1000)), []);
  return openedAt;
}

/** Says that the page shows sample data, and lets it be seen as a visitor or as the holder of a garment. */
function PreviewBar({ role, onRole }: { role?: PreviewRole; onRole?: (role: PreviewRole) => void }) {
  const { t } = useLanguage();
  return (
    <div className="preview-bar">
      <span>
        <span className="tag">{t("previewBanner")}</span>
      </span>
      <span className="small soft">{t("previewNote")}</span>
      {role && onRole && (
        <div className="label">
          <span className="display small muted">{t("viewAs")}</span>
          <div className="options">
            {(["visitor", "holder"] as const).map((option) => (
              <button key={option} type="button" className="size" aria-pressed={role === option} onClick={() => onRole(option)}>
                {option === "visitor" ? t("viewVisitor") : t("viewHolder")}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** The resale's front page with the sample data. */
export function PreviewResaleIndex() {
  const openedAt = useOpenedAt();
  const items = useMemo(
    () =>
      resaleDesigns.map((design) => ({
        design,
        dropTitle: dropTitleOf(design),
        book: previewBook(design, "visitor", openedAt),
      })),
    [openedAt],
  );
  return (
    <>
      <PreviewBar />
      <ResaleIndexView items={items} isError={false} />
    </>
  );
}

/** The resale of one design with the sample data. */
export function PreviewDesignResale({ design }: { design: Design }) {
  const openedAt = useOpenedAt();
  const [role, setRole] = useState<PreviewRole>("visitor");

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(ROLE_KEY) === "holder") setRole("holder");
    } catch {
      // Not remembered: the visitor's view shows.
    }
  }, []);

  const choose = (next: PreviewRole) => {
    setRole(next);
    try {
      window.sessionStorage.setItem(ROLE_KEY, next);
    } catch {
      // Remembered only on this page.
    }
  };

  const book = useMemo(() => previewBook(design, role, openedAt), [design, role, openedAt]);
  return (
    <>
      <PreviewBar role={role} onRole={choose} />
      <DesignResaleView design={design} dropTitle={dropTitleOf(design)} book={book} isError={false} preview onChange={() => {}} />
    </>
  );
}
