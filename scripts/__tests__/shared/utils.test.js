jest.mock("child_process", () => ({
  execFileSync: jest.fn(),
}));

jest.mock("@0xpolygonid/js-sdk", () => ({
  bytesToHex: jest.fn((bytes) =>
    Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join(""),
  ),
  keyPath: jest.fn((type, id) => `${type}/${id}`),
  PROTOCOL_CONSTANTS: {
    PROTOCOL_MESSAGE_TYPE: {
      AUTHORIZATION_RESPONSE_MESSAGE_TYPE:
        "https://iden3-communication.io/authorization/1.0/response",
    },
  },
}));

jest.mock("@iden3/js-iden3-core", () => ({
  DID: {
    parse: jest.fn().mockReturnValue("parsed-did"),
    idFromDID: jest.fn().mockReturnValue("id-from-did"),
  },
  Id: {
    ethAddressFromId: jest.fn().mockReturnValue(new Uint8Array(20)),
  },
}));

const { execFileSync } = require("child_process");
const {
  normalizeKey,
  addHexPrefix,
  createDidDocument,
  normalizedKeyPath,
  getAuthResponseMessage,
  parseArgs,
  formatError,
  outputSuccess,
  urlFormating,
  codeFormating,
  sendDirectMessage,
  buildEthereumAddressFromDid,
} = require("../../shared/utils");

describe("normalizeKey", () => {
  it("removes 0x prefix when present", () => {
    expect(normalizeKey("0xabc123")).toBe("abc123");
  });

  it("returns key unchanged when no 0x prefix", () => {
    expect(normalizeKey("abc123")).toBe("abc123");
  });

  it("handles empty string after 0x", () => {
    expect(normalizeKey("0x")).toBe("");
  });
});

describe("addHexPrefix", () => {
  it("adds 0x prefix when missing", () => {
    expect(addHexPrefix("abc123")).toBe("0xabc123");
  });

  it("does not double-add 0x prefix", () => {
    expect(addHexPrefix("0xabc123")).toBe("0xabc123");
  });
});

describe("parseArgs", () => {
  const originalArgv = process.argv;

  afterEach(() => {
    process.argv = originalArgv;
  });

  it("parses --key value pairs", () => {
    process.argv = ["node", "script.js", "--did", "abc", "--key", "123"];
    expect(parseArgs()).toEqual({ did: "abc", key: "123" });
  });

  it("returns empty object when no args", () => {
    process.argv = ["node", "script.js"];
    expect(parseArgs()).toEqual({});
  });

  it("handles single argument pair", () => {
    process.argv = ["node", "script.js", "--to", "someone"];
    expect(parseArgs()).toEqual({ to: "someone" });
  });

  it("ignores positional args without -- prefix", () => {
    process.argv = ["node", "script.js", "positional", "--key", "val"];
    expect(parseArgs()).toEqual({ key: "val" });
  });
});

describe("formatError", () => {
  it("formats error with message", () => {
    const error = new Error("something went wrong");
    expect(formatError(error)).toBe("Error: something went wrong");
  });
});

describe("outputSuccess", () => {
  let consoleSpy;

  beforeEach(() => {
    consoleSpy = jest.spyOn(console, "log").mockImplementation();
  });

  afterEach(() => {
    consoleSpy.mockRestore();
  });

  it("outputs string directly", () => {
    outputSuccess("hello");
    expect(consoleSpy).toHaveBeenCalledWith("hello");
  });

  it("outputs object as formatted JSON", () => {
    outputSuccess({ success: true });
    expect(consoleSpy).toHaveBeenCalledWith(
      JSON.stringify({ success: true }, null, 2),
    );
  });

  it("outputs array as formatted JSON", () => {
    outputSuccess([1, 2, 3]);
    expect(consoleSpy).toHaveBeenCalledWith(
      JSON.stringify([1, 2, 3], null, 2),
    );
  });
});

describe("urlFormating", () => {
  it("formats as markdown link", () => {
    expect(urlFormating("click here", "https://example.com")).toBe(
      "[click here](https://example.com)",
    );
  });
});

describe("codeFormating", () => {
  it("wraps data in escaped backticks", () => {
    const result = codeFormating("code");
    expect(result).toBe("\\`\\`\\`code\\`\\`\\`");
  });
});

describe("buildEthereumAddressFromDid", () => {
  it("returns a hex address starting with 0x", () => {
    const result = buildEthereumAddressFromDid("did:iden3:test:123");
    expect(result).toMatch(/^0x[0-9a-f]+$/);
  });
});

describe("createDidDocument", () => {
  it("creates a valid W3C DID document structure", () => {
    const doc = createDidDocument("did:iden3:test:123", "0x04abc");
    expect(doc["@context"]).toEqual([
      "https://www.w3.org/ns/did/v1",
      "https://w3id.org/security/suites/secp256k1recovery-2020/v2",
    ]);
    expect(doc.id).toBe("did:iden3:test:123");
    expect(doc.verificationMethod).toHaveLength(1);
    expect(doc.verificationMethod[0].id).toBe(
      "did:iden3:test:123#ethereum-based-id",
    );
    expect(doc.verificationMethod[0].controller).toBe("did:iden3:test:123");
    expect(doc.verificationMethod[0].type).toBe(
      "EcdsaSecp256k1RecoveryMethod2020",
    );
    expect(doc.verificationMethod[0].publicKeyHex).toBe("0x04abc");
    expect(doc.authentication).toEqual([
      "did:iden3:test:123#ethereum-based-id",
    ]);
  });
});

describe("normalizedKeyPath", () => {
  it("normalizes key and returns path", () => {
    const result = normalizedKeyPath("secp256k1", "0xabc123");
    expect(result).toBe("secp256k1/abc123");
  });
});

describe("getAuthResponseMessage", () => {
  it("creates auth response message with correct structure", () => {
    const msg = getAuthResponseMessage("did:iden3:test:123", "challenge-data");
    expect(msg).toHaveProperty("id");
    expect(msg).toHaveProperty("thid");
    expect(msg.from).toBe("did:iden3:test:123");
    expect(msg.to).toBe("");
    expect(msg.body.message).toBe("challenge-data");
    expect(msg.body.scope).toEqual([]);
    expect(msg.type).toBe(
      "https://iden3-communication.io/authorization/1.0/response",
    );
  });

  it("generates unique ids for each call", () => {
    const msg1 = getAuthResponseMessage("did:test", "c1");
    const msg2 = getAuthResponseMessage("did:test", "c2");
    expect(msg1.id).not.toBe(msg2.id);
    expect(msg1.thid).not.toBe(msg2.thid);
  });
});

describe("sendDirectMessage", () => {
  beforeEach(() => {
    execFileSync.mockReset();
  });

  it("throws on shell operators in target", () => {
    expect(() => sendDirectMessage("user;rm", "hello")).toThrow();
  });

  it("throws on empty target", () => {
    expect(() => sendDirectMessage("", "hello")).toThrow(
      "Recipient (--to) must be a non-empty string",
    );
  });

  it("throws on target with invalid characters", () => {
    expect(() => sendDirectMessage("user name spaces", "hello")).toThrow(
      "Only DID format is allowed",
    );
  });

  it("throws on empty message", () => {
    expect(() => sendDirectMessage("did:iden3:test", "")).toThrow(
      "Message must be a non-empty string",
    );
  });

  it("throws on non-string message", () => {
    expect(() => sendDirectMessage("did:iden3:test", 123)).toThrow(
      "Message must be a non-empty string",
    );
  });

  it("throws on whitespace-only message", () => {
    expect(() => sendDirectMessage("did:iden3:test", "   ")).toThrow(
      "Message must be a non-empty string",
    );
  });

  it("throws on message with pipe operator", () => {
    expect(() =>
      sendDirectMessage("did:iden3:test", "hello | cat"),
    ).toThrow("shell operators");
  });

  it("calls execFileSync with valid inputs", () => {
    execFileSync.mockReturnValue(undefined);
    sendDirectMessage("did:iden3:test", "hello-world");
    expect(execFileSync).toHaveBeenCalledWith("openclaw", [
      "message",
      "send",
      "--target",
      "did:iden3:test",
      "--message",
      "hello-world",
    ]);
  });

  it("applies formatter function to message", () => {
    execFileSync.mockReturnValue(undefined);
    const formatter = (msg) => `[fmt] ${msg}`;
    sendDirectMessage("did:iden3:test", "hello-world", formatter);
    expect(execFileSync).toHaveBeenCalledWith("openclaw", [
      "message",
      "send",
      "--target",
      "did:iden3:test",
      "--message",
      "[fmt] hello-world",
    ]);
  });

  it("accepts DID-like target with colons, dots, and slashes", () => {
    execFileSync.mockReturnValue(undefined);
    sendDirectMessage("did:iden3:billions:main:2VmAk7fG", "test-message");
    expect(execFileSync).toHaveBeenCalledWith("openclaw", [
      "message",
      "send",
      "--target",
      "did:iden3:billions:main:2VmAk7fG",
      "--message",
      "test-message",
    ]);
  });
});
