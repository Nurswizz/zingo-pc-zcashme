import React, { useContext, useMemo } from "react";
import { ContextApp } from "../../../context/ContextAppState";
import { useI18n } from "../../../i18n/i18n";
import { similarName } from "../../../utils/lookAlikes";
import { extractZnsName } from "../../../utils/zns";
import { ServerChainNameEnum } from "../../appstate";
import AlertBanner from "../../ui/AlertBanner";
import { knownNames } from "../recipientHistory";

type SimilarNameProps = {
  /** A Zcash Name, as "maria.zec". Empty shows nothing. */
  name: string;
  className?: string;
};

/** Says when a name can be mistaken for one this computer already knows. Asks no server. */
const SimilarName: React.FC<SimilarNameProps> = ({ name, className }) => {
  const { t } = useI18n();
  const { addressBook, valueTransfers, currentWallet } = useContext(ContextApp);
  const chain = currentWallet?.chain_name ?? ServerChainNameEnum.mainChainName;
  const bare = extractZnsName(name);
  const similar = useMemo(() => {
    if (!bare) return undefined;
    const known = knownNames(addressBook, valueTransfers, chain);
    const other = similarName(
      bare,
      known.map((entry) => entry.name),
    );
    return known.find((entry) => entry.name === other);
  }, [bare, addressBook, valueTransfers, chain]);
  if (!similar) return null;

  const names = { name: `${bare}.zec`, known: `${similar.name}.zec` };
  return (
    <AlertBanner
      tone="warning"
      className={className}
      title={t(similar.contact ? "send.similar-contact" : "send.similar-paid", names)}
    >
      {t("send.similar-note", names)}
    </AlertBanner>
  );
};

export default SimilarName;
