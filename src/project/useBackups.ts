import { useEffect, type RefObject } from "react";
import { backupIfDue, backupStore, loadBackupKeep, projectFiles } from "./backup";

/** After opening, time for the project to show and settle before its files are read again. */
const SETTLE_MS = 15_000;
const CHECK_MS = 10 * 60_000;

/** Backs up the open project: shortly after it opens, then every few hours while it changes. */
export function useBackups(folder: RefObject<FileSystemDirectoryHandle | null>, folderKey: number) {
  useEffect(() => {
    const root = folder.current;
    if (!root) return;
    let busy = false;
    const run = async (opening: boolean) => {
      const keep = loadBackupKeep();
      if (busy || keep <= 0 || folder.current !== root) return;
      busy = true;
      try {
        await backupIfDue(() => projectFiles(root), await backupStore(root), { keep, opening });
      } catch (e) {
        console.warn("[backup]", e);
      } finally {
        busy = false;
      }
    };
    const first = window.setTimeout(() => void run(true), SETTLE_MS);
    const id = window.setInterval(() => void run(false), CHECK_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [folder, folderKey]);
}
