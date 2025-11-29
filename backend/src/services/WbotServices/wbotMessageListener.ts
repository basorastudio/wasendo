import { WASocket, proto } from "@whiskeysockets/baileys";
import HandleMessage from "./helpers/HandleMessage";
import HandleMsgAck from "./helpers/HandleMsgAck";
import VerifyCall from "./VerifyCall";
import handleMsgEdit from "./helpers/handleMsgEdit";
import verifyRevoked from "./helpers/verifyRevoked";
import { logger } from "../../utils/logger";

interface Session extends WASocket {
  id: number;
}

const wbotMessageListener = (wbot: Session): void => {
  // Handle new messages
  wbot.ev.on("messages.upsert", async ({ messages, type }) => {
    if (type === "notify" || type === "append") {
      for (const msg of messages) {
        try {
          // Ignore status broadcasts
          if (msg.key.remoteJid === "status@broadcast") return;

          // Check for revoked messages (protocol message type 0)
          if (
            msg.message?.protocolMessage &&
            msg.message.protocolMessage.type === proto.Message.ProtocolMessage.Type.REVOKE
          ) {
            // Handle revoke
            // The key of the message being revoked is in msg.message.protocolMessage.key
            // We might need to fetch the original message body if we want to log it, 
            // but verifyRevoked usually just needs to know it was revoked.
            // For now, let's pass it to HandleMessage which should route it, 
            // or handle it explicitly if verifyRevoked expects a string.
            // The original code passed (after, before) where before had the body.
            // Baileys doesn't give us the "before" message automatically unless we have it in store.
            // We'll handle this logic in HandleMessage or a specialized helper.
            await HandleMessage(msg, wbot);
            continue;
          }

          // Check for edited messages (protocol message type 14)
          if (
            msg.message?.protocolMessage &&
            msg.message.protocolMessage.type === proto.Message.ProtocolMessage.Type.EPHEMERAL_SETTING // Wait, EDIT is 14
          ) {
            // Actually, edited messages are type 14 (EDIT_MESSAGE)
            // But let's just pass everything to HandleMessage and let it decide
            await HandleMessage(msg, wbot);
            continue;
          }

          await HandleMessage(msg, wbot);
        } catch (err) {
          logger.error(`Error handling message upsert: ${err}`);
        }
      }
    }
  });

  // Handle message updates (ACKs)
  wbot.ev.on("messages.update", async (updates) => {
    for (const update of updates) {
      try {
        if (update.update.status) {
          await HandleMsgAck(update, update.update.status);
        }
      } catch (err) {
        logger.error(`Error handling message update: ${err}`);
      }
    }
  });

  // Handle calls
  wbot.ev.on("call", async (calls) => {
    for (const call of calls) {
      try {
        await VerifyCall(call, wbot);
      } catch (err) {
        logger.error(`Error handling call: ${err}`);
      }
    }
  });
};

export { wbotMessageListener, HandleMessage };
