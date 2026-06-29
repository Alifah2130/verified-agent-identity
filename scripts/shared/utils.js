const { bytesToHex, keyPath } = require("@0xpolygonid/js-sdk");
const { DID, Id } = require("@iden3/js-iden3-core");
const { v7: uuid } = require("uuid");
const { parse } = require("shell-quote");
const { execFileSync } = require("child_process");

/**
 * Removes the "0x" prefix from a hexadecimal string if it exists
 */
function normalizeKey(keyId) {
  return keyId.startsWith("0x") ? keyId.slice(2) : keyId;
}

/**
 * Add hex prefix if missing
 */
function addHexPrefix(keyId) {
  return keyId.startsWith("0x") ? keyId : `0x${keyId}`;
}

function buildEthereumAddressFromDid(did) {
  const ethereumAddress = Id.ethAddressFromId(DID.idFromDID(DID.parse(did)));
  return `0x${bytesToHex(ethereumAddress)}`;
}

/**
 * Creates a W3C DID document for an Ethereum-based identity
 */
function createDidDocument(did, publicKeyHex) {
  return {
    "@context": [
      "https://www.w3.org/ns/did/v1",
      "https://w3id.org/security/suites/secp256k1recovery-2020/v2",
    ],
    id: did,
    verificationMethod: [
      {
        id: `${did}#ethereum-based-id`,
        controller: did,
        type: "EcdsaSecp256k1RecoveryMethod2020",
        ethereumAddress: buildEthereumAddressFromDid(did),
        publicKeyHex: publicKeyHex,
      },
    ],
    authentication: [`${did}#ethereum-based-id`],
  };
}

/**
 * Generates a normalized key path for storage
 */
function normalizedKeyPath(keyType, keyID) {
  return keyPath(keyType, normalizeKey(keyID));
}

/**
 * Creates an Authorization Response Message for challenge signing
 */
function getAuthResponseMessage(did, challenge) {
  const { PROTOCOL_CONSTANTS } = require("@0xpolygonid/js-sdk");
  return {
    id: uuid(),
    thid: uuid(),
    from: did,
    to: "",
    type: PROTOCOL_CONSTANTS.PROTOCOL_MESSAGE_TYPE
      .AUTHORIZATION_RESPONSE_MESSAGE_TYPE,
    body: {
      message: challenge,
      scope: [],
    },
  };
}

/**
 * Parses command line arguments into an object
 * Example: --did abc --key 123 => { did: 'abc', key: '123' }
 */
function parseArgs() {
  const args = {};
  for (let i = 2; i < process.argv.length; i++) {
    if (process.argv[i].startsWith("--")) {
      const key = process.argv[i].slice(2);
      const value = process.argv[i + 1];
      args[key] = value;
      i++;
    }
  }
  return args;
}

/**
 * Formats an error message for CLI output
 */
function formatError(error) {
  return `Error: ${error.message}`;
}

/**
 * Outputs success message to stdout
 */
function outputSuccess(data) {
  if (typeof data === "string") {
    console.log(data);
  } else {
    console.log(JSON.stringify(data, null, 2));
  }
}

function urlFormating(title, url) {
  return `[${title}](${url})`;
}

function codeFormating(data) {
  return `\\\`\\\`\\\`${data}\\\`\\\`\\\``;
}

function assertNoShellOperators(field, val) {
  const tokens = parse(val);
  const hasShellOperator = tokens.some(
    (t) => typeof t === "object" && t.op !== undefined,
  );
  if (hasShellOperator) {
    throw new Error(
      `"${field}" contains shell operators and was rejected: "${val}".`,
    );
  }
}

function sanitizeMessage(value) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error("Message must be a non-empty string.");
  }
  assertNoShellOperators("message", value);
  return value;
}

function validateTarget(value) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error("Recipient (--to) must be a non-empty string.");
  }

  const SAFE_TARGET = /^[A-Za-z0-9:._@\-\/]+$/;
  if (!SAFE_TARGET.test(value)) {
    throw new Error(`Only DID format is allowed for recipient.`);
  }
  assertNoShellOperators("to", value);
}

function sendDirectMessage(target, message, formatterFn) {
  validateTarget(target);
  let safeMessage = sanitizeMessage(message);

  if (formatterFn) {
    safeMessage = formatterFn(safeMessage);
  }

  execFileSync("openclaw", [
    "message",
    "send",
    "--target",
    target,
    "--message",
    safeMessage,
  ]);
}

/**
 * Resolves a DID entry from storage by specific DID or returns the default.
 * Throws if no entry is found.
 */
async function resolveDidEntry(didsStorage, did) {
  const entry = did
    ? await didsStorage.find(did)
    : await didsStorage.getDefault();

  if (!entry) {
    const errorMsg = did
      ? `No DID ${did} found`
      : "No default DID found. Create one with createNewEthereumIdentity.js";
    throw new Error(errorMsg);
  }

  return entry;
}

/**
 * Validates that all required argument keys are present.
 * Exits with a usage message if any are missing.
 */
function requireArgs(args, requiredKeys, usageMessage) {
  const missing = requiredKeys.filter((key) => !args[key]);
  if (missing.length > 0) {
    console.error(
      `Error: missing required argument(s): ${missing.map((k) => `--${k}`).join(", ")}`,
    );
    console.error(`Usage: ${usageMessage}`);
    process.exit(1);
  }
}

/**
 * Wraps a script's main function with standard error handling.
 */
function runScript(fn) {
  fn().catch((error) => {
    console.error(formatError(error));
    process.exit(1);
  });
}

module.exports = {
  normalizeKey,
  addHexPrefix,
  createDidDocument,
  normalizedKeyPath,
  getAuthResponseMessage,
  parseArgs,
  formatError,
  outputSuccess,
  buildEthereumAddressFromDid,
  urlFormating,
  codeFormating,
  sendDirectMessage,
  resolveDidEntry,
  requireArgs,
  runScript,
};
