import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Download, FolderInput, LoaderCircle } from "lucide-react";
import { download } from "../export/source";
import { createProjectFolder } from "../project/format";
import { BACKUP_KEEP_DEFAULT, backupStore, FolderNotEmptyError, listBackups, loadBackupKeep, restoreBackup, saveBackupKeep, type Backup } from "../project/backup";

interface Props {
  /** The open project's folder; none for the sample. */
  root: FileSystemDirectoryHandle | null;
  title: string;
  /** Opens the copy made from a backup. */
  onOpenCopy: (handle: FileSystemDirectoryHandle) => Promise<void>;
}

const choices = [0, 5, BACKUP_KEEP_DEFAULT, 20, 50];

/** Settings › Backups: how many to keep, and the open project's backups, to save or to open as a copy. */
export function BackupsSection({ root, title, onOpenCopy }: Props) {
  const { t, i18n } = useTranslation();
  const [keep, setKeep] = useState(loadBackupKeep);
  const [list, setList] = useState<Backup[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      setList(root ? await listBackups(await backupStore(root)) : []);
    } catch (e) {
      console.warn("[backup]", e);
      setList([]);
      setError(t("backups.unreadable"));
    }
  }, [root, t]);
  useEffect(() => void refresh(), [refresh]);

  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: "long", timeStyle: "short" });
  const size = (bytes: number) => {
    const mb = bytes / 1024 ** 2;
    return mb >= 0.1
      ? `${new Intl.NumberFormat(i18n.language, { maximumFractionDigits: 1 }).format(mb)} MB`
      : `${new Intl.NumberFormat(i18n.language).format(Math.max(1, Math.round(bytes / 1024)))} KB`;
  };
  // Local time, in a form that sorts and works in a file name.
  const stamp = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16).replace("T", " ").replace(":", ".");

  const run = async (b: Backup, job: () => Promise<void>) => {
    setBusy(b.name);
    setError(null);
    try {
      await job();
    } catch (e) {
      // Closing the folder picker is not an error.
      if (!(e instanceof DOMException && e.name === "AbortError")) {
        console.error(e);
        setError(t(e instanceof FolderNotEmptyError ? "backups.taken" : "backups.failed"));
      }
    } finally {
      setBusy(null);
    }
  };
  const save = (b: Backup) =>
    run(b, async () => {
      const bytes = await (await backupStore(root!)).read(b.name);
      await download(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/zip" }), `${title} ${stamp(b.at)}.zip`);
    });
  const open = (b: Backup) =>
    run(b, async () => {
      const copy = t("backups.copyTitle", { title, date: stamp(b.at) });
      // The folder first: the browser's picker must answer the click.
      const handle = await createProjectFolder(copy);
      await restoreBackup(await (await backupStore(root!)).read(b.name), handle, copy);
      await onOpenCopy(handle);
    });

  const action = "inline-flex items-center gap-1.5 rounded-md border border-rule px-2.5 py-1 text-[12.5px] hover:border-graphite disabled:opacity-40";
  return (
    <>
      <section className="mb-7">
        <h3 className="text-[14px] font-semibold">{t("backups.keep")}</h3>
        <p className="mt-0.5 mb-2.5 max-w-[60ch] text-[13px] text-graphite">{t("backups.keepHint")}</p>
        <div role="radiogroup" aria-label={t("backups.keep")} className="inline-flex rounded-lg bg-desk-deep p-0.5">
          {choices.map((n) => (
            <button
              key={n}
              type="button"
              role="radio"
              aria-checked={keep === n}
              onClick={() => {
                saveBackupKeep(n);
                setKeep(n);
              }}
              className={`rounded-md px-3 py-1 text-[13px] ${keep === n ? "bg-paper font-medium shadow-[0_1px_2px_rgb(0_0_0/0.15)]" : "text-graphite hover:text-ink"}`}
            >
              {n === 0 ? t("backups.off") : n}
            </button>
          ))}
        </div>
      </section>
      <section className="mb-7">
        <h3 className="text-[14px] font-semibold">{t("backups.list", { title })}</h3>
        <p className="mt-0.5 mb-2.5 max-w-[60ch] text-[13px] text-graphite">{t("backups.listHint")}</p>
        {error && (
          <p role="alert" className="mb-2 text-[13px] text-pencil-red">
            {error}
          </p>
        )}
        {list && !list.length && <p className="text-[13.5px] text-graphite">{t(root ? "backups.none" : "backups.sample")}</p>}
        <ul className="divide-y divide-rule">
          {list?.map((b) => (
            <li key={b.name} className="flex flex-wrap items-center gap-2 py-2 text-[13.5px]">
              <span className="mr-auto">
                {date.format(b.at)}
                <span className="block text-[12px] text-graphite">
                  {size(b.size)}
                  {b.partial && `, ${t("backups.partial")}`}
                </span>
              </span>
              {busy === b.name && <LoaderCircle size={14} className="animate-spin text-graphite" aria-label={t("backups.working")} />}
              <button type="button" disabled={!!busy} onClick={() => void save(b)} className={action}>
                <Download size={13} aria-hidden />
                {t("backups.save")}
              </button>
              <button type="button" disabled={!!busy} onClick={() => void open(b)} className={action}>
                <FolderInput size={13} aria-hidden />
                {t("backups.open")}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
