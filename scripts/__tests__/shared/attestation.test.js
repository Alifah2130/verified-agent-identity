jest.mock("@iden3/js-iden3-core", () => {
  // Simulate extractIdFromDid: returns a mock bigint from DID string
  const mockIdFromDID = jest.fn().mockReturnValue({
    bigInt: () => 123456789n,
  });
  return {
    DID: {
      parse: jest.fn().mockReturnValue("parsed-did"),
      idFromDID: mockIdFromDID,
    },
  };
});

const {
  buildEncodedAttestation,
  computeAttestationHash,
  buildJsonAttestation,
} = require("../../shared/attestation");

const VALID_DID =
  "did:iden3:billions:main:2VwqkgA2dNEwsnmojaay7C5jJEb8ZygecqCSU3xVfm";
const VALID_ETH_ADDRESS = "0x1234567890abcdef1234567890abcdef12345678";

describe("buildJsonAttestation", () => {
  let result;

  beforeAll(() => {
    result = buildJsonAttestation({
      recipientDid: VALID_DID,
      recipientEthAddress: VALID_ETH_ADDRESS,
    });
  });

  it("includes schemaId", () => {
    expect(result.schemaId).toBe(
      "0xca354bee6dc5eded165461d15ccb13aceb6f77ebbb1fd3fe45aca686097f2911",
    );
  });

  it("includes attester with empty defaults", () => {
    expect(result.attester.did).toBe("");
    expect(result.attester.iden3Id).toBe("0");
    expect(result.attester.ethereumAddress).toBe(
      "0x0000000000000000000000000000000000000000",
    );
  });

  it("includes recipient with provided values", () => {
    expect(result.recipient.did).toBe(VALID_DID);
    expect(result.recipient.ethereumAddress).toBe(VALID_ETH_ADDRESS);
  });

  it("sets recipient iden3Id from DID", () => {
    expect(typeof result.recipient.iden3Id).toBe("string");
    expect(result.recipient.iden3Id).toBe("123456789");
  });

  it("has correct metadata fields", () => {
    expect(result.expirationTime).toBe("0");
    expect(result.revocable).toBe(false);
    expect(result.refId).toBe(
      "0x0000000000000000000000000000000000000000000000000000000000000000",
    );
    expect(result.data).toBe("0x");
  });
});

describe("buildEncodedAttestation", () => {
  it("returns a hex-encoded ABI string", () => {
    const encoded = buildEncodedAttestation({
      recipientDid: VALID_DID,
      recipientEthAddress: VALID_ETH_ADDRESS,
    });
    expect(typeof encoded).toBe("string");
    expect(encoded.startsWith("0x")).toBe(true);
    expect(encoded.length).toBeGreaterThan(10);
  });

  it("produces deterministic output for same input", () => {
    const req = {
      recipientDid: VALID_DID,
      recipientEthAddress: VALID_ETH_ADDRESS,
    };
    const a = buildEncodedAttestation(req);
    const b = buildEncodedAttestation(req);
    expect(a).toBe(b);
  });
});

describe("computeAttestationHash", () => {
  it("returns a numeric string", () => {
    const hash = computeAttestationHash({
      recipientDid: VALID_DID,
      recipientEthAddress: VALID_ETH_ADDRESS,
    });
    expect(typeof hash).toBe("string");
    expect(() => BigInt(hash)).not.toThrow();
  });

  it("produces deterministic output for same input", () => {
    const req = {
      recipientDid: VALID_DID,
      recipientEthAddress: VALID_ETH_ADDRESS,
    };
    const a = computeAttestationHash(req);
    const b = computeAttestationHash(req);
    expect(a).toBe(b);
  });

  it("masks the top nibble (result fits within 252 bits)", () => {
    const hash = computeAttestationHash({
      recipientDid: VALID_DID,
      recipientEthAddress: VALID_ETH_ADDRESS,
    });
    const val = BigInt(hash);
    const mask = BigInt(
      "0x0FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF",
    );
    expect(val).toBeLessThanOrEqual(mask);
  });
});
