import React, { useContext, useState } from "react";
import { useNavigate } from "react-router-dom";

import styles from "./Petitions.module.css";
import routes from "../../constants/routes.json";
import { ContextApp } from "../../context/ContextAppState";
import { useI18n } from "../../i18n/i18n";
import { askMemo, MAX_NAMES, maxTextBytes, namesIn, newCode, textBytes } from "../../utils/petitions";
import { ZcashURITarget } from "../../utils/uris";
import { resolveZnsAlias } from "../../utils/zns";
import Button from "../ui/Button";
import { Card } from "../ui/Card";
import TextField, { TextArea } from "../ui/TextField";

type PetitionFormProps = {
  /** The address signatures come back to. */
  replyTo: string;
  /** The text of a petition that asks more names; a new one is typed. */
  text?: string;
  onClose: () => void;
};

/** Asks names to sign: fills Send with one shielded memo for each. */
const PetitionForm: React.FC<PetitionFormProps> = ({ replyTo, text: givenText, onClose }) => {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { currentWallet, setSendTo } = useContext(ContextApp);
  const [typedText, setTypedText] = useState<string>("");
  const [list, setList] = useState<string>("");
  const [asking, setAsking] = useState<boolean>(false);
  const [problem, setProblem] = useState<string>("");

  const text = givenText ?? typedText.trim();
  const max = maxTextBytes(replyTo);
  const tooLong = textBytes(text) > max;
  const { names, invalid } = namesIn(list);
  const listProblem =
    invalid.length > 0
      ? t("petitions.invalid", { names: invalid.join(", ") })
      : names.length > MAX_NAMES
        ? t("petitions.too-many", { max: MAX_NAMES })
        : problem;

  const ask = async () => {
    const chain = currentWallet?.chain_name;
    if (!chain) return;
    setAsking(true);
    const found = await Promise.all(
      names.map(async (name) => ({ name, result: await resolveZnsAlias(name, chain, { fresh: true }) })),
    ).catch(() => null);
    setAsking(false);

    const missing = (found ?? []).filter(({ result }) => !result.ok && result.reason === "not-found");
    if (missing.length > 0) {
      setProblem(t("petitions.not-found", { names: missing.map(({ name }) => `${name}.zec`).join(", ") }));
      return;
    }
    const targets = (found ?? []).flatMap(({ name, result }) =>
      result.ok
        ? [new ZcashURITarget(result.address, undefined, askMemo({ name, code: newCode(), replyTo, text }))]
        : [],
    );
    if (targets.length < names.length) {
      setProblem(t("receive.claim-failed"));
      return;
    }
    setSendTo(targets);
    navigate(routes.SEND);
  };

  return (
    <Card className={styles.item}>
      {givenText === undefined ? (
        <TextArea
          autoFocus
          label={t("petitions.text")}
          labelAside={`${textBytes(text)}/${max}`}
          rows={3}
          value={typedText}
          tone={tooLong ? "invalid" : "neutral"}
          help={tooLong ? t("petitions.too-long") : undefined}
          onChange={(e) => setTypedText(e.target.value)}
        />
      ) : (
        <div className={styles.text}>{givenText}</div>
      )}
      <TextField
        label={t("petitions.names")}
        placeholder="alice.zec, bob.zec"
        autoComplete="off"
        spellCheck={false}
        value={list}
        tone={listProblem ? "invalid" : "neutral"}
        help={listProblem || t("petitions.names-help", { max: MAX_NAMES })}
        onChange={(e) => {
          setList(e.target.value);
          setProblem("");
        }}
      />
      <div className={styles.actions}>
        <Button variant="quiet" onClick={onClose}>
          {t("cancel")}
        </Button>
        <Button
          variant="primary"
          disabled={!text || tooLong || names.length === 0 || !!listProblem || asking}
          onClick={ask}
        >
          {t("petitions.continue")}
        </Button>
      </div>
    </Card>
  );
};

export default PetitionForm;
