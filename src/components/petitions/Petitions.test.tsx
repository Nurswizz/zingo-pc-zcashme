import React from "react";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { render } from "../../test-utils";
import Petitions from "./Petitions";
import {
  AppState,
  ServerChainNameEnum,
  UnifiedAddressClass,
  ValueTransferClass,
  ValueTransferKindEnum,
  ValueTransferStatusEnum,
} from "../appstate";
import { askMemo, signMemo } from "../../utils/petitions";
import { _clearZnsCacheForTests } from "../../utils/zns";

jest.mock("../../electronBridge");

let mockNamesOn = true;
jest.mock("../../utils/useNameProfiles", () => ({ useNameProfiles: () => ({ enabled: mockNamesOn }) }));
const mockNavigate = jest.fn();
jest.mock("react-router-dom", () => ({
  ...jest.requireActual("react-router-dom"),
  useNavigate: () => mockNavigate,
}));
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ipcRenderer } = require("../../electronBridge");

const { sent, received } = ValueTransferKindEnum;
const MINE = "u1mine";
const setSendTo = jest.fn();
let registry: Record<string, string>;
let time = 0;

const vt = (type: ValueTransferKindEnum, memo: string, address?: string) =>
  Object.assign(
    new ValueTransferClass(type, 3, 1, ValueTransferStatusEnum.confirmed, `tx${++time}`, time, 0, address),
    { memos: [memo] },
  );
const open = (valueTransfers: ValueTransferClass[] = [], overrides: Partial<AppState> = {}) =>
  render(<Petitions />, {
    contextOverrides: {
      currentWallet: { id: 1, chain_name: ServerChainNameEnum.mainChainName } as any,
      addressesUnified: [new UnifiedAddressClass(0, 0, MINE, true, false, false)],
      valueTransfers,
      setSendTo,
      ...overrides,
    },
  });
const type = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByRole("textbox", { name: label }), { target: { value } });

beforeEach(() => {
  jest.clearAllMocks();
  mockNamesOn = true;
  _clearZnsCacheForTests();
  registry = { alice: "u1alice", bob: "u1bob" };
  (ipcRenderer.invoke as jest.Mock).mockImplementation(async (_channel: string, name: string) =>
    registry[name] ? { ok: true, address: registry[name] } : { ok: false, reason: "not-found" },
  );
});

describe("Petitions", () => {
  it("Tests that a new petition fills Send with one request for each name", async () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "New petition" }));
    type(/petition text/i, "More bike lanes");
    type(/names/i, "alice.zec, bob");
    fireEvent.click(screen.getByRole("button", { name: "Continue to Send" }));

    await waitFor(() => expect(setSendTo).toHaveBeenCalledTimes(1));
    const targets = setSendTo.mock.calls[0][0];
    expect(targets.map((to: any) => to.address)).toEqual(["u1alice", "u1bob"]);
    expect(targets[0].memoString).toMatch(/^ZNS:petition:ask:alice:[0-9a-f]{8}:u1mine\nMore bike lanes$/);
    expect(targets[0].memoString).not.toBe(targets[1].memoString.replace(":bob:", ":alice:"));
    expect(mockNavigate).toHaveBeenCalledWith("/send");
  });

  it("Tests that a name nobody holds stops the request and is named", async () => {
    open();
    fireEvent.click(screen.getByRole("button", { name: "New petition" }));
    type(/petition text/i, "More bike lanes");
    type(/names/i, "alice, ghost");
    fireEvent.click(screen.getByRole("button", { name: "Continue to Send" }));
    expect(await screen.findByText("Not found: ghost.zec")).toBeInTheDocument();
    expect(setSendTo).not.toHaveBeenCalled();
  });

  it("Tests that signatures are counted only while the name still points to the address that was asked", async () => {
    registry.bob = "u1newowner";
    open([
      vt(sent, askMemo({ name: "alice", code: "0000000a", replyTo: MINE, text: "More bike lanes" }), "u1alice"),
      vt(sent, askMemo({ name: "bob", code: "0000000b", replyTo: MINE, text: "More bike lanes" }), "u1bob"),
      vt(sent, askMemo({ name: "carol", code: "0000000c", replyTo: MINE, text: "More bike lanes" }), "u1carol"),
      vt(received, signMemo("alice", "0000000a")),
      vt(received, signMemo("bob", "0000000b")),
    ]);
    expect(await screen.findByText("1 signed of 3 asked")).toBeInTheDocument();
    expect(screen.getByText("Signed")).toBeInTheDocument();
    expect(screen.getByText("Name moved, not counted")).toBeInTheDocument();
    expect(screen.getByText("Waiting")).toBeInTheDocument();
  });

  it("Tests that a request to this wallet is signed by sending its code back", async () => {
    registry.alice = MINE;
    open([vt(received, askMemo({ name: "alice", code: "0000000a", replyTo: "u1organiser", text: "More bike lanes" }))]);
    expect(screen.getByText("More bike lanes")).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Sign as alice.zec" }));
    expect(setSendTo.mock.calls[0][0]).toMatchObject({
      address: "u1organiser",
      memoString: "ZNS:petition:sign:alice:0000000a",
    });
    expect(mockNavigate).toHaveBeenCalledWith("/send");
  });

  it("Tests that with names off a name someone else sent is not looked up until the user asks", async () => {
    mockNamesOn = false;
    registry.alice = MINE;
    open([vt(received, askMemo({ name: "alice", code: "0000000a", replyTo: "u1organiser", text: "More bike lanes" }))]);
    expect(screen.getByText("More bike lanes")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Sign as/ })).not.toBeInTheDocument();
    expect(ipcRenderer.invoke).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Check alice.zec" }));
    expect(await screen.findByRole("button", { name: "Sign as alice.zec" })).toBeInTheDocument();
    expect(ipcRenderer.invoke).toHaveBeenCalledTimes(1);
  });

  it("Tests that with names off signatures are not counted until the user has their names checked", async () => {
    mockNamesOn = false;
    open([
      vt(sent, askMemo({ name: "alice", code: "0000000a", replyTo: MINE, text: "More bike lanes" }), "u1alice"),
      vt(received, signMemo("alice", "0000000a")),
    ]);
    expect(screen.getByText("Signed, name not checked")).toBeInTheDocument();
    expect(screen.getByText("0 signed of 1 asked")).toBeInTheDocument();
    expect(ipcRenderer.invoke).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Check the names" }));
    expect(await screen.findByText("1 signed of 1 asked")).toBeInTheDocument();
  });

  it("Tests that a name that does not point to this wallet cannot sign", async () => {
    open([vt(received, askMemo({ name: "alice", code: "0000000a", replyTo: "u1organiser", text: "More bike lanes" }))]);
    expect(await screen.findByText("alice.zec does not point to this wallet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Sign as/ })).not.toBeInTheDocument();
  });

  it("Tests that a view-only wallet counts signatures and offers nothing to send", async () => {
    open(
      [
        vt(sent, askMemo({ name: "alice", code: "0000000a", replyTo: MINE, text: "More bike lanes" }), "u1alice"),
        vt(received, signMemo("alice", "0000000a")),
      ],
      { readOnly: true },
    );
    expect(await screen.findByText("1 signed of 1 asked")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /petition|names/i })).not.toBeInTheDocument();
  });
});
