import React, { useContext, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileSignatureIcon } from "lucide-react";

import styles from "./Petitions.module.css";
import routes from "../../constants/routes.json";
import { ContextApp } from "../../context/ContextAppState";
import { useI18n } from "../../i18n/i18n";
import { AskedName, Invite, invitesIn, petitionsIn, signMemo } from "../../utils/petitions";
import { ZcashURITarget } from "../../utils/uris";
import { useNameProfiles } from "../../utils/useNameProfiles";
import AlertBanner from "../ui/AlertBanner";
import { Badge, StatusPill, type Tone } from "../ui/Badge";
import Button from "../ui/Button";
import { Card } from "../ui/Card";
import { DetailList, DetailRow } from "../ui/DetailList";
import { EmptyState } from "../ui/EmptyState";
import Screen from "../ui/Screen";
import PetitionForm from "./PetitionForm";
import { useNameAddresses } from "./useNameAddresses";

type Standing = "signed" | "moved" | "checking" | "unchecked" | "waiting";

const STANDING_TONE: Record<Standing, Tone> = {
  signed: "accent",
  moved: "warning",
  checking: "muted",
  unchecked: "muted",
  waiting: "muted",
};

/**
 * Petitions signed by holders of Zcash Names. Everything on this screen is
 * read from the wallet's own memos, so a viewing key is enough to recount it.
 */
const Petitions: React.FC = () => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { valueTransfers, addressesUnified, currentWallet, readOnly, setSendTo } = useContext(ContextApp);
  /** The text being asked about: empty for a new petition, null while no form is open. */
  const [formFor, setFormFor] = useState<string | null>(null);

  const petitions = useMemo(() => petitionsIn(valueTransfers), [valueTransfers]);
  const invites = useMemo(() => invitesIn(valueTransfers), [valueTransfers]);
  const { enabled } = useNameProfiles();
  /** With names off, the ones the user pressed a button to check: others chose these names, not the user. */
  const [allowed, setAllowed] = useState<ReadonlySet<string>>(new Set());
  const allow = (names: string[]) => setAllowed((previous) => new Set([...previous, ...names]));
  const mayAsk = (name: string): boolean => enabled || allowed.has(name);
  const addressOf = useNameAddresses(
    [...petitions.flatMap((p) => p.names.filter((n) => n.signed)), ...invites].map(({ name }) => name).filter(mayAsk),
    currentWallet?.chain_name,
  );
  const own = useMemo(() => new Set(addressesUnified.map((a) => a.encoded_address)), [addressesUnified]);
  const replyTo: string | undefined = addressesUnified[0]?.encoded_address;
  const canAsk = !readOnly && !!replyTo;

  /** A signature counts while the name points to the address the code went to. */
  const standingOf = ({ name, address, signed }: AskedName): Standing => {
    if (!signed) return "waiting";
    if (!mayAsk(name)) return "unchecked";
    const now = addressOf.get(name);
    return now === undefined ? "checking" : now === address ? "signed" : "moved";
  };

  const sign = (invite: Invite) => {
    setSendTo(new ZcashURITarget(invite.replyTo, undefined, signMemo(invite.name, invite.code)));
    navigate(routes.SEND);
  };

  const signAction = (invite: Invite): React.ReactNode => {
    if (invite.signed) return <StatusPill tone="accent">{t("petitions.signed")}</StatusPill>;
    const alias = `${invite.name}.zec`;
    if (!mayAsk(invite.name)) {
      return (
        <Button variant="secondary" size="small" onClick={() => allow([invite.name])}>
          {t("petitions.check", { name: alias })}
        </Button>
      );
    }
    const address = addressOf.get(invite.name);
    if (address === undefined) return <span className={styles.muted}>{t("receive.claim-looking")}</span>;
    if (!address || !own.has(address)) {
      return <span className={styles.muted}>{t("petitions.not-yours", { name: alias })}</span>;
    }
    return readOnly ? null : (
      <Button variant="primary" size="small" onClick={() => sign(invite)}>
        {t("petitions.sign-as", { name: alias })}
      </Button>
    );
  };

  return (
    <Screen
      title={t("petitions.title")}
      aside={
        canAsk && formFor === null ? (
          <Button variant="secondary" size="small" icon={FileSignatureIcon} onClick={() => setFormFor("")}>
            {t("petitions.new")}
          </Button>
        ) : undefined
      }
    >
      {canAsk && formFor !== null && (
        <PetitionForm key={formFor} replyTo={replyTo} text={formFor || undefined} onClose={() => setFormFor(null)} />
      )}

      {petitions.length === 0 && invites.length === 0 && formFor === null && (
        <Card>
          <EmptyState icon={FileSignatureIcon} title={t("petitions.empty-title")}>
            {t("petitions.empty-text")}
          </EmptyState>
        </Card>
      )}

      {invites.map((invite) => (
        <Card key={`${invite.name}-${invite.code}`} className={styles.item}>
          <div className={styles.foot}>
            <Badge tone="zns">{t("petitions.asked-as", { name: `${invite.name}.zec` })}</Badge>
          </div>
          <div className={styles.text}>{invite.text}</div>
          <div className={styles.foot}>{signAction(invite)}</div>
        </Card>
      ))}

      {petitions.map(({ text, names }) => (
        <Card key={text} className={styles.item}>
          <div className={styles.text}>{text}</div>
          <div className={styles.muted}>
            {t("petitions.count", {
              signed: names.filter((name) => standingOf(name) === "signed").length,
              asked: names.length,
            })}
          </div>
          <DetailList>
            {names.map((asked) => {
              const standing = standingOf(asked);
              return (
                <DetailRow
                  key={asked.name}
                  label={`${asked.name}.zec`}
                  value={<StatusPill tone={STANDING_TONE[standing]}>{t(`petitions.${standing}`)}</StatusPill>}
                />
              );
            })}
          </DetailList>
          {names.some((name) => standingOf(name) === "unchecked") && (
            <div className={styles.foot}>
              <Button variant="secondary" size="small" onClick={() => allow(names.map(({ name }) => name))}>
                {t("petitions.check-all")}
              </Button>
            </div>
          )}
          {canAsk && formFor === null && (
            <div className={styles.foot}>
              <Button variant="secondary" size="small" onClick={() => setFormFor(text)}>
                {t("petitions.ask-more")}
              </Button>
            </div>
          )}
        </Card>
      ))}

      {petitions.length > 0 && <AlertBanner tone="info">{t("petitions.recount")}</AlertBanner>}
    </Screen>
  );
};

export default Petitions;
