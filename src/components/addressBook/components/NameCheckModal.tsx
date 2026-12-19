import React, { useContext, useEffect, useState } from "react";
import styles from "../Addressbook.module.css";
import { AddressBookEntryClass, ServerChainNameEnum } from "../../appstate";
import { ContextApp } from "../../../context/ContextAppState";
import { useI18n } from "../../../i18n/i18n";
import { resolveAgain } from "../../send/recheckZnsContacts";
import AlertBanner from "../../ui/AlertBanner";
import { Badge } from "../../ui/Badge";
import Button from "../../ui/Button";
import { DetailList, DetailRow } from "../../ui/DetailList";
import { Modal } from "../../ui/Modal";

type Changed = { contact: AddressBookEntryClass; address: string; problem: string | null };
type Found = {
  unchanged: number;
  changed: Changed[];
  gone: AddressBookEntryClass[];
  unchecked: AddressBookEntryClass[];
};

type NameCheckModalProps = {
  /** The contacts saved from a name. */
  contacts: AddressBookEntryClass[];
  chain: ServerChainNameEnum;
  /** Why an address cannot be saved, or null. */
  addressProblem: (address: string) => Promise<string | null>;
  /** The refusal when another contact already holds the address, or null. */
  duplicate: (contact: AddressBookEntryClass, address: string) => string | null;
  onAccept: (contact: AddressBookEntryClass, address: string) => void;
  onClose: () => void;
};

const ContactName: React.FC<{ contact: AddressBookEntryClass }> = ({ contact }) => {
  const { t } = useI18n();
  return (
    <div className={styles.nameRow}>
      <span className={styles.name}>{contact.label}</span>
      <Badge tone="zns">{t("addressbook.zns-tag", { alias: contact.znsAlias ?? "" })}</Badge>
    </div>
  );
};

/** Asks every saved name again and shows what changed. Each new address is accepted on its own. */
const NameCheckModal: React.FC<NameCheckModalProps> = ({
  contacts,
  chain,
  addressProblem,
  duplicate,
  onAccept,
  onClose,
}) => {
  const { t } = useI18n();
  const { addressBook } = useContext(ContextApp);
  const [found, setFound] = useState<Found | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const answers = await resolveAgain(
        contacts.map((contact) => contact.znsAlias as string),
        chain,
      );
      const next: Found = { unchanged: 0, changed: [], gone: [], unchecked: [] };
      for (const contact of contacts) {
        const answer = answers.get(contact.znsAlias as string);
        if (answer?.ok && answer.address === contact.address) next.unchanged++;
        else if (answer?.ok) {
          next.changed.push({ contact, address: answer.address, problem: await addressProblem(answer.address) });
        } else if (answer?.reason === "not-found") next.gone.push(contact);
        else next.unchecked.push(contact);
      }
      if (!cancelled) setFound(next);
    })();
    return () => {
      cancelled = true;
    };
    // Asked once, when the dialog opens: accepting a change must not ask again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const changedRow = ({ contact, address, problem }: Changed) => {
    const saved = addressBook.some((entry) => !entry.own && entry.label === contact.label && entry.address === address);
    const refusal = problem ?? duplicate(contact, address);
    return (
      <div key={contact.label} className={styles.nameCheck}>
        <ContactName contact={contact} />
        <DetailList>
          <DetailRow stack mono label={t("addressbook.check-old")} value={contact.address} />
          <DetailRow stack mono label={t("addressbook.check-new")} value={address} />
        </DetailList>
        {saved ? (
          <Badge tone="accent">{t("addressbook.check-saved")}</Badge>
        ) : refusal ? (
          <div className={styles.nameProblem}>{refusal}</div>
        ) : (
          <Button
            variant="secondary"
            size="small"
            aria-label={t("addressbook.check-accept-for", { name: contact.label })}
            onClick={() => onAccept(contact, address)}
          >
            {t("addressbook.check-accept")}
          </Button>
        )}
      </div>
    );
  };

  return (
    <Modal
      isOpen
      size="wide"
      onClose={onClose}
      title={t("addressbook.check-names")}
      footer={
        <Button variant="quiet" onClick={onClose}>
          {t("close")}
        </Button>
      }
    >
      {!found ? (
        <div role="status">{t("sendscreen.checking-names")}</div>
      ) : (
        <>
          {found.changed.length > 0 && <AlertBanner tone="warning">{t("addressbook.check-changed-note")}</AlertBanner>}
          {found.changed.map(changedRow)}
          {found.gone.length > 0 && (
            <AlertBanner tone="info" title={t("addressbook.check-gone")}>
              {found.gone.map((contact) => (
                <ContactName key={contact.label} contact={contact} />
              ))}
            </AlertBanner>
          )}
          {found.unchecked.length > 0 && (
            <AlertBanner tone="info" title={t("addressbook.check-failed")}>
              {found.unchecked.map((contact) => (
                <ContactName key={contact.label} contact={contact} />
              ))}
            </AlertBanner>
          )}
          <div>{t("addressbook.check-unchanged", { n: found.unchanged })}</div>
        </>
      )}
    </Modal>
  );
};

export default NameCheckModal;
