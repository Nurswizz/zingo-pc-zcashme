import React, { useContext, useMemo } from "react";
import styles from "../Send.module.css";
import { ContextApp } from "../../../context/ContextAppState";
import { useI18n } from "../../../i18n/i18n";
import { confirmedAt } from "../../../utils/contactCheck";
import { formatDateTime, formatDay } from "../../../utils/dates";
import { extractZnsName } from "../../../utils/zns";
import { ServerChainNameEnum } from "../../appstate";
import { addressNames } from "../../addressBook/AddressbookImpl";
import AlertBanner from "../../ui/AlertBanner";
import { knownNames, lookalikeOf, paidAddresses, paymentsTo } from "../recipientHistory";
import { useIsOwnAddress } from "../useFoundName";

type RecipientCheckProps = {
  address: string;
  /** The Zcash Name the recipient was reached by, to say when it was paid at another address. */
  name?: string;
  className?: string;
};

/** What this wallet itself knows about an address about to be paid. Asks no server. */
const RecipientCheck: React.FC<RecipientCheckProps> = ({ address, name = "", className }) => {
  const { t, language } = useI18n();
  const { addressBook, valueTransfers, syncingStatus, currentWallet } = useContext(ContextApp);
  const own = useIsOwnAddress(address);
  const contactOf = useMemo(() => addressNames(addressBook), [addressBook]);
  const paid = useMemo(() => paymentsTo(address, valueTransfers), [address, valueTransfers]);
  const lookalike = useMemo(
    () =>
      contactOf.has(address)
        ? undefined
        : lookalikeOf(address, [...contactOf.keys(), ...paidAddresses(valueTransfers)]),
    [address, contactOf, valueTransfers],
  );
  const chain = currentWallet?.chain_name ?? ServerChainNameEnum.mainChainName;
  const bare = extractZnsName(name);
  const previous = useMemo(
    () =>
      bare && paid.count === 0
        ? knownNames(addressBook, valueTransfers, chain).find(
            (known) => known.name === bare && paymentsTo(known.address, valueTransfers).count > 0,
          )?.address
        : undefined,
    [bare, paid, addressBook, valueTransfers, chain],
  );
  if (!address || own) return null;

  // Until everything is scanned an earlier payment may still turn up.
  const caughtUp =
    (syncingStatus.percentage_total_outputs_scanned ?? 0) >= 100 &&
    (syncingStatus.percentage_total_blocks_scanned ?? 0) >= 100;

  const contact = lookalike && contactOf.get(lookalike);
  const confirmed = confirmedAt(addressBook.find((entry) => !entry.own && entry.address === address));
  const last = formatDateTime(paid.last, language);
  return (
    <div className={[styles.check, className ?? ""].filter(Boolean).join(" ")}>
      {lookalike && (
        <AlertBanner
          tone="warning"
          title={contact ? t("send.lookalike-contact", { name: contact }) : t("send.lookalike-paid")}
        >
          <div>{t("send.lookalike-note")}</div>
          <div className={styles.mono}>{lookalike}</div>
        </AlertBanner>
      )}
      {previous && (
        <AlertBanner tone="warning" title={t("send.name-paid-elsewhere", { name: `${bare}.zec` })}>
          <div>{t("send.name-paid-elsewhere-note")}</div>
          <div className={styles.mono}>{previous}</div>
        </AlertBanner>
      )}
      {confirmed !== undefined && <div>{t("send.confirmed-code", { date: formatDateTime(confirmed, language) })}</div>}
      <div>
        {paid.count === 0
          ? t("send.paid-never")
          : paid.count === 1
            ? t("send.paid-once", { last })
            : caughtUp
              ? t("send.paid-since", { n: paid.count, first: formatDay(paid.first, language), last })
              : t("send.paid-many", { n: paid.count, last })}
      </div>
    </div>
  );
};

export default RecipientCheck;
