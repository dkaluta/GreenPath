import type { ReviewAccess } from "@shared/schemas/review";
import { useMutation, useQuery } from "@tanstack/react-query";
import { fill, formatNumber } from "../walks/format";
import { api } from "../../lib/api";
import { t } from "../../lib/i18n";
import styles from "./VerifiedTreesDownload.module.css";

type GeoJson = { features: unknown[] };

/** Hands the browser a file to save. */
function save(data: GeoJson) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data)], { type: "application/geo+json" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = `greenpath-verified-trees-${new Date().toLocaleDateString("en-CA")}.geojson`;
  link.click();
  // Some browsers start reading the file only after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * The settings' card for the Hasadna's team: every verified tree as one
 * GeoJSON file (GET /api/export/verified-trees). Nobody else sees it, and
 * the server refuses them as well. Shown only to someone signed in.
 */
export function VerifiedTreesDownload() {
  const access = useQuery({
    queryKey: ["review", "access"],
    queryFn: () => api<ReviewAccess>("/api/review/access"),
    staleTime: 5 * 60_000,
  });
  const download = useMutation({
    mutationFn: () => api<GeoJson>("/api/export/verified-trees"),
    onSuccess: save,
  });
  if (!access.data?.granter) return null;

  return (
    <section className={styles.card} aria-labelledby="export-title">
      <h2 id="export-title" className={styles.title}>
        {t.exportTrees.title}
      </h2>
      <p className={styles.body}>{t.exportTrees.body}</p>
      <button
        type="button"
        className={styles.button}
        disabled={download.isPending}
        aria-busy={download.isPending}
        onClick={() => download.mutate()}
      >
        {download.isPending ? t.exportTrees.preparing : t.exportTrees.download}
      </button>
      <p role="status" className={styles.body}>
        {download.isError
          ? t.exportTrees.failed
          : download.data
            ? fill(t.exportTrees.done, {
                count: formatNumber(download.data.features.length),
              })
            : null}
      </p>
    </section>
  );
}
