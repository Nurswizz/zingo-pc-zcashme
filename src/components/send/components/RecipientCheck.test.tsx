import React from "react";
import { screen } from "@testing-library/react";
import { render } from "../../../test-utils";
import RecipientCheck from "./RecipientCheck";
import {
  AddressBookEntryClass,
  AppState,
  ServerChainNameEnum,
  UnifiedAddressClass,
  ValueTransferClass,
  ValueTransferKindEnum,
  ValueTransferStatusEnum,
} from "../../appstate";

jest.mock("../../../electronBridge");

const main = ServerChainNameEnum.mainChainName;
const KNOWN = "u1abcdMIDDLEONEwxyz";
const FAKE = "u1abcdMIDDLETWOwxyz";
const paid = (address: string, time: number) =>
  new ValueTransferClass(
    ValueTransferKindEnum.sent,
    10,
    1,
    ValueTransferStatusEnum.confirmed,
    `tx${time}`,
    time,
    1,
    address,
  );
const check = (address: string, contextOverrides: Partial<AppState>) =>
  render(<RecipientCheck address={address} />, { contextOverrides });

describe("RecipientCheck", () => {
  it("Tests that an address never paid says so", () => {
    check(KNOWN, {});
    expect(screen.getByText("No earlier payments to this address")).toBeInTheDocument();
  });

  it("Tests that earlier payments are counted", () => {
    const time = new Date(2026, 11, 8, 12).getTime() / 1000;
    check(KNOWN, { valueTransfers: [paid(KNOWN, time), paid(KNOWN, time - 999_999)] });
    expect(screen.getByText(/Paid 2 times before, last Dec 8, 2026/)).toBeInTheDocument();
  });

  describe("since when", () => {
    const time = new Date(2026, 11, 8, 12).getTime() / 1000;
    const transfers = [paid(KNOWN, time), paid(KNOWN, time - 5 * 86_400)];
    const scanned = (percent: number) =>
      ({
        percentage_total_outputs_scanned: percent,
        percentage_total_blocks_scanned: percent,
      }) as AppState["syncingStatus"];

    it("Tests that a wallet with everything scanned says when the first payment was", () => {
      check(KNOWN, { valueTransfers: transfers, syncingStatus: scanned(100) });
      expect(screen.getByText(/Paid 2 times before, first on Dec 3, 2026, last Dec 8, 2026/)).toBeInTheDocument();
    });

    it("Tests that a wallet still scanning names no first payment, as there may be an earlier one", () => {
      check(KNOWN, { valueTransfers: transfers, syncingStatus: scanned(99.5) });
      expect(screen.getByText(/Paid 2 times before, last Dec 8, 2026/)).toBeInTheDocument();
    });
  });

  describe("a name paid before at another address", () => {
    const contact = new AddressBookEntryClass("Maria", "u1old", main, "ZEC", "maria.zec");
    const checkNamed = (name: string, address: string, contextOverrides: Partial<AppState>) =>
      render(<RecipientCheck address={address} name={name} />, { contextOverrides });
    const warning = "You paid maria.zec before at another address";

    it("Tests that it is said, with the address paid then", () => {
      checkNamed("maria.zec", "u1new", { addressBook: [contact], valueTransfers: [paid("u1old", 1000)] });
      expect(screen.getByText(warning)).toBeInTheDocument();
      expect(screen.getByText("u1old")).toBeInTheDocument();
    });

    it("Tests that it is not said for a contact never paid, the same address, or another name", () => {
      const transfers = [paid("u1old", 1000)];
      for (const [name, address, valueTransfers] of [
        ["maria.zec", "u1new", []],
        ["maria.zec", "u1old", transfers],
        ["alice.zec", "u1new", transfers],
      ] as const) {
        checkNamed(name, address, { addressBook: [contact], valueTransfers: [...valueTransfers] });
      }
      expect(screen.queryByText(/before at another address/)).not.toBeInTheDocument();
    });

    it("Tests that it is not said again once the new address was paid", () => {
      const valueTransfers = [paid("u1old", 1000), paid("u1new", 2000)];
      checkNamed("maria.zec", "u1new", { addressBook: [contact], valueTransfers });
      expect(screen.queryByText(warning)).not.toBeInTheDocument();
    });
  });

  it("Tests that a lookalike of a contact is named, with the contact's whole address", () => {
    check(FAKE, { addressBook: [new AddressBookEntryClass("Aidar", KNOWN, main, "ZEC")] });
    expect(screen.getByText("Looks like Aidar, but this is a different address")).toBeInTheDocument();
    expect(screen.getByText(KNOWN)).toBeInTheDocument();
  });

  it("Tests that a lookalike of an address paid before is pointed out", () => {
    check(FAKE, { valueTransfers: [paid(KNOWN, 1000)] });
    expect(screen.getByText("Looks like an address you paid before, but this is a different one")).toBeInTheDocument();
  });

  it("Tests that a saved contact is not called a lookalike of another one", () => {
    check(FAKE, {
      addressBook: [
        new AddressBookEntryClass("Aidar", KNOWN, main, "ZEC"),
        new AddressBookEntryClass("Dana", FAKE, main, "ZEC"),
      ],
    });
    expect(screen.queryByText(/Looks like/)).not.toBeInTheDocument();
  });

  it("Tests that an address confirmed with a code says when, and another address of the contact does not", () => {
    const confirmedAt = new Date(2026, 11, 8, 12).getTime() / 1000;
    const aidar = new AddressBookEntryClass("Aidar", KNOWN, main, "ZEC", undefined, {
      address: KNOWN,
      txid: "tx",
      wrong: 0,
      confirmedAt,
    });
    const { unmount } = check(KNOWN, { addressBook: [aidar] });
    expect(screen.getByText(/You confirmed this address with a code on Dec 8, 2026/)).toBeInTheDocument();
    unmount();
    check("u1other", { addressBook: [aidar, Object.assign({}, aidar, { label: "Edited", address: "u1other" })] });
    expect(screen.queryByText(/You confirmed this address/)).not.toBeInTheDocument();
  });

  it("Tests that the wallet's own address says nothing", () => {
    const own = Object.assign(Object.create(UnifiedAddressClass.prototype), { encoded_address: KNOWN });
    check(KNOWN, { addressesUnified: [own] });
    expect(screen.queryByText(/payments|paid/i)).not.toBeInTheDocument();
  });
});
