import React, { useContext, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import styles from "../Receive.module.css";
import routes from "../../../constants/routes.json";
import { ContextApp } from "../../../context/ContextAppState";
import { native } from "../../../electronBridge";
import { useI18n } from "../../../i18n/i18n";
import { ZcashURITarget } from "../../../utils/uris";
import Utils from "../../../utils/utils";
import {
  CLAIM_TERMS,
  checkClaim,
  claimMemo,
  claimUsd,
  claimZec,
  isClaimable,
  REFUND_FEE_ZEC,
  type ClaimCheck,
  type ClaimTerm,
} from "../../../utils/znsClaim";
import { useNameLookup } from "../../send/components/NameResult";
import AlertBanner from "../../ui/AlertBanner";
import Button from "../../ui/Button";
import { DetailList, DetailRow } from "../../ui/DetailList";
import { Modal } from "../../ui/Modal";
import Segmented from "../../ui/Segmented";
import TextField, { type FieldTone } from "../../ui/TextField";

type ClaimNameModalProps = {
  /** The address of this wallet that the name will point to. */
  address: string;
  currencyName: string;
  closeModal: () => void;
};

/** The dollar price of ZEC. The wallet keeps none on testnet, where the mint charges by it too. */
function useZecPrice(): number | null {
  const { zecPrice } = useContext(ContextApp);
  const [asked, setAsked] = useState<number | null>(null);
  useEffect(() => {
    if (zecPrice > 0) return;
    let cancelled = false;
    const ask = async () => Number(JSON.parse(await native.zec_price_over_mixnet()).current_price) || 0;
    ask()
      .catch(() => 0)
      .then((price) => !cancelled && setAsked(price));
    return () => {
      cancelled = true;
    };
  }, [zecPrice]);
  return zecPrice > 0 ? zecPrice : asked;
}

/**
 * Registers a Zcash Name for one of this wallet's addresses. It only fills in
 * the Send screen: the payment is reviewed and confirmed there like any other.
 */
const ClaimNameModal: React.FC<ClaimNameModalProps> = ({ address, currencyName, closeModal }) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { currentWallet, setSendTo } = useContext(ContextApp);
  const chain = currentWallet?.chain_name ?? "";
  const [name, setName] = useState<string>("");
  const [term, setTerm] = useState<ClaimTerm>("1y");
  const [checking, setChecking] = useState<boolean>(false);
  const [refused, setRefused] = useState<(ClaimCheck & { ok: false })["reason"] | null>(null);
  const zecPrice = useZecPrice();

  const valid = isClaimable(name);
  const alias = `${name}.zec`;
  const lookup = useNameLookup(valid ? alias : "", chain);
  const free = lookup.kind === "missing" && refused !== "taken";
  const amount = valid && zecPrice ? claimZec(claimUsd(name, term), zecPrice) : 0;

  const status: { tone: FieldTone; text: string } | null = !name
    ? null
    : !valid
      ? { tone: "invalid", text: t("receive.claim-invalid") }
      : lookup.kind === "found" || refused === "taken"
        ? { tone: "invalid", text: t("receive.claim-taken", { name: alias }) }
        : lookup.kind === "failed" || refused === "network"
          ? { tone: "warning", text: t("receive.claim-failed") }
          : free
            ? { tone: "valid", text: t("receive.claim-free", { name: alias }) }
            : { tone: "neutral", text: t("receive.claim-looking") };

  const toPayment = async () => {
    if (!chain) return;
    setChecking(true);
    const check = await checkClaim(name, chain).catch((): ClaimCheck => ({ ok: false, reason: "network" }));
    setChecking(false);
    if (!check.ok) {
      setRefused(check.reason);
      return;
    }
    const target = new ZcashURITarget(check.treasury, amount, claimMemo(name, address, term));
    target.label = t("receive.claim-mint");
    target.message = `${alias}, ${t(`receive.claim-term-${term}`)}`;
    setSendTo(target);
    closeModal();
    navigate(routes.SEND);
  };

  return (
    <Modal
      isOpen
      onClose={closeModal}
      title={t("receive.claim-title")}
      footer={
        <>
          <Button variant="quiet" onClick={closeModal}>
            {t("cancel")}
          </Button>
          <Button variant="primary" disabled={!free || !amount || checking || !!refused} onClick={toPayment}>
            {t("receive.claim-continue")}
          </Button>
        </>
      }
    >
      <p className={styles.prIntro}>{t("receive.claim-intro")}</p>
      <div className={styles.prFields}>
        <TextField
          autoFocus
          label={t("receive.claim-name")}
          autoComplete="off"
          spellCheck={false}
          value={name}
          trailing={<span className={styles.claimSuffix}>.zec</span>}
          tone={status?.tone}
          help={status?.text}
          onChange={(e) => {
            setName(e.target.value.trim().toLowerCase());
            setRefused(null);
          }}
        />
        <Segmented
          fill
          label={t("receive.claim-term")}
          value={term}
          onChange={setTerm}
          options={CLAIM_TERMS.map((value) => ({ value, label: t(`receive.claim-term-${value}`) }))}
        />
        {valid && (
          <DetailList>
            <DetailRow label={t("receive.claim-price")} value={`$${claimUsd(name, term).toLocaleString("en-US")}`} />
            <DetailRow
              label={t("receive.claim-amount")}
              value={
                amount
                  ? `${Utils.maxPrecisionTrimmed(amount)} ${currencyName}`
                  : zecPrice === null
                    ? "…"
                    : t("receive.claim-no-rate")
              }
            />
            <DetailRow label={t("receive.claim-points-to")} value={Utils.trimToSmall(address, 9)} mono />
          </DetailList>
        )}
        {refused === "treasury-changed" && (
          <AlertBanner tone="danger">{t("receive.claim-treasury-changed")}</AlertBanner>
        )}
        <AlertBanner tone="info">{t("receive.claim-note", { fee: `${REFUND_FEE_ZEC} ${currencyName}` })}</AlertBanner>
      </div>
    </Modal>
  );
};

export default ClaimNameModal;
