import React, { useContext, useEffect, useState } from "react";
import { ShieldCheckIcon, TriangleAlertIcon, type LucideIcon } from "lucide-react";
import styles from "../Send.module.css";
import { ContextApp } from "../../../context/ContextAppState";
import { useI18n } from "../../../i18n/i18n";
import { useNameProfiles } from "../../../utils/useNameProfiles";
import { profileTrust, resolveZcashMeProfile, type ProfileTrust, type ZcashMeProfile } from "../../../utils/zcashMe";
import { ServerChainNameEnum } from "../../appstate";
import AlertBanner from "../../ui/AlertBanner";
import { Badge, type Tone } from "../../ui/Badge";
import { Inset } from "../../ui/Card";

const TRUST_LOOK: Record<ProfileTrust, { tone: Tone; icon?: LucideIcon }> = {
  verified: { tone: "accent", icon: ShieldCheckIcon },
  unverified: { tone: "muted" },
  mismatch: { tone: "warning", icon: TriangleAlertIcon },
};

/** The Zcash.me profile of a ZNS name, null until there is one to show. Asks only with profiles turned on. */
export function useZcashMeProfile(name: string): ZcashMeProfile | null {
  const { enabled } = useNameProfiles();
  const [found, setFound] = useState<{ name: string; profile: ZcashMeProfile } | null>(null);
  useEffect(() => {
    setFound(null);
    if (!enabled || !name) return;
    let cancelled = false;
    resolveZcashMeProfile(name)
      .then((result) => {
        if (!cancelled && result?.ok) setFound({ name, profile: result.profile });
      })
      .catch((error: unknown) => console.log(`Zcash.me lookup failed: ${error}`));
    return () => {
      cancelled = true;
    };
  }, [enabled, name]);
  return enabled && found?.name === name ? found.profile : null;
}

/** The profile of the name a recipient was reached by, and what it says about the address being paid. */
export function useRecipientTrust(
  name: string,
  address: string,
): { profile: ZcashMeProfile; trust: ProfileTrust } | null {
  const { currentWallet } = useContext(ContextApp);
  // Zcash.me holds mainnet addresses only: elsewhere every profile would read as a mismatch.
  const onMainnet =
    (currentWallet?.chain_name ?? ServerChainNameEnum.mainChainName) === ServerChainNameEnum.mainChainName;
  const profile = useZcashMeProfile(onMainnet ? name : "");
  return profile && { profile, trust: profileTrust(profile, address) };
}

type RecipientProfileProps = {
  /** The ZNS name the recipient was reached by. */
  name: string;
  /** The address being paid, which the profile's own is compared with. */
  address: string;
  className?: string;
};

/** Who a ZNS name is on Zcash.me, and whether that profile vouches for the address being paid. */
const RecipientProfile: React.FC<RecipientProfileProps> = ({ name, address, className }) => {
  const { t } = useI18n();
  const found = useRecipientTrust(name, address);
  if (!found) return null;

  const { profile, trust } = found;
  const { tone, icon } = TRUST_LOOK[trust];
  return (
    <Inset className={[styles.profile, className ?? ""].filter(Boolean).join(" ")}>
      <div className={styles.profileHead}>
        <span className={styles.profileName}>{profile.displayName?.trim() || profile.username}</span>
        <Badge tone={tone} icon={icon}>
          {t(`send.profile-${trust}`)}
        </Badge>
      </div>
      <div>zcash.me/{profile.username}</div>
      {profile.links.length > 0 && (
        <div>
          {t("send.profile-links", { links: profile.links.map(({ url }) => url.replace("https://", "")).join(" · ") })}
        </div>
      )}
      {trust === "unverified" && <div>{t("send.profile-unverified-note")}</div>}
      {trust === "mismatch" && <AlertBanner tone="warning">{t("send.profile-mismatch-note")}</AlertBanner>}
    </Inset>
  );
};

export default RecipientProfile;
