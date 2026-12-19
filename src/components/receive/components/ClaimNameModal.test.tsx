import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { render } from "../../../test-utils";
import ClaimNameModal from "./ClaimNameModal";
import { AppState, ServerChainNameEnum } from "../../appstate";
import { _clearZnsCacheForTests } from "../../../utils/zns";
import { TREASURY } from "../../../utils/znsClaim";

jest.mock("../../../electronBridge");

const mockNavigate = jest.fn();
jest.mock("react-router-dom", () => ({
  ...jest.requireActual("react-router-dom"),
  useNavigate: () => mockNavigate,
}));

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ipcRenderer, native } = require("../../../electronBridge");

const test = ServerChainNameEnum.testChainName;
const UA = "utest1mine";
const setSendTo = jest.fn();
const closeModal = jest.fn();
let names: Record<string, string>;

const open = (overrides: Partial<AppState> = {}) =>
  render(<ClaimNameModal address={UA} currencyName="TAZ" closeModal={closeModal} />, {
    contextOverrides: { currentWallet: { id: 1, chain_name: test } as any, zecPrice: 600, setSendTo, ...overrides },
  });
const typeName = (value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: "Name" }), { target: { value } });
const next = () => screen.getByRole("button", { name: "Continue to payment" });

beforeEach(() => {
  jest.clearAllMocks();
  _clearZnsCacheForTests();
  names = { alice: "utest1alice" };
  (ipcRenderer.invoke as jest.Mock).mockImplementation(async (channel: string, name: string) => {
    if (channel === "zns:treasury") return { ok: true, address: TREASURY[test] };
    if (channel !== "zns:resolve") return undefined;
    return names[name] ? { ok: true, address: names[name] } : { ok: false, reason: "not-found" };
  });
});

describe("ClaimNameModal", () => {
  it("Tests that a free name fills the Send screen with the mint's address, price and memo", async () => {
    open();
    expect(next()).toBeDisabled();
    typeName("CampusCafe1");
    expect(await screen.findByText("campuscafe1.zec is free", {}, { timeout: 2000 })).toBeInTheDocument();
    expect(screen.getByText(/\$18/)).toBeInTheDocument();
    expect(screen.getByText(/0\.0306 TAZ/)).toBeInTheDocument();

    fireEvent.click(next());
    await waitFor(() => expect(setSendTo).toHaveBeenCalledTimes(1));
    expect(setSendTo.mock.calls[0][0]).toMatchObject({
      address: TREASURY[test],
      amount: 0.0306,
      memoString: `ZNS:claim:1y:campuscafe1:${UA}`,
    });
    expect(mockNavigate).toHaveBeenCalledWith("/send");
    expect(closeModal).toHaveBeenCalled();
  });

  it("Tests that the term changes the price and the memo", async () => {
    open();
    typeName("campuscafe1");
    await screen.findByText("campuscafe1.zec is free", {}, { timeout: 2000 });
    fireEvent.click(screen.getByRole("button", { name: "Forever" }));
    expect(screen.getByText(/\$72/)).toBeInTheDocument();
    fireEvent.click(next());
    await waitFor(() => expect(setSendTo).toHaveBeenCalled());
    expect(setSendTo.mock.calls[0][0].memoString).toBe(`ZNS:claim:forever:campuscafe1:${UA}`);
  });

  it("Tests that a taken name cannot be paid for", async () => {
    open();
    typeName("alice");
    expect(await screen.findByText("alice.zec is already taken", {}, { timeout: 2000 })).toBeInTheDocument();
    expect(next()).toBeDisabled();
  });

  it("Tests that a name taken a moment ago is caught before Send", async () => {
    open();
    typeName("campuscafe1");
    await screen.findByText("campuscafe1.zec is free", {}, { timeout: 2000 });
    names.campuscafe1 = "utest1faster";
    fireEvent.click(next());
    expect(await screen.findByText("campuscafe1.zec is already taken")).toBeInTheDocument();
    expect(setSendTo).not.toHaveBeenCalled();
  });

  it("Tests that a name the protocol forbids is not looked up", async () => {
    open();
    typeName("my-cafe");
    expect(screen.getByText("Use letters a–z and digits only, up to 62.")).toBeInTheDocument();
    expect(ipcRenderer.invoke).not.toHaveBeenCalled();
  });

  it("Tests that without the wallet's price it is asked for, and without any there is no payment", async () => {
    (native.zec_price_over_mixnet as jest.Mock).mockResolvedValue(JSON.stringify({ current_price: 900 }));
    const view = open({ zecPrice: 0 });
    typeName("campuscafe1");
    expect(await screen.findByText(/0\.0204 TAZ/, {}, { timeout: 2000 })).toBeInTheDocument();
    view.unmount();

    (native.zec_price_over_mixnet as jest.Mock).mockRejectedValue(new Error("mixnet off"));
    open({ zecPrice: 0 });
    typeName("campuscafe1");
    expect(await screen.findByText(/No ZEC price right now/, {}, { timeout: 2000 })).toBeInTheDocument();
    expect(next()).toBeDisabled();
  });
});
