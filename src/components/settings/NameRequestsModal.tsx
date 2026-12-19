import React, { useCallback, useEffect, useState } from "react";
import { ipcRenderer } from "../../electronBridge";
import { useI18n } from "../../i18n/i18n";
import { formatDateTime } from "../../utils/dates";
import { Badge, type Tone } from "../ui/Badge";
import Button from "../ui/Button";
import { EmptyState } from "../ui/EmptyState";
import { Modal } from "../ui/Modal";
import { SettingRow } from "./parts";
import styles from "./Settings.module.css";

type Outcome = "waiting" | "answered" | "failed" | "not-sent";

/** One request, as public/nameFetch.js notes it. */
type NameRequest = {
  at: number;
  server: string;
  /** A name or a shortened address; null when the question is where new names are paid. */
  asked: string | null;
  route: "nym" | "direct" | null;
  outcome: Outcome;
};

const TONES: Record<Outcome, Tone> = { waiting: "muted", answered: "accent", failed: "danger", "not-sent": "warning" };
const REFRESH_MS = 2000;

/** The name lookups made since the app started. The main process holds them, in memory only. */
const NameRequestsModal = ({ onClose }: { onClose: () => void }) => {
  const { t, language } = useI18n();
  const [requests, setRequests] = useState<NameRequest[]>([]);

  const load = useCallback(async () => setRequests((await ipcRenderer.invoke("names:requests")) ?? []), []);
  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);

  const clear = async () => {
    await ipcRenderer.invoke("names:clearRequests");
    await load();
  };

  return (
    <Modal
      isOpen
      size="wide"
      onClose={onClose}
      title={t("settings.name-requests")}
      footer={
        <>
          <Button variant="quiet" disabled={requests.length === 0} onClick={clear}>
            {t("settings.name-requests-clear")}
          </Button>
          <Button variant="primary" onClick={onClose}>
            {t("close")}
          </Button>
        </>
      }
    >
      <p className={styles.sectionSub}>{t("settings.name-requests-note")}</p>
      {requests.length === 0 ? (
        <EmptyState title={t("settings.name-requests-empty")} />
      ) : (
        <ul className={styles.requests}>
          {[...requests].reverse().map((request, i) => (
            <li key={requests.length - i}>
              <SettingRow
                title={request.asked ?? t("settings.name-requests-treasury")}
                subtitle={[
                  formatDateTime(request.at / 1000, language),
                  request.server,
                  t(`settings.name-requests-route-${request.route ?? "none"}`),
                ].join(" · ")}
              >
                <Badge tone={TONES[request.outcome]}>{t(`settings.name-requests-${request.outcome}`)}</Badge>
              </SettingRow>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
};

export default NameRequestsModal;
