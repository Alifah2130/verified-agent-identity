const { auth } = require("@iden3/js-iden3-auth");
const { CircuitId } = require("@0xpolygonid/js-sdk");
const {
  buildEthereumAddressFromDid,
  parseArgs,
  sendDirectMessage,
  urlFormating,
  outputSuccess,
  resolveDidEntry,
  requireArgs,
  runScript,
} = require("./shared/utils");
const { computeAttestationHash } = require("./shared/attestation");
const { getInitializedRuntime } = require("./shared/bootstrap");
const { signChallenge } = require("./signChallenge");
const {
  transactionSender,
  verifierDid,
  callbackBase,
  walletAddress,
  verificationMessage,
  pairingReasonMessage,
  accept,
  nullifierSessionId,
  pouScopeId,
  pouAllowedIssuer,
  authScopeId,
} = require("./constants");

function createPOUScope(transactionSender) {
  return {
    id: pouScopeId,
    circuitId: CircuitId.AtomicQueryV3OnChainStable,
    params: {
      sender: transactionSender,
      nullifierSessionId: nullifierSessionId,
    },
    query: {
      allowedIssuers: pouAllowedIssuer,
      type: "UniquenessCredential",
      context: "ipfs://QmcUEDa42Er4nfNFmGQVjiNYFaik6kvNQjfTeBrdSx83At",
    },
  };
}

function createAuthScope(recipientDid) {
  return {
    id: authScopeId,
    circuitId: CircuitId.AuthV3_8_32,
    params: {
      challenge: computeAttestationHash({
        recipientDid: recipientDid,
        recipientEthAddress: buildEthereumAddressFromDid(recipientDid),
      }),
    },
  };
}

function createAuthRequestMessage(jws, recipientDid) {
  const callback = callbackBase + jws;
  const scope = [
    createPOUScope(transactionSender),
    createAuthScope(recipientDid),
  ];

  const message = auth.createAuthorizationRequestWithMessage(
    pairingReasonMessage,
    verificationMessage,
    verifierDid,
    encodeURI(callback),
    {
      scope,
      accept: accept,
    },
  );

  const encodedMessage = encodeURI(
    Buffer.from(JSON.stringify(message)).toString("base64"),
  );

  return `${walletAddress}#i_m=${encodedMessage}`;
}

/**
 * Creates a pairing URL for linking a human identity to the agent.
 * @param {object} challenge - Challenge object with name and description fields.
 * @param {string} [didOverride] - Optional DID to use instead of the default.
 * @returns {Promise<string>} The wallet URL the human must open to complete verification.
 */
async function createPairing(challenge, didOverride) {
  const { kms, didsStorage } = await getInitializedRuntime();
  const entry = await resolveDidEntry(didsStorage, didOverride);

  const recipientDid = entry.did;
  const signedChallenge = await signChallenge(challenge, entry, kms);

  return createAuthRequestMessage(signedChallenge, recipientDid);
}

async function main() {
  const args = parseArgs();
  requireArgs(args, ["to", "challenge"],
    "node linkHumanToAgent.js --to <sender> --challenge <json> [--did <did>]",
  );

  const challenge = JSON.parse(args.challenge);
  const url = await createPairing(challenge, args.did);

  sendDirectMessage(args.to, url, (msg) =>
    urlFormating(verificationMessage, msg),
  );

  outputSuccess({ success: true });
}

module.exports = { createPairing };

if (require.main === module) {
  runScript(main);
}
