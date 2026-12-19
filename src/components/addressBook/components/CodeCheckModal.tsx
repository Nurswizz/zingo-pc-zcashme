import React, { useContext, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import styles from "../Addressbook.module.css";
import routes from "../../../constants/routes.json";
import { AddressBookEntryClass, type ContactCheckType } from "../../appstate";
import { ContextApp } from "../../../context/ContextAppState";
import { useI18n } from "../../../i18n/i18n";
import {
  addressEnding,
  CHECK_AMOUNT,
  checkMemo,
  confirmedAt,
  enterCode,
  MAX_TRIES,
  newCheckCode,
  sentCheck,
  wrongTries,
} from "../../../utils/contactCheck";
import { formatDateTime } from "../../../utils/dates";
import { ZcashURITarget } from "../../../utils/uris";
import AlertBanner from "../../ui/AlertBanner";
import Button from "../../ui/Button";
import { Modal } from "../../ui/Modal";
import TextField from "../../ui/TextField";

type CodeCheckModalProps = {
  contact: AddressBookEntryClass;
  onEntered: (check: ContactCheckType) => void;
  onClose: () => void;
};

/** Checks that the person the user talks to holds the contact's address: a code sent there comes back by voice. */
const CodeCheckModal: React.FC<CodeCheckModalProps> = ({ contact, onEntered, onClose }) => {
  const { t, language } = useI18n();
  const navigate = useNavigate();
  const { valueTransfers, setSendTo } = useContext(ContextApp);
  const [typed, setTyped] = useState<string>("");

  const sent = useMemo(() => sentCheck(contact.address, valueTransfers), [contact.address, valueTransfers]);
  const wrong = sent ? wrongTries(contact, sent) : 0;
  const confirmed = confirmedAt(contact);
  const usedUp = wrong >= MAX_TRIES;
  const open = sent && !usedUp && !(confirmed !== undefined && contact.check?.txid === sent.txid);
  const code = typed.replace(/\D/g, "");

  const send = () => {
    setSendTo(new ZcashURITarget(contact.address, CHECK_AMOUNT, checkMemo(language, newCheckCode(), contact.address)));
    navigate(routes.SEND);
  };

  const enter = (event: React.FormEvent) => {
    event.preventDefault();
    if (!sent || code.length !== 6) return;
    onEntered(enterCode(contact, sent, code, Math.floor(Date.now() / 1000)));
    setTyped("");
  };

  return (
    <Modal
      isOpen
      size="wide"
      onClose={onClose}
      title={t("addressbook.code-title", { name: contact.label })}
      footer={
        <>
          <Button variant="quiet" onClick={onClose}>
            {t("close")}
          </Button>
          <Button variant={open ? "secondary" : "primary"} onClick={send}>
            {sent ? t("addressbook.code-send-new") : t("addressbook.code-send")}
          </Button>
        </>
      }
    >
      {confirmed !== undefined && (
        <AlertBanner tone="info" title={t("addressbook.confirmed-on", { date: formatDateTime(confirmed, language) })}>
          {t("addressbook.code-confirmed-note")}
        </AlertBanner>
      )}
      <ol className={styles.codeSteps}>
        <li>{t("addressbook.code-step-send")}</li>
        <li>{t("addressbook.code-step-ask")}</li>
        <li>{t("addressbook.code-step-ending", { ending: addressEnding(contact.address) })}</li>
      </ol>
      {usedUp && <AlertBanner tone="danger">{t("addressbook.code-burnt")}</AlertBanner>}
      {open && (
        <form className={styles.codeForm} onSubmit={enter}>
          <TextField
            label={t("addressbook.code-input")}
            labelAside={t("addressbook.code-sent", { date: formatDateTime(sent.time, language) })}
            inputMode="numeric"
            autoComplete="off"
            mono
            value={typed}
            tone={wrong > 0 && !typed ? "invalid" : "neutral"}
            help={wrong > 0 ? t("addressbook.code-wrong", { n: MAX_TRIES - wrong }) : undefined}
            onChange={(e) => setTyped(e.target.value)}
          />
          <Button variant="primary" type="submit" disabled={code.length !== 6}>
            {t("addressbook.code-confirm")}
          </Button>
        </form>
      )}
    </Modal>
  );
};

export default CodeCheckModal;
